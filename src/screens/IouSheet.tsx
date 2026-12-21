// Add / edit one IOU item. You get = they owe you; You give = you owe them.
import { useState } from "react";
import { ApiError } from "../api/client";
import type { IouDirection, IouItem, IouItemIn } from "../api/types";
import { PaymentPicker } from "../components/PaymentPicker";
import { Segmented } from "../components/Segmented";
import { FieldLabel, PrimaryButton, Sheet } from "../components/Sheet";
import {
  useDeleteIouItem,
  useDeleteIouRepayment,
  useIouPeople,
  usePots,
  useSaveIouItem,
} from "../data/queries";
import { shortDate, toIso, today, toNum } from "../lib/format";
import { iouAmount } from "../lib/ious";
import { useUi, type IouPreset } from "../ui/UiContext";

interface Props {
  editing?: IouItem;
  preset?: IouPreset;
}

export function IouSheet({ editing, preset }: Props) {
  const { closeSheet, toast } = useUi();
  const people = useIouPeople().data ?? [];
  const pots = usePots().data ?? [];
  const save = useSaveIouItem();
  const del = useDeleteIouItem();
  const delRepayment = useDeleteIouRepayment();

  // The item as the sheet knows it; repayment removals below update it in place.
  const [item, setItem] = useState<IouItem | undefined>(editing);
  const editedPerson = editing ? people.find((p) => p.id === editing.person_id) : undefined;

  const [direction, setDirection] = useState<IouDirection>(editing?.direction ?? preset?.direction ?? "they_owe");
  const [name, setName] = useState(preset?.personName ?? "");
  const [title, setTitle] = useState(editing?.title ?? "");
  const [amount, setAmount] = useState(editing ? String(toNum(editing.amount)) : "");
  const [happenedOn, setHappenedOn] = useState(editing?.happened_on ?? toIso(today()));
  const [dueOn, setDueOn] = useState(editing?.due_on ?? "");
  const [paymentId, setPaymentId] = useState<string | null>(editing?.payment_method_id ?? null);
  const [destination, setDestination] = useState(editing?.destination ?? "");
  // "Goes to": one of your pots, or something you type.
  const [potId, setPotId] = useState<string | null>(editing?.savings_pot_id ?? null);
  const [typing, setTyping] = useState(!editing?.savings_pot_id && !!editing?.destination);
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState("");
  const [confirming, setConfirming] = useState(false);

  const clearErr = () => setServerError("");
  const amountN = toNum(amount);
  const repaid = toNum(item?.repaid);
  const personName = editing ? (editedPerson?.name ?? "") : name.trim();
  const nameOk = !!editing || (personName.length >= 1 && personName.length <= 80);
  const titleOk = title.trim().length >= 1 && title.trim().length <= 80;
  const amountOk = amountN > 0 && amountN >= repaid;
  const border = (ok: boolean) => (showErrors && !ok ? "var(--color-warn)" : "var(--color-hair2)");
  const suggestions = editing
    ? []
    : people.filter((p) => p.name.toLowerCase() !== name.trim().toLowerCase() && p.name.toLowerCase().includes(name.trim().toLowerCase()));
  const showGoesTo = direction === "they_owe" || !!destination;
  const linkPot = direction === "they_owe" && potId && pots.some((p) => p.id === potId) ? potId : null;
  const pickPots = direction === "they_owe" && pots.length > 0;

  function onSave() {
    if (!nameOk || !titleOk || !amountOk) return setShowErrors(true);
    const common = {
      direction,
      title: title.trim(),
      amount: amountN.toFixed(2),
      happened_on: happenedOn,
      due_on: dueOn || null,
      payment_method_id: paymentId,
      destination: showGoesTo && !linkPot && (typing || !pickPots) ? destination.trim() || null : null,
      savings_pot_id: linkPot,
    };
    const body: IouItemIn = { ...common, person_name: personName };
    save.mutate(
      { id: editing?.id, body: editing ? common : body },
      {
        onSuccess: () => closeSheet(),
        onError: (err) => setServerError(err instanceof ApiError ? err.message : "Couldn't save. Try again."),
      },
    );
  }

  function onDelete() {
    if (!editing) return;
    if (!confirming) return setConfirming(true);
    del.mutate(editing.id, {
      onSuccess: () => {
        closeSheet();
        toast(`${editing.title} deleted`);
      },
      onError: () => setServerError("Couldn't delete. Try again."),
    });
  }

  function removeRepayment(id: string) {
    delRepayment.mutate(id, {
      onSuccess: (next) => setItem(next),
      onError: () => setServerError("Couldn't remove that. Try again."),
    });
  }

  return (
    <Sheet
      title={editing ? "Edit entry" : "New entry"}
      footer={
        <PrimaryButton type="button" onClick={onSave} disabled={save.isPending}>
          {save.isPending ? "Saving…" : editing ? "Save changes" : "Add"}
        </PrimaryButton>
      }
    >
      <Segmented<IouDirection>
        tone="inset"
        height={38}
        value={direction}
        onChange={(d) => (clearErr(), setDirection(d))}
        options={[
          { value: "they_owe", label: "To collect" },
          { value: "i_owe", label: "To pay" },
        ]}
      />

      {/* Person: pick one, or type a new name */}
      <div className="flex flex-col gap-2">
        <FieldLabel>{direction === "they_owe" ? "Who owes you" : "Who you owe"}</FieldLabel>
        {editing ? (
          <div className="flex h-12 items-center rounded-xl bg-s2 px-3.5 text-[15px] font-medium">{personName}</div>
        ) : (
          <>
            <input
              value={name}
              onChange={(e) => (clearErr(), setName(e.target.value))}
              placeholder="Pick or type a name"
              autoComplete="off"
              maxLength={80}
              aria-label="Person"
              className="field h-12! w-full text-[16px]!"
              style={{ borderColor: border(nameOk) }}
            />
            {suggestions.length > 0 && (
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5">
                {suggestions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setName(p.name)}
                    className="h-9 flex-none rounded-[18px] border-none bg-s2 px-3.5 text-[13px] font-medium whitespace-nowrap text-fg"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <label className="flex flex-col gap-2">
        <FieldLabel>What for</FieldLabel>
        <input
          value={title}
          onChange={(e) => (clearErr(), setTitle(e.target.value))}
          placeholder={direction === "they_owe" ? "e.g. TV, Loan, Dinner" : "e.g. Fuel, Cab"}
          autoComplete="off"
          maxLength={80}
          className="field h-12! w-full text-[16px]!"
          style={{ borderColor: border(titleOk) }}
        />
      </label>

      <div className="flex flex-col gap-2">
        <FieldLabel>Amount</FieldLabel>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[26px] font-semibold text-fg3">₹</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => (clearErr(), setAmount(e.target.value.replace(/[^0-9.]/g, "")))}
            placeholder="0"
            aria-label="Amount"
            className="field h-16! w-full rounded-2xl! pl-[42px]! text-[30px]! font-semibold tracking-[-0.04em] tabular-nums"
            style={{ borderColor: border(amountOk) }}
          />
        </div>
        {showErrors && amountN > 0 && amountN < repaid && (
          <span className="text-[13px] text-warn">{iouAmount(repaid)} is already paid back, so it can't be less than that.</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-2">
          <FieldLabel>Date</FieldLabel>
          <input
            type="date"
            value={happenedOn}
            onChange={(e) => setHappenedOn(e.target.value || toIso(today()))}
            className="field h-12! w-full min-w-0 px-3! text-[15px]!"
          />
        </label>
        <label className="flex min-w-0 flex-col gap-2">
          <FieldLabel>Due by (optional)</FieldLabel>
          <input
            type="date"
            value={dueOn}
            min={happenedOn}
            onChange={(e) => setDueOn(e.target.value)}
            className="field h-12! w-full min-w-0 px-3! text-[15px]!"
          />
        </label>
      </div>
      {dueOn && (
        <button
          type="button"
          onClick={() => setDueOn("")}
          className="-mt-3.5 h-[30px] flex-none self-end rounded-[15px] border-none bg-s2 px-3 text-[13px] text-fg2"
        >
          Clear due date
        </button>
      )}

      <PaymentPicker value={paymentId} onChange={setPaymentId} emptyHint="Optional: card or UPI" />

      {showGoesTo && (
        <div className="flex flex-col gap-2">
          <FieldLabel>Goes to (optional)</FieldLabel>
          {pickPots && (
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5" role="radiogroup" aria-label="Goes to">
              {pots.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={potId === p.id}
                  onClick={() => (setPotId(potId === p.id ? null : p.id), setTyping(false))}
                  className={`h-11 flex-none rounded-[22px] border-none px-4 text-[14px] font-medium whitespace-nowrap ${
                    potId === p.id ? "bg-inv text-invfg" : "bg-s2 text-fg"
                  }`}
                >
                  {p.name}
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={typing}
                onClick={() => (setTyping(!typing), setPotId(null))}
                className={`h-11 flex-none rounded-[22px] border-none px-4 text-[14px] font-medium whitespace-nowrap ${
                  typing ? "bg-inv text-invfg" : "bg-s2 text-fg"
                }`}
              >
                Type something
              </button>
            </div>
          )}
          {linkPot && (
            <span className="text-[13px] text-fg2">
              Paid-back money can go back into {pots.find((p) => p.id === linkPot)?.name}.
            </span>
          )}
          {(!pickPots || typing) && (
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Slice Atoms (emergency fund)"
              maxLength={80}
              aria-label="Goes to"
              className="field h-12! w-full text-[16px]!"
            />
          )}
        </div>
      )}

      {(serverError || (showErrors && (!nameOk || !titleOk || !amountOk))) && (
        <span role="alert" className="text-[13px] text-warn">
          {serverError ||
            (!nameOk ? "Add a name." : !titleOk ? "Add what it was for." : amountN > 0 ? "Amount can't be below what's paid back." : "Enter an amount above zero.")}
        </span>
      )}

      {item && item.repayments.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-hair pt-5">
          <FieldLabel>{item.direction === "they_owe" ? "Paid back so far" : "Paid so far"}</FieldLabel>
          <div className="flex flex-col">
            {item.repayments.map((r, i) => (
              <div key={r.id} className="flex items-center gap-3 py-2.5" style={{ borderTop: i ? "1px solid var(--color-hair)" : undefined }}>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-medium tabular-nums">{iouAmount(r.amount)}</span>
                  <span className="truncate text-[12.5px] text-fg3">
                    {shortDate(r.paid_on)}
                    {r.note ? ` · ${r.note}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeRepayment(r.id)}
                  disabled={delRepayment.isPending}
                  className="h-8 flex-none rounded-2xl border-none bg-s2 px-3 text-[13px] text-fg2 disabled:opacity-60"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {editing && (
        <button
          type="button"
          onClick={onDelete}
          disabled={del.isPending}
          className={`h-[46px] flex-none rounded-xl border-none text-[15px] font-medium transition-colors duration-200 disabled:opacity-60 ${
            confirming ? "bg-[#d0453c] text-white" : "bg-warnbg text-warn"
          }`}
        >
          {confirming ? "Tap again to delete" : "Delete entry"}
        </button>
      )}
    </Sheet>
  );
}
