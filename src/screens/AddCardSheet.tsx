// "Add": a credit card (bank, name, network, colour on a live drawn card), a
// UPI app (a grid of brand tiles) or a gift card (name and colour). We never
// ask for card numbers, CVV or expiry.
import { toNum } from "../lib/format";
import { useState } from "react";
import type { Network, PaymentMethod } from "../api/types";
import { CardArt } from "../components/CardArt";
import { Segmented } from "../components/Segmented";
import { FieldLabel, PrimaryButton, Sheet } from "../components/Sheet";
import { useAddCard, usePaymentMethods } from "../data/queries";
import {
  CARD_COLORS,
  cardLook,
  pastelOf,
  type CardLook,
} from "../lib/cardStyle";
import { UPI_APPS, hasUpiApp, upiPresets } from "../lib/upiApps";
import { useUi } from "../ui/UiContext";
import { UpiPicker } from "./UpiPicker";

type Net = Exclude<Network, null>;
type Tab = "card" | "upi" | "gift";

const APPLE = "Apple Gift Card";

export function AddCardSheet({ tab: initial = "card" }: { tab?: Tab }) {
  const { closeSheet, toast } = useUi();
  const add = useAddCard();
  const pms = usePaymentMethods();
  const [tab, setTab] = useState<Tab>(initial);
  const [upiPick, setUpiPick] = useState<string | null>(null);
  const [upiCustom, setUpiCustom] = useState("");
  const [giftName, setGiftName] = useState(APPLE);
  const [giftColor, setGiftColor] = useState<string | null>(null);
  const [giftBalance, setGiftBalance] = useState("");
  const [bank, setBank] = useState("");
  const [name, setName] = useState("");
  const [network, setNetwork] = useState<Net>("visa");
  const [color, setColor] = useState(CARD_COLORS[0]);
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState("");

  const look: CardLook = {
    kind: "card",
    bank: bank || "Bank",
    name: name || "Card name",
    network,
    ...pastelOf(color),
  };

  const upiName = (upiCustom.trim() || upiPick || "").trim();
  const presets = upiPresets(pms.data ?? []);

  function submit(form: FormData, toastText: (pm: PaymentMethod) => string) {
    add.mutate(form, {
      onSuccess: (pm) => {
        closeSheet();
        toast(toastText(pm));
      },
      onError: (err) => setError(err.message),
    });
  }

  function save() {
    setError("");
    const form = new FormData();
    if (tab === "card") {
      if (!bank.trim() || !name.trim()) return setShowErrors(true);
      form.append("type", "credit_card");
      form.append("bank", bank.trim());
      form.append("name", name.trim());
      form.append("network", network);
      form.append("color", color);
      return submit(form, (pm) => `${pm.display_name} added`);
    }
    if (tab === "upi") {
      if (!upiName) return setShowErrors(true);
      if (hasUpiApp(upiName, pms.data ?? [])) return setError(`${upiName} is already added`);
      const app = UPI_APPS.find((a) => a.name === upiName);
      form.append("type", "upi");
      form.append("name", upiName);
      if (app) form.append("color", app.color);
      return submit(
        form,
        (pm) => `${pm.display_name} added — UPI AutoPay ready`,
      );
    }
    if (!giftName.trim()) return setShowErrors(true);
    form.append("type", "gift_card");
    form.append("name", giftName.trim());
    if (giftColor) form.append("color", giftColor);
    if (toNum(giftBalance) > 0) form.append("balance", toNum(giftBalance).toFixed(2));
    submit(form, (pm) => `${pm.display_name} added 🎁`);
  }

  const giftLook = cardLook({
    id: "preview",
    type: "gift_card",
    bank: null,
    name: giftName.trim() || "Gift Card",
    network: null,
    display_name: giftName.trim() || "Gift Card",
    has_image: false,
    is_active: true,
    color: giftColor,
    balance: null,
  });

  const missing =
    tab === "card"
      ? !bank.trim() || !name.trim()
        ? "Add the bank and the card's name."
        : ""
      : tab === "upi"
        ? !upiName
          ? "Pick a UPI app, or type its name."
          : ""
        : !giftName.trim()
          ? "Give the gift card a name."
          : "";

  const border = (v: string) =>
    showErrors && !v.trim() ? "var(--color-warn)" : undefined;

  return (
    <Sheet
      title="Add"
      footer={
        <PrimaryButton type="button" onClick={save} disabled={add.isPending}>
          {add.isPending
            ? "Adding…"
            : tab === "card"
              ? "Add card"
              : tab === "upi"
                ? "Add UPI app"
                : "Add gift card"}
        </PrimaryButton>
      }
    >
      <Segmented<Tab>
        tone="inset"
        height={36}
        value={tab}
        onChange={(t) => {
          setTab(t);
          setShowErrors(false);
          setError("");
        }}
        options={[
          { value: "card", label: "Credit card" },
          { value: "upi", label: "UPI app" },
          { value: "gift", label: "Gift card" },
        ]}
      />
      {tab === "upi" && (
        <UpiPicker
          apps={presets}
          selected={upiCustom.trim() ? null : upiPick}
          custom={upiCustom}
          onSelect={(n) => {
            setUpiPick(n);
            setUpiCustom("");
          }}
          onCustom={setUpiCustom}
        />
      )}
      {tab === "gift" && (
        <>
          <div className="w-full max-w-[330px] self-center">
            <CardArt look={giftLook} />
          </div>
          <label className="flex flex-col gap-2">
            <FieldLabel>Name</FieldLabel>
            <input
              value={giftName}
              onChange={(e) => setGiftName(e.target.value)}
              placeholder={APPLE}
              className="field"
              style={{ borderColor: border(giftName) }}
            />
          </label>
          <label className="flex flex-col gap-2">
            <FieldLabel>Balance left (optional)</FieldLabel>
            <input
              inputMode="decimal"
              value={giftBalance}
              onChange={(e) => setGiftBalance(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="₹ you can still spend"
              aria-label="Balance"
              className="field"
            />
          </label>
          <div className="flex flex-col gap-2">
            <FieldLabel>Colour</FieldLabel>
            <Swatches value={giftColor} onChange={setGiftColor} />
          </div>
        </>
      )}
      {tab === "card" && (
        <>
          <div className="w-full max-w-[330px] self-center">
            <CardArt look={look} />
          </div>
          <label className="flex flex-col gap-2">
            <FieldLabel>Bank</FieldLabel>
            <input
              value={bank}
              onChange={(e) => setBank(e.target.value)}
              placeholder="e.g. Axis Bank"
              className="field"
              style={{ borderColor: border(bank) }}
            />
          </label>
          <label className="flex flex-col gap-2">
            <FieldLabel>Card name</FieldLabel>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Magnus"
              className="field"
              style={{ borderColor: border(name) }}
            />
          </label>
          <div className="flex flex-col gap-2">
            <FieldLabel>Network</FieldLabel>
            <Segmented<Net>
              tone="inset"
              height={36}
              value={network}
              onChange={setNetwork}
              options={[
                { value: "visa", label: "Visa" },
                { value: "mastercard", label: "Mastercard" },
                { value: "rupay", label: "RuPay" },
              ]}
            />
          </div>
          <div className="flex flex-col gap-2">
            <FieldLabel>Card colour</FieldLabel>
            <Swatches value={color} onChange={(c) => setColor(c)} />
          </div>
        </>
      )}
      {(error || (showErrors && missing)) && (
        <span role="alert" className="text-[13px] text-warn">
          {error || missing}
        </span>
      )}
    </Sheet>
  );
}

/** Colour swatches: the pastel a card gets from each colour, edged in its wordmark colour. */
function Swatches({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (c: string) => void;
}) {
  return (
    <div className="flex gap-2.5" role="radiogroup" aria-label="Colour">
      {CARD_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className="h-[34px] w-[34px] rounded-[17px] border-none transition-shadow duration-200"
          style={{
            background: pastelOf(c).bg,
            boxShadow:
              value === c
                ? `inset 0 0 0 2px ${pastelOf(c).ink}, 0 0 0 2px var(--color-s1), 0 0 0 4px var(--color-fg)`
                : `inset 0 0 0 2px ${pastelOf(c).ink}`,
          }}
        />
      ))}
    </div>
  );
}
