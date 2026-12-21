// One person's IOUs: what's open (with part-repayments), what's settled, and the actions.
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { IouItem, IouPersonDetail } from "../api/types";
import { CardThumb } from "../components/CardArt";
import { ChevronLeft } from "../components/Icons";
import { PersonAvatar } from "../components/PersonAvatar";
import { LoadError, Loading, SectionTitle } from "../components/ScreenHeader";
import { RowGroup } from "../components/SubRow";
import { useDeleteIouPerson, useIouPerson, usePaymentLabels, usePaymentMethodMap, usePots } from "../data/queries";
import { thumbBg } from "../lib/cardStyle";
import { plural, shortDate, toNum } from "../lib/format";
import { balanceLine, dueState, iouAmount } from "../lib/ious";
import { useUi } from "../ui/UiContext";
import { balanceTone } from "./Ious";

export function IouPerson() {
  const { id } = useParams();
  const person = useIouPerson(id);
  const { openIou, toast } = useUi();
  const navigate = useNavigate();
  const del = useDeleteIouPerson();
  const [confirming, setConfirming] = useState(false);
  // The red "tap again" state lapses after 3 s (same as Remove card).
  useEffect(() => {
    if (!confirming) return;
    const t = setTimeout(() => setConfirming(false), 3000);
    return () => clearTimeout(t);
  }, [confirming]);

  const back = (
    <Link
      to="/ious"
      className="relative flex h-8 items-center gap-0.5 self-start rounded-2xl bg-s2 pr-3 pl-1.5 text-[13px] font-medium text-fg no-underline before:absolute before:-inset-1.5 before:content-['']"
    >
      <ChevronLeft size={17} />
      Vasool
    </Link>
  );

  if (person.isError) return <div className="flex flex-col gap-[22px]">{back}<LoadError onRetry={() => person.refetch()} /></div>;
  if (!person.data) return <div className="flex flex-col gap-[22px]">{back}<Loading /></div>;
  const p = person.data;
  const open = p.items.filter((i) => !i.settled);
  const settled = p.items.filter((i) => i.settled);

  const remove = () => {
    if (!confirming) return setConfirming(true);
    del.mutate(p.id, {
      onSuccess: (res) => {
        navigate("/ious");
        toast(`${p.name} removed${res.deleted_items ? ` · ${plural(res.deleted_items, "item", "items")} deleted` : ""}`);
      },
      onError: () => toast("Couldn't remove them. Try again."),
    });
  };

  return (
    <div className="flex animate-screen-in flex-col gap-[22px]">
      {back}
      <div className="flex items-center gap-4">
        <PersonAvatar name={p.name} size={56} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="m-0 truncate text-[28px] leading-[1.15] font-bold tracking-[-0.035em]">{p.name}</h1>
          <span className={`text-[15px] font-medium ${balanceTone(p)}`}>{balanceLine(p)}</span>
        </div>
      </div>

      <div className="flex w-full max-w-[720px] flex-col gap-[22px]">
        <div className="flex flex-col gap-2.5">
          <SectionTitle
            right={
              <button
                type="button"
                onClick={() => openIou(undefined, { personId: p.id, personName: p.name })}
                className="relative border-none bg-transparent p-0 text-sm text-fg2 before:absolute before:-inset-x-2 before:-inset-y-4 before:content-['']"
              >
                Add here
              </button>
            }
          >
            Open
          </SectionTitle>
          {open.length ? (
            <RowGroup>
              {open.map((it, i) => (
                <ItemRow key={it.id} item={it} person={p} divider={i > 0} />
              ))}
            </RowGroup>
          ) : (
            <div className="rounded-[18px] border border-dashed border-hair2 px-4 py-9 text-center text-sm text-fg2">
              Nothing open with {p.name}. Add here to start one.
            </div>
          )}
        </div>

        {settled.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <SectionTitle>Settled</SectionTitle>
            <RowGroup>
              {settled.map((it, i) => (
                <ItemRow key={it.id} item={it} person={p} divider={i > 0} />
              ))}
            </RowGroup>
          </div>
        )}

        <button
          type="button"
          onClick={remove}
          disabled={del.isPending}
          className={`mt-1 h-11 self-start rounded-[22px] border-none px-5 text-sm font-medium transition-colors duration-200 ${
            confirming ? "bg-[#d0453c] text-white" : "bg-s2 text-fg2"
          }`}
        >
          {confirming
            ? p.items.length
              ? `Tap again to delete ${plural(p.items.length, "item", "items")}`
              : "Tap again to remove"
            : `Remove ${p.name}`}
        </button>
      </div>
    </div>
  );
}

function ItemRow({ item: it, person, divider }: { item: IouItem; person: IouPersonDetail; divider: boolean }) {
  const { openIou, openRepay } = useUi();
  const pms = usePaymentMethodMap();
  const labels = usePaymentLabels();
  const potName = usePots().data?.find((p) => p.id === it.savings_pot_id)?.name;
  const pm = it.payment_method_id ? pms.get(it.payment_method_id) : undefined;
  const get = it.direction === "they_owe";
  const part = !it.settled && toNum(it.repaid) > 0;
  const due = it.due_on && !it.settled ? dueState(it.due_on) : null;

  return (
    <div className="relative flex items-stretch" style={{ opacity: it.settled ? 0.62 : 1 }}>
      {divider && <div className="absolute top-0 right-0 left-4 h-px bg-hair" />}
      <button
        type="button"
        onClick={() => openIou(it)}
        aria-label={`${it.title}, edit`}
        className="flex min-w-0 flex-1 flex-col gap-1.5 border-none bg-transparent py-3 pr-2 pl-4 text-left text-fg transition-colors duration-150 hover:bg-s2 active:bg-s2"
      >
        <span className="truncate text-base font-medium tracking-[-0.01em]">{it.title}</span>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[12.5px] text-fg3">{shortDate(it.happened_on)}</span>
          {due && it.due_on && (
            <span
              className={`rounded-full px-[7px] py-0.5 text-[11px] font-medium ${due === "later" ? "bg-s3 text-fg2" : "bg-warnbg text-warn"}`}
            >
              {due === "overdue" ? "overdue · " : "due "}
              {shortDate(it.due_on)}
            </span>
          )}
          {pm && (
            <span className="flex min-w-0 items-center gap-1.5 text-[12.5px] text-fg2">
              <CardThumb bg={thumbBg(pm)} w={18} />
              <span className="truncate">{labels.get(pm.id) ?? pm.display_name}</span>
            </span>
          )}
        </div>
        {(potName ?? it.destination) && <span className="truncate text-[12.5px] text-fg2">→ {potName ?? it.destination}</span>}
      </button>
      <div className="flex flex-none flex-col items-end justify-center gap-1.5 py-3 pr-4 pl-1">
        <span
          className={`text-base font-semibold tracking-[-0.01em] whitespace-nowrap tabular-nums ${it.settled ? "text-fg2" : get ? "text-good" : "text-warn"}`}
        >
          {it.settled ? iouAmount(it.amount) : iouAmount(it.remaining)}
        </span>
        {part && <span className="text-[12px] whitespace-nowrap text-fg3 tabular-nums">of {iouAmount(it.amount)}</span>}
        {it.settled ? (
          <span className="text-[12px] text-fg3">settled</span>
        ) : (
          <button
            type="button"
            onClick={() => openRepay(it, person.name)}
            className="relative h-7 rounded-[14px] border-none bg-s2 px-3 text-[12.5px] font-medium whitespace-nowrap text-fg before:absolute before:-inset-x-1 before:-inset-y-2 before:content-['']"
          >
            {get ? "Paid back" : "I paid"}
          </button>
        )}
      </div>
    </div>
  );
}
