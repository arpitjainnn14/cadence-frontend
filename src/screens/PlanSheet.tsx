// Cash plan: "I have ₹8,000", split across card bills, pots, money you owe and anything else.
// Save keeps the plan open; while you pay, tick each line (a pot line also adds to the pot, a "to pay"
// line records the repayment). When everything is ticked you can close the plan.
import { useRef, useState } from "react";
import { ApiError } from "../api/client";
import type { Plan, PlanKind, PlanLineIn } from "../api/types";
import { CheckIcon } from "../components/Icons";
import { FieldLabel, Sheet } from "../components/Sheet";
import {
  useCreatePlan,
  useDeletePlan,
  useOpenPlan,
  usePastPlans,
  usePaymentLabels,
  usePaymentMethods,
  usePots,
  useReplacePlanLines,
  useTickPlanLine,
  useToPayItems,
  useUpdatePlan,
} from "../data/queries";
import { shortDate, toIso, today, toNum } from "../lib/format";
import { iouAmount } from "../lib/ious";
import { leftOf, planFooter, plannedOf, type FooterTone } from "../lib/savings";
import { useUi } from "../ui/UiContext";

interface Draft {
  key: string;
  id?: string;
  kind: PlanKind;
  ref_id: string | null;
  label: string;
  amount: string;
}

const KIND_NOTE: Record<PlanKind, string> = { card: "Card bill", pot: "Goes into the pot", iou: "To pay", other: "Other" };
const RED = "#d0453c";

export function PlanSheet() {
  const open = useOpenPlan();
  const { closeSheet } = useUi();
  if (open.isPending) {
    return (
      <Sheet title="Plan cash" footer={<span className="block h-[52px]" />}>
        <div className="h-40 animate-pulse rounded-[18px] bg-s2" aria-label="Loading" />
      </Sheet>
    );
  }
  if (open.isError) {
    return (
      <Sheet title="Plan cash" footer={<button type="button" onClick={closeSheet} className="h-[52px] w-full rounded-[14px] border-none bg-s2 text-base text-fg">Close</button>}>
        <span className="text-[15px] text-fg2">Couldn't load your plan. Check your connection.</span>
      </Sheet>
    );
  }
  return <PlanEditor key={open.data?.id ?? "new"} plan={open.data ?? null} />;
}

const toDraft = (l: Plan["lines"][number]): Draft => ({
  key: l.id, id: l.id, kind: l.kind, ref_id: l.ref_id, label: l.label, amount: String(toNum(l.amount)),
});
const signature = (available: string, lines: Draft[]) =>
  JSON.stringify([toNum(available), lines.map((l) => [l.id ?? null, l.kind, l.ref_id, l.kind === "other" ? l.label.trim() : "", toNum(l.amount)])]);

function PlanEditor({ plan }: { plan: Plan | null }) {
  const { closeSheet, toast } = useUi();
  const methods = usePaymentMethods().data ?? [];
  const labels = usePaymentLabels();
  const pots = usePots().data ?? [];
  const toPay = useToPayItems();
  const past = usePastPlans();
  const create = useCreatePlan();
  const update = useUpdatePlan();
  const replace = useReplacePlanLines();
  const tick = useTickPlanLine();
  const del = useDeletePlan();

  const counter = useRef(0);
  const newKey = () => `new-${++counter.current}`;
  const [available, setAvailable] = useState(plan ? String(toNum(plan.available)) : "");
  const [lines, setLines] = useState<Draft[]>(() => (plan ? plan.lines.map(toDraft) : []));
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState("");
  const [showPast, setShowPast] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const doneById = new Map((plan?.lines ?? []).map((l) => [l.id, l.done]));
  const availableN = toNum(available);
  const planned = plannedOf(lines);
  const footer = planFooter(availableN, planned);
  const dirty = !plan || signature(available, lines) !== signature(String(toNum(plan.available)), plan.lines.map(toDraft));
  const allDone = !!plan && plan.lines.length > 0 && plan.lines.every((l) => l.done);
  const busy = create.isPending || update.isPending || replace.isPending || tick.isPending || del.isPending;

  const lineOk = (l: Draft) => toNum(l.amount) > 0 && (l.kind !== "other" || l.label.trim().length > 0);
  const valid = availableN > 0 && lines.every(lineOk);

  const inPlan = (kind: PlanKind, ref: string) => lines.some((l) => l.kind === kind && l.ref_id === ref);
  // A new line starts with whatever is still unplanned.
  const suggest = () => {
    const left = leftOf(availableN, lines);
    return left > 0 ? String(left) : "";
  };
  const add = (d: Omit<Draft, "key">) => (setError(""), setLines((ls) => [...ls, { ...d, key: newKey() }]));
  const patch = (key: string, p: Partial<Draft>) => (setError(""), setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l))));
  const drop = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  const payload = (l: Draft): PlanLineIn => ({
    ...(l.id ? { id: l.id } : {}),
    kind: l.kind,
    ref_id: l.kind === "other" ? null : l.ref_id,
    ...(l.kind === "other" ? { label: l.label.trim() } : {}),
    amount: toNum(l.amount).toFixed(2),
  });
  const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : "Couldn't save. Try again.");

  async function onSave() {
    if (!valid) return setShowErrors(true);
    try {
      if (!plan) {
        await create.mutateAsync({ available: availableN.toFixed(2), lines: lines.map(payload) });
        toast("Plan saved. Tick lines as you pay them.");
      } else {
        if (toNum(plan.available) !== availableN) await update.mutateAsync({ id: plan.id, body: { available: availableN.toFixed(2) } });
        await replace.mutateAsync({ id: plan.id, lines: lines.map(payload) });
        toast("Plan updated");
      }
    } catch (e) {
      fail(e);
    }
  }

  function onTick(l: Draft) {
    if (!l.id) return;
    const on = doneById.get(l.id) ? null : toIso(today());
    tick.mutate({ lineId: l.id, on }, { onError: fail });
  }

  function onClose() {
    if (!plan) return;
    update.mutate(
      { id: plan.id, body: { closed: true } },
      { onSuccess: () => (closeSheet(), toast(`${plan.title} closed`)), onError: fail },
    );
  }

  function onDelete() {
    if (!plan) return;
    if (!confirmDelete) return setConfirmDelete(true);
    del.mutate(plan.id, { onSuccess: () => (closeSheet(), toast("Plan deleted")), onError: fail });
  }

  const tones: Record<FooterTone, string> = { left: "var(--color-fg)", full: "var(--color-good)", over: RED, empty: "var(--color-fg2)" };
  const primary = !plan ? (busy ? "Saving…" : "Save plan") : dirty ? (busy ? "Saving…" : "Save changes") : allDone ? "Close plan" : "Done";
  const onPrimary = !plan || dirty ? onSave : allDone ? onClose : closeSheet;

  const chip = "h-11 flex-none rounded-[22px] border-none bg-s2 px-4 text-[14px] font-medium whitespace-nowrap text-fg active:scale-[0.97]";
  const cards = methods.filter((m) => m.type === "credit_card" && !inPlan("card", m.id));
  const freePots = pots.filter((p) => !inPlan("pot", p.id));
  const freeToPay = toPay.filter((t) => !inPlan("iou", t.item.id));

  return (
    <Sheet
      title={plan ? plan.title : "Plan cash"}
      footer={
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-semibold tabular-nums" style={{ color: tones[footer.tone] }} aria-live="polite">
            {footer.tone === "full" && (
              <span className="grid h-[22px] w-[22px] flex-none animate-rise place-items-center rounded-full bg-good text-invfg">
                <CheckIcon size={13} weight={3} />
              </span>
            )}
            <span className="min-w-0">{footer.text}</span>
          </div>
          <button
            type="button"
            onClick={onPrimary}
            disabled={busy}
            className="h-[52px] flex-none rounded-[14px] border-none bg-inv px-6 text-base font-semibold whitespace-nowrap text-invfg transition-transform duration-150 active:scale-[0.98] disabled:opacity-60"
          >
            {primary}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        <FieldLabel>I have</FieldLabel>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[26px] font-semibold text-fg3">₹</span>
          <input
            inputMode="decimal"
            value={available}
            onChange={(e) => (setError(""), setAvailable(e.target.value.replace(/[^0-9.]/g, "")))}
            placeholder="0"
            aria-label="I have"
            className="field h-16! w-full rounded-2xl! pl-[42px]! text-[30px]! font-semibold tracking-[-0.04em] tabular-nums"
            style={{ borderColor: showErrors && !(availableN > 0) ? "var(--color-warn)" : "var(--color-hair2)" }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <FieldLabel>Where it goes</FieldLabel>
          {plan && lines.length > 0 && (
            <span className="text-[12.5px] text-fg3 tabular-nums">
              Paid {iouAmount(plan.done)} of {iouAmount(plan.planned)}
            </span>
          )}
        </div>
        {lines.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-hair2 px-4 py-6 text-center text-[14px] text-fg2">
            Tap a card, pot or person below to add it.
          </div>
        ) : (
          <div className="flex flex-col overflow-hidden rounded-2xl bg-bg shadow-[inset_0_0_0_1px_var(--color-hair2)]">
            {lines.map((l, i) => {
              const done = !!(l.id && doneById.get(l.id));
              const bad = showErrors && !lineOk(l);
              const canTick = !!l.id && !dirty;
              return (
                <div key={l.key} className="flex items-center gap-1 py-1 pr-1 pl-1" style={{ borderTop: i ? "1px solid var(--color-hair)" : undefined }}>
                  <button
                    type="button"
                    onClick={() => onTick(l)}
                    disabled={!canTick || busy}
                    aria-pressed={done}
                    aria-label={done ? `Undo ${l.label || "line"}` : `Mark ${l.label || "line"} paid`}
                    title={!l.id || dirty ? "Save the plan first, then tick" : undefined}
                    className="grid h-11 w-11 flex-none place-items-center border-none bg-transparent p-0 disabled:opacity-40"
                  >
                    <span
                      className={`grid h-[26px] w-[26px] place-items-center rounded-full transition-colors duration-200 ${done ? "bg-good text-invfg" : "text-transparent"}`}
                      style={done ? undefined : { boxShadow: "inset 0 0 0 2px var(--color-fg3)" }}
                    >
                      <CheckIcon size={15} weight={3} />
                    </span>
                  </button>
                  <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${done ? "opacity-60" : ""}`}>
                    {l.kind === "other" && !done ? (
                      <input
                        value={l.label}
                        onChange={(e) => patch(l.key, { label: e.target.value })}
                        placeholder="What for"
                        maxLength={60}
                        aria-label="What for"
                        className="h-11 w-full min-w-0 rounded-lg border-none bg-s2 px-2 text-[15px] font-medium text-fg"
                        style={bad && !l.label.trim() ? { boxShadow: "inset 0 0 0 1.5px var(--color-warn)" } : undefined}
                      />
                    ) : (
                      <span className={`break-words text-[15px] leading-tight font-medium ${done ? "line-through" : ""}`}>{l.label}</span>
                    )}
                    <span className="text-[12px] text-fg3">{KIND_NOTE[l.kind]}</span>
                  </div>
                  <div className="relative w-[92px] flex-none">
                    <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-[14px] text-fg3">₹</span>
                    <input
                      inputMode="decimal"
                      value={l.amount}
                      readOnly={done}
                      onChange={(e) => patch(l.key, { amount: e.target.value.replace(/[^0-9.]/g, "") })}
                      placeholder="0"
                      aria-label={`${l.label || "Line"} amount`}
                      className="h-11 w-full rounded-xl border-none bg-s2 pr-2 pl-6 text-right text-[15px] font-semibold text-fg tabular-nums"
                      style={bad && !(toNum(l.amount) > 0) ? { boxShadow: "inset 0 0 0 1.5px var(--color-warn)" } : undefined}
                    />
                  </div>
                  {done ? (
                    <span className="w-2 flex-none" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => drop(l.key)}
                      aria-label={`Remove ${l.label || "line"}`}
                      className="grid h-11 w-9 flex-none place-items-center border-none bg-transparent p-0 text-[22px] leading-none text-fg3"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        {cards.length > 0 && (
          <ChipRow label="Cards">
            {cards.map((m) => (
              <button key={m.id} type="button" className={chip} onClick={() => add({ kind: "card", ref_id: m.id, label: labels.get(m.id) ?? m.display_name, amount: suggest() })}>
                + {labels.get(m.id) ?? m.display_name}
              </button>
            ))}
          </ChipRow>
        )}
        {freePots.length > 0 && (
          <ChipRow label="Pots">
            {freePots.map((p) => (
              <button key={p.id} type="button" className={chip} onClick={() => add({ kind: "pot", ref_id: p.id, label: p.name, amount: suggest() })}>
                + {p.name}
              </button>
            ))}
          </ChipRow>
        )}
        {freeToPay.length > 0 && (
          <ChipRow label="To pay">
            {freeToPay.map(({ item, personName }) => (
              <button
                key={item.id}
                type="button"
                className={chip}
                onClick={() => add({ kind: "iou", ref_id: item.id, label: `${personName} · ${item.title}`, amount: String(toNum(item.remaining)) })}
              >
                + {personName} {iouAmount(item.remaining)}
              </button>
            ))}
          </ChipRow>
        )}
        <ChipRow label="Something else">
          <button type="button" className={chip} onClick={() => add({ kind: "other", ref_id: null, label: "", amount: suggest() })}>
            + Other
          </button>
        </ChipRow>
      </div>

      {(error || (showErrors && !valid)) && (
        <span role="alert" className="text-[13px] text-warn">
          {error || (!(availableN > 0) ? "Enter what you have." : "Give every line an amount (and a name for Other).")}
        </span>
      )}
      {plan && dirty && lines.some((l) => l.id) && (
        <span className="text-[13px] text-fg2">Save your changes to tick lines off.</span>
      )}

      {plan && (
        <div className="flex flex-col gap-2 border-t border-hair pt-5">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-11 rounded-xl border-none bg-s2 text-[14.5px] font-medium text-fg disabled:opacity-60"
          >
            Close plan
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            className={`h-11 rounded-xl border-none text-[14.5px] font-medium transition-colors duration-200 disabled:opacity-60 ${confirmDelete ? "bg-[#d0453c] text-white" : "bg-warnbg text-warn"}`}
          >
            {confirmDelete ? "Tap again to delete" : "Delete plan"}
          </button>
          {confirmDelete && <span className="text-[12.5px] text-fg2">Money already moved by ticked lines stays where it is.</span>}
        </div>
      )}

      {(past.data?.length ?? 0) > 0 && (
        <div className="flex flex-col gap-2 border-t border-hair pt-4">
          <button
            type="button"
            onClick={() => setShowPast(!showPast)}
            aria-expanded={showPast}
            className="flex h-11 items-center justify-between border-none bg-transparent p-0 text-[15px] font-semibold text-fg"
          >
            <span>Past plans</span>
            <span className="text-[13px] font-medium text-fg2">{showPast ? "Hide" : past.data!.length}</span>
          </button>
          {showPast &&
            past.data!.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-s2 px-3.5 py-2.5">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-[14.5px] font-medium">{p.title}</span>
                  <span className="text-[12.5px] text-fg3">{shortDate(p.made_on)}</span>
                </div>
                <span className="flex-none text-[13px] text-fg2 tabular-nums">
                  {iouAmount(p.done)} of {iouAmount(p.planned)}
                </span>
              </div>
            ))}
        </div>
      )}
    </Sheet>
  );
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel>{label}</FieldLabel>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-0.5">{children}</div>
    </div>
  );
}
