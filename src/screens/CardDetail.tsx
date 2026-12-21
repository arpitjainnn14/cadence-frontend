import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { CardArt } from "../components/CardArt";
import { ChevronLeft } from "../components/Icons";
import { Loading, SectionTitle } from "../components/ScreenHeader";
import { RowGroup, SubRow } from "../components/SubRow";
import { subscriptionRow } from "../components/rowProps";
import { usePaymentLabels, usePaymentMethods, useRemoveCard, useSubscriptions, useUpdateCard } from "../data/queries";
import { iouAmount } from "../lib/ious";
import { FieldLabel } from "../components/Sheet";
import { cardLook, removedToast } from "../lib/cardStyle";
import { toNum } from "../lib/format";
import { monthlyTotals, scaleDual } from "../lib/money";
import { DualAmount } from "../components/DualAmount";
import { useUi } from "../ui/UiContext";

const STATUS_ORDER = { active: 0, paused: 1, cancelled: 2 } as const;

export function CardDetail() {
  const { id } = useParams();
  const pms = usePaymentMethods();
  const labels = usePaymentLabels();
  const subs = useSubscriptions();
  const { openSubscription, toast } = useUi();
  const navigate = useNavigate();
  const removeCard = useRemoveCard();
  const [confirming, setConfirming] = useState(false);
  // The red "tap again" state lapses after 3 s.
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 3000);
    return () => clearTimeout(t);
  }, [confirming]);

  const back = (
    <Link
      to="/cards"
      className="relative flex h-8 items-center gap-0.5 self-start rounded-2xl bg-s2 pr-3 pl-1.5 text-[13px] font-medium text-fg no-underline before:absolute before:-inset-1.5 before:content-['']"
    >
      <ChevronLeft size={17} />
      Wallet
    </Link>
  );

  if (!pms.data || !subs.data) return <div className="flex flex-col gap-[22px]">{back}<Loading /></div>;
  const pm = pms.data.find((p) => p.id === id);
  if (!pm) {
    return (
      <div className="flex flex-col gap-[22px]">
        {back}
        <p className="text-fg2">This card isn't available any more.</p>
      </div>
    );
  }

  const rows = subs.data
    .filter((s) => s.payment_method_id === pm.id)
    // Active first; within a status, ₹ subscriptions by cost, then $ ones (never compared across currencies).
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        (a.currency !== b.currency ? (a.currency === "INR" ? -1 : 1) : toNum(b.yearly_amount) - toNum(a.yearly_amount)),
    );
  const monthly = monthlyTotals(rows);
  const noun = pm.type === "upi" ? "app" : pm.type === "gift_card" ? "gift card" : "card";
  const remove = () => {
    if (!confirming) return setConfirming(true);
    const name = labels.get(pm.id) ?? pm.display_name;
    removeCard.mutate(pm.id, {
      // Leave this screen right away (the refresh runs in the hook), so a removed method never renders as "not found".
      onSuccess: (res) => {
        navigate("/cards");
        toast(removedToast(name, res.unlinked_subscriptions));
      },
      onError: () => toast("Couldn't remove it. Try again."),
    });
  };
  const activeCount = rows.filter((s) => s.status === "active").length;

  return (
    <div className="flex animate-screen-in flex-col gap-[22px]">
      {back}
      <div className="grid items-start gap-7" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))" }}>
        <div className="flex flex-col gap-3.5">
          <div className="w-full max-w-[440px]">
            <CardArt look={cardLook(pm)} />
          </div>
          {pm.type === "gift_card" && <GiftBalance id={pm.id} balance={pm.balance} />}
          <div className="grid max-w-[440px] grid-cols-3 gap-2">
            {[
              { label: "Monthly", value: <DualAmount d={monthly} /> },
              { label: "Yearly", value: <DualAmount d={scaleDual(monthly, 12)} /> },
              { label: "Active", value: String(activeCount) },
            ].map((st) => (
              <div key={st.label} className="flex flex-col gap-[5px] rounded-[14px] bg-s1 px-3.5 py-3 shadow-lift">
                <span className="text-xs text-fg2">{st.label}</span>
                <span className="text-lg font-semibold tracking-[-0.03em] whitespace-nowrap tabular-nums">{st.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <SectionTitle
            right={
              <button
                type="button"
                onClick={() => openSubscription(undefined, { payment_method_id: pm.id })}
                className="border-none bg-transparent p-0 text-sm text-fg2"
              >
                Add here
              </button>
            }
          >
            Billed to {labels.get(pm.id) ?? pm.display_name}
          </SectionTitle>
          {rows.length ? (
            <RowGroup>
              {rows.map((s, i) => (
                <SubRow key={s.id} {...subscriptionRow(s, pm, { divider: i > 0, onClick: () => openSubscription(s), showCard: false, label: labels.get(pm.id) })} />
              ))}
            </RowGroup>
          ) : (
            <div className="rounded-[18px] border border-dashed border-hair2 px-4 py-9 text-center text-sm text-fg2">
              Nothing is billed to this one yet.
            </div>
          )}
          <button
            type="button"
            onClick={remove}
            disabled={removeCard.isPending}
            className={`mt-3 h-11 self-start rounded-[22px] border-none px-5 text-sm font-medium transition-colors duration-200 ${
              confirming ? "bg-[#d0453c] text-white" : "bg-s2 text-fg2"
            }`}
          >
            {confirming ? "Tap again to remove" : `Remove this ${noun}`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** What is left on a gift card. Typed in by the owner; Cadence doesn't subtract charges. */
function GiftBalance({ id, balance }: { id: string; balance: string | null }) {
  const update = useUpdateCard();
  const { toast } = useUi();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const start = () => (setValue(balance === null ? "" : String(toNum(balance))), setEditing(true));
  const save = () => {
    const n = toNum(value);
    update.mutate(
      { id, patch: { balance: value.trim() === "" ? null : n.toFixed(2) } },
      {
        onSuccess: () => (setEditing(false), toast(value.trim() === "" ? "Balance cleared" : `Balance set to ${iouAmount(n)}`)),
        onError: () => toast("Couldn't save the balance. Try again."),
      },
    );
  };
  return (
    <div className="flex max-w-[440px] flex-col gap-2 rounded-[14px] bg-s1 px-3.5 py-3 shadow-lift">
      {editing ? (
        <>
          <FieldLabel>What's left on the card</FieldLabel>
          <div className="flex items-center gap-2">
            <input
              autoFocus
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="₹ 0"
              aria-label="Balance"
              className="field h-11! min-w-0 flex-1 text-[16px]!"
            />
            <button type="button" onClick={save} disabled={update.isPending} className="h-11 flex-none rounded-xl border-none bg-inv px-4 text-[14px] font-semibold text-invfg disabled:opacity-60">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="h-11 flex-none rounded-xl border-none bg-s2 px-3 text-[14px] text-fg2">
              Cancel
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-[3px]">
            <span className="text-xs text-fg2">Balance left</span>
            <span className="text-lg font-semibold tracking-[-0.03em] tabular-nums">{balance === null ? "Not set" : iouAmount(balance)}</span>
          </div>
          <button type="button" onClick={start} className="h-11 flex-none rounded-xl border-none bg-s2 px-4 text-[14px] font-medium text-fg">
            {balance === null ? "Set balance" : "Update"}
          </button>
        </div>
      )}
    </div>
  );
}
