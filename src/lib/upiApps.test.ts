import { describe, expect, it } from "vitest";
import type { PaymentMethod } from "../api/types";
import { UPI_APPS, hasUpiApp, upiLogoUrl, upiPresets } from "./upiApps";

const pm = (type: PaymentMethod["type"], name: string): PaymentMethod => ({
  id: name,
  type,
  bank: null,
  name,
  network: null,
  display_name: name,
  has_image: false,
  is_active: true,
  balance: null,
  color: null,
});

describe("UPI_APPS", () => {
  it("lists the apps in order", () => {
    expect(UPI_APPS.map((a) => a.name)).toEqual([
      "GPay", "PhonePe", "Paytm", "CRED", "super.money", "Navi", "slice", "Amazon Pay", "BHIM", "Jupiter", "Fi",
    ]);
  });
  it("builds the favicon logo url", () => {
    expect(upiLogoUrl(UPI_APPS[0])).toBe("https://www.google.com/s2/favicons?domain=pay.google.com&sz=128");
  });
});

describe("upiPresets", () => {
  it("marks added apps", () => {
    const p = upiPresets([pm("upi", "phonepe")]);
    expect(p.find((a) => a.name === "PhonePe")?.added).toBe(true);
    expect(p.find((a) => a.name === "GPay")?.added).toBe(false);
  });
  it("ignores non-UPI methods with the same name", () => {
    const p = upiPresets([pm("credit_card", "Paytm")]);
    expect(p.find((a) => a.name === "Paytm")?.added).toBe(false);
  });
});

describe("hasUpiApp", () => {
  const upi = { type: "upi", name: "Mobikwik" } as PaymentMethod;
  it("matches an added UPI app ignoring case and spaces", () => {
    expect(hasUpiApp("  mobikwik ", [upi])).toBe(true);
    expect(hasUpiApp("Fi", [upi])).toBe(false);
    expect(hasUpiApp("Mobikwik", [{ ...upi, type: "credit_card" } as PaymentMethod])).toBe(false);
  });
});
