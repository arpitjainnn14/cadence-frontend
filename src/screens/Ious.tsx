// IOUs tab: everyone you lend to or borrow from, with a running balance.
import { Link } from "react-router";
import type { IouPerson } from "../api/types";
import { ChevronRight, PlusIcon } from "../components/Icons";
import { PersonAvatar } from "../components/PersonAvatar";
import { LoadError, Loading, ScreenHeader } from "../components/ScreenHeader";
import { RowGroup } from "../components/SubRow";
import { useIouPeople, useIouSummary } from "../data/queries";
import { shortDate, toNum } from "../lib/format";
import { balanceLine, dueState, iouAmount } from "../lib/ious";
import { useUi } from "../ui/UiContext";

/** Green when they owe you, amber when you owe them, quiet when even or settled. */
export const balanceTone = (p: IouPerson) =>
  toNum(p.net) > 0 ? "text-good" : toNum(p.net) < 0 ? "text-warn" : "text-fg2";

export function Ious() {
  const people = useIouPeople();
  const summary = useIouSummary();
  const { openIou } = useUi();

  const header = (
    <ScreenHeader
      eyebrow={
        summary.data ? `To collect ${iouAmount(summary.data.you_get)} · To pay ${iouAmount(summary.data.you_give)}` : " "
      }
      title="Paisa Vasool"
      right={
        <button
          type="button"
          onClick={() => openIou()}
          className="relative flex h-[34px] flex-none items-center gap-1.5 rounded-[17px] border-none bg-s2 px-[13px] text-[13px] font-medium text-fg before:absolute before:-inset-1.5 before:content-['']"
        >
          <PlusIcon size={13} weight={2.6} />
          Add
        </button>
      }
    />
  );

  if (people.isError) return <div className="flex flex-col gap-[22px]">{header}<LoadError onRetry={() => people.refetch()} /></div>;
  if (!people.data) return <div className="flex flex-col gap-[22px]">{header}<Loading /></div>;

  return (
    <div className="flex animate-screen-in flex-col gap-[22px]">
      {header}
      {people.data.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-hair2 px-4 py-9 text-center text-sm text-fg2">
          Nothing owed either way. Add who owes whom.
        </div>
      ) : (
        <div className="w-full max-w-[720px]">
          <RowGroup>
            {people.data.map((p, i) => (
              <PersonRow key={p.id} person={p} divider={i > 0} />
            ))}
          </RowGroup>
        </div>
      )}
    </div>
  );
}

function PersonRow({ person: p, divider }: { person: IouPerson; divider: boolean }) {
  const due = p.next_due_on ? dueState(p.next_due_on) : null;
  return (
    <Link
      to={`/ious/${p.id}`}
      className="relative flex w-full items-center gap-3.5 bg-transparent px-4 py-3 text-fg no-underline transition-[background,transform] duration-150 hover:bg-s2 active:scale-[0.985] active:bg-s2"
      style={{ transitionTimingFunction: "cubic-bezier(.3,1.5,.4,1)" }}
    >
      {divider && <div className="absolute top-0 right-0 left-[72px] h-px bg-hair" />}
      <PersonAvatar name={p.name} />
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-base font-medium tracking-[-0.01em]">{p.name}</span>
          {p.next_due_on && (
            <span
              className={`flex-none rounded-full px-[7px] py-0.5 text-[11px] font-medium whitespace-nowrap ${
                due === "later" ? "bg-s3 text-fg2" : "bg-warnbg text-warn"
              }`}
            >
              {due === "overdue" ? "overdue · " : "due "}
              {shortDate(p.next_due_on)}
            </span>
          )}
        </div>
        <span className={`truncate text-[13.5px] ${balanceTone(p)}`}>{balanceLine(p)}</span>
      </div>
      <ChevronRight size={16} className="flex-none text-fg3" />
    </Link>
  );
}
