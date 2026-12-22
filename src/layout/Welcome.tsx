// "Welcome back": a short moment over Home right after you sign in, and on
// the first open of each day. "Good evening," with your first name in the
// splash's liquid-glass lettering, then two or three live facts from data the
// app already loads (next renewal, Paisa Vasool, budget). It leaves by itself
// after ~2.4s, or straight away on a tap, Escape or Enter.
//
// - The countdown starts once the facts have arrived (or after 1.5s without
//   them), so on app open it doesn't run out behind the splash.
// - With "reduce motion" it's the same screen without movement.
// - Your day streak shows as a flame chip under the name (lib/streak.ts).
// - First name: /api/auth/me only has the email, so it's the email's first
//   word ("arpit.jain@…" -> "Arpit").
import { CalendarClock, Gauge, HandCoins } from "lucide-react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useIouSummary, useMe, useSummary } from "../data/queries";
import { LiquidText } from "../components/ui/liquid-text";
import { StreakChip } from "../components/StreakChip";
import { touchStreak } from "../lib/streak";
import { firstName, greeting, markWelcomed, shouldWelcome, welcomeFacts, type FactKind } from "../lib/welcome";

const SHOW_MS = 2400;

const ICON: Record<FactKind, ReactNode> = {
  renewal: <CalendarClock size={18} />,
  collect: <HandCoins size={18} />,
  pay: <HandCoins size={18} />,
  budget: <Gauge size={18} />,
  over: <Gauge size={18} />,
};

export function Welcome() {
  // Opening the app counts towards the day streak (lib/streak.ts), shown as a flame chip.
  const [streak] = useState(() => touchStreak());
  // Decided once, when Home first mounts.
  const [open, setOpen] = useState(() => shouldWelcome());
  useEffect(() => {
    if (open) markWelcomed();
  }, [open]);
  const close = useCallback(() => setOpen(false), []);
  return <AnimatePresence>{open && <WelcomeCard key="welcome" extra={<StreakChip days={streak.count} className="mt-1" />} onDone={close} />}</AnimatePresence>;
}

function WelcomeCard({ onDone, extra }: { onDone: () => void; extra?: ReactNode }) {
  const reduce = !!useReducedMotion();
  const me = useMe();
  const summary = useSummary();
  const ious = useIouSummary();

  const name = firstName(me.data?.email);
  const hour = new Date().getHours();
  const hello = greeting(hour);
  const late = hello === "Still up";
  const facts = welcomeFacts(summary.data, ious.data);

  // Start the countdown when the data is in (or after 1.5s regardless).
  const settled = !summary.isPending && !ious.isPending;
  const [counting, setCounting] = useState(false);
  useEffect(() => {
    if (settled) {
      setCounting(true);
      return;
    }
    const t = setTimeout(() => setCounting(true), 1500);
    return () => clearTimeout(t);
  }, [settled]);
  useEffect(() => {
    if (!counting) return;
    const t = setTimeout(onDone, SHOW_MS);
    return () => clearTimeout(t);
  }, [counting, onDone]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") onDone();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onDone]);

  const rise = (i: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.42, delay: 0.12 + i * 0.09, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <m.div
      role="dialog"
      aria-modal
      aria-label="Welcome"
      className="fixed inset-0 z-[90] flex cursor-pointer flex-col items-center justify-center bg-bg px-6"
      onClick={onDone}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="flex w-full max-w-[340px] flex-col items-center text-center">
        <m.p className="m-0 text-[22px] font-semibold tracking-[-0.02em] text-fg2" {...rise(0)}>
          {name ? `${hello},` : late ? `${hello}?` : hello}
        </m.p>
        {name && (
          <m.div className="-mt-1 w-full" {...rise(1)}>
            <h1 className="sr-only">{late ? `${hello}, ${name}?` : `${hello}, ${name}`}</h1>
            <LiquidText text={late ? `${name}?` : name} className="mx-auto max-w-full" />
          </m.div>
        )}
        {extra && <m.div {...rise(2)}>{extra}</m.div>}

        <ul className="m-0 mt-6 flex w-full list-none flex-col gap-2.5 p-0" aria-live="polite">
          <AnimatePresence initial={!reduce}>
            {facts.map((f, i) => (
              <m.li
                key={f.kind}
                className="flex min-h-12 items-center gap-3 rounded-[16px] bg-s1 px-4 py-3 text-left text-[15px] font-medium text-fg shadow-lift"
                {...rise(3 + i)}
              >
                <span
                  className={`grid h-8 w-8 flex-none place-items-center rounded-full ${
                    f.kind === "over" || f.kind === "pay" ? "bg-warnbg text-warn" : f.kind === "collect" ? "bg-goodbg text-good" : "bg-s2 text-fg2"
                  }`}
                >
                  {ICON[f.kind]}
                </span>
                <span className="min-w-0">{f.text}</span>
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>

      {/* Countdown hairline + skip */}
      <div className="absolute inset-x-0 flex flex-col items-center gap-2" style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}>
        <div className="h-[3px] w-24 overflow-hidden rounded-full bg-fg/10">
          <div
            className="h-full w-full origin-left rounded-full bg-fg/45"
            style={{
              transform: counting && !reduce ? undefined : "scaleX(1)",
              animation: counting && !reduce ? `shrink ${SHOW_MS}ms linear both` : undefined,
            }}
          />
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDone();
          }}
          className="min-h-11 rounded-full border-none bg-transparent px-4 text-[13px] font-medium text-fg3"
        >
          Tap to skip
        </button>
      </div>
    </m.div>
  );
}
