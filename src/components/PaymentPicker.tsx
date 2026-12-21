// "Paid with" field: the chosen card as a small drawn card, tap to open a strip
// of every card, UPI app and gift card. Same look as in the subscription sheet.
import { useState } from "react";
import type { PaymentMethod } from "../api/types";
import { usePaymentLabels, usePaymentMethods } from "../data/queries";
import { NETWORK_LABEL, cardLook } from "../lib/cardStyle";
import { CardArt } from "./CardArt";
import { ChevronRight } from "./Icons";
import { FieldLabel } from "./Sheet";

interface Props {
  value: string | null;
  onChange: (id: string | null) => void;
  /** Shown when nothing is chosen. */
  emptyHint: string;
  label?: string;
}

export function PaymentPicker({ value, onChange, emptyHint, label = "Paid with" }: Props) {
  const [open, setOpen] = useState(false);
  const pms = usePaymentMethods().data ?? [];
  const labels = usePaymentLabels();
  const pm = pms.find((p) => p.id === value);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between">
        <FieldLabel>{label}</FieldLabel>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="relative h-[30px] rounded-[15px] border-none bg-s2 px-3 text-[13px] font-medium text-fg before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']"
        >
          {open ? "Done" : pm ? "Change" : "Choose"}
        </button>
      </div>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex animate-fade-in items-center gap-3.5 rounded-2xl border-none bg-bg py-2.5 pr-3.5 pl-2.5 text-left text-inherit shadow-[inset_0_0_0_1px_var(--color-hair2)] transition-transform duration-300 active:scale-[0.98]"
        >
          <div className="w-[84px] flex-none">
            {pm ? <CardArt look={cardLook(pm)} /> : <div className="aspect-[1.586] rounded-[5px] border border-dashed border-hair2" />}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <span className="truncate text-[15px] font-semibold">{pm ? (labels.get(pm.id) ?? pm.display_name) : "Not set"}</span>
            <span className="truncate text-[13px] text-fg2">
              {pm ? (pm.type === "upi" ? "UPI" : pm.type === "gift_card" ? "Gift card" : cardDetail(pm, labels.get(pm.id) ?? pm.display_name)) : emptyHint}
            </span>
          </div>
          <ChevronRight size={16} className="flex-none text-fg3" />
        </button>
      ) : (
        <div className="-mx-5 flex animate-fade-in snap-x snap-proximity gap-3 overflow-x-auto px-5 py-1.5">
          {pms.length === 0 && <span className="py-3 text-[13px] text-fg2">No cards yet. Add one from the Cards tab.</span>}
          {pms.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => (onChange(p.id), setOpen(false))}
              aria-label={labels.get(p.id) ?? p.display_name}
              aria-pressed={value === p.id}
              className="w-[150px] flex-none snap-start border-none bg-transparent p-0 transition-opacity duration-200"
              style={{ opacity: value === p.id ? 1 : 0.6 }}
            >
              <CardArt look={cardLook(p)} selected={value === p.id} />
            </button>
          ))}
          {value && (
            <button
              type="button"
              onClick={() => (onChange(null), setOpen(false))}
              className="grid w-[110px] flex-none place-items-center rounded-[7px] border border-dashed border-hair2 bg-transparent text-[13px] text-fg2"
            >
              None
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function cardDetail(pm: PaymentMethod, label: string): string {
  const said = label.toLowerCase();
  const network = NETWORK_LABEL[pm.network ?? ""];
  const parts = [network, pm.bank].filter((x): x is string => !!x && !said.includes(x.toLowerCase()));
  return parts.length ? parts.join(" · ") : "Credit card";
}
