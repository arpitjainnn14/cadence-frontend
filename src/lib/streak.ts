// Day streak: how many days in a row you've opened Cadence.
// Stored in this browser's localStorage for now (not synced: a new phone or a
// cleared browser starts again at 1). Moving it to the backend later only
// needs load/save to change.
import { toIso } from "./format";

export interface Streak {
  /** Last day the app was opened, "YYYY-MM-DD" (local time). */
  last: string;
  /** Days in a row, counting `last`. */
  count: number;
  /** Longest run so far. */
  best: number;
}

const KEY = "cadence-streak";

function dayBefore(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toIso(new Date(y, m - 1, d - 1));
}

/** The streak after opening the app on `today`. Opening twice on one day changes nothing. */
export function recordOpen(prev: Streak | null, today: string): Streak {
  if (prev && prev.last === today) return prev;
  const count = prev && prev.last === dayBefore(today) ? prev.count + 1 : 1;
  return { last: today, count, best: Math.max(count, prev?.best ?? 0) };
}

type Store = Pick<Storage, "getItem" | "setItem">;
const local = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);

export function loadStreak(store = local()): Streak | null {
  try {
    const v = JSON.parse(store?.getItem(KEY) ?? "null");
    return v && typeof v.last === "string" && Number.isFinite(v.count) ? (v as Streak) : null;
  } catch {
    return null;
  }
}

/** Records today's open (once a day) and returns the streak. Safe to call any number of times. */
export function touchStreak(now: Date = new Date(), store = local()): Streak {
  const next = recordOpen(loadStreak(store), toIso(now));
  try {
    store?.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: the streak just doesn't persist */
  }
  return next;
}
