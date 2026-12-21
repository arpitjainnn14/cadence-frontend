import { describe, expect, it } from "vitest";
import type { Summary } from "../api/types";
import { firstName, greeting, greetingLine, markWelcomed, shouldWelcome, welcomeFacts } from "./welcome";

const up = (merchant_name: string, days_until: number) => ({
  subscription_id: merchant_name,
  merchant_name,
  logo_url: null,
  amount: "100.00",
  currency: "INR" as const,
  amount_inr: "100.00",
  renewal_date: "2026-12-24",
  days_until,
  payment_method: null,
});
const summary = (over: Partial<Summary> = {}): Summary => ({
  monthly: "0",
  half_yearly: "0",
  yearly: "0",
  usd: null,
  budget: null,
  upcoming: [],
  ...over,
});

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
}

describe("firstName", () => {
  it("takes the first word of the email's local part, capitalised", () => {
    expect(firstName("arpit.jain@cadence.app")).toBe("Arpit");
    expect(firstName("ARPIT_j@x.co")).toBe("Arpit");
    expect(firstName("99arpit@x.co")).toBe("Arpit");
  });
  it("gives null when there's no name to use", () => {
    expect(firstName("12345@x.co")).toBeNull();
    expect(firstName("a@x.co")).toBeNull();
    expect(firstName(undefined)).toBeNull();
  });
});

describe("greeting", () => {
  it("follows the time of day", () => {
    expect(greeting(6)).toBe("Good morning");
    expect(greeting(13)).toBe("Good afternoon");
    expect(greeting(19)).toBe("Good evening");
    expect(greeting(23)).toBe("Still up");
    expect(greeting(2)).toBe("Still up");
  });
  it("adds the name, and asks late at night", () => {
    expect(greetingLine(19, "Arpit")).toBe("Good evening, Arpit");
    expect(greetingLine(1, "Arpit")).toBe("Still up, Arpit?");
    expect(greetingLine(9, null)).toBe("Good morning");
  });
});

describe("welcomeFacts", () => {
  it("lists the soonest renewal, money to collect and the budget", () => {
    const s = summary({
      upcoming: [up("Netflix", 9), up("Claude Pro", 3)],
      budget: { monthly: "3000", used: "2815", remaining: "185", percent_used: 94, over: false },
    });
    expect(welcomeFacts(s, { you_get: "21000.00", you_give: "800.00" }).map((f) => f.text)).toEqual([
      "Claude Pro renews in 3 days",
      "₹21,000 to collect",
      "₹185 left in this month's budget",
    ]);
  });
  it("says to pay back when nothing is to collect, and over budget when over", () => {
    const s = summary({ upcoming: [up("Spotify", 0)], budget: { monthly: "1000", used: "1500", remaining: "-500", percent_used: 150, over: true } });
    expect(welcomeFacts(s, { you_get: "0.00", you_give: "800.00" }).map((f) => f.text)).toEqual([
      "Spotify renews today",
      "₹800 to pay back",
      "₹500 over this month's budget",
    ]);
  });
  it("skips what it doesn't know", () => {
    expect(welcomeFacts(undefined, undefined)).toEqual([]);
    expect(welcomeFacts(summary(), { you_get: "0", you_give: "0" })).toEqual([]);
  });
});

describe("shouldWelcome / markWelcomed", () => {
  const day = new Date(2026, 11, 21, 19);
  it("shows on the first open of the day, once", () => {
    const store = mem();
    const session = mem();
    expect(shouldWelcome(day, store, session)).toBe(true);
    markWelcomed(day, store, session);
    expect(shouldWelcome(day, store, session)).toBe(false);
    expect(shouldWelcome(new Date(2026, 11, 22, 8), store, session)).toBe(true);
  });
  it("always shows right after signing in", () => {
    const store = mem({ "cadence-welcome-day": "2026-12-21" });
    const session = mem({ "cadence-welcome-next": "1" });
    expect(shouldWelcome(day, store, session)).toBe(true);
    markWelcomed(day, store, session);
    expect(session.m.size).toBe(0);
    expect(shouldWelcome(day, store, session)).toBe(false);
  });
});
