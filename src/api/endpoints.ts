// One small typed function per backend endpoint. Screens never build URLs themselves.
import { apiFetch } from "./client";
import type {
  Insights,
  IouItem,
  IouItemIn,
  IouItemPatch,
  IouPerson,
  IouPersonDetail,
  IouRepaymentIn,
  IouSummary,
  Me,
  MerchantResolve,
  PaymentMethod,
  Period,
  Plan,
  PlanIn,
  PlanLineIn,
  PlanPatch,
  Pot,
  PotDetail,
  PotIn,
  PotPatch,
  SavingsSummary,
  Subscription,
  SubscriptionIn,
  Settings,
  Summary,
} from "./types";

export const api = {
  // Auth
  login: (email: string, password: string) =>
    apiFetch<Me>("/api/auth/login", { method: "POST", json: { email, password } }),
  logout: () => apiFetch<void>("/api/auth/logout", { method: "POST" }),
  me: () => apiFetch<Me>("/api/auth/me"),
  /** 200 sets new cookies here and signs out other devices; 400 wrong current password; 422 same password; 429 locked. */
  changePassword: (current_password: string, new_password: string) =>
    apiFetch<Me>("/api/auth/change-password", { method: "POST", json: { current_password, new_password } }),

  // Payment methods
  paymentMethods: (includeInactive = false) =>
    apiFetch<PaymentMethod[]>(`/api/payment-methods?include_inactive=${includeInactive}`),
  addPaymentMethod: (form: FormData) =>
    apiFetch<PaymentMethod>("/api/payment-methods", { method: "POST", form }),
  updatePaymentMethod: (id: string, patch: Partial<Pick<PaymentMethod, "bank" | "name" | "network" | "color" | "balance">>) =>
    apiFetch<PaymentMethod>(`/api/payment-methods/${id}`, { method: "PATCH", json: patch }),
  removePaymentMethod: (id: string) =>
    apiFetch<{ unlinked_subscriptions: string[] }>(`/api/payment-methods/${id}`, { method: "DELETE" }),

  // Merchants
  resolveMerchant: (name: string, signal?: AbortSignal) =>
    apiFetch<MerchantResolve>(`/api/merchants/resolve?name=${encodeURIComponent(name)}`, { signal }),

  // Subscriptions
  subscriptions: () => apiFetch<Subscription[]>("/api/subscriptions"),
  createSubscription: (body: SubscriptionIn) =>
    apiFetch<Subscription>("/api/subscriptions", { method: "POST", json: body }),
  updateSubscription: (id: string, body: SubscriptionIn) =>
    apiFetch<Subscription>(`/api/subscriptions/${id}`, { method: "PUT", json: body }),
  deleteSubscription: (id: string) => apiFetch<void>(`/api/subscriptions/${id}`, { method: "DELETE" }),

  // IOUs
  iouPeople: () => apiFetch<IouPerson[]>("/api/ious/people"),
  iouPerson: (id: string) => apiFetch<IouPersonDetail>(`/api/ious/people/${id}`),
  createIouPerson: (body: { name: string; note?: string | null }) =>
    apiFetch<IouPerson>("/api/ious/people", { method: "POST", json: body }),
  updateIouPerson: (id: string, body: { name?: string; note?: string | null }) =>
    apiFetch<IouPerson>(`/api/ious/people/${id}`, { method: "PATCH", json: body }),
  deleteIouPerson: (id: string) =>
    apiFetch<{ deleted_items: number }>(`/api/ious/people/${id}`, { method: "DELETE" }),
  createIouItem: (body: IouItemIn) => apiFetch<IouItem>("/api/ious/items", { method: "POST", json: body }),
  updateIouItem: (id: string, body: IouItemPatch) =>
    apiFetch<IouItem>(`/api/ious/items/${id}`, { method: "PATCH", json: body }),
  deleteIouItem: (id: string) => apiFetch<void>(`/api/ious/items/${id}`, { method: "DELETE" }),
  addIouRepayment: (itemId: string, body: IouRepaymentIn) =>
    apiFetch<IouItem>(`/api/ious/items/${itemId}/repayments`, { method: "POST", json: body }),
  deleteIouRepayment: (id: string) => apiFetch<IouItem>(`/api/ious/repayments/${id}`, { method: "DELETE" }),
  iouSummary: () => apiFetch<IouSummary>("/api/ious/summary"),

  // Savings pots
  pots: () => apiFetch<Pot[]>("/api/savings/pots"),
  pot: (id: string) => apiFetch<PotDetail>(`/api/savings/pots/${id}`),
  createPot: (body: PotIn) => apiFetch<Pot>("/api/savings/pots", { method: "POST", json: body }),
  updatePot: (id: string, body: PotPatch) => apiFetch<Pot>(`/api/savings/pots/${id}`, { method: "PATCH", json: body }),
  deletePot: (id: string) => apiFetch<{ deleted_entries: number }>(`/api/savings/pots/${id}`, { method: "DELETE" }),
  addPotEntry: (id: string, body: { amount: string; happened_on: string; note?: string | null }) =>
    apiFetch<PotDetail>(`/api/savings/pots/${id}/entries`, { method: "POST", json: body }),
  setPotBalance: (id: string, body: { balance: string; happened_on: string }) =>
    apiFetch<PotDetail>(`/api/savings/pots/${id}/balance`, { method: "POST", json: body }),
  deletePotEntry: (id: string) => apiFetch<PotDetail>(`/api/savings/entries/${id}`, { method: "DELETE" }),
  savingsSummary: () => apiFetch<SavingsSummary>("/api/savings/summary"),

  // Cash plans
  plans: (open?: boolean) => apiFetch<Plan[]>(open === undefined ? "/api/plans" : `/api/plans?open=${open}`),
  createPlan: (body: PlanIn) => apiFetch<Plan>("/api/plans", { method: "POST", json: body }),
  updatePlan: (id: string, body: PlanPatch) => apiFetch<Plan>(`/api/plans/${id}`, { method: "PATCH", json: body }),
  deletePlan: (id: string) => apiFetch<void>(`/api/plans/${id}`, { method: "DELETE" }),
  replacePlanLines: (id: string, lines: PlanLineIn[]) =>
    apiFetch<Plan>(`/api/plans/${id}/lines`, { method: "PUT", json: lines }),
  tickPlanLine: (lineId: string, on: string) =>
    apiFetch<Plan>(`/api/plans/lines/${lineId}/done`, { method: "POST", json: { on } }),
  untickPlanLine: (lineId: string) => apiFetch<Plan>(`/api/plans/lines/${lineId}/done`, { method: "DELETE" }),

  // Read models
  summary: () => apiFetch<Summary>("/api/summary"),
  insights: (period: Period) => apiFetch<Insights>(`/api/insights?period=${period}`),

  // Settings (monthly budget)
  settings: () => apiFetch<Settings>("/api/settings"),
  updateSettings: (body: Settings) => apiFetch<Settings>("/api/settings", { method: "PUT", json: body }),

  // Push
  pushPublicKey: () => apiFetch<{ key: string }>("/api/push/public-key"),
  pushSubscribe: (sub: PushSubscriptionJSON) =>
    apiFetch<void>("/api/push/subscribe", { method: "POST", json: sub }),
  pushUnsubscribe: (endpoint: string) =>
    apiFetch<void>("/api/push/unsubscribe", { method: "POST", json: { endpoint } }),
  pushTest: () => apiFetch<void>("/api/push/test", { method: "POST" }),
};
