// Wallet › Pots: named savings places with a balance you update by hand.
import { Link } from "react-router";
import { PotCard } from "../components/PotCard";
import { PlusIcon } from "../components/Icons";
import { LoadError, Loading, ScreenHeader } from "../components/ScreenHeader";
import { WalletSwitch } from "../components/WalletSwitch";
import { usePots, useSavingsSummary } from "../data/queries";
import { plural } from "../lib/format";
import { savedLine } from "../lib/savings";
import { useUi } from "../ui/UiContext";
import { PlanCashButton } from "./PlanCashButton";

export function Pots() {
  const pots = usePots();
  const summary = useSavingsSummary();
  const { openPot } = useUi();

  const header = (
    <ScreenHeader
      eyebrow={pots.data ? plural(pots.data.length, "pot", "pots") : " "}
      title="Wallet"
      right={
        <button
          type="button"
          onClick={() => openPot()}
          className="relative flex h-[34px] flex-none items-center gap-1.5 rounded-[17px] border-none bg-s2 px-[13px] text-[13px] font-medium text-fg before:absolute before:-inset-1.5 before:content-['']"
        >
          <PlusIcon size={13} weight={2.6} />
          New pot
        </button>
      }
    />
  );
  const switcher = <WalletSwitch active="pots" extra={<PlanCashButton />} />;

  if (pots.isError) return <div className="flex flex-col gap-[22px]">{header}{switcher}<LoadError onRetry={() => pots.refetch()} /></div>;
  if (!pots.data) return <div className="flex flex-col gap-[22px]">{header}{switcher}<Loading /></div>;

  const [saved, returning] = summary.data && pots.data.length ? savedLine(summary.data).split(" · ") : [null, null];

  return (
    <div className="flex animate-screen-in flex-col gap-[22px]">
      {header}
      {switcher}
      {saved && (
        <p className="m-0 -mt-2 flex flex-wrap items-center gap-x-1.5 text-[14px] font-medium text-fg">
          <span className="tabular-nums">{saved}</span>
          {returning && (
            <>
              <span aria-hidden className="text-fg3">·</span>
              <span className="tabular-nums text-good">{returning}</span>
            </>
          )}
        </p>
      )}
      {pots.data.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-hair2 px-4 py-9 text-center text-sm text-fg2">
          No pots yet. Make one for money you set aside, like an emergency fund.
        </div>
      ) : (
        <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 290px), 1fr))" }}>
          {pots.data.map((p) => (
            <Link key={p.id} to={`/pots/${p.id}`} aria-label={`${p.name}, open`} className="block rounded-[20px] no-underline transition-transform duration-200 active:scale-[0.98]">
              <PotCard pot={p} />
            </Link>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => openPot()}
        className="h-12 self-center rounded-3xl border border-dashed border-hair2 bg-transparent px-6 text-sm font-medium text-fg2"
      >
        + New pot
      </button>
    </div>
  );
}
