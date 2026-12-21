// The UPI apps offered in the Add sheet: brand colour + a one-line tagline for the tiles.
import type { PaymentMethod } from "../api/types";

export interface UpiApp {
  name: string;
  domain: string;
  /** The brand's primary colour (stored as the method's colour). */
  color: string;
  /** Readable text colour on `color`. */
  ink: string;
  tagline: string;
}

export const UPI_APPS: UpiApp[] = [
  { name: "GPay", domain: "pay.google.com", color: "#1A73E8", ink: "#ffffff", tagline: "the OG" },
  { name: "PhonePe", domain: "phonepe.com", color: "#5F259F", ink: "#ffffff", tagline: "everyone's on it" },
  { name: "Paytm", domain: "paytm.com", color: "#00BAF2", ink: "#00243d", tagline: "since forever" },
  { name: "CRED", domain: "cred.club", color: "#1C1C1E", ink: "#ffffff", tagline: "for the 750+ club" },
  { name: "super.money", domain: "super.money", color: "#7A3FE0", ink: "#ffffff", tagline: "cashback goblin" },
  { name: "Navi", domain: "navi.com", color: "#1F4FD8", ink: "#ffffff", tagline: "lowkey solid" },
  { name: "slice", domain: "sliceit.com", color: "#6B3FE0", ink: "#ffffff", tagline: "purple everything" },
  { name: "Amazon Pay", domain: "amazon.in", color: "#FF9900", ink: "#1a1100", tagline: "while you shop" },
  { name: "BHIM", domain: "bhimupi.org.in", color: "#F26A21", ink: "#ffffff", tagline: "classic, no frills" },
  { name: "Jupiter", domain: "jupiter.money", color: "#F5B400", ink: "#241a00", tagline: "neo-bank vibes" },
  { name: "Fi", domain: "fi.money", color: "#00B386", ink: "#ffffff", tagline: "money, but chill" },
];

/** Same favicon source the backend's merchant resolver uses. */
export function upiLogoUrl(app: UpiApp): string {
  return `https://www.google.com/s2/favicons?domain=${app.domain}&sz=128`;
}

/** The apps, each flagged `added` when you already have a UPI method of that name. */
const UPI_ALIASES: Record<string, string> = { "google pay": "gpay" };

/**
 * One key per app, however the name was saved: case and spaces ignored, a
 * trailing "UPI" dropped ("CRED UPI" is CRED), and "Google Pay" read as GPay.
 */
function upiKey(name: string): string {
  const n = name.trim().toLowerCase().replace(/\s+upi$/, "").trim();
  return UPI_ALIASES[n] ?? n;
}

export function upiPresets(existing: PaymentMethod[]): (UpiApp & { added: boolean })[] {
  const have = new Set(existing.filter((p) => p.type === "upi").map((p) => upiKey(p.name)));
  return UPI_APPS.map((a) => ({ ...a, added: have.has(upiKey(a.name)) }));
}

/** True when a UPI method with this name (ignoring case and spaces) is already added. */
export function hasUpiApp(name: string, existing: PaymentMethod[]): boolean {
  const n = upiKey(name);
  return existing.some((p) => p.type === "upi" && upiKey(p.name) === n);
}
