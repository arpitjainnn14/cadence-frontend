import { describe, expect, it } from "vitest";
import type { IouPerson } from "../api/types";
import { balanceLine, directionLabel, dueState, iouAmount, repaymentLine, summaryLine } from "./ious";

const person = (over: Partial<IouPerson>): IouPerson => ({
  id: "p",
  name: "Papa",
  note: null,
  you_get: "0.00",
  you_give: "0.00",
  net: "0.00",
  open_items: 0,
  next_due_on: null,
  ...over,
});

describe("iouAmount", () => {
  it("uses Indian grouping, and shows paise only when there are some", () => {
    expect(iouAmount("61000.00")).toBe("₹61,000");
    expect(iouAmount("124500")).toBe("₹1,24,500");
    expect(iouAmount("800.50")).toBe("₹800.50");
    expect(iouAmount(0)).toBe("₹0");
  });
});

describe("balanceLine", () => {
  it("says who owes whom, with the owner's exact wording", () => {
    expect(balanceLine(person({ you_get: "61000.00", net: "61000.00", open_items: 3 }))).toBe("Papa owes you ₹61,000");
    expect(balanceLine(person({ name: "Aman", you_give: "800.00", net: "-800.00", open_items: 1 }))).toBe("You owe Aman ₹800");
  });
  it("says All settled when nothing is open", () => {
    expect(balanceLine(person({}))).toBe("All settled");
  });
  it("when both ways cancel out but items are open, doesn't claim settled", () => {
    expect(balanceLine(person({ you_get: "500.00", you_give: "500.00", net: "0.00", open_items: 2 }))).toBe("Even, ₹500 each way");
  });
});

describe("repaymentLine", () => {
  it("they_owe: they paid you back; i_owe: you paid them", () => {
    expect(repaymentLine("Papa", "they_owe", "5000")).toBe("Papa paid back ₹5,000");
    expect(repaymentLine("Aman", "i_owe", "800.00")).toBe("You paid Aman ₹800");
  });
});

describe("summaryLine", () => {
  it("shows both totals", () => {
    expect(summaryLine({ you_get: "64200.00", you_give: "3000.00" })).toBe("Paisa Vasool · To collect ₹64,200 · To pay ₹3,000");
  });
  it("leaves out a side that is zero", () => {
    expect(summaryLine({ you_get: "64200.00", you_give: "0.00" })).toBe("Paisa Vasool · To collect ₹64,200");
    expect(summaryLine({ you_get: "0.00", you_give: "800.00" })).toBe("Paisa Vasool · To pay ₹800");
  });
  it("is null when there is nothing either way", () => {
    expect(summaryLine({ you_get: "0.00", you_give: "0.00" })).toBeNull();
  });
});

describe("directionLabel", () => {
  it("maps the API values to the owner's words", () => {
    expect(directionLabel("they_owe")).toBe("To collect");
    expect(directionLabel("i_owe")).toBe("To pay");
  });
});

describe("dueState", () => {
  const now = new Date(2026, 11, 21);
  it("flags overdue, today and later", () => {
    expect(dueState("2026-12-20", now)).toBe("overdue");
    expect(dueState("2026-12-21", now)).toBe("today");
    expect(dueState("2026-12-22", now)).toBe("later");
  });
});
