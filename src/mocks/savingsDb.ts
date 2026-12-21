// The savings part of the mock database: pots, their entries, and cash plans.
// It follows the real backend's rules (balances and totals are computed from
// entries and linked IOU items, never stored; ticking a plan line writes a pot
// entry or an IOU repayment, unticking takes it back) so screens behave the
// same against the mocks. Money is worked out in paise.
import type { Plan, PlanIn, PlanLineIn, PlanPatch, Pot, PotDetail, PotEntry, PotIn, PotPatch, SavingsSummary } from "../api/types";
import { shortDate, toIso, today } from "../lib/format";
import { db, nextSeq, uuid, type StoredPlan, type StoredPlanLine, type StoredPot } from "./db";
import { itemOut, recordRepayment, type Result } from "./iousDb";

const good = <T,>(value: T): Result<T> => ({ ok: true, value });
const bad = (status: number, detail: unknown): Result<never> => ({ ok: false, status, detail });
const invalid = (field: string, msg: string) => bad(422, [{ loc: ["body", field], msg }]);

const toPaise = (s: string | number): number => Math.round(Number(s) * 100);
const fromPaise = (p: number): string => (p / 100).toFixed(2);
const isMoney = (v: unknown) => v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v));
const HEX = /^#[0-9A-Fa-f]{6}$/;

// ---------- pots ----------

const entriesOf = (potId: string) => db.potEntries.filter((e) => e.pot_id === potId);
const balanceOf = (potId: string) => entriesOf(potId).reduce((a, e) => a + toPaise(e.amount), 0);

function entryOut(e: (typeof db.potEntries)[number]): PotEntry {
  return {
    id: e.id,
    amount: fromPaise(toPaise(e.amount)),
    happened_on: e.happened_on,
    note: e.note,
    source: e.iou_repayment_id ? "iou" : e.plan_line_id ? "plan" : "manual",
  };
}

function potOut(p: StoredPot): Pot {
  const lent = db.iouItems
    .filter((i) => i.savings_pot_id === p.id && i.direction === "they_owe")
    .map(itemOut)
    .filter((i) => !i.settled)
    .sort((a, b) => a.happened_on.localeCompare(b.happened_on));
  const balance = balanceOf(p.id);
  const lentOut = lent.reduce((a, i) => a + toPaise(i.remaining), 0);
  const total = balance + lentOut;
  return {
    id: p.id,
    name: p.name,
    place: p.place,
    color: p.color,
    target: p.target ? fromPaise(toPaise(p.target)) : null,
    note: p.note,
    balance: fromPaise(balance),
    lent_out: fromPaise(lentOut),
    total: fromPaise(total),
    progress: p.target ? total / toPaise(p.target) : null,
    lent_items: lent.map((i) => {
      const person = db.iouPeople.find((x) => x.id === i.person_id);
      return { iou_item_id: i.id, person_name: person?.name ?? "", title: i.title, remaining: i.remaining };
    }),
  };
}

const live = () => db.pots.filter((p) => !p.archived);
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function listPots(): Pot[] {
  return live()
    .slice()
    .sort((a, b) => a.sort - b.sort || a.name.toLowerCase().localeCompare(b.name.toLowerCase()))
    .map(potOut);
}

export function potDetail(id: string): PotDetail | null {
  const p = db.pots.find((x) => x.id === id);
  if (!p) return null;
  const entries = entriesOf(id)
    .slice()
    .sort((a, b) => b.happened_on.localeCompare(a.happened_on) || b.seq - a.seq)
    .map(entryOut);
  return { ...potOut(p), entries };
}

export function savingsSummary(): SavingsSummary {
  const all = live().map(potOut);
  const sum = (k: "total" | "lent_out") => all.reduce((a, p) => a + toPaise(p[k]), 0);
  return { saved: fromPaise(sum("total")), returning: fromPaise(sum("lent_out")) };
}

function checkPotFields(b: PotPatch): Result<never> | null {
  if (b.name !== undefined && (b.name.trim().length < 1 || b.name.trim().length > 60)) return invalid("name", "must be 1–60 characters");
  if (b.place && b.place.length > 60) return invalid("place", "must be at most 60 characters");
  if (b.note && b.note.length > 200) return invalid("note", "must be at most 200 characters");
  if (b.color && !HEX.test(b.color)) return invalid("color", "must be a #RRGGBB colour");
  if (b.target !== undefined && b.target !== null && !(Number(b.target) > 0)) return invalid("target", "must be greater than 0");
  return null;
}

export function createPot(body: PotIn): Result<Pot> {
  if (body.name === undefined || body.name.trim() === "") return invalid("name", "must be 1–60 characters");
  const err = checkPotFields(body);
  if (err) return err;
  if (body.opening_balance != null && body.opening_balance !== "" && !(Number(body.opening_balance) >= 0)) return invalid("opening_balance", "can't be negative");
  if (db.pots.some((p) => sameName(p.name, body.name))) return bad(409, "You already have a pot with that name");
  const pot: StoredPot = {
    id: uuid(),
    name: body.name.trim(),
    place: body.place?.trim() || null,
    color: body.color?.toLowerCase() || null,
    target: body.target ? fromPaise(toPaise(body.target)) : null,
    note: body.note?.trim() || null,
    sort: db.pots.reduce((m, p) => Math.max(m, p.sort), -1) + 1,
    archived: false,
  };
  db.pots.push(pot);
  if (isMoney(body.opening_balance) && toPaise(body.opening_balance!) > 0) {
    pushEntry(pot.id, toPaise(body.opening_balance!), toIso(today()), "Opening balance");
  }
  return good(potOut(pot));
}

export function patchPot(id: string, body: PotPatch): Result<Pot> {
  const pot = db.pots.find((p) => p.id === id);
  if (!pot) return bad(404, "Not found");
  const err = checkPotFields(body);
  if (err) return err;
  if (body.name !== undefined && db.pots.some((p) => p.id !== id && sameName(p.name, body.name!))) return bad(409, "You already have a pot with that name");
  if (body.name !== undefined) pot.name = body.name.trim();
  if (body.place !== undefined) pot.place = body.place?.trim() || null;
  if (body.color !== undefined) pot.color = body.color?.toLowerCase() || null;
  if (body.target !== undefined) pot.target = body.target ? fromPaise(toPaise(body.target)) : null;
  if (body.note !== undefined) pot.note = body.note?.trim() || null;
  if (body.sort !== undefined) pot.sort = body.sort;
  if (body.archived !== undefined) pot.archived = body.archived;
  return good(potOut(pot));
}

export function deletePot(id: string): Result<{ deleted_entries: number }> {
  if (!db.pots.some((p) => p.id === id)) return bad(404, "Not found");
  const n = entriesOf(id).length;
  db.potEntries = db.potEntries.filter((e) => e.pot_id !== id);
  db.pots = db.pots.filter((p) => p.id !== id);
  for (const it of db.iouItems) if (it.savings_pot_id === id) it.savings_pot_id = null;
  for (const l of db.planLines) if (l.kind === "pot" && l.ref_id === id) l.ref_id = null;
  return good({ deleted_entries: n });
}

function pushEntry(potId: string, paise: number, on: string, note: string | null, planLineId: string | null = null) {
  db.potEntries.push({ id: uuid(), pot_id: potId, amount: fromPaise(paise), happened_on: on, note, iou_repayment_id: null, plan_line_id: planLineId, seq: nextSeq() });
}

export function addEntry(id: string, body: { amount: string; happened_on: string; note?: string | null }): Result<PotDetail> {
  if (!db.pots.some((p) => p.id === id)) return bad(404, "Not found");
  if (!isMoney(body.amount) || toPaise(body.amount) === 0) return invalid("amount", "can't be zero");
  if (!body.happened_on) return invalid("happened_on", "Field required");
  if (body.note && body.note.length > 200) return invalid("note", "must be at most 200 characters");
  pushEntry(id, toPaise(body.amount), body.happened_on, body.note?.trim() || null);
  return good(potDetail(id)!);
}

export function setBalance(id: string, body: { balance: string; happened_on: string }): Result<PotDetail> {
  if (!db.pots.some((p) => p.id === id)) return bad(404, "Not found");
  if (!isMoney(body.balance) || Number(body.balance) < 0) return invalid("balance", "can't be negative");
  if (!body.happened_on) return invalid("happened_on", "Field required");
  const diff = toPaise(body.balance) - balanceOf(id);
  if (diff !== 0) pushEntry(id, diff, body.happened_on, `Set balance to ${Number(body.balance).toFixed(2)}`);
  return good(potDetail(id)!);
}

export function deleteEntry(id: string): Result<PotDetail> {
  const e = db.potEntries.find((x) => x.id === id);
  if (!e) return bad(404, "Not found");
  if (e.iou_repayment_id || e.plan_line_id) return bad(409, "This came from Paisa Vasool or a cash plan. Undo it there.");
  db.potEntries = db.potEntries.filter((x) => x.id !== id);
  return good(potDetail(e.pot_id)!);
}

/** Gift-card balance rule: only a gift card can carry one, and never below zero. Returns an error message, or null. */
export function checkGiftBalance(type: string, balance: string | null | undefined): string | null {
  if (balance === null || balance === undefined || balance === "") return null;
  if (!isMoney(balance) || Number(balance) < 0) return "balance can't be negative";
  return type === "gift_card" ? null : "only a gift card can have a balance";
}

// ---------- cash plans ----------

const linesOf = (planId: string) => db.planLines.filter((l) => l.plan_id === planId).sort((a, b) => a.sort - b.sort);

function planOut(p: StoredPlan): Plan {
  const lines = linesOf(p.id);
  const planned = lines.reduce((a, l) => a + toPaise(l.amount), 0);
  const done = lines.filter((l) => l.done_on).reduce((a, l) => a + toPaise(l.amount), 0);
  return {
    id: p.id,
    title: p.title,
    available: fromPaise(toPaise(p.available)),
    made_on: p.made_on,
    closed: p.closed,
    planned: fromPaise(planned),
    left: fromPaise(toPaise(p.available) - planned),
    done: fromPaise(done),
    lines: lines.map((l) => ({ id: l.id, kind: l.kind, ref_id: l.ref_id, label: l.label, amount: fromPaise(toPaise(l.amount)), done: !!l.done_on })),
  };
}

/** Open plans first, then newest first. */
export function listPlans(open?: boolean): Plan[] {
  return db.plans
    .filter((p) => open === undefined || p.closed === !open)
    .slice()
    .sort((a, b) => Number(a.closed) - Number(b.closed) || b.made_on.localeCompare(a.made_on) || b.seq - a.seq)
    .map(planOut);
}

const openPlan = () => db.plans.find((p) => !p.closed);

type Fields = Pick<StoredPlanLine, "kind" | "ref_id" | "label" | "amount">;

function resolveLine(l: PlanLineIn): Result<Fields> {
  if (!isMoney(l.amount) || !(Number(l.amount) > 0)) return invalid("amount", "must be greater than 0");
  const amount = fromPaise(toPaise(l.amount));
  const given = l.label?.trim() || null;
  if (given && given.length > 60) return invalid("label", "must be at most 60 characters");
  if (l.kind === "other") {
    if (l.ref_id) return invalid("ref_id", "An 'other' line has no ref_id");
    if (!given) return invalid("label", "An 'other' line needs a label");
    return good({ kind: "other", ref_id: null, label: given, amount });
  }
  if (!l.ref_id) return invalid("ref_id", `A '${l.kind}' line needs a ref_id`);
  if (l.kind === "card") {
    const pm = db.paymentMethods.find((p) => p.id === l.ref_id);
    if (!pm) return invalid("ref_id", "Unknown card");
    return good({ kind: "card", ref_id: pm.id, label: given ?? pm.display_name, amount });
  }
  if (l.kind === "pot") {
    const pot = db.pots.find((p) => p.id === l.ref_id);
    if (!pot) return invalid("ref_id", "Unknown pot");
    return good({ kind: "pot", ref_id: pot.id, label: given ?? pot.name, amount });
  }
  if (l.kind === "iou") {
    const item = db.iouItems.find((i) => i.id === l.ref_id);
    if (!item) return invalid("ref_id", "Unknown Paisa Vasool item");
    if (item.direction !== "i_owe") return invalid("ref_id", "Only an item you have to pay can be paid from a plan");
    const person = db.iouPeople.find((p) => p.id === item.person_id);
    return good({ kind: "iou", ref_id: item.id, label: given ?? `${person?.name ?? ""} · ${item.title}`, amount });
  }
  return invalid("kind", "is not valid");
}

export function createPlan(body: PlanIn): Result<Plan> {
  if (!isMoney(body.available) || !(Number(body.available) > 0)) return invalid("available", "must be greater than 0");
  if (body.title && body.title.trim().length > 60) return invalid("title", "must be at most 60 characters");
  if (openPlan()) return bad(409, "There is already an open plan; close it first");
  const resolved: Fields[] = [];
  for (const l of body.lines ?? []) {
    const r = resolveLine(l);
    if (!r.ok) return r;
    resolved.push(r.value);
  }
  const made_on = toIso(today());
  const plan: StoredPlan = {
    id: uuid(),
    title: body.title?.trim() || `Plan · ${shortDate(made_on)}`,
    available: fromPaise(toPaise(body.available)),
    made_on,
    closed: false,
    seq: nextSeq(),
  };
  db.plans.push(plan);
  resolved.forEach((f, i) => db.planLines.push({ id: uuid(), plan_id: plan.id, ...f, done_on: null, sort: i, iou_repayment_id: null }));
  return good(planOut(plan));
}

export function patchPlan(id: string, body: PlanPatch): Result<Plan> {
  const plan = db.plans.find((p) => p.id === id);
  if (!plan) return bad(404, "Not found");
  if (body.available !== undefined && !(Number(body.available) > 0)) return invalid("available", "must be greater than 0");
  if (body.title !== undefined && (body.title.trim().length < 1 || body.title.trim().length > 60)) return invalid("title", "must be 1–60 characters");
  if (body.closed === false) {
    const other = openPlan();
    if (other && other.id !== id) return bad(409, "There is already an open plan; close it first");
  }
  if (body.available !== undefined) plan.available = fromPaise(toPaise(body.available));
  if (body.title !== undefined) plan.title = body.title.trim();
  if (body.closed !== undefined) plan.closed = body.closed;
  return good(planOut(plan));
}

export function deletePlan(id: string): Result<null> {
  if (!db.plans.some((p) => p.id === id)) return bad(404, "Not found");
  const gone = new Set(linesOf(id).map((l) => l.id));
  // What ticked lines wrote stays, as ordinary entries.
  for (const e of db.potEntries) if (e.plan_line_id && gone.has(e.plan_line_id)) e.plan_line_id = null;
  db.planLines = db.planLines.filter((l) => l.plan_id !== id);
  db.plans = db.plans.filter((p) => p.id !== id);
  return good(null);
}

export function replaceLines(planId: string, lines: PlanLineIn[]): Result<Plan> {
  const plan = db.plans.find((p) => p.id === planId);
  if (!plan) return bad(404, "Not found");
  const existing = new Map(linesOf(planId).map((l) => [l.id, l]));
  const ids = lines.filter((l) => l.id).map((l) => l.id!);
  if (new Set(ids).size !== ids.length) return invalid("lines", "A line id appears twice");
  if (ids.some((i) => !existing.has(i))) return invalid("lines", "Unknown line id");
  const prepared: { old?: StoredPlanLine; f: Fields }[] = [];
  for (const l of lines) {
    const old = l.id ? existing.get(l.id) : undefined;
    const r = resolveLine(old && !l.label ? { ...l, label: old.label } : l);
    if (!r.ok) return r;
    if (old?.done_on && (old.kind !== r.value.kind || old.ref_id !== r.value.ref_id || toPaise(old.amount) !== toPaise(r.value.amount)))
      return bad(409, "A ticked line cannot be changed; untick it first");
    prepared.push({ old, f: r.value });
  }
  for (const [id, old] of existing) if (!ids.includes(id) && old.done_on) return bad(409, "A ticked line cannot be removed; untick it first");
  db.planLines = db.planLines.filter((l) => l.plan_id !== planId || ids.includes(l.id));
  prepared.forEach(({ old, f }, i) => {
    if (old) Object.assign(old, f, { sort: i });
    else db.planLines.push({ id: uuid(), plan_id: planId, ...f, done_on: null, sort: i, iou_repayment_id: null });
  });
  return good(planOut(plan));
}

export function markDone(lineId: string, on: string): Result<Plan> {
  const line = db.planLines.find((l) => l.id === lineId);
  if (!line) return bad(404, "Not found");
  const plan = db.plans.find((p) => p.id === line.plan_id)!;
  if (!on) return invalid("on", "Field required");
  if (line.done_on) return good(planOut(plan));
  if (line.kind === "pot") {
    if (!line.ref_id || !db.pots.some((p) => p.id === line.ref_id)) return bad(422, "That pot no longer exists");
    pushEntry(line.ref_id, toPaise(line.amount), on, `Cash plan · ${plan.title}`, line.id);
  } else if (line.kind === "iou") {
    const item = db.iouItems.find((i) => i.id === line.ref_id);
    if (!item) return bad(422, "That Paisa Vasool item no longer exists");
    if (item.direction !== "i_owe") return bad(422, "That item is not one you have to pay");
    if (toPaise(line.amount) > toPaise(itemOut(item).remaining)) return bad(422, "This is more than what remains on the item");
    const person = db.iouPeople.find((p) => p.id === item.person_id);
    line.iou_repayment_id = recordRepayment(item, line.amount, on, `You paid ${person?.name ?? ""} · ${item.title}`, false);
  }
  line.done_on = on;
  return good(planOut(plan));
}

export function undoDone(lineId: string): Result<Plan> {
  const line = db.planLines.find((l) => l.id === lineId);
  if (!line) return bad(404, "Not found");
  const plan = db.plans.find((p) => p.id === line.plan_id)!;
  if (!line.done_on) return good(planOut(plan));
  if (line.kind === "pot") db.potEntries = db.potEntries.filter((e) => e.plan_line_id !== line.id);
  if (line.kind === "iou" && line.iou_repayment_id) {
    const rid = line.iou_repayment_id;
    db.iouRepayments = db.iouRepayments.filter((r) => r.id !== rid);
    db.potEntries = db.potEntries.filter((e) => e.iou_repayment_id !== rid);
  }
  line.iou_repayment_id = null;
  line.done_on = null;
  return good(planOut(plan));
}

// ---------- seed: the owner's "Slice atoms - 64000 + 31000 + 29900 (in CRED stocks)" note ----------

/** Puts pots and plans back to the seed (tests call this after resetIous). */
export function resetSavings() {
  db.pots = [];
  db.potEntries = [];
  db.plans = [];
  db.planLines = [];
  const make = (body: PotIn) => {
    const r = createPot(body);
    if (!r.ok) throw new Error("bad seed");
    return r.value;
  };
  const ago = (n: number) => toIso(new Date(today().getTime() - n * 86_400_000));
  const emergency = make({ name: "Emergency fund", place: "Slice Atoms", color: "#138a72", target: "120000", opening_balance: "59000" });
  make({ name: "Stocks", place: "CRED", color: "#7a3fe0", opening_balance: "29900" });
  for (const e of db.potEntries) e.happened_on = ago(e.pot_id === emergency.id ? 40 : 30);
  pushEntry(emergency.id, 500_000, ago(9), "Salary top-up");
  // Papa's ₹31,000 loan came out of the emergency fund, and goes back into it.
  for (const it of db.iouItems) if (it.title === "Loan" && it.direction === "they_owe") it.savings_pot_id = emergency.id;
}

resetSavings();
