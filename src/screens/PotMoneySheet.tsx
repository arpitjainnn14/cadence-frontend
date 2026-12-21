// Add money to a pot, take money out, or set the balance to what it really is now.
import { useState } from "react";
import { ApiError } from "../api/client";
import type { Pot } from "../api/types";
import { FieldLabel, PrimaryButton, Sheet } from "../components/Sheet";
import { useAddPotEntry, useSetPotBalance } from "../data/queries";
import { toIso, today, toNum } from "../lib/format";
import { iouAmount } from "../lib/ious";
import { entryAmount } from "../lib/savings";
import { useUi, type PotMoneyMode } from "../ui/UiContext";

const TITLE: Record<PotMoneyMode, string> = { add: "Add money", out: "Take out", set: "Set balance" };

export function PotMoneySheet({ pot, mode }: { pot: Pot; mode: PotMoneyMode }) {
  const { closeSheet, toast } = useUi();
  const addEntry = useAddPotEntry();
  const setBalance = useSetPotBalance();
  const here = toNum(pot.balance);
  const [amount, setAmount] = useState(mode === "set" ? String(here) : "");
  const [on, setOn] = useState(toIso(today()));
  const [note, setNote] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState("");

  const n = toNum(amount);
  const ok = mode === "set" ? amount !== "" && n >= 0 : n > 0 && (mode !== "out" || n <= here);
  const diff = Math.round((n - here) * 100) / 100;
  const pending = addEntry.isPending || setBalance.isPending;
  const border = (good: boolean) => (showErrors && !good ? "var(--color-warn)" : "var(--color-hair2)");

  function onSave() {
    if (!ok) return setShowErrors(true);
    const done = (text: string) => ({
      onSuccess: () => (closeSheet(), toast(text)),
      onError: (err: unknown) => setServerError(err instanceof ApiError ? err.message : "Couldn't save. Try again."),
    });
    if (mode === "set") {
      setBalance.mutate({ id: pot.id, body: { balance: n.toFixed(2), happened_on: on } }, done(diff === 0 ? "Balance unchanged" : `${pot.name} is now ${iouAmount(n)}`));
    } else {
      const signed = mode === "out" ? -n : n;
      addEntry.mutate(
        { id: pot.id, body: { amount: signed.toFixed(2), happened_on: on, note: note.trim() || null } },
        done(mode === "add" ? `Added ${iouAmount(n)} to ${pot.name}` : `Took ${iouAmount(n)} out of ${pot.name}`),
      );
    }
  }

  const cta = mode === "set" ? "Set balance" : mode === "add" ? (n > 0 ? `Add ${iouAmount(n)}` : "Add") : n > 0 ? `Take out ${iouAmount(n)}` : "Take out";

  return (
    <Sheet
      title={TITLE[mode]}
      footer={
        <PrimaryButton type="button" onClick={onSave} disabled={pending}>
          {pending ? "Saving…" : cta}
        </PrimaryButton>
      }
    >
      <div className="flex flex-col gap-1">
        <span className="text-[17px] font-semibold tracking-[-0.02em]">{pot.name}</span>
        <span className="text-[14px] text-fg2">
          {iouAmount(pot.balance)} here{pot.place ? ` in ${pot.place}` : ""}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <FieldLabel>{mode === "set" ? "What's in it now" : mode === "add" ? "How much you're adding" : "How much you're taking out"}</FieldLabel>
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
        {mode === "set" && amount !== "" && (
          <span className="text-[13px] text-fg2">{diff === 0 ? "Same as now." : `That's ${entryAmount(diff.toFixed(2))} from what it shows now.`}</span>
        )}
        {showErrors && !ok && (
          <span className="text-[13px] text-warn">
            {mode === "out" && n > here ? `Only ${iouAmount(here)} is in it.` : "Enter an amount."}
          </span>
        )}
      </div>

      <label className="flex flex-col gap-2">
        <FieldLabel>Date</FieldLabel>
        <input
          type="date"
          value={on}
          onChange={(e) => setOn(e.target.value || toIso(today()))}
          className="field h-12! w-full min-w-0 px-3! text-[15px]!"
        />
      </label>

      {mode !== "set" && (
        <label className="flex flex-col gap-2">
          <FieldLabel>Note (optional)</FieldLabel>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={mode === "add" ? "e.g. Salary top-up" : "e.g. Hospital bill"}
            maxLength={200}
            className="field h-12! w-full text-[16px]!"
          />
        </label>
      )}

      {serverError && (
        <span role="alert" className="text-[13px] text-warn">
          {serverError}
        </span>
      )}
    </Sheet>
  );
}
