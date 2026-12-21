// The "welcome back" moment after signing in (and on the first open of each
// day): a greeting with your first name and two or three live facts from data
// the app already loads. Pure helpers here; the screen is layout/Welcome.tsx.
import type { IouSummary, Summary } from "../api/types";
import { groupINR, relDays, toIso, toNum } from "./format";
import { iouAmount } from "./ious";

/** "arpit.jain@x.com" -> "Arpit"; null when the email has no usable name ("123@x"). */
export function firstName(email: string | null | undefined): string | null {
  const local = (email ?? "").split("@")[0] ?? "";
  const word = local.split(/[^A-Za-z]+/).find((w) => w.length >= 2);
  return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : null;
}

/** By the hour of the day (0–23). */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 22) return "Good evening";
  return "Still up";
}

/** "Good evening, Arpit" / "Still up, Arpit?" / "Good evening" (no name). */
export function greetingLine(hour: number, name: string | null): string {
  const g = greeting(hour);
  const q = g === "Still up" ? "?" : "";
  return name ? `${g}, ${name}${q}` : `${g}${q}`;
}

export type FactKind = "renewal" | "collect" | "pay" | "budget" | "over";
export interface Fact {
  kind: FactKind;
  text: string;
}

/**
 * Up to three facts, most useful first: the next renewal, Paisa Vasool (money
 * to collect, else to pay), and the month's budget. Missing data is skipped.
 */
export function welcomeFacts(summary: Summary | undefined, ious: IouSummary | undefined): Fact[] {
  const facts: Fact[] = [];
  const next = summary?.upcoming.slice().sort((a, b) => a.days_until - b.days_until)[0];
  if (next && next.days_until >= 0) facts.push({ kind: "renewal", text: `${next.merchant_name} renews ${relDays(next.days_until)}` });
  if (ious) {
    if (toNum(ious.you_get) > 0) facts.push({ kind: "collect", text: `${iouAmount(ious.you_get)} to collect` });
    else if (toNum(ious.you_give) > 0) facts.push({ kind: "pay", text: `${iouAmount(ious.you_give)} to pay back` });
  }
  const b = summary?.budget;
  if (b) {
    const left = toNum(b.remaining);
    facts.push(
      b.over || left < 0
        ? { kind: "over", text: `₹${groupINR(Math.abs(left))} over this month's budget` }
        : { kind: "budget", text: `₹${groupINR(left)} left in this month's budget` },
    );
  }
  return facts.slice(0, 3);
}

// ---------- when to show it ----------

const DAY_KEY = "cadence-welcome-day";
const AFTER_LOGIN_KEY = "cadence-welcome-next";

/** Called by the sign-in screen: show the welcome once Home is up. */
export function welcomeAfterLogin(): void {
  try {
    sessionStorage.setItem(AFTER_LOGIN_KEY, "1");
  } catch {
    /* private mode: no welcome, no harm */
  }
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const local = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);
const session = (): Store | null => (typeof sessionStorage === "undefined" ? null : sessionStorage);

/** Should the welcome show now? Yes right after signing in, or on the first open of the day. Reads only. */
export function shouldWelcome(now: Date = new Date(), store = local(), sess = session()): boolean {
  try {
    return sess?.getItem(AFTER_LOGIN_KEY) === "1" || store?.getItem(DAY_KEY) !== toIso(now);
  } catch {
    return false;
  }
}

/** Marks the welcome as shown (today, and the sign-in flag used up). Safe to call twice. */
export function markWelcomed(now: Date = new Date(), store = local(), sess = session()): void {
  try {
    store?.setItem(DAY_KEY, toIso(now));
    sess?.removeItem(AFTER_LOGIN_KEY);
  } catch {
    /* ignore */
  }
}
