// "🔥 3-day streak": a small chip with a flickering flame (lib/streak.ts).
import { Flame } from "lucide-react";

export function StreakChip({ days, className = "" }: { days: number; className?: string }) {
  return (
    <span
      className={`inline-flex h-8 items-center gap-1.5 rounded-full bg-warnbg px-3 text-[13px] font-semibold text-warn tabular-nums ${className}`}
    >
      <Flame size={15} fill="currentColor" aria-hidden className="origin-bottom" style={{ animation: "flicker 1.6s ease-in-out infinite" }} />
      {days === 1 ? "1-day streak" : `${days}-day streak`}
    </span>
  );
}
