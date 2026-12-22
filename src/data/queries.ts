// Server state lives in TanStack Query: it fetches, caches, and refetches
// after mutations. Screens call these hooks instead of fetching directly.
import { QueryCache, QueryClient, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthError } from "../api/client";
import { api } from "../api/endpoints";
import type { IouItemIn, IouItemPatch, IouPersonDetail, IouRepaymentIn, Me, PaymentMethod, PlanIn, PlanLineIn, PlanPatch, PotIn, PotPatch, Period, Subscription, SubscriptionIn } from "../api/types";
import { paymentLabels } from "../lib/cardStyle";
import { signOut } from "./signOut";

export const keys = {
  me: ["me"] as const,
  paymentMethods: ["payment-methods"] as const,
  subscriptions: ["subscriptions"] as const,
  summary: ["summary"] as const,
  insights: (p: Period) => ["insights", p] as const,
  settings: ["settings"] as const,
  iouPeople: ["ious", "people"] as const,
  iouPerson: (id: string) => ["ious", "person", id] as const,
  iouSummary: ["ious", "summary"] as const,
  pots: ["savings", "pots"] as const,
  pot: (id: string) => ["savings", "pot", id] as const,
  savingsSummary: ["savings", "summary"] as const,
  openPlan: ["plans", "open"] as const,
  pastPlans: ["plans", "past"] as const,
};

export function makeQueryClient() {
  const client: QueryClient = new QueryClient({
    // If any request finds the session is gone, flip the app to the login screen.
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof AuthError) client.setQueryData(keys.me, null);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (count, error) => !(error instanceof AuthError) && count < 2,
        refetchOnWindowFocus: true,
      },
      mutations: {
        onError: (error) => {
          if (error instanceof AuthError) client.setQueryData(keys.me, null);
        },
      },
    },
  });
  return client;
}

// ---------- reads ----------

/** `null` means "not signed in". */
export const useMe = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: async () => {
      try {
        return await api.me();
      } catch (e) {
        if (e instanceof AuthError) return null;
        throw e;
      }
    },
    staleTime: Infinity,
  });

export const usePaymentMethods = () => useQuery({ queryKey: keys.paymentMethods, queryFn: () => api.paymentMethods() });
export const useSubscriptions = () => useQuery({ queryKey: keys.subscriptions, queryFn: api.subscriptions });
export const useSummary = () => useQuery({ queryKey: keys.summary, queryFn: api.summary });
export const useInsights = (period: Period) =>
  useQuery({ queryKey: keys.insights(period), queryFn: () => api.insights(period) });
export const useSettings = () => useQuery({ queryKey: keys.settings, queryFn: api.settings });

export const useIouPeople = () => useQuery({ queryKey: keys.iouPeople, queryFn: api.iouPeople });
export const useIouPerson = (id: string | undefined) =>
  useQuery({ queryKey: keys.iouPerson(id ?? ""), queryFn: () => api.iouPerson(id!), enabled: !!id });
export const useIouSummary = () => useQuery({ queryKey: keys.iouSummary, queryFn: api.iouSummary });

export const usePots = () => useQuery({ queryKey: keys.pots, queryFn: api.pots });
export const usePot = (id: string | undefined) =>
  useQuery({ queryKey: keys.pot(id ?? ""), queryFn: () => api.pot(id!), enabled: !!id });
export const useSavingsSummary = () => useQuery({ queryKey: keys.savingsSummary, queryFn: api.savingsSummary });
/** The one open cash plan, or null. */
export const useOpenPlan = () =>
  useQuery({ queryKey: keys.openPlan, queryFn: async () => (await api.plans(true))[0] ?? null });
export const usePastPlans = (enabled = true) =>
  useQuery({ queryKey: keys.pastPlans, queryFn: async () => (await api.plans(false)), enabled });

/** Open "To pay" items across everyone, for the plan's chips. */
export function useToPayItems() {
  const people = useIouPeople();
  const owing = (people.data ?? []).filter((p) => toNumber(p.you_give) > 0);
  const results = useQueries({
    queries: owing.map((p) => ({ queryKey: keys.iouPerson(p.id), queryFn: () => api.iouPerson(p.id) })),
  });
  const items = results.flatMap((r) => (r.data as IouPersonDetail | undefined)?.items ?? []).filter((i) => i.direction === "i_owe" && !i.settled);
  const names = new Map(owing.map((p) => [p.id, p.name]));
  return items.map((item) => ({ item, personName: names.get(item.person_id) ?? "" }));
}
const toNumber = (s: string) => Number(s) || 0;

/** Lookup helper: payment method by id. */
export function usePaymentMethodMap(): Map<string, PaymentMethod> {
  const { data } = usePaymentMethods();
  return new Map((data ?? []).map((p) => [p.id, p]));
}

/** id → name to display, with the network added when two cards share a name. */
export function usePaymentLabels(): Map<string, string> {
  const { data } = usePaymentMethods();
  return paymentLabels(data ?? []);
}

// ---------- writes ----------

/** Anything that changes money totals refreshes every derived view. */
function useRefreshAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: keys.subscriptions }),
      qc.invalidateQueries({ queryKey: keys.summary }),
      qc.invalidateQueries({ queryKey: ["insights"] }),
      qc.invalidateQueries({ queryKey: keys.paymentMethods }),
      qc.invalidateQueries({ queryKey: ["ious"] }), // removing a card clears it from IOU items
      qc.invalidateQueries({ queryKey: ["plans"] }),
    ]);
}

/** Every IOU view (people, a person, the Home summary) is derived from the same items, so refresh them together. */
function useRefreshIous() {
  const qc = useQueryClient();
  // A repayment can add to a pot, and a To pay item can sit in a plan, so those refresh too.
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["ious"] }),
      qc.invalidateQueries({ queryKey: ["savings"] }),
      qc.invalidateQueries({ queryKey: ["plans"] }),
    ]);
}

/** Pots, their lent-out rows and the plans that point at them all come from the same data. */
function useRefreshSavings() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["savings"] }),
      qc.invalidateQueries({ queryKey: ["ious"] }),
      qc.invalidateQueries({ queryKey: ["plans"] }),
    ]);
}

export function useSavePot() {
  const refresh = useRefreshSavings();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: PotIn | PotPatch }) =>
      id ? api.updatePot(id, body as PotPatch) : api.createPot(body as PotIn),
    onSuccess: refresh,
  });
}
export function useDeletePot() {
  const refresh = useRefreshSavings();
  return useMutation({ mutationFn: (id: string) => api.deletePot(id), onSuccess: refresh });
}
export function useAddPotEntry() {
  const refresh = useRefreshSavings();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { amount: string; happened_on: string; note?: string | null } }) => api.addPotEntry(id, body),
    onSuccess: refresh,
  });
}
export function useSetPotBalance() {
  const refresh = useRefreshSavings();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: { balance: string; happened_on: string } }) => api.setPotBalance(id, body),
    onSuccess: refresh,
  });
}
export function useDeletePotEntry() {
  const refresh = useRefreshSavings();
  return useMutation({ mutationFn: (id: string) => api.deletePotEntry(id), onSuccess: refresh });
}

export function useCreatePlan() {
  const refresh = useRefreshSavings();
  return useMutation({ mutationFn: (body: PlanIn) => api.createPlan(body), onSuccess: refresh });
}
export function useUpdatePlan() {
  const refresh = useRefreshSavings();
  return useMutation({ mutationFn: ({ id, body }: { id: string; body: PlanPatch }) => api.updatePlan(id, body), onSuccess: refresh });
}
export function useReplacePlanLines() {
  const refresh = useRefreshSavings();
  return useMutation({ mutationFn: ({ id, lines }: { id: string; lines: PlanLineIn[] }) => api.replacePlanLines(id, lines), onSuccess: refresh });
}
export function useDeletePlan() {
  const refresh = useRefreshSavings();
  return useMutation({ mutationFn: (id: string) => api.deletePlan(id), onSuccess: refresh });
}
/** Tick (with a date) or untick a plan line. Ticking can write a pot entry or a repayment, so everything refreshes. */
export function useTickPlanLine() {
  const refresh = useRefreshSavings();
  return useMutation({
    mutationFn: ({ lineId, on }: { lineId: string; on: string | null }) => (on ? api.tickPlanLine(lineId, on) : api.untickPlanLine(lineId)),
    onSuccess: refresh,
  });
}

export function useSaveIouItem() {
  const refresh = useRefreshIous();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: IouItemIn | IouItemPatch }) =>
      id ? api.updateIouItem(id, body as IouItemPatch) : api.createIouItem(body as IouItemIn),
    onSuccess: refresh,
  });
}

export function useDeleteIouItem() {
  const refresh = useRefreshIous();
  return useMutation({ mutationFn: (id: string) => api.deleteIouItem(id), onSuccess: refresh });
}

export function useAddIouRepayment() {
  const refresh = useRefreshIous();
  return useMutation({
    mutationFn: ({ itemId, body }: { itemId: string; body: IouRepaymentIn }) => api.addIouRepayment(itemId, body),
    onSuccess: refresh,
  });
}

export function useDeleteIouRepayment() {
  const refresh = useRefreshIous();
  return useMutation({ mutationFn: (id: string) => api.deleteIouRepayment(id), onSuccess: refresh });
}

export function useDeleteIouPerson() {
  const refresh = useRefreshIous();
  return useMutation({ mutationFn: (id: string) => api.deleteIouPerson(id), onSuccess: refresh });
}

export function useSaveSubscription() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: SubscriptionIn }) =>
      id ? api.updateSubscription(id, body) : api.createSubscription(body),
    onSuccess: refresh,
  });
}

export function useDeleteSubscription() {
  const refresh = useRefreshAll();
  return useMutation({ mutationFn: (s: Subscription) => api.deleteSubscription(s.id), onSuccess: refresh });
}

export function useAddCard() {
  const refresh = useRefreshAll();
  return useMutation({ mutationFn: (form: FormData) => api.addPaymentMethod(form), onSuccess: refresh });
}

/**
 * Drops the method from the cached list at once, then refreshes in the
 * background without awaiting: React Query awaits a returned promise before the
 * caller's onSuccess, which would hold navigation behind the refetches. Doing it
 * here (not in the caller) keeps the refresh running even if the screen unmounted.
 */
export function useRemoveCard() {
  const qc = useQueryClient();
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: (id: string) => api.removePaymentMethod(id),
    onSuccess: (_res, id) => {
      qc.setQueryData<PaymentMethod[]>(keys.paymentMethods, (old) => old?.filter((p) => p.id !== id));
      refresh().catch(() => {});
    },
  });
}

export function useUpdateCard() {
  const refresh = useRefreshAll();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof api.updatePaymentMethod>[1] }) =>
      api.updatePaymentMethod(id, patch),
    onSuccess: refresh,
  });
}

/**
 * Sign in. The app doesn't switch to Home by itself: the sign-in screen plays
 * its "cards tuck in" moment first, then calls `enter(me)` (see Login.tsx).
 */
export function useLogin() {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => api.login(email, password),
  });
  const enter = (me: Me) => qc.setQueryData(keys.me, me);
  return Object.assign(mutation, { enter });
}

/** Returns a function that signs out immediately (see signOut.ts). */
export function useLogout(): () => void {
  const qc = useQueryClient();
  return () => signOut(qc, api.logout);
}

/** Set (or clear, with null) the monthly ₹ budget. Home's budget meter comes from the summary, so refresh it too. */
export function useUpdateBudget() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (monthly_budget_inr: string | null) => api.updateSettings({ monthly_budget_inr }),
    onSuccess: (data) => {
      qc.setQueryData(keys.settings, data);
      return qc.invalidateQueries({ queryKey: keys.summary });
    },
  });
}

/** Change password. On success the backend sets new cookies here (we stay signed in) and signs out other devices. */
export function useChangePassword() {
  return useMutation({
    mutationFn: ({ current, next }: { current: string; next: string }) => api.changePassword(current, next),
  });
}
