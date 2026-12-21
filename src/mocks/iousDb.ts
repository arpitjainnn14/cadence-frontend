// The IOUs part of the mock database. It implements the same rules as the real
// backend (balances are computed, never stored; repayments can't exceed what
// remains; names are unique ignoring case) so the screens behave the same
// against the mocks as against the real API. Money is worked out in paise.
import type { IouItem, IouItemIn, IouItemPatch, IouPerson, IouPersonDetail, IouRepaymentIn, IouSummary } from "../api/types";
import { toIso, today } from "../lib/format";
import { db, nextSeq, uuid, type StoredIouItem } from "./db";

export type Result<T> = { ok: true; value: T } | { ok: false; status: number; detail: unknown };
const good = <T,>(value: T): Result<T> => ({ ok: true, value });
const bad = (status: number, detail: unknown): Result<never> => ({ ok: false, status, detail });
const invalid = (field: string, msg: string) => bad(422, [{ loc: ["body", field], msg }]);

const toPaise = (s: string | number): number => Math.round(Number(s) * 100);
const fromPaise = (p: number): string => (p / 100).toFixed(2);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const findPerson = (name: string) => db.iouPeople.find((p) => sameName(p.name, name));

// ---------- computed views ----------

export function itemOut(it: StoredIouItem): IouItem {
  const repayments = db.iouRepayments
    .filter((r) => r.item_id === it.id)
    .sort((a, b) => a.paid_on.localeCompare(b.paid_on))
    .map(({ item_id: _i, ...r }) => r);
  const repaid = repayments.reduce((a, r) => a + toPaise(r.amount), 0);
  const remaining = toPaise(it.amount) - repaid;
  return { ...it, repaid: fromPaise(repaid), remaining: fromPaise(remaining), settled: remaining <= 0, repayments };
}

/** Open first (due date with none last, then newest), then settled newest first. */
function sortItems(items: IouItem[]): IouItem[] {
  const open = items
    .filter((i) => !i.settled)
    .sort((a, b) => {
      if (a.due_on !== b.due_on) return a.due_on === null ? 1 : b.due_on === null ? -1 : a.due_on.localeCompare(b.due_on);
      return b.happened_on.localeCompare(a.happened_on);
    });
  const settled = items.filter((i) => i.settled).sort((a, b) => b.happened_on.localeCompare(a.happened_on));
  return [...open, ...settled];
}

function personOut(id: string): IouPerson {
  const p = db.iouPeople.find((x) => x.id === id)!;
  const open = db.iouItems.map(itemOut).filter((i) => i.person_id === id && !i.settled);
  const sum = (dir: IouItem["direction"]) =>
    open.filter((i) => i.direction === dir).reduce((a, i) => a + toPaise(i.remaining), 0);
  const get = sum("they_owe");
  const give = sum("i_owe");
  const dues = open.map((i) => i.due_on).filter((d): d is string => !!d).sort();
  return {
    id: p.id,
    name: p.name,
    note: p.note,
    you_get: fromPaise(get),
    you_give: fromPaise(give),
    net: fromPaise(get - give),
    open_items: open.length,
    next_due_on: dues[0] ?? null,
  };
}

export function listPeople(): IouPerson[] {
  return db.iouPeople
    .map((p) => personOut(p.id))
    .sort((a, b) => Math.abs(toPaise(b.net)) - Math.abs(toPaise(a.net)) || a.name.localeCompare(b.name));
}

export function personDetail(id: string): IouPersonDetail | null {
  if (!db.iouPeople.some((p) => p.id === id)) return null;
  const items = sortItems(db.iouItems.filter((i) => i.person_id === id).map(itemOut));
  return { ...personOut(id), items };
}

export function summary(): IouSummary {
  const all = db.iouPeople.map((p) => personOut(p.id));
  const sum = (k: "you_get" | "you_give") => all.reduce((a, p) => a + toPaise(p[k]), 0);
  return { you_get: fromPaise(sum("you_get")), you_give: fromPaise(sum("you_give")) };
}

/** Removes repayments and, like the backend's cascade, the pot entries they wrote. */
function dropRepayments(match: (r: (typeof db.iouRepayments)[number]) => boolean) {
  const gone = new Set(db.iouRepayments.filter(match).map((r) => r.id));
  db.iouRepayments = db.iouRepayments.filter((r) => !gone.has(r.id));
  db.potEntries = db.potEntries.filter((e) => !e.iou_repayment_id || !gone.has(e.iou_repayment_id));
  for (const l of db.planLines) if (l.iou_repayment_id && gone.has(l.iou_repayment_id)) l.iou_repayment_id = null;
}

// ---------- people ----------

export function createPerson(body: { name?: string; note?: string | null }): Result<IouPerson> {
  const name = (body.name ?? "").trim();
  if (name.length < 1 || name.length > 80) return invalid("name", "must be 1–80 characters");
  if (findPerson(name)) return bad(409, "Someone with that name already exists");
  const p = { id: uuid(), name, note: body.note?.trim() || null };
  db.iouPeople.push(p);
  return good(personOut(p.id));
}

export function patchPerson(id: string, body: { name?: string; note?: string | null }): Result<IouPerson> {
  const p = db.iouPeople.find((x) => x.id === id);
  if (!p) return bad(404, "Not found");
  if (body.name !== undefined) {
    const name = body.name.trim();
    if (name.length < 1 || name.length > 80) return invalid("name", "must be 1–80 characters");
    const clash = findPerson(name);
    if (clash && clash.id !== id) return bad(409, "Someone with that name already exists");
    p.name = name;
  }
  if (body.note !== undefined) p.note = body.note?.trim() || null;
  return good(personOut(id));
}

export function deletePerson(id: string): Result<{ deleted_items: number }> {
  if (!db.iouPeople.some((p) => p.id === id)) return bad(404, "Not found");
  const gone = new Set(db.iouItems.filter((i) => i.person_id === id).map((i) => i.id));
  dropRepayments((r) => gone.has(r.item_id));
  db.iouItems = db.iouItems.filter((i) => i.person_id !== id);
  db.iouPeople = db.iouPeople.filter((p) => p.id !== id);
  return good({ deleted_items: gone.size });
}

// ---------- items ----------

function checkItemFields(b: IouItemPatch): Result<never> | null {
  if (b.direction !== undefined && b.direction !== "they_owe" && b.direction !== "i_owe") return invalid("direction", "is not valid");
  if (b.title !== undefined && (b.title.trim().length < 1 || b.title.trim().length > 80)) return invalid("title", "must be 1–80 characters");
  if (b.amount !== undefined && !(Number(b.amount) > 0)) return invalid("amount", "must be greater than 0");
  if (b.savings_pot_id && !db.pots.some((p) => p.id === b.savings_pot_id)) return invalid("savings_pot_id", "unknown pot");
  if (b.savings_pot_id && b.direction !== undefined && b.direction !== "they_owe") return invalid("savings_pot_id", "only a To collect item can go to a pot");
  if (b.destination && b.destination.length > 80) return invalid("destination", "must be at most 80 characters");
  if (b.payment_method_id && !db.paymentMethods.some((p) => p.id === b.payment_method_id)) return invalid("payment_method_id", "unknown payment method");
  return null;
}

export function createItem(body: IouItemIn): Result<IouItem> {
  if (!!body.person_id === !!body.person_name) return invalid("person_id", "send exactly one of person_id or person_name");
  if (body.savings_pot_id && body.direction !== "they_owe") return invalid("savings_pot_id", "only a To collect item can go to a pot");
  if (!body.happened_on) return invalid("happened_on", "Field required");
  if (body.title === undefined) return invalid("title", "Field required");
  if (body.amount === undefined) return invalid("amount", "Field required");
  const err = checkItemFields(body);
  if (err) return err;
  let personId = body.person_id;
  if (personId) {
    if (!db.iouPeople.some((p) => p.id === personId)) return bad(404, "Person not found");
  } else {
    const name = body.person_name!.trim();
    if (name.length < 1 || name.length > 80) return invalid("person_name", "must be 1–80 characters");
    personId = (findPerson(name) ?? (() => {
      const p = { id: uuid(), name, note: null };
      db.iouPeople.push(p);
      return p;
    })()).id;
  }
  const item: StoredIouItem = {
    id: uuid(),
    person_id: personId,
    direction: body.direction,
    title: body.title.trim(),
    amount: fromPaise(toPaise(body.amount)),
    happened_on: body.happened_on,
    due_on: body.due_on || null,
    payment_method_id: body.payment_method_id || null,
    destination: body.destination?.trim() || null,
    savings_pot_id: body.savings_pot_id || null,
  };
  db.iouItems.push(item);
  return good(itemOut(item));
}

export function patchItem(id: string, body: IouItemPatch): Result<IouItem> {
  const it = db.iouItems.find((x) => x.id === id);
  if (!it) return bad(404, "Not found");
  const err = checkItemFields(body);
  if (err) return err;
  // A linked item can't become "To pay", and a "To pay" item can't be linked.
  const nextDir = body.direction ?? it.direction;
  const nextPot = body.savings_pot_id !== undefined ? body.savings_pot_id || null : it.savings_pot_id;
  if (nextPot && nextDir !== "they_owe") return invalid("savings_pot_id", "only a To collect item can go to a pot");
  if (body.amount !== undefined) {
    const repaid = db.iouRepayments.filter((r) => r.item_id === id).reduce((a, r) => a + toPaise(r.amount), 0);
    if (toPaise(body.amount) < repaid) return invalid("amount", "can't be less than what has been paid back");
    it.amount = fromPaise(toPaise(body.amount));
  }
  if (body.direction !== undefined) it.direction = body.direction;
  if (body.title !== undefined) it.title = body.title.trim();
  if (body.happened_on !== undefined) it.happened_on = body.happened_on;
  if (body.due_on !== undefined) it.due_on = body.due_on || null;
  if (body.payment_method_id !== undefined) it.payment_method_id = body.payment_method_id || null;
  if (body.destination !== undefined) it.destination = body.destination?.trim() || null;
  if (body.savings_pot_id !== undefined) it.savings_pot_id = body.savings_pot_id || null;
  return good(itemOut(it));
}

export function deleteItem(id: string): Result<null> {
  if (!db.iouItems.some((i) => i.id === id)) return bad(404, "Not found");
  dropRepayments((r) => r.item_id === id);
  db.iouItems = db.iouItems.filter((i) => i.id !== id);
  return good(null);
}

// ---------- repayments ----------

export function addRepayment(itemId: string, body: IouRepaymentIn): Result<IouItem> {
  const it = db.iouItems.find((x) => x.id === itemId);
  if (!it) return bad(404, "Not found");
  if (!(Number(body.amount) > 0)) return invalid("amount", "must be greater than 0");
  if (!body.paid_on) return invalid("paid_on", "Field required");
  const { remaining, settled } = itemOut(it);
  if (settled) return bad(422, "This one is already settled");
  if (toPaise(body.amount) > toPaise(remaining)) return bad(422, "That's more than what remains");
  recordRepayment(it, body.amount, body.paid_on, body.note?.trim() || null, body.to_pot !== false);
  return good(itemOut(it));
}

/** Writes the repayment and, for an item linked to a pot (unless `toPot` is false), the matching pot entry. Returns the repayment id. */
export function recordRepayment(it: StoredIouItem, amount: string | number, paidOn: string, note: string | null, toPot: boolean): string {
  const id = uuid();
  db.iouRepayments.push({ id, item_id: it.id, amount: fromPaise(toPaise(amount)), paid_on: paidOn, note });
  if (toPot && it.savings_pot_id && db.pots.some((p) => p.id === it.savings_pot_id)) {
    db.potEntries.push({
      id: uuid(), pot_id: it.savings_pot_id, amount: fromPaise(toPaise(amount)), happened_on: paidOn,
      note: null, iou_repayment_id: id, plan_line_id: null, seq: nextSeq(),
    });
  }
  return id;
}

export function deleteRepayment(id: string): Result<IouItem> {
  const r = db.iouRepayments.find((x) => x.id === id);
  if (!r) return bad(404, "Not found");
  dropRepayments((x) => x.id === id);
  return good(itemOut(db.iouItems.find((i) => i.id === r.item_id)!));
}

// ---------- seed: the owner's "Money Lending" note ----------

const daysFromNow = (n: number) => toIso(new Date(today().getTime() + n * 86_400_000));

/** Puts the database back to the seed (tests call this before each case). */
export function resetIous() {
  db.iouPeople = [];
  db.iouItems = [];
  db.iouRepayments = [];
  db.potEntries = db.potEntries.filter((e) => !e.iou_repayment_id);
  const add = (name: string, title: string, amount: string, ago: number, extra: Partial<StoredIouItem> = {}) => {
    const r = createItem({ person_name: name, direction: "they_owe", title, amount, happened_on: daysFromNow(-ago), ...extra });
    if (!r.ok) throw new Error("bad seed");
  };
  add("Papa", "Blackberry suit", "10000", 40);
  add("Papa", "TV", "20000", 25);
  add("Papa", "Loan", "31000", 12, { destination: "Slice Atoms (emergency fund)" });
  add("Adi", "Cab and dinner", "2400", 9, { due_on: daysFromNow(3) });
  add("Aman", "Cash", "800", 4);
}

resetIous();
