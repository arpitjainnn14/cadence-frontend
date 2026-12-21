import { describe, expect, it } from "vitest";
import type { PaymentMethod } from "../api/types";
import { cardLook, cardName, groupMethods, paymentLabels, removedToast } from "./cardStyle";

const pm = (id: string, display_name: string, network: PaymentMethod["network"]): PaymentMethod => ({
  id,
  type: "credit_card",
  bank: null,
  name: display_name,
  network,
  display_name,
  has_image: false,
  is_active: true,
  balance: null,
  color: null,
});

describe("paymentLabels", () => {
  it("adds the network only when two methods share a display name", () => {
    const labels = paymentLabels([
      pm("a", "Scapia", "mastercard"),
      pm("b", "Scapia", "rupay"),
      pm("c", "HDFC Moneyback+", "visa"),
    ]);
    expect(labels.get("a")).toBe("Scapia · Mastercard");
    expect(labels.get("b")).toBe("Scapia · RuPay");
    expect(labels.get("c")).toBe("HDFC Moneyback+");
  });
});

describe("drawn card text", () => {
  it("doesn't repeat the bank on the second line", () => {
    expect(cardName("HDFC", "HDFC Regalia")).toBe("Regalia");
    expect(cardName("hdfc", "HDFC Regalia")).toBe("Regalia");
    expect(cardName("slice", "slice")).toBe("");
    expect(cardName("IDFC FIRST", "Millennia")).toBe("Millennia");
    expect(cardName("Axis", "Axisphere")).toBe("Axisphere"); // only a whole-word prefix
    expect(cardName(null, "Some card")).toBe("");
    expect(cardName("ICICI", "Amazon Pay ICICI")).toBe("Amazon Pay");
  });

  it("is always drawn: no card art, whatever has_image says", () => {
    const look = cardLook({ ...pm("x", "ICICI Coral", "rupay"), bank: "ICICI", name: "Coral", has_image: true });
    expect(look).not.toHaveProperty("image");
    expect(look.bank).toBe("ICICI Bank");
    expect(look.name).toBe("Coral");
    expect(look.bg).toBe("#f4b9a8"); // the wallet's pastel for Coral
    expect(look.italic).toBe(true);
  });

  it("gives a picked colour, or an unknown card, a pastel mixed from that colour", () => {
    const picked = cardLook({ ...pm("y", "Axis Magnus", "visa"), bank: "Axis", name: "Magnus", color: "#1E3A8A" });
    expect(picked.bg).toBe("color-mix(in oklab, #1E3A8A 38%, #ffffff)");
    expect(picked.ink).toContain("#1E3A8A");
    const unknown = cardLook({ ...pm("z", "Some Bank Card", "visa"), bank: "Some Bank", name: "Card" });
    expect(unknown.bg).toMatch(/^color-mix\(in oklab, #[0-9A-F]{6} 38%, #ffffff\)$/);
  });

  it("puts the issuing bank on top of a co-branded card (Axis Bank, then Scapia)", () => {
    const look = cardLook({ ...pm("s", "Axis Scapia", "rupay"), bank: "Axis", name: "Scapia" });
    expect(look.bank).toBe("Axis Bank");
    expect(look.name).toBe("Scapia");
    expect(look.lowercase).toBeFalsy();
  });

  it("shows ICICI Bank / Amazon Pay, and slice with no made-up card name", () => {
    const amazon = cardLook({ ...pm("a", "Amazon Pay ICICI", "visa"), bank: "ICICI", name: "Amazon Pay ICICI" });
    expect([amazon.bank, amazon.name]).toEqual(["ICICI Bank", "Amazon Pay"]);
    const slice = cardLook({ ...pm("s", "slice", "rupay"), bank: "slice", name: "slice" });
    expect([slice.bank, slice.name]).toEqual(["slice", ""]);
  });
});

describe("cardLook gift card", () => {
  const gift = (name: string, color: string | null = null): PaymentMethod => ({
    ...pm("g", name, null),
    type: "gift_card",
    name,
    color,
  });

  it("draws Apple Gift Card as a light gift face with no network", () => {
    expect(cardLook(gift("Apple Gift Card"))).toMatchObject({
      kind: "gift",
      bank: "Apple",
      name: "Gift Card",
      network: null,
      bg: "#f1f1f4",
      ink: "#111111",
      logo: "apple",
    });
  });

  it("gives other gift cards no logo", () => {
    expect(cardLook(gift("Amazon Gift Card")).logo).toBeUndefined();
  });

  it("mixes other gift cards from their colour", () => {
    const look = cardLook(gift("Amazon Gift Card", "#D98A1C"));
    expect(look).toMatchObject({ kind: "gift", bank: "Amazon", network: null });
    expect(look.bg).toContain("#D98A1C");
  });
});

describe("groupMethods", () => {
  const m = (id: string, type: PaymentMethod["type"]): PaymentMethod => ({ ...pm(id, id, null), type });
  it("splits cards (credit + other), UPI apps and gift cards, keeping order", () => {
    const g = groupMethods([m("a", "credit_card"), m("u1", "upi"), m("g1", "gift_card"), m("o", "other"), m("u2", "upi")]);
    expect(g.cards.map((p) => p.id)).toEqual(["a", "o"]);
    expect(g.upis.map((p) => p.id)).toEqual(["u1", "u2"]);
    expect(g.gifts.map((p) => p.id)).toEqual(["g1"]);
  });
});

describe("removedToast", () => {
  it("names the subscriptions left without a card", () => {
    expect(removedToast("HSBC Live+", [])).toBe("HSBC Live+ removed");
    expect(removedToast("HSBC Live+", ["Netflix"])).toBe("HSBC Live+ removed · Netflix now has no card");
    expect(removedToast("HSBC Live+", ["Netflix", "Spotify"])).toBe("HSBC Live+ removed · Netflix and Spotify now have no card");
    expect(removedToast("HSBC Live+", ["Netflix", "Spotify", "iCloud"])).toBe(
      "HSBC Live+ removed · Netflix, Spotify and 1 more now have no card",
    );
    expect(removedToast("X", ["a", "b", "c", "d"])).toBe("X removed · a, b and 2 more now have no card");
  });
});
