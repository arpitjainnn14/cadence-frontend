// Wording and small rules for savings pots and cash plans, in one place so the copy is easy to check.
import type { Plan, PlanKind, Pot, PotEntry, SavingsSummary } from "../api/types";
import { CARD_COLORS, pastelOf } from "./cardStyle";
import { toNum } from "./format";
import { iouAmount } from "./ious";

const money = iouAmount;

/** Home's line: "Saved ₹1,24,900 · ₹31,000 returning" (returning is left out when nothing is lent). */
export function savedLine(s: SavingsSummary): string {
  return toNum(s.returning) > 0 ? `Saved ${money(s.saved)} · ${money(s.returning)} returning` : `Saved ${money(s.saved)}`;
}

/** "₹64,000 here · ₹31,000 lent out" */
export function potSubline(p: Pot): string {
  return toNum(p.lent_out) > 0 ? `${money(p.balance)} here · ${money(p.lent_out)} lent out` : `${money(p.balance)} here`;
}

/** "79% of ₹1,20,000", or null when the pot has no target. */
export function progressText(p: Pot): string | null {
  if (!p.target || p.progress === null) return null;
  return `${Math.round(p.progress * 100)}% of ${money(p.target)}`;
}

/** "+₹5,000" / "−₹2,000" */
export function entryAmount(amount: string): string {
  const n = toNum(amount);
  return `${n < 0 ? "−" : "+"}${money(Math.abs(n))}`;
}

/** What a history row says: the note, else where it came from. */
export function entryTitle(e: Pick<PotEntry, "note" | "source" | "amount">): string {
  if (e.note) return e.note;
  if (e.source === "iou") return "Paid back";
  if (e.source === "plan") return "Cash plan";
  return toNum(e.amount) < 0 ? "Taken out" : "Added";
}

/** Pastel face for a pot (its own colour, else a stable one from its name). */
export function potLook(p: Pick<Pot, "name" | "color">) {
  let h = 0;
  for (const ch of p.name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return pastelOf(p.color ?? CARD_COLORS[Math.abs(h) % CARD_COLORS.length]);
}

// ---------- cash plan ----------

type Amounted = { amount: string };
/** Σ of the lines' amounts as typed; blanks and junk count as 0. */
export const plannedOf = (lines: Amounted[]): number => Math.round(lines.reduce((a, l) => a + toNum(l.amount), 0) * 100) / 100;
export const leftOf = (available: number, lines: Amounted[]): number => Math.round((available - plannedOf(lines)) * 100) / 100;

export type FooterTone = "left" | "full" | "over" | "empty";
/** The sticky footer: "₹3,000 left", "All ₹8,000 planned" or "₹500 over". */
export function planFooter(available: number, planned: number): { text: string; tone: FooterTone } {
  if (!(available > 0)) return { text: "Enter what you have", tone: "empty" };
  const left = Math.round((available - planned) * 100) / 100;
  if (left > 0) return { text: `${money(left)} left`, tone: "left" };
  if (left === 0) return { text: `All ${money(available)} planned`, tone: "full" };
  return { text: `${money(-left)} over`, tone: "over" };
}

/** Home's plan line: planned minus ticked is what's still to pay. Null when there is no open plan to show. */
export function homePlanLine(plan: Plan | null | undefined): string | null {
  if (!plan || plan.closed || toNum(plan.planned) <= 0) return null;
  const toPay = toNum(plan.planned) - toNum(plan.done);
  return toPay > 0 ? `Plan · ${money(toPay)} left to pay` : "Plan · all paid, tap to close";
}

export const PLAN_KIND_LABEL: Record<PlanKind, string> = { card: "card", pot: "pot", iou: "to pay", other: "other" };
