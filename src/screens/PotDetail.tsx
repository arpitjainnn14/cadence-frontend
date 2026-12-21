// One pot: the total, the three ways to change its balance, what's lent out of it, and its history.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { ChevronLeft, ChevronRight } from "../components/Icons";
import { PersonAvatar } from "../components/PersonAvatar";
import { PotCard } from "../components/PotCard";
import { LoadError, Loading, SectionTitle } from "../components/ScreenHeader";
import { RowGroup } from "../components/SubRow";
import { useDeletePotEntry, useIouPeople, usePot } from "../data/queries";
import { shortDate, toNum } from "../lib/format";
import { iouAmount } from "../lib/ious";
import { entryAmount, entryTitle } from "../lib/savings";
import { useUi } from "../ui/UiContext";

export function PotDetail() {
  const { id } = useParams();
  const pot = usePot(id);
  const people = useIouPeople();
  const { openPot, openPotMoney, toast } = useUi();
  const delEntry = useDeletePotEntry();
  const [selected, setSelected] = useState<string | null>(null);

  const back = (
    <Link
      to="/pots"
      className="relative flex h-8 items-center gap-0.5 self-start rounded-2xl bg-s2 pr-3 pl-1.5 text-[13px] font-medium text-fg no-underline before:absolute before:-inset-1.5 before:content-['']"
    >
      <ChevronLeft size={17} />
      Pots
    </Link>
  );

  if (pot.isError) return <div className="flex flex-col gap-[22px]">{back}<LoadError onRetry={() => pot.refetch()} /></div>;
  if (!pot.data) return <div className="flex flex-col gap-[22px]">{back}<Loading /></div>;
  const p = pot.data;
  const personId = (name: string) => people.data?.find((x) => x.name === name)?.id;

  const removeEntry = (entryId: string) =>
    delEntry.mutate(entryId, {
      onSuccess: () => (setSelected(null), toast("Entry removed")),
      onError: () => toast("Couldn't remove it. Try again."),
    });

  const action = "h-11 min-w-0 rounded-xl border-none bg-s2 px-1 text-[13.5px] font-medium text-fg active:scale-[0.97] transition-transform duration-150";

  return (
    <div className="flex animate-screen-in flex-col gap-[22px]">
      <div className="flex items-center justify-between gap-3">
        {back}
        <button
          type="button"
          onClick={() => openPot(p)}
          className="relative h-8 rounded-2xl border-none bg-s2 px-3.5 text-[13px] font-medium text-fg before:absolute before:-inset-1.5 before:content-['']"
        >
          Edit
        </button>
      </div>

      <div className="grid items-start gap-7" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))" }}>
        <div className="flex flex-col gap-3.5">
          <div className="w-full max-w-[440px]">
            <PotCard pot={p} big />
          </div>
          <div className="grid max-w-[440px] grid-cols-3 gap-2">
            <button type="button" onClick={() => openPotMoney(p, "add")} className={action}>Add money</button>
            <button type="button" onClick={() => openPotMoney(p, "out")} className={action}>Take out</button>
            <button type="button" onClick={() => openPotMoney(p, "set")} className={action}>Set balance</button>
          </div>
          {p.note && <p className="m-0 max-w-[440px] text-[13.5px] text-fg2">{p.note}</p>}
        </div>

        <div className="flex flex-col gap-[22px]">
          {p.lent_items.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <SectionTitle right={<span className="text-sm font-semibold text-good tabular-nums">{iouAmount(p.lent_out)}</span>}>Lent out</SectionTitle>
              <RowGroup>
                {p.lent_items.map((l, i) => {
                  const pid = personId(l.person_name);
                  const inner = (
                    <>
                      {i > 0 && <div className="absolute top-0 right-0 left-[64px] h-px bg-hair" />}
                      <PersonAvatar name={l.person_name} size={36} />
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-[15px] font-medium">{l.person_name} · {l.title}</span>
                        <span className="text-[13px] text-good tabular-nums">{iouAmount(l.remaining)} · returning</span>
                      </div>
                      {pid && <ChevronRight size={16} className="flex-none text-fg3" />}
                    </>
                  );
                  const cls = "relative flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-fg no-underline";
                  return pid ? (
                    <Link key={l.iou_item_id} to={`/ious/${pid}`} className={`${cls} active:bg-s2`}>{inner}</Link>
                  ) : (
                    <div key={l.iou_item_id} className={cls}>{inner}</div>
                  );
                })}
              </RowGroup>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            <SectionTitle>History</SectionTitle>
            {p.entries.length ? (
              <RowGroup>
                {p.entries.map((e, i) => {
                  const manual = e.source === "manual";
                  const open = selected === e.id;
                  return (
                    <div key={e.id} className="relative">
                      {i > 0 && <div className="absolute top-0 right-0 left-4 h-px bg-hair" />}
                      <button
                        type="button"
                        disabled={!manual}
                        onClick={() => setSelected(open ? null : e.id)}
                        aria-expanded={manual ? open : undefined}
                        className="flex min-h-[56px] w-full items-center gap-3 border-none bg-transparent px-4 py-2.5 text-left text-fg disabled:opacity-100"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-[15px] font-medium">{entryTitle(e)}</span>
                          <span className="text-[12.5px] text-fg3">
                            {shortDate(e.happened_on)}
                            {e.source === "iou" ? " · from Paisa Vasool" : e.source === "plan" ? " · from a cash plan" : ""}
                          </span>
                        </div>
                        <span className={`flex-none text-[15px] font-semibold whitespace-nowrap tabular-nums ${toNum(e.amount) < 0 ? "text-fg" : "text-good"}`}>
                          {entryAmount(e.amount)}
                        </span>
                      </button>
                      {open && (
                        <div className="flex animate-fade-in justify-end px-4 pb-3">
                          <button
                            type="button"
                            onClick={() => removeEntry(e.id)}
                            disabled={delEntry.isPending}
                            className="h-11 rounded-xl border-none bg-warnbg px-4 text-[13.5px] font-medium text-warn disabled:opacity-60"
                          >
                            Remove this entry
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </RowGroup>
            ) : (
              <div className="rounded-[18px] border border-dashed border-hair2 px-4 py-9 text-center text-sm text-fg2">
                No history yet. Add money to start it.
              </div>
            )}
            <p className="m-0 px-1 text-[12.5px] text-fg3">Tap one you added by hand to remove it. Entries from Paisa Vasool or a plan are undone there.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
