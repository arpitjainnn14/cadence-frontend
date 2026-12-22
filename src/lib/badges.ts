// Badges you can earn, shown in Settings. Earned badges are kept for good
// (in localStorage, like the streak), even if the reason later goes away,
// e.g. "Under budget this month" stays once you've been under budget.
import { toNum } from "./format";

export type BadgeId = "streak3" | "streak7" | "subs5" | "budget" | "dues";

export interface Badge {
  id: BadgeId;
  title: string;
  /** How to earn it. */
  how: string;
}

export const BADGES: Badge[] = [
  { id: "streak3", title: "Three in a row", how: "Open Cadence 3 days in a row" },
  { id: "streak7", title: "First week streak", how: "Open Cadence 7 days in a row" },
  { id: "subs5", title: "Added 5 subscriptions", how: "Track 5 subscriptions" },
  { id: "budget", title: "Under budget this month", how: "Set a monthly budget and stay under it" },
  { id: "dues", title: "All dues collected", how: "Everyone in Paisa Vasool has paid you back" },
];

export interface BadgeInput {
  bestStreak: number;
  subscriptions: number | null;
  /** Null when no budget is set. */
  budget: { over: boolean } | null | undefined;
  /** Money still to collect, and how many people you've lent to. */
  toCollect: string | number | null | undefined;
  people: number | null | undefined;
}

/** The badges whose condition holds right now. */
export function qualifying(i: BadgeInput): BadgeId[] {
  const ids: BadgeId[] = [];
  if (i.bestStreak >= 3) ids.push("streak3");
  if (i.bestStreak >= 7) ids.push("streak7");
  if ((i.subscriptions ?? 0) >= 5) ids.push("subs5");
  if (i.budget && !i.budget.over) ids.push("budget");
  if ((i.people ?? 0) > 0 && i.toCollect != null && toNum(i.toCollect) <= 0) ids.push("dues");
  return ids;
}

/** Earned badges: id -> the day it was first earned ("YYYY-MM-DD"). */
export type Earned = Partial<Record<BadgeId, string>>;

/** Adds newly qualifying badges with today's date; earned ones never go away. */
export function mergeEarned(earned: Earned, now: BadgeId[], today: string): Earned {
  const next = { ...earned };
  for (const id of now) if (!next[id]) next[id] = today;
  return next;
}

const EARNED_KEY = "cadence-badges";
const SEEN_KEY = "cadence-badges-seen";
type Store = Pick<Storage, "getItem" | "setItem">;
const local = (): Store | null => (typeof localStorage === "undefined" ? null : localStorage);

function read<T>(key: string, fallback: T, store: Store | null): T {
  try {
    return (JSON.parse(store?.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown, store: Store | null) {
  try {
    store?.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export const loadEarned = (store = local()): Earned => read<Earned>(EARNED_KEY, {}, store);
export const saveEarned = (e: Earned, store = local()) => write(EARNED_KEY, e, store);
/** Badges whose unlock animation has already played. */
export const loadSeen = (store = local()): BadgeId[] => read<BadgeId[]>(SEEN_KEY, [], store);
export const saveSeen = (ids: BadgeId[], store = local()) => write(SEEN_KEY, ids, store);
