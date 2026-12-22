import { describe, expect, it } from "vitest";
import { BADGES, mergeEarned, qualifying } from "./badges";

const base = { bestStreak: 1, subscriptions: 0, budget: null, toCollect: "0", people: 0 };

describe("qualifying", () => {
  it("earns nothing on day one with no data", () => {
    expect(qualifying(base)).toEqual([]);
  });
  it("streak badges follow the best streak", () => {
    expect(qualifying({ ...base, bestStreak: 3 })).toEqual(["streak3"]);
    expect(qualifying({ ...base, bestStreak: 8 })).toEqual(["streak3", "streak7"]);
  });
  it("needs 5 subscriptions, a budget you're under, and everyone paid back", () => {
    expect(qualifying({ ...base, subscriptions: 5 })).toEqual(["subs5"]);
    expect(qualifying({ ...base, budget: { over: false } })).toEqual(["budget"]);
    expect(qualifying({ ...base, budget: { over: true } })).toEqual([]);
    expect(qualifying({ ...base, people: 2, toCollect: "0.00" })).toEqual(["dues"]);
    expect(qualifying({ ...base, people: 2, toCollect: "500.00" })).toEqual([]);
    // Nobody to collect from isn't an achievement.
    expect(qualifying({ ...base, people: 0, toCollect: "0" })).toEqual([]);
  });
  it("every badge has copy", () => {
    for (const b of BADGES) expect(b.title && b.how).toBeTruthy();
  });
});

describe("mergeEarned", () => {
  it("dates new badges and keeps old ones, even if no longer qualifying", () => {
    const e = mergeEarned({ budget: "2026-11-30" }, ["subs5"], "2026-12-21");
    expect(e).toEqual({ budget: "2026-11-30", subs5: "2026-12-21" });
    expect(mergeEarned(e, ["subs5"], "2026-12-22").subs5).toBe("2026-12-21");
  });
});
