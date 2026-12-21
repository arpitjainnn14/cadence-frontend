// Record a repayment: "Papa paid back ₹5,000" (they owe you) or "You paid Aman ₹800" (you owe them).
import { useState } from "react";
import { ApiError } from "../api/client";
import type { IouItem } from "../api/types";
import { FieldLabel, PrimaryButton, Sheet } from "../components/Sheet";
import { Switch } from "../components/Switch";
import { useAddIouRepayment, usePots } from "../data/queries";
import { toIso, today, toNum } from "../lib/format";
import { iouAmount, repaymentLine } from "../lib/ious";
import { useUi } from "../ui/UiContext";

export function RepaySheet({ item, personName }: { item: IouItem; personName: string }) {
  const { closeSheet, toast } = useUi();
  const add = useAddIouRepayment();
  const pot = usePots().data?.find((p) => p.id === item.savings_pot_id);
  const [toPot, setToPot] = useState(true);
  const remaining = toNum(item.remaining);
  const get = item.direction === "they_owe";
  const [amount, setAmount] = useState(String(remaining));
  const [paidOn, setPaidOn] = useState(toIso(today()));
  const [note, setNote] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState("");

  const n = toNum(amount);
  const ok = n > 0 && n <= remaining;
  const border = (good: boolean) => (showErrors && !good ? "var(--color-warn)" : "var(--color-hair2)");

  function onSave() {
    if (!ok) return setShowErrors(true);
    add.mutate(
      { itemId: item.id, body: { amount: n.toFixed(2), paid_on: paidOn, note: note.trim() || null, ...(pot && get ? { to_pot: toPot } : {}) } },
      {
        onSuccess: () => {
          closeSheet();
          toast(repaymentLine(personName, item.direction, n) + (pot && get && toPot ? ` · added to ${pot.name}` : ""));
        },
        onError: (err) => setServerError(err instanceof ApiError ? err.message : "Couldn't save. Try again."),
      },
    );
  }

  return (
    <Sheet
      title={get ? "Paid back" : "You paid"}
      footer={
        <PrimaryButton type="button" onClick={onSave} disabled={add.isPending}>
          {add.isPending ? "Saving…" : "Record"}
        </PrimaryButton>
      }
    >
      <div className="flex flex-col gap-1">
        <span className="text-[17px] font-semibold tracking-[-0.02em]">{item.title}</span>
        <span className="text-[14px] text-fg2">
          {get ? `${personName} owes you` : `You owe ${personName}`} {iouAmount(remaining)}
          {toNum(item.repaid) > 0 ? ` of ${iouAmount(item.amount)}` : ""}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <FieldLabel>{get ? "How much they paid back" : "How much you paid"}</FieldLabel>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[26px] font-semibold text-fg3">₹</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => (setServerError(""), setAmount(e.target.value.replace(/[^0-9.]/g, "")))}
            placeholder="0"
            aria-label="Amount"
            className="field h-16! w-full rounded-2xl! pl-[42px]! text-[30px]! font-semibold tracking-[-0.04em] tabular-nums"
            style={{ borderColor: border(ok) }}
          />
        </div>
        {showErrors && !ok && (
          <span className="text-[13px] text-warn">
            {n > remaining ? `That's more than the ${iouAmount(remaining)} that remains.` : "Enter an amount above zero."}
          </span>
        )}
      </div>

      <label className="flex flex-col gap-2">
        <FieldLabel>Date</FieldLabel>
        <input
          type="date"
          value={paidOn}
          onChange={(e) => setPaidOn(e.target.value || toIso(today()))}
          className="field h-12! w-full min-w-0 px-3! text-[15px]!"
        />
      </label>

      <label className="flex flex-col gap-2">
        <FieldLabel>Note (optional)</FieldLabel>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. UPI, cash"
          maxLength={200}
          className="field h-12! w-full text-[16px]!"
        />
      </label>

      {pot && get && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-s2 py-1 pr-1.5 pl-4">
          <div className="flex min-w-0 flex-col gap-0.5 py-2">
            <span className="text-[15px] font-medium">Add to {pot.name}</span>
            <span className="text-[12.5px] text-fg2">{toPot ? "It goes back into the pot too." : "Only recorded here."}</span>
          </div>
          <Switch on={toPot} onChange={setToPot} label={`Add to ${pot.name}`} />
        </div>
      )}

      {serverError && (
        <span role="alert" className="text-[13px] text-warn">
          {serverError}
        </span>
      )}
    </Sheet>
  );
}
