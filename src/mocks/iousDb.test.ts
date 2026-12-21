import { beforeEach, describe, expect, it } from "vitest";
import { db, removePaymentMethod } from "./db";
import {
  addRepayment,
  createItem,
  deletePerson,
  deleteRepayment,
  listPeople,
  patchItem,
  personDetail,
  resetIous,
  summary,
} from "./iousDb";

beforeEach(() => resetIous());

const byName = (n: string) => listPeople().find((p) => p.name === n)!;
const ok = <T,>(r: { ok: true; value: T } | { ok: false; status: number; detail: unknown }): T => {
  if (!r.ok) throw new Error(`expected ok, got ${r.status}`);
  return r.value;
};

describe("seed (the owner's Notes list)", () => {
  it("has Papa 61,000 / Adi 2,400 / Aman 800, all owed to the owner", () => {
    expect(byName("Papa").you_get).toBe("61000.00");
    expect(byName("Papa").open_items).toBe(3);
    expect(byName("Adi").you_get).toBe("2400.00");
    expect(byName("Aman").you_get).toBe("800.00");
    expect(summary()).toEqual({ you_get: "64200.00", you_give: "0.00" });
  });
  it("sorts people by absolute net, then name", () => {
    expect(listPeople().map((p) => p.name)).toEqual(["Papa", "Adi", "Aman"]);
  });
  it("keeps the loan's destination", () => {
    const papa = personDetail(byName("Papa").id)!;
    expect(papa.items.find((i) => i.title === "Loan")!.destination).toBe("Slice Atoms (emergency fund)");
  });
});

describe("repayments", () => {
  it("a part repayment lowers remaining and keeps the item open", () => {
    const papa = personDetail(byName("Papa").id)!;
    const tv = papa.items.find((i) => i.title === "TV")!;
    const item = ok(addRepayment(tv.id, { amount: "5000", paid_on: "2026-12-21", note: null }));
    expect(item.repaid).toBe("5000.00");
    expect(item.remaining).toBe("15000.00");
    expect(item.settled).toBe(false);
    expect(item.repayments).toHaveLength(1);
    expect(byName("Papa").you_get).toBe("56000.00");
  });
  it("paying exactly what remains settles it, and settled items sort last", () => {
    const papa = personDetail(byName("Papa").id)!;
    const suit = papa.items.find((i) => i.title === "Blackberry suit")!;
    const item = ok(addRepayment(suit.id, { amount: "10000", paid_on: "2026-12-21" }));
    expect(item.settled).toBe(true);
    expect(item.remaining).toBe("0.00");
    const after = personDetail(papa.id)!;
    expect(after.open_items).toBe(2);
    expect(after.items.map((i) => i.settled)).toEqual([false, false, true]);
  });
  it("rejects more than what remains, and repayments on a settled item (422)", () => {
    const aman = personDetail(byName("Aman").id)!.items[0];
    const over = addRepayment(aman.id, { amount: "800.01", paid_on: "2026-12-21" });
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.status).toBe(422);
    ok(addRepayment(aman.id, { amount: "800", paid_on: "2026-12-21" }));
    const again = addRepayment(aman.id, { amount: "1", paid_on: "2026-12-21" });
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.status).toBe(422);
  });
  it("is exact with paise (no float drift)", () => {
    const aman = personDetail(byName("Aman").id)!.items[0];
    ok(addRepayment(aman.id, { amount: "0.10", paid_on: "2026-12-21" }));
    const item = ok(addRepayment(aman.id, { amount: "0.20", paid_on: "2026-12-21" }));
    expect(item.repaid).toBe("0.30");
    expect(item.remaining).toBe("799.70");
  });
  it("deleting a repayment reopens the item", () => {
    const aman = personDetail(byName("Aman").id)!.items[0];
    const settled = ok(addRepayment(aman.id, { amount: "800", paid_on: "2026-12-21" }));
    expect(settled.settled).toBe(true);
    const reopened = ok(deleteRepayment(settled.repayments[0].id));
    expect(reopened.settled).toBe(false);
    expect(reopened.remaining).toBe("800.00");
  });
  it("editing the amount below what is repaid is a 422", () => {
    const aman = personDetail(byName("Aman").id)!.items[0];
    ok(addRepayment(aman.id, { amount: "500", paid_on: "2026-12-21" }));
    const bad = patchItem(aman.id, { amount: "400" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.status).toBe(422);
    expect(ok(patchItem(aman.id, { amount: "500" })).settled).toBe(true);
  });
});

describe("both directions", () => {
  it("creates an i_owe item for a new person by name; balances net out", () => {
    const item = ok(
      createItem({ person_name: "  Rohan ", direction: "i_owe", title: "Dinner", amount: "3000", happened_on: "2026-12-21" }),
    );
    const rohan = byName("Rohan");
    expect(item.person_id).toBe(rohan.id);
    expect(rohan.you_give).toBe("3000.00");
    expect(rohan.you_get).toBe("0.00");
    expect(rohan.net).toBe("-3000.00");
    expect(summary()).toEqual({ you_get: "64200.00", you_give: "3000.00" });
  });
  it("person_name matches an existing person case-insensitively", () => {
    ok(createItem({ person_name: "papa", direction: "i_owe", title: "Fuel", amount: "1000", happened_on: "2026-12-21" }));
    expect(listPeople().filter((p) => p.name.toLowerCase() === "papa")).toHaveLength(1);
    const papa = byName("Papa");
    expect(papa.you_get).toBe("61000.00");
    expect(papa.you_give).toBe("1000.00");
    expect(papa.net).toBe("60000.00");
  });
  it("needs exactly one of person_id / person_name, amount > 0", () => {
    const base = { direction: "they_owe", title: "x", amount: "10", happened_on: "2026-12-21" } as const;
    expect(createItem({ ...base }).ok).toBe(false);
    expect(createItem({ ...base, person_id: byName("Papa").id, person_name: "Papa" }).ok).toBe(false);
    expect(createItem({ ...base, person_name: "Z", amount: "0" }).ok).toBe(false);
  });
  it("next_due_on is the earliest due date among open items", () => {
    ok(createItem({ person_name: "Aman", direction: "they_owe", title: "Chai", amount: "50", happened_on: "2026-12-21", due_on: "2026-12-25" }));
    expect(byName("Aman").next_due_on).toBe("2026-12-25");
  });
});

describe("deleting", () => {
  it("deleting a person reports and removes their items and repayments", () => {
    const papa = byName("Papa");
    const tv = personDetail(papa.id)!.items.find((i) => i.title === "TV")!;
    ok(addRepayment(tv.id, { amount: "1000", paid_on: "2026-12-21" }));
    expect(ok(deletePerson(papa.id))).toEqual({ deleted_items: 3 });
    expect(personDetail(papa.id)).toBeNull();
    expect(db.iouItems.some((i) => i.person_id === papa.id)).toBe(false);
    expect(db.iouRepayments.some((r) => r.item_id === tv.id)).toBe(false);
  });
  it("removing a card nulls payment_method_id on items", () => {
    const card = db.paymentMethods[0];
    ok(createItem({ person_name: "Rohan", direction: "they_owe", title: "Flight", amount: "3300", happened_on: "2026-12-21", payment_method_id: card.id }));
    removePaymentMethod(db, card.id);
    expect(db.iouItems.find((i) => i.title === "Flight")!.payment_method_id).toBeNull();
  });
});
