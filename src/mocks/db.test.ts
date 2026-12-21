import { expect, it } from "vitest";
import { db, displayName, removePaymentMethod } from "./db";
it("builds display names the same way as the backend (its own test cases)", () => {
  expect(displayName("ICICI", "Amazon Pay ICICI")).toBe("Amazon Pay ICICI");
  expect(displayName("slice", "slice")).toBe("slice");
  expect(displayName("HDFC Bank", "MoneyBack+")).toBe("HDFC Bank MoneyBack+");
  expect(displayName("ICICI", "ICICIX Card")).toBe("ICICI ICICIX Card");
  expect(displayName("Scapia", "The scapia Federal")).toBe("The scapia Federal");
  expect(displayName(null, "GPay")).toBe("GPay");
});

it("removePaymentMethod unlinks and reports names", () => {
  const id = db.paymentMethods.find((p) => db.subscriptions.filter((s) => s.payment_method_id === p.id).length >= 2)!.id;
  const names = db.subscriptions.filter((s) => s.payment_method_id === id).map((s) => s.merchant_name).sort();
  expect(names.length).toBeGreaterThanOrEqual(2);
  expect(removePaymentMethod(db, id)).toEqual(names);
  expect(db.subscriptions.filter((s) => s.merchant_name && names.includes(s.merchant_name)).every((s) => s.payment_method_id === null)).toBe(true);
  expect(db.paymentMethods.some((p) => p.id === id)).toBe(false);
  expect(removePaymentMethod(db, id)).toBeNull();
});

it("seeds an Apple gift card paying for iCloud+", () => {
  const gift = db.paymentMethods.find((p) => p.type === "gift_card")!;
  expect(gift.display_name).toBe("Apple Gift Card");
  expect(db.subscriptions.find((s) => s.merchant_name === "Apple iCloud+")!.payment_method_id).toBe(gift.id);
});
