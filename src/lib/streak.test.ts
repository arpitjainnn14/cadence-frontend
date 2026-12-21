import { describe, expect, it } from "vitest";
import { loadStreak, recordOpen, touchStreak } from "./streak";

describe("recordOpen", () => {
  it("starts at 1", () => {
    expect(recordOpen(null, "2026-12-21")).toEqual({ last: "2026-12-21", count: 1, best: 1 });
  });
  it("counts consecutive days, across a month and year end", () => {
    let s = recordOpen(null, "2026-12-30");
    s = recordOpen(s, "2026-12-31");
    s = recordOpen(s, "2027-01-01");
    expect(s).toEqual({ last: "2027-01-01", count: 3, best: 3 });
  });
  it("ignores a second open on the same day", () => {
    const s = recordOpen(null, "2026-12-21");
    expect(recordOpen(s, "2026-12-21")).toBe(s);
  });
  it("starts again after a missed day but keeps the best", () => {
    const s = recordOpen({ last: "2026-12-18", count: 5, best: 5 }, "2026-12-21");
    expect(s).toEqual({ last: "2026-12-21", count: 1, best: 5 });
  });
});

describe("touchStreak", () => {
  it("saves and reloads", () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    touchStreak(new Date(2026, 11, 20), store);
    const s = touchStreak(new Date(2026, 11, 21), store);
    expect(s.count).toBe(2);
    expect(loadStreak(store)).toEqual(s);
  });
  it("survives junk in storage", () => {
    const store = { getItem: () => "{oops", setItem: () => {} };
    expect(loadStreak(store)).toBeNull();
    expect(touchStreak(new Date(2026, 11, 21), store).count).toBe(1);
  });
});
