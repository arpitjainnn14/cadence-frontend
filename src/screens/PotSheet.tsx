// New / edit a savings pot: name, where it is, colour, optional target (and an opening balance for a new one).
import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError } from "../api/client";
import type { Pot } from "../api/types";
import { PotCard } from "../components/PotCard";
import { Swatches } from "../components/Swatches";
import { FieldLabel, PrimaryButton, Sheet } from "../components/Sheet";
import { useDeletePot, useSavePot } from "../data/queries";
import { toNum } from "../lib/format";
import { CARD_COLORS } from "../lib/cardStyle";
import { useUi } from "../ui/UiContext";

export function PotSheet({ editing }: { editing?: Pot }) {
  const { closeSheet, toast } = useUi();
  const navigate = useNavigate();
  const save = useSavePot();
  const del = useDeletePot();
  const [name, setName] = useState(editing?.name ?? "");
  const [place, setPlace] = useState(editing?.place ?? "");
  const [color, setColor] = useState<string>(editing?.color ?? CARD_COLORS[1]);
  const [target, setTarget] = useState(editing?.target ? String(toNum(editing.target)) : "");
  const [opening, setOpening] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState("");
  const [confirming, setConfirming] = useState(false);

  const nameOk = name.trim().length >= 1 && name.trim().length <= 60;
  const border = (ok: boolean) => (showErrors && !ok ? "var(--color-warn)" : "var(--color-hair2)");
  const money = (v: string) => v.replace(/[^0-9.]/g, "");

  function onSave() {
    if (!nameOk) return setShowErrors(true);
    const common = {
      name: name.trim(),
      place: place.trim() || null,
      color,
      target: toNum(target) > 0 ? toNum(target).toFixed(2) : null,
    };
    const body = editing ? common : { ...common, opening_balance: toNum(opening) > 0 ? toNum(opening).toFixed(2) : null };
    save.mutate(
      { id: editing?.id, body },
      {
        onSuccess: (p) => {
          closeSheet();
          if (!editing) navigate(`/pots/${p.id}`);
        },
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
        navigate("/pots", { replace: true });
        toast(`${editing.name} deleted`);
      },
      onError: () => setServerError("Couldn't delete. Try again."),
    });
  }

  const preview: Pot = {
    id: "preview", name: name.trim() || "New pot", place: place.trim() || null, color,
    target: toNum(target) > 0 ? toNum(target).toFixed(2) : null, note: null,
    balance: editing?.balance ?? (toNum(opening) || 0).toFixed(2), lent_out: editing?.lent_out ?? "0.00",
    total: editing?.total ?? (toNum(opening) || 0).toFixed(2), lent_items: editing?.lent_items ?? [],
    progress: toNum(target) > 0 ? (toNum(editing?.total ?? opening) || 0) / toNum(target) : null,
  };

  return (
    <Sheet
      title={editing ? "Edit pot" : "New pot"}
      footer={
        <PrimaryButton type="button" onClick={onSave} disabled={save.isPending}>
          {save.isPending ? "Saving…" : editing ? "Save changes" : "Add pot"}
        </PrimaryButton>
      }
    >
      <div className="w-full max-w-[330px] self-center">
        <PotCard pot={preview} />
      </div>

      <label className="flex flex-col gap-2">
        <FieldLabel>Name</FieldLabel>
        <input
          value={name}
          onChange={(e) => (setServerError(""), setName(e.target.value))}
          placeholder="e.g. Emergency fund"
          maxLength={60}
          autoComplete="off"
          className="field h-12! w-full text-[16px]!"
          style={{ borderColor: border(nameOk) }}
        />
      </label>

      <label className="flex flex-col gap-2">
        <FieldLabel>Where it is (optional)</FieldLabel>
        <input
          value={place}
          onChange={(e) => setPlace(e.target.value)}
          placeholder="e.g. Slice Atoms"
          maxLength={60}
          autoComplete="off"
          className="field h-12! w-full text-[16px]!"
        />
      </label>

      {!editing && (
        <label className="flex flex-col gap-2">
          <FieldLabel>Already in it (optional)</FieldLabel>
          <input
            inputMode="decimal"
            value={opening}
            onChange={(e) => setOpening(money(e.target.value))}
            placeholder="₹ 0"
            aria-label="Opening balance"
            className="field h-12! w-full text-[16px]!"
          />
        </label>
      )}

      <label className="flex flex-col gap-2">
        <FieldLabel>Target (optional)</FieldLabel>
        <input
          inputMode="decimal"
          value={target}
          onChange={(e) => setTarget(money(e.target.value))}
          placeholder="₹ goal, shows a progress bar"
          aria-label="Target"
          className="field h-12! w-full text-[16px]!"
        />
      </label>

      <div className="flex flex-col gap-2">
        <FieldLabel>Colour</FieldLabel>
        <Swatches value={color} onChange={setColor} />
      </div>

      {(serverError || (showErrors && !nameOk)) && (
        <span role="alert" className="text-[13px] text-warn">
          {serverError || "Give the pot a name."}
        </span>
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
          {confirming ? "Tap again to delete" : "Delete pot"}
        </button>
      )}
      {editing && confirming && editing.lent_items.length > 0 && (
        <span className="-mt-3 text-[13px] text-fg2">
          Money lent out stays in Paisa Vasool; it just won't point to this pot any more.
        </span>
      )}
    </Sheet>
  );
}
