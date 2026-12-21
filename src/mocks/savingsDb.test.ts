import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { addRepayment, createItem, deleteRepayment, listPeople, patchItem, personDetail, resetIous, summary as iouSummary } from "./iousDb";
import {
  addEntry,
  checkGiftBalance,
  createPlan,
  createPot,
  deleteEntry,
  deletePlan,
  deletePot,
  listPlans,
  listPots,
  markDone,
  patchPlan,
  potDetail,
  replaceLines,
  resetSavings,
  savingsSummary,
  setBalance,
  undoDone,
} from "./savingsDb";

type R<T> = { ok: true; value: T } | { ok: false; status: number; detail: unknown };
const ok = <T,>(r: R<T>): T => {
  if (!r.ok) throw new Error(`expected ok, got ${r.status}: ${JSON.stringify(r.detail)}`);
  return r.value;
};
const status = (r: R<unknown>) => (r.ok ? 200 : r.status);

beforeEach(() => {
  resetIous();
  resetSavings();
});

const pot = (name: string) => listPots().find((p) => p.name === name)!;
const loan = () => personDetail(listPeople().find((p) => p.name === "Papa")!.id)!.items.find((i) => i.title === "Loan")!;
const today = () => new Date().toISOString().slice(0, 10);

describe("seed (the owner's Notes)", () => {
  it("has Emergency fund 64,000 here + 31,000 lent out, and Stocks 29,900", () => {
    const e = pot("Emergency fund");
    expect([e.place, e.balance, e.lent_out, e.total]).toEqual(["Slice Atoms", "64000.00", "31000.00", "95000.00"]);
    expect(e.lent_items).toEqual([{ iou_item_id: loan().id, person_name: "Papa", title: "Loan", remaining: "31000.00" }]);
    const s = pot("Stocks");
    expect([s.place, s.balance, s.lent_out, s.total, s.progress]).toEqual(["CRED", "29900.00", "0.00", "29900.00", null]);
    expect([e.target, e.progress]).toEqual(["120000.00", 95000 / 120000]);
  });
  it("summarises saved and returning", () => {
    expect(savingsSummary()).toEqual({ saved: "124900.00", returning: "31000.00" });
  });
  it("links Papa's loan to the pot and gives the gift card a balance", () => {
    expect(loan().savings_pot_id).toBe(pot("Emergency fund").id);
    expect(db.paymentMethods.find((p) => p.type === "gift_card")!.balance).not.toBeNull();
  });
});

describe("pots", () => {
  it("creates with an opening balance entry and computes progress", () => {
    const p = ok(createPot({ name: "Trip", place: "HDFC", target: "40000", opening_balance: "10000" }));
    expect([p.balance, p.total, p.progress]).toEqual(["10000.00", "10000.00", 0.25]);
    const d = potDetail(p.id)!;
    expect(d.entries).toHaveLength(1);
    expect(d.entries[0]).toMatchObject({ amount: "10000.00", note: "Opening balance", source: "manual" });
  });
  it("rejects duplicate names ignoring case (409) and bad input (422)", () => {
    expect(status(createPot({ name: "emergency FUND" }))).toBe(409);
    expect(status(createPot({ name: "  " }))).toBe(422);
    expect(status(createPot({ name: "X", target: "0" }))).toBe(422);
    expect(status(createPot({ name: "X", color: "red" }))).toBe(422);
  });
  it("adds and takes out money; entries are newest first", () => {
    const id = pot("Stocks").id;
    ok(addEntry(id, { amount: "100", happened_on: "2026-12-01" }));
    const d = ok(addEntry(id, { amount: "-2000", happened_on: "2026-12-10", note: "Sold" }));
    expect(d.balance).toBe("28000.00");
    expect(d.entries[0]).toMatchObject({ amount: "-2000.00", note: "Sold" });
    expect(status(addEntry(id, { amount: "0", happened_on: "2026-12-10" }))).toBe(422);
  });
  it("set balance writes one entry for the difference, none when equal", () => {
    const id = pot("Stocks").id;
    const d = ok(setBalance(id, { balance: "31000", happened_on: "2026-12-12" }));
    expect(d.balance).toBe("31000.00");
    expect(d.entries[0]).toMatchObject({ amount: "1100.00", note: "Set balance to 31000.00" });
    const n = d.entries.length;
    expect(ok(setBalance(id, { balance: "31000", happened_on: "2026-12-13" })).entries).toHaveLength(n);
    expect(status(setBalance(id, { balance: "-1", happened_on: "2026-12-13" }))).toBe(422);
  });
  it("deleting a pot unlinks its IOU items and reports the entries", () => {
    const r = ok(deletePot(pot("Emergency fund").id));
    expect(r.deleted_entries).toBe(2);
    expect(loan().savings_pot_id).toBeNull();
    expect(savingsSummary().returning).toBe("0.00");
  });
});

describe("IOU link and repayments to the pot", () => {
  it("a repayment adds to the pot by default and the total stays put", () => {
    ok(addRepayment(loan().id, { amount: "10000", paid_on: "2026-12-21" }));
    const e = pot("Emergency fund");
    expect([e.balance, e.lent_out, e.total]).toEqual(["74000.00", "21000.00", "95000.00"]);
    expect(potDetail(e.id)!.entries[0]).toMatchObject({ amount: "10000.00", source: "iou" });
  });
  it("to_pot false leaves the pot alone", () => {
    ok(addRepayment(loan().id, { amount: "10000", paid_on: "2026-12-21", to_pot: false }));
    const e = pot("Emergency fund");
    expect([e.balance, e.lent_out, e.total]).toEqual(["64000.00", "21000.00", "85000.00"]);
  });
  it("deleting the repayment deletes its pot entry", () => {
    const item = ok(addRepayment(loan().id, { amount: "5000", paid_on: "2026-12-21" }));
    ok(deleteRepayment(item.repayments[0].id));
    expect(pot("Emergency fund").balance).toBe("64000.00");
    expect(potDetail(pot("Emergency fund").id)!.entries.some((e) => e.source === "iou")).toBe(false);
  });
  it("entries from an iou can't be deleted by hand (409); manual ones can", () => {
    ok(addRepayment(loan().id, { amount: "5000", paid_on: "2026-12-21" }));
    const d = potDetail(pot("Emergency fund").id)!;
    expect(status(deleteEntry(d.entries.find((e) => e.source === "iou")!.id))).toBe(409);
    expect(ok(deleteEntry(d.entries.find((e) => e.source === "manual")!.id)).balance).toBe("64000.00");
  });
  it("an item with no pot ignores to_pot", () => {
    const papa = listPeople().find((p) => p.name === "Papa")!.id;
    const tv = personDetail(papa)!.items.find((i) => i.title === "TV")!;
    ok(addRepayment(tv.id, { amount: "1000", paid_on: "2026-12-21", to_pot: true }));
    expect(pot("Emergency fund").balance).toBe("64000.00");
  });
  it("savings_pot_id: unknown pot 422, only for they_owe 422, null unlinks", () => {
    const item = loan();
    expect(status(patchItem(item.id, { savings_pot_id: "nope" }))).toBe(422);
    expect(status(patchItem(item.id, { direction: "i_owe" }))).toBe(422);
    const aman = personDetail(listPeople().find((p) => p.name === "Aman")!.id)!.items[0];
    expect(status(patchItem(aman.id, { savings_pot_id: pot("Stocks").id }))).toBe(200);
    expect(pot("Stocks").lent_out).toBe("800.00");
    expect(status(createItem({ person_name: "Z", direction: "i_owe", title: "x", amount: "5", happened_on: "2026-12-01", savings_pot_id: pot("Stocks").id }))).toBe(422);
    ok(patchItem(item.id, { savings_pot_id: null }));
    expect(pot("Emergency fund").lent_out).toBe("0.00");
    expect(iouSummary().you_get).toBe("64200.00");
  });
});

describe("gift card balance rule", () => {
  it("only gift cards can carry one", () => {
    expect(checkGiftBalance("gift_card", "500")).toBeNull();
    expect(checkGiftBalance("credit_card", "500")).not.toBeNull();
    expect(checkGiftBalance("credit_card", null)).toBeNull();
    expect(checkGiftBalance("gift_card", "-5")).not.toBeNull();
  });
});

describe("cash plans", () => {
  const cardId = () => db.paymentMethods.find((p) => p.display_name === "slice")!.id;
  const make = () =>
    ok(
      createPlan({
        available: "8000",
        lines: [
          { kind: "card", ref_id: cardId(), amount: "2000" },
          { kind: "pot", ref_id: pot("Emergency fund").id, amount: "2200" },
          { kind: "other", label: "Rent top-up", amount: "500" },
        ],
      }),
    );

  it("computes planned, left and snapshots labels", () => {
    const p = make();
    expect([p.planned, p.left, p.done, p.closed]).toEqual(["4700.00", "3300.00", "0.00", false]);
    expect(p.lines.map((l) => l.label)).toEqual(["slice", "Emergency fund", "Rent top-up"]);
    expect(p.title).toMatch(/^Plan · \d{1,2} \w{3}$/);
  });
  it("left goes negative when over", () => {
    const p = ok(createPlan({ available: "1000", lines: [{ kind: "other", label: "x", amount: "1500" }] }));
    expect(p.left).toBe("-500.00");
  });
  it("only one open plan; closing allows another; lists open first", () => {
    const p = make();
    expect(status(createPlan({ available: "10" }))).toBe(409);
    ok(patchPlan(p.id, { closed: true }));
    const q = ok(createPlan({ available: "10" }));
    expect(listPlans(true).map((x) => x.id)).toEqual([q.id]);
    expect(listPlans().map((x) => x.id)).toEqual([q.id, p.id]);
    expect(status(patchPlan(p.id, { closed: false }))).toBe(409);
  });
  it("validates lines: kind refs and other labels", () => {
    expect(status(createPlan({ available: "10", lines: [{ kind: "pot", ref_id: "nope", amount: "1" }] }))).toBe(422);
    expect(status(createPlan({ available: "10", lines: [{ kind: "other", amount: "1" }] }))).toBe(422);
    expect(status(createPlan({ available: "0" }))).toBe(422);
    expect(listPlans()).toHaveLength(0);
  });
  it("ticking a pot line writes a plan entry; unticking removes it", () => {
    const p = make();
    const line = p.lines[1];
    const t = ok(markDone(line.id, "2026-12-21"));
    expect(t.done).toBe("2200.00");
    expect(pot("Emergency fund").balance).toBe("66200.00");
    expect(potDetail(pot("Emergency fund").id)!.entries[0].source).toBe("plan");
    ok(markDone(line.id, "2026-12-21")); // idempotent
    expect(pot("Emergency fund").balance).toBe("66200.00");
    const u = ok(undoDone(line.id));
    expect(u.done).toBe("0.00");
    expect(pot("Emergency fund").balance).toBe("64000.00");
  });
  it("ticking an iou line records a repayment; unticking removes it", () => {
    const aman = ok(createItem({ person_name: "Aman", direction: "i_owe", title: "Fuel", amount: "800", happened_on: "2026-12-01" }));
    const p = ok(createPlan({ available: "1000", lines: [{ kind: "iou", ref_id: aman.id, amount: "800" }] }));
    ok(markDone(p.lines[0].id, "2026-12-21"));
    const item = personDetail(aman.person_id)!.items.find((i) => i.id === aman.id)!;
    expect(item.settled).toBe(true);
    expect(item.repayments[0].note).toBe("You paid Aman · Fuel");
    ok(undoDone(p.lines[0].id));
    expect(personDetail(aman.person_id)!.items.find((i) => i.id === aman.id)!.repaid).toBe("0.00");
  });
  it("an iou line must be something you owe (422)", () => {
    expect(status(createPlan({ available: "10", lines: [{ kind: "iou", ref_id: loan().id, amount: "5" }] }))).toBe(422);
  });
  it("replace lines keeps done flags, 409 on changing or dropping a ticked line", () => {
    const p = make();
    ok(markDone(p.lines[0].id, "2026-12-21"));
    const same = ok(replaceLines(p.id, [{ id: p.lines[0].id, kind: "card", ref_id: cardId(), amount: "2000" }, { kind: "other", label: "New", amount: "100" }]));
    expect(same.lines.map((l) => [l.label, l.done])).toEqual([["slice", true], ["New", false]]);
    expect(status(replaceLines(p.id, [{ id: p.lines[0].id, kind: "card", ref_id: cardId(), amount: "2500" }]))).toBe(409);
    expect(status(replaceLines(p.id, [{ kind: "other", label: "only", amount: "1" }]))).toBe(409);
    expect(status(replaceLines(p.id, [{ id: "zzz", kind: "other", label: "x", amount: "1" }]))).toBe(422);
  });
  it("deleting a plan leaves what ticked lines wrote, as manual entries", () => {
    const p = make();
    ok(markDone(p.lines[1].id, "2026-12-21"));
    ok(deletePlan(p.id));
    expect(listPlans()).toHaveLength(0);
    expect(pot("Emergency fund").balance).toBe("66200.00");
    expect(potDetail(pot("Emergency fund").id)!.entries[0].source).toBe("manual");
  });
  it("deleting a pot blanks the ref but keeps the label", () => {
    const p = make();
    ok(deletePot(pot("Emergency fund").id));
    const l = listPlans()[0].lines[1];
    expect([l.ref_id, l.label]).toEqual([null, "Emergency fund"]);
    expect(status(markDone(p.lines[1].id, today()))).toBe(422);
  });
});
