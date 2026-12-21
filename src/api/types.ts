// TypeScript mirror of the backend API contract (FRONTEND_CONTEXT.md §5).
// Money is always a decimal string like "649.00"; dates are "YYYY-MM-DD".
// There is no ₹/$ conversion: ₹ totals cover ₹ subscriptions only, and $ ones
// are totalled separately in $.

export type Currency = "INR" | "USD";
export type BillingCycle = "monthly" | "quarterly" | "half_yearly" | "yearly";
export type Status = "active" | "paused" | "cancelled";
export type PaymentType = "credit_card" | "upi" | "other" | "gift_card";
export type Network = "visa" | "mastercard" | "rupay" | null;

/** The backend's fixed list, in its order (change set 7 added nine). */
export const CATEGORIES = [
  "Streaming",
  "Music",
  "Software/AI",
  "Cloud storage",
  "Fitness",
  "Food delivery",
  "Shopping",
  "News",
  "Gaming",
  "Education",
  "Productivity",
  "Telecom",
  "Utilities",
  "Health",
  "Travel",
  "Finance",
  "Insurance",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Me {
  email: string;
}

export interface PaymentMethod {
  id: string;
  type: PaymentType;
  bank: string | null;
  name: string;
  network: Network;
  display_name: string;
  /** Unused by the app: every card is drawn, card art is never fetched. */
  has_image: boolean;
  is_active: boolean;
  /** "#RRGGBB" chosen in Add card, or null = the frontend picks a colour. */
  color: string | null;
  /** Gift cards only: what is left on the card, typed in by the owner. Null for everything else. */
  balance: string | null;
}

export interface MerchantResolve {
  domain: string | null;
  logo_url: string | null;
}

/** Fields shared by what we send and what we get back. */
interface SubscriptionFields {
  merchant_name: string;
  merchant_domain?: string | null;
  amount: string;
  currency: Currency;
  billing_cycle: BillingCycle;
  payment_method_id?: string | null;
  category: Category;
  notes?: string | null;
  status: Status;
  /** When it started; optional, never in the future. */
  started_on: string | null;
}

/**
 * Body of POST / PUT /api/subscriptions.
 * - POST: `next_billing_date` is required and must be today or later.
 * - PUT (full replace): send `next_billing_date` ONLY if the user changed it
 *   (omitting it keeps the stored billing anchor), and ALWAYS send
 *   `started_on` (omitting it clears it).
 */
export interface SubscriptionIn extends SubscriptionFields {
  next_billing_date?: string | null;
}

export interface Subscription extends SubscriptionFields {
  id: string;
  /** Computed by the backend; always today or later. */
  next_renewal: string;
  logo_url: string | null;
  /** Yearly cost in the subscription's own currency. */
  yearly_amount: string;
  /** Null for $ subscriptions (no conversion). For ₹ ones they equal amount / yearly_amount. */
  amount_inr: string | null;
  yearly_inr: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface UpcomingRenewal {
  subscription_id: string;
  merchant_name: string;
  logo_url: string | null;
  amount: string;
  currency: Currency;
  /** Null for $ subscriptions: show `amount` with `currency`. */
  amount_inr: string | null;
  renewal_date: string;
  days_until: number;
  payment_method: { id: string; name: string; has_image: boolean } | null;
}

export interface Summary {
  monthly: string;
  half_yearly: string;
  yearly: string;
  /** Totals of the $ subscriptions, in $; null when there are none. */
  usd: { monthly: string; half_yearly: string; yearly: string } | null;
  /** ₹ only ($ isn't counted); null when no budget is set. `remaining` can be negative, `percent_used` over 100. */
  budget: Budget | null;
  upcoming: UpcomingRenewal[];
}

export type Period = "monthly" | "yearly";

/** Charts and most_expensive cover ₹ subscriptions only; $ ones are listed in usd_subscriptions. */
export interface Insights {
  by_category: { category: Category; amount: string; subscription_ids: string[] }[];
  by_payment_method: {
    payment_method_id: string | null;
    name: string;
    amount: string;
    subscription_ids: string[];
  }[];
  most_expensive: { subscription_id: string; merchant_name: string; yearly_inr: string }[];
  usd_subscriptions: { subscription_id: string; merchant_name: string; yearly_amount: string }[];
}

export interface Budget {
  monthly: string;
  used: string;
  remaining: string;
  percent_used: number;
  over: boolean;
}

export interface Settings {
  /** Monthly budget in ₹, or null when not set. */
  monthly_budget_inr: string | null;
}

// ---------- IOUs: money you lend (they_owe → "You get") and borrow (i_owe → "You give") ----------
// ₹ only. Amounts are decimal strings like "2400.00"; dates are "YYYY-MM-DD".

export type IouDirection = "they_owe" | "i_owe";

export interface IouPerson {
  id: string;
  name: string;
  note: string | null;
  /** Σ remaining of open they_owe items. */
  you_get: string;
  /** Σ remaining of open i_owe items. */
  you_give: string;
  /** you_get − you_give (can be negative). */
  net: string;
  open_items: number;
  next_due_on: string | null;
}

export interface IouRepayment {
  id: string;
  amount: string;
  paid_on: string;
  note: string | null;
}

export interface IouItem {
  id: string;
  person_id: string;
  direction: IouDirection;
  title: string;
  amount: string;
  repaid: string;
  remaining: string;
  settled: boolean;
  happened_on: string;
  due_on: string | null;
  payment_method_id: string | null;
  /** "Goes to", e.g. "Slice Atoms (emergency fund)". */
  destination: string | null;
  /** The pot this "To collect" item returns to, or null (then `destination` is free text). */
  savings_pot_id: string | null;
  /** Oldest first. */
  repayments: IouRepayment[];
}

/** Open items first (due date, nulls last, then newest), then settled, newest first. */
export interface IouPersonDetail extends IouPerson {
  items: IouItem[];
}

export interface IouSummary {
  you_get: string;
  you_give: string;
}

/** POST /api/ious/items: send exactly one of person_id / person_name. */
export interface IouItemIn {
  person_id?: string;
  person_name?: string;
  direction: IouDirection;
  title: string;
  amount: string;
  happened_on: string;
  due_on?: string | null;
  payment_method_id?: string | null;
  destination?: string | null;
  /** Only for "To collect"; null clears the link. */
  savings_pot_id?: string | null;
}

/** PATCH /api/ious/items/{id}: only what changed. */
export type IouItemPatch = Partial<Omit<IouItemIn, "person_id" | "person_name">>;

export interface IouRepaymentIn {
  amount: string;
  paid_on: string;
  note?: string | null;
  /** Add the money to the item's pot too (default true; ignored when the item has no pot). */
  to_pot?: boolean;
}

// ---------- Savings pots and cash plans (₹ only; amounts are 2-dp strings) ----------

export interface PotLentItem {
  iou_item_id: string;
  person_name: string;
  title: string;
  remaining: string;
}

export interface Pot {
  id: string;
  name: string;
  /** Where the money sits, e.g. "Slice Atoms". */
  place: string | null;
  /** "#rrggbb"; null = the app picks a pastel. */
  color: string | null;
  target: string | null;
  note: string | null;
  /** Σ entries. */
  balance: string;
  /** Σ remaining of open To collect items linked to this pot. */
  lent_out: string;
  /** balance + lent_out. */
  total: string;
  /** total / target, or null with no target. */
  progress: number | null;
  lent_items: PotLentItem[];
}

export interface PotEntry {
  id: string;
  /** Signed: + in, − out. */
  amount: string;
  happened_on: string;
  note: string | null;
  source: "manual" | "iou" | "plan";
}

export interface PotDetail extends Pot {
  /** Newest first. */
  entries: PotEntry[];
}

export interface PotIn {
  name: string;
  place?: string | null;
  color?: string | null;
  target?: string | null;
  note?: string | null;
  opening_balance?: string | null;
}

export type PotPatch = Partial<Omit<PotIn, "opening_balance">> & { sort?: number; archived?: boolean };

export interface SavingsSummary {
  saved: string;
  returning: string;
}

export type PlanKind = "card" | "pot" | "iou" | "other";

export interface PlanLine {
  id: string;
  kind: PlanKind;
  ref_id: string | null;
  /** A snapshot taken when the line was added; it never follows renames. */
  label: string;
  amount: string;
  done: boolean;
}

export interface Plan {
  id: string;
  title: string;
  available: string;
  made_on: string;
  closed: boolean;
  /** Σ lines. */
  planned: string;
  /** available − planned; negative when over. */
  left: string;
  /** Σ ticked lines. */
  done: string;
  lines: PlanLine[];
}

export interface PlanLineIn {
  id?: string;
  kind: PlanKind;
  ref_id?: string | null;
  label?: string | null;
  amount: string;
}

export interface PlanIn {
  available: string;
  title?: string | null;
  lines?: PlanLineIn[];
}

export interface PlanPatch {
  title?: string;
  available?: string;
  closed?: boolean;
}
