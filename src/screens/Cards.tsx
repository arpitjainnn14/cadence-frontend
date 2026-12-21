import { useNavigate } from "react-router";
import type { PaymentMethod, Subscription } from "../api/types";
import { CardArt } from "../components/CardArt";
import { AppleLogo, Wordmark } from "../components/Wordmark";
import { PlusIcon } from "../components/Icons";
import { WalletSwitch } from "../components/WalletSwitch";
import { PlanCashButton } from "./PlanCashButton";
import { LoadError, Loading, ScreenHeader, SectionTitle } from "../components/ScreenHeader";
import { usePaymentLabels, usePaymentMethods, useSubscriptions } from "../data/queries";
import { cardLook, groupMethods, NETWORK_LABEL, type CardLook } from "../lib/cardStyle";
import { dualText, usageOf } from "../lib/money";
import { plural } from "../lib/format";
import { iouAmount } from "../lib/ious";
import { useUi } from "../ui/UiContext";
import { useIsDesktop } from "../ui/useIsDesktop";
import { useWidth } from "../ui/useWidth";

export function Cards() {
  const pms = usePaymentMethods();
  const labels = usePaymentLabels();
  const subs = useSubscriptions();
  const { openAddCard } = useUi();
  const navigate = useNavigate();
  const desk = useIsDesktop();
  const [stackRef, stackWidth] = useWidth<HTMLDivElement>();

  const { cards, upis, gifts } = groupMethods(pms.data ?? []);
  const all = subs.data ?? [];

  const header = (
    <ScreenHeader
      eyebrow={pms.data ? [
            plural(cards.length, "card", "cards"),
            plural(upis.length, "UPI app", "UPI apps"),
            ...(gifts.length ? [plural(gifts.length, "gift card", "gift cards")] : []),
          ].join(" · ") : " "}
      title="Wallet"
      right={
        <button
          type="button"
          onClick={() => openAddCard()}
          className="relative flex h-[34px] flex-none items-center gap-1.5 rounded-[17px] border-none bg-s2 px-[13px] text-[13px] font-medium text-fg before:absolute before:-inset-1.5 before:content-['']"
        >
          <PlusIcon size={13} weight={2.6} />
          Add
        </button>
      }
    />
  );
  const switcher = <WalletSwitch active="cards" extra={<PlanCashButton />} />;
  if (pms.isError) return <div className="flex flex-col gap-[22px]">{header}{switcher}<LoadError onRetry={() => pms.refetch()} /></div>;
  if (!pms.data) return <div className="flex flex-col gap-[22px]">{header}{switcher}<Loading /></div>;

  // On phones the cards stack like a wallet: each one covers the previous,
  // leaving a strip visible for the wordmark, card name and badge: 90px on a
  // 350px-wide card (the pastel wordmark is taller than the design's 62px strip
  // allowed). The card text scales with width, so the strip does too.
  const stack = !desk;
  const cardHeight = stackWidth / 1.586;
  const strip = (90 * stackWidth) / 350;
  const overlap = Math.max(0, Math.round(cardHeight - strip));
  const open = (p: PaymentMethod) => navigate(`/cards/${p.id}`);
  // Twin cards (same name, different network) look alike in the stack, where
  // the network mark is hidden under the next card, so name the network on
  // the second line: "Sapphiro · RuPay".
  const lookFor = (p: PaymentMethod): CardLook => {
    const look = cardLook(p);
    const twin = cards.some((o) => o.id !== p.id && o.display_name === p.display_name);
    if (!twin || !p.network) return look;
    return { ...look, name: [look.name, NETWORK_LABEL[p.network]].filter(Boolean).join(" · ") };
  };

  return (
    <div className="flex animate-screen-in flex-col gap-[22px]">
      {header}
      {switcher}
      {cards.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-hair2 px-4 py-9 text-center text-sm text-fg2">
          No cards yet. Add the ones you pay subscriptions with.
        </div>
      ) : (
        <div
          ref={stackRef}
          className={stack ? "flex flex-col" : "grid gap-[22px]"}
          style={desk ? { gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))" } : undefined}
        >
          {cards.map((p, i) => {
            const u = usageOf(p.id, all);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => open(p)}
                aria-label={labels.get(p.id) ?? p.display_name}
                className="relative block w-full border-none bg-transparent p-0 transition-transform duration-450 hover:-translate-y-2.5 active:scale-[0.98]"
                style={{ marginTop: stack && i ? -overlap : 0, transitionTimingFunction: "cubic-bezier(.3,1.3,.4,1)" }}
              >
                <CardArt look={lookFor(p)} badge={u.count ? `${dualText(u.monthly)}/mo` : undefined} />
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <SectionTitle>UPI AutoPay</SectionTitle>
        {upis.length === 0 ? (
          <div className="rounded-[18px] border border-dashed border-hair2 px-4 py-6 text-center text-sm text-fg2">No UPI apps yet.</div>
        ) : (
          <TileGrid items={upis} all={all} open={open} />
        )}
      </div>

      {gifts.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <SectionTitle>Gift cards</SectionTitle>
          <TileGrid items={gifts} all={all} open={open} />
        </div>
      )}
    </div>
  );
}

/** Small pastel tiles for UPI apps and gift cards. */
function TileGrid({ items, all, open }: { items: PaymentMethod[]; all: Subscription[]; open: (p: PaymentMethod) => void }) {
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
      {items.map((p) => {
        const look = cardLook(p);
        const u = usageOf(p.id, all);
        return (
          // A small pastel tile in the same style as the cards: the wordmark
          // in its brand colour, then what it pays for.
          <button
            key={p.id}
            type="button"
            onClick={() => open(p)}
            aria-label={p.display_name}
            className="flex min-h-[74px] flex-col justify-between gap-2.5 rounded-2xl border-none px-3.5 py-3 text-left transition-transform duration-200 active:scale-[0.98]"
            style={{
              background:
                look.logo === "apple"
                  ? "linear-gradient(135deg,#fbfbfd,#e9e9ee 55%,#f6f6f8)"
                  : `linear-gradient(180deg, rgba(255,255,255,0.28), rgba(255,255,255,0) 55%), ${look.bg}`,
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.65), 0 1px 2px rgba(0,0,0,0.12)",
            }}
          >
            {look.logo === "apple" ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <AppleLogo size={20} />
                <span className="truncate text-sm font-semibold text-[#1d1d1f]">Gift Card</span>
              </span>
            ) : (
              <Wordmark look={look} size={20} />
            )}
            {/* Two short lines, so a narrow tile never pushes the text past its edge. */}
            <span className="flex min-w-0 flex-col text-xs font-semibold leading-snug tabular-nums" style={{ color: look.sub }}>
              <span className="truncate">
                {p.balance !== null ? `${iouAmount(p.balance)} left` : u.count ? `${dualText(u.monthly)}/mo` : "Not used yet"}
              </span>
              {(u.count > 0 || p.balance !== null) && (
                <span className="truncate font-medium opacity-80">
                  {u.count ? plural(u.count, "subscription", "subscriptions") : "Not used yet"}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
