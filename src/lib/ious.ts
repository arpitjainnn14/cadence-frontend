// Wording and small rules for IOUs, in one place so the copy is easy to check.
// Directions: they_owe = "To collect" (green), i_owe = "To pay" (amber); the tab is "Paisa Vasool".
import type { IouDirection, IouPerson, IouSummary } from "../api/types";
import { daysUntil, toNum } from "./format";

const whole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const withPaise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "61000.00" -> "₹61,000"; paise appear only when there are some ("₹800.50"). */
export function iouAmount(v: string | number): string {
  const paise = Math.round(toNum(v) * 100);
  return (paise % 100 === 0 ? whole : withPaise).format(paise / 100);
}

export const directionLabel = (d: IouDirection): string => (d === "they_owe" ? "To collect" : "To pay");

/** "Papa owes you ₹61,000" / "You owe Aman ₹800" / "All settled". */
export function balanceLine(p: IouPerson): string {
  const net = toNum(p.net);
  if (net > 0) return `${p.name} owes you ${iouAmount(net)}`;
  if (net < 0) return `You owe ${p.name} ${iouAmount(-net)}`;
  // Both ways cancel out but items are still open: not "settled" yet.
  if (p.open_items > 0) return `Even, ${iouAmount(p.you_get)} each way`;
  return "All settled";
}

/** Toast after recording a repayment: "Papa paid back ₹5,000" / "You paid Aman ₹800". */
export const repaymentLine = (personName: string, direction: IouDirection, amount: string | number): string =>
  direction === "they_owe" ? `${personName} paid back ${iouAmount(amount)}` : `You paid ${personName} ${iouAmount(amount)}`;

/** Home's one-liner; a side that is zero is left out, and null means "show nothing". */
export function summaryLine(s: IouSummary): string | null {
  const parts = [
    toNum(s.you_get) > 0 ? `To collect ${iouAmount(s.you_get)}` : null,
    toNum(s.you_give) > 0 ? `To pay ${iouAmount(s.you_give)}` : null,
  ].filter((x): x is string => !!x);
  return parts.length ? ["Paisa Vasool", ...parts].join(" · ") : null;
}

export type DueState = "overdue" | "today" | "later";
export function dueState(dueOn: string, now?: Date): DueState {
  const d = daysUntil(dueOn, now);
  return d < 0 ? "overdue" : d === 0 ? "today" : "later";
}
