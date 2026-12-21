// A person's initial on a soft pastel tile (same pastels as the cards, stable per name).
import { CARD_COLORS, pastelOf } from "../lib/cardStyle";

function hash(s: string): number {
  let h = 0;
  for (const ch of s.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function PersonAvatar({ name, size = 42 }: { name: string; size?: number }) {
  const look = pastelOf(CARD_COLORS[hash(name) % CARD_COLORS.length]);
  return (
    <div
      aria-hidden
      className="grid flex-none place-items-center font-bold tracking-[-0.03em]"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.29),
        background: look.bg,
        color: look.ink,
        fontSize: Math.round(size * 0.42),
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.6)",
      }}
    >
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </div>
  );
}
