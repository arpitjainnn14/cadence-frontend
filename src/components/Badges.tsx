// Settings' "Badges" card: a few badges to earn (lib/badges.ts). Locked ones
// are greyed with how to earn them; the first time one is earned it pops in
// with a shine (once: it's then remembered as seen). With "reduce motion" the
// unlock is shown without movement.
import { CalendarCheck, Flame, HandCoins, Layers, Lock, PiggyBank } from "lucide-react";
import { m, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useIouPeople, useIouSummary, useSubscriptions, useSummary } from "../data/queries";
import { BADGES, loadEarned, loadSeen, mergeEarned, qualifying, saveEarned, saveSeen, type BadgeId } from "../lib/badges";
import { shortDate, toIso } from "../lib/format";
import { touchStreak } from "../lib/streak";
import { StreakChip } from "./StreakChip";

// Each badge in a card pastel (lib/cardStyle.ts): face and ink.
const LOOK: Record<BadgeId, { icon: ReactNode; bg: string; ink: string }> = {
  streak3: { icon: <Flame size={20} />, bg: "#f6d59a", ink: "#8a5f17" },
  streak7: { icon: <CalendarCheck size={20} />, bg: "#f2b1b8", ink: "#8a1622" },
  subs5: { icon: <Layers size={20} />, bg: "#b3c6f2", ink: "#123f8c" },
  budget: { icon: <PiggyBank size={20} />, bg: "#a6dccd", ink: "#0f5248" },
  dues: { icon: <HandCoins size={20} />, bg: "#d1b9f8", ink: "#4a1aa8" },
};

export function BadgesCard() {
  const reduce = !!useReducedMotion();
  const subs = useSubscriptions();
  const summary = useSummary();
  const ious = useIouSummary();
  const people = useIouPeople();
  const [streak] = useState(() => touchStreak());
  const loaded = !!subs.data && !!summary.data && !!ious.data && !!people.data;

  // Earned badges, with any that qualify now added (and saved).
  const earned = useMemo(() => {
    const stored = loadEarned();
    if (!loaded) return stored;
    const now = qualifying({
      bestStreak: streak.best,
      subscriptions: subs.data!.length,
      budget: summary.data!.budget,
      toCollect: ious.data!.you_get,
      people: people.data!.length,
    });
    return mergeEarned(stored, now, toIso(new Date()));
  }, [loaded, streak.best, subs.data, summary.data, ious.data, people.data]);
  useEffect(() => saveEarned(earned), [earned]);

  // Unlock animation for badges earned but not seen yet; remembered as seen afterwards.
  const [seen] = useState(loadSeen);
  useEffect(() => {
    const ids = Object.keys(earned) as BadgeId[];
    if (ids.some((id) => !seen.includes(id))) {
      const t = setTimeout(() => saveSeen(ids), 1200);
      return () => clearTimeout(t);
    }
  }, [earned, seen]);

  const count = Object.keys(earned).length;

  return (
    <section className="flex flex-col gap-3.5 rounded-[20px] bg-s1 p-5 shadow-lift">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-base font-semibold tracking-[-0.01em]">
          Badges <span className="font-normal text-fg2 tabular-nums">{count} of {BADGES.length}</span>
        </h2>
        <StreakChip days={streak.count} />
      </div>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {BADGES.map((b, i) => {
          const on = earned[b.id];
          const fresh = !!on && !seen.includes(b.id);
          const look = LOOK[b.id];
          return (
            <li key={b.id} className="flex min-h-14 items-center gap-3 py-1.5">
              <m.span
                className="relative grid h-11 w-11 flex-none place-items-center overflow-hidden rounded-full"
                style={
                  on
                    ? { background: look.bg, color: look.ink, boxShadow: "inset 0 1px 0 rgba(255,255,255,0.6), 0 2px 6px rgba(0,0,0,0.12)" }
                    : { background: "var(--color-s2)", color: "var(--color-fg3)" }
                }
                initial={fresh && !reduce ? { scale: 0.4, rotate: -25, opacity: 0 } : false}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.25 + i * 0.08 }}
              >
                {on ? look.icon : <Lock size={17} />}
                {fresh && !reduce && (
                  // A shine sweeping across the newly earned badge.
                  <m.span
                    aria-hidden
                    className="absolute inset-y-0 w-1/2"
                    style={{ background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.85), transparent)" }}
                    initial={{ x: "-120%" }}
                    animate={{ x: "220%" }}
                    transition={{ duration: 0.7, delay: 0.55 + i * 0.08, ease: "easeInOut" }}
                  />
                )}
              </m.span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className={`text-[15px] font-medium ${on ? "text-fg" : "text-fg2"}`}>{b.title}</span>
                <span className="text-[13px] text-fg3">{on ? `Earned ${shortDate(on)}` : b.how}</span>
              </div>
              {fresh && (
                <m.span
                  className="flex-none rounded-full bg-goodbg px-2 py-0.5 text-[11px] font-semibold text-good"
                  initial={reduce ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6 + i * 0.08 }}
                >
                  New
                </m.span>
              )}
              <span className="sr-only">{on ? "Earned" : "Locked"}</span>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-[12px] text-fg3">Streaks and badges are kept on this device.</p>
    </section>
  );
}
