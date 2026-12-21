// A savings pot drawn like the Home wallet cards: a soft pastel face with a white sheen,
// the name and place on top, the total big, then a progress bar (when there is a target)
// and where the money is ("₹64,000 here · ₹31,000 lent out").
import type { Pot } from "../api/types";
import { potLook, potSubline, progressText } from "../lib/savings";
import { iouAmount } from "../lib/ious";

export function PotCard({ pot, big = false }: { pot: Pot; big?: boolean }) {
  const look = potLook(pot);
  const progress = progressText(pot);
  const lent = Number(pot.lent_out) > 0;
  return (
    <div
      className="flex w-full flex-col gap-2.5 rounded-[20px] px-[18px] py-4 text-left"
      style={{
        background: `linear-gradient(180deg, rgba(255,255,255,0.28), rgba(255,255,255,0) 55%), ${look.bg}`,
        color: look.ink,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.65), inset 0 0 0 1px rgba(0,0,0,0.04), 0 14px 28px -18px rgba(0,0,0,0.45), 0 2px 5px rgba(0,0,0,0.1)",
      }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className={`min-w-0 truncate font-bold tracking-[-0.02em] ${big ? "text-[20px]" : "text-[17px]"}`}>{pot.name}</span>
        {pot.place && (
          <span className="max-w-[45%] flex-none truncate text-[13px] font-semibold" style={{ color: look.sub }}>
            {pot.place}
          </span>
        )}
      </div>
      <span className={`font-bold tracking-[-0.04em] whitespace-nowrap tabular-nums ${big ? "text-[38px]" : "text-[30px]"} leading-none`}>
        {iouAmount(pot.total)}
      </span>
      {progress && pot.progress !== null && (
        <div className="flex flex-col gap-1.5">
          <div className="h-2 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.5)" }} role="progressbar" aria-valuenow={Math.round(pot.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to target">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(2, pot.progress * 100))}%`, background: look.ink, opacity: 0.75 }} />
          </div>
          <span className="text-[12.5px] font-semibold tabular-nums" style={{ color: look.sub }}>{progress}</span>
        </div>
      )}
      {lent && (
        <span className="text-[13px] font-semibold" style={{ color: look.sub }}>
          {potSubline(pot)}
        </span>
      )}
    </div>
  );
}
