import { describe, expect, it } from "vitest";
import type { Plan, Pot } from "../api/types";
import { entryAmount, entryTitle, homePlanLine, leftOf, planFooter, plannedOf, potSubline, progressText, savedLine } from "./savings";

const pot = (over: Partial<Pot> = {}): Pot => ({
  id: "p", name: "Emergency fund", place: "Slice Atoms", color: "#138a72", target: null, note: null,
  balance: "64000.00", lent_out: "31000.00", total: "95000.00", progress: null, lent_items: [], ...over,
});

describe("savedLine (Home)", () => {
  it("shows saved and returning", () => {
    expect(savedLine({ saved: "124900.00", returning: "31000.00" })).toBe("Saved ₹1,24,900 · ₹31,000 returning");
  });
  it("leaves returning out when nothing is lent out", () => {
    expect(savedLine({ saved: "29900.00", returning: "0.00" })).toBe("Saved ₹29,900");
  });
});

describe("potSubline", () => {
  it("here and lent out", () => {
    expect(potSubline(pot())).toBe("₹64,000 here · ₹31,000 lent out");
  });
  it("just the place when nothing is lent out", () => {
    expect(potSubline(pot({ lent_out: "0.00", total: "64000.00" }))).toBe("₹64,000 here");
  });
});

describe("progressText", () => {
  it("rounds the percent and names the target", () => {
    expect(progressText(pot({ target: "120000.00", progress: 0.7917 }))).toBe("79% of ₹1,20,000");
  });
  it("is null without a target", () => {
    expect(progressText(pot())).toBeNull();
  });
  it("can pass 100", () => {
    expect(progressText(pot({ target: "50000.00", progress: 1.9 }))).toBe("190% of ₹50,000");
  });
});

describe("entry wording", () => {
  it("signs the amount", () => {
    expect(entryAmount("5000.00")).toBe("+₹5,000");
    expect(entryAmount("-2000.00")).toBe("−₹2,000");
    expect(entryAmount("800.50")).toBe("+₹800.50");
  });
  it("uses the note, else the source", () => {
    expect(entryTitle({ note: "Salary top-up", source: "manual", amount: "1.00" })).toBe("Salary top-up");
    expect(entryTitle({ note: null, source: "iou", amount: "1.00" })).toBe("Paid back");
    expect(entryTitle({ note: null, source: "plan", amount: "1.00" })).toBe("Cash plan");
    expect(entryTitle({ note: null, source: "manual", amount: "5.00" })).toBe("Added");
    expect(entryTitle({ note: null, source: "manual", amount: "-5.00" })).toBe("Taken out");
  });
});

const line = (amount: string, done = false) => ({ id: Math.random().toString(), kind: "other" as const, ref_id: null, label: "x", amount, done });
describe("plan sums", () => {
  it("sums ignoring blanks and bad numbers", () => {
    expect(plannedOf([{ amount: "2000" }, { amount: "" }, { amount: "300.50" }])).toBe(2300.5);
  });
  it("left may go negative", () => {
    expect(leftOf(8000, [{ amount: "9000" }])).toBe(-1000);
  });
});

describe("planFooter", () => {
  it("left", () => expect(planFooter(8000, 5000)).toEqual({ text: "₹3,000 left", tone: "left" }));
  it("all planned", () => expect(planFooter(8000, 8000)).toEqual({ text: "All ₹8,000 planned", tone: "full" }));
  it("over, in red", () => expect(planFooter(8000, 8500)).toEqual({ text: "₹500 over", tone: "over" }));
  it("no money yet", () => expect(planFooter(0, 0)).toEqual({ text: "Enter what you have", tone: "empty" }));
  it("handles paise", () => expect(planFooter(100, 99.5).text).toBe("₹0.50 left"));
});

describe("homePlanLine", () => {
  const plan = (over: Partial<Plan>): Plan => ({
    id: "1", title: "Plan · 21 Dec", available: "8000.00", made_on: "2026-12-21", closed: false,
    planned: "8000.00", left: "0.00", done: "3000.00", lines: [line("8000")], ...over,
  });
  it("shows what's left to pay (planned minus ticked)", () => {
    expect(homePlanLine(plan({}))).toBe("Plan · ₹5,000 left to pay");
  });
  it("says so when everything is ticked", () => {
    expect(homePlanLine(plan({ done: "8000.00" }))).toBe("Plan · all paid, tap to close");
  });
  it("nothing for a closed or empty plan", () => {
    expect(homePlanLine(plan({ closed: true }))).toBeNull();
    expect(homePlanLine(plan({ planned: "0.00", done: "0.00", lines: [] }))).toBeNull();
    expect(homePlanLine(null)).toBeNull();
  });
});
