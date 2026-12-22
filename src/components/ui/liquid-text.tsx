// Liquid-glass lettering for the opening greeting. There's no pane behind it:
// the letters themselves are the glass, sitting straight on the app's
// background so they blend in.
//
// How it's drawn (one SVG, no live filters on moving parts):
// - Body: the card pastels (HDFC blue, IDFC pink, Scapia teal, Amazon Pay
//   amber) drift slowly *inside* the letters. Soft radial-gradient discs move
//   with CSS transforms, masked by the text, so only the letters show colour.
// - A thin glass tint under the colour, so the letters read as one material.
// - Bevel: an inner rim light along the letter tops and a faint shade along
//   the bottoms (an SVG filter on the letters' shape), the "thick glass" edge.
// - Specular: a white sheen across the upper half of each letter.
// - A soft shadow (light theme) or glow (dark theme) under the letters,
//   blurred once per greeting, never per frame.
// Colours come from --lq-* in index.css, so both themes get their own mix.
import { useId, useLayoutEffect, useRef, useState } from "react";

const FONT =
  '"SF Pro Rounded", ui-rounded, "Nunito", "Varela Round", system-ui, -apple-system, "Segoe UI", sans-serif';

// The drawing box; the letters are sized to fit in it (W minus a margin).
const W = 360;
const H = 140;
const FIT = 330;

// Discs of colour drifting inside the letters (cx, cy in the W×H box).
const DISCS = [
  { v: "--lq-1", cx: 70, cy: 45, r: 115, anim: "lqDriftA", dur: 6 },
  { v: "--lq-2", cx: 280, cy: 40, r: 115, anim: "lqDriftB", dur: 7.5 },
  { v: "--lq-3", cx: 150, cy: 120, r: 105, anim: "lqDriftC", dur: 5.5 },
  { v: "--lq-4", cx: 320, cy: 120, r: 95, anim: "lqDriftA", dur: 8.5 },
];

export function LiquidText({ text, className = "" }: { text: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  // Big, then shrunk to fit if the word is long (Bonjour, こんにちは, नमस्कार).
  const probe = useRef<SVGTextElement>(null);
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const w = probe.current?.getBBox?.().width ?? 0;
    setFit(w > FIT ? FIT / w : 1);
  }, [text]);
  const t = {
    x: W / 2,
    y: H / 2,
    textAnchor: "middle" as const,
    dominantBaseline: "central" as const,
    fontFamily: FONT,
    fontWeight: 900,
    fontSize: 92 * fit,
    letterSpacing: "-0.03em",
  };
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`block h-auto w-[min(400px,94vw)] overflow-visible ${className}`}
      role="img"
      aria-label={text}
    >
      <defs>
        {DISCS.map((d, i) => (
          <radialGradient key={i} id={`${id}-d${i}`}>
            <stop offset="0%" style={{ stopColor: `var(${d.v})`, stopOpacity: 1 }} />
            <stop offset="55%" style={{ stopColor: `var(${d.v})`, stopOpacity: 0.7 }} />
            <stop offset="100%" style={{ stopColor: `var(${d.v})`, stopOpacity: 0 }} />
          </radialGradient>
        ))}
        {/* Sheen over the upper part of the letters. */}
        <linearGradient id={`${id}-spec`} gradientUnits="userSpaceOnUse" x1="0" y1={H / 2 - 40 * fit} x2="0" y2={H / 2 + 40 * fit}>
          <stop offset="0%" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="30%" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="48%" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {/* Bevel from the letters' own shape (not their outlines, which overlap in
            some scripts): a soft band along the tops lit, along the bottoms shaded. */}
        <filter id={`${id}-bevel`} x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur in="SourceAlpha" stdDeviation={1.1} result="b" />
          <feOffset in="b" dy={3 * fit} result="down" />
          <feComposite in="SourceAlpha" in2="down" operator="out" result="top" />
          <feFlood style={{ floodColor: "var(--lq-rim)" }} />
          <feComposite in2="top" operator="in" result="lit" />
          <feOffset in="b" dy={-2.5 * fit} result="up" />
          <feComposite in="SourceAlpha" in2="up" operator="out" result="bottom" />
          <feFlood style={{ floodColor: "var(--lq-shade)" }} />
          <feComposite in2="bottom" operator="in" result="shade" />
          <feMerge>
            <feMergeNode in="shade" />
            <feMergeNode in="lit" />
          </feMerge>
        </filter>
        <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x="-50" y="-50" width={W + 100} height={H + 100}>
          <text {...t} fill="#fff">
            {text}
          </text>
        </mask>
        <filter id={`${id}-soft`} x="-20%" y="-40%" width="140%" height="180%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      {/* Invisible copy at full size, measured to fit long words. */}
      <text ref={probe} {...t} fontSize={92} opacity={0} aria-hidden>
        {text}
      </text>

      {/* Shadow / glow under the glass. */}
      <text {...t} y={t.y + 8} style={{ fill: "var(--lq-shadow)" }} filter={`url(#${id}-soft)`} aria-hidden>
        {text}
      </text>

      {/* Body: tint + drifting colour, only inside the letters. */}
      <g mask={`url(#${id}-m)`}>
        <rect x="0" y="0" width={W} height={H} style={{ fill: "var(--lq-tint)" }} />
        {DISCS.map((d, i) => (
          <circle
            key={i}
            cx={d.cx}
            cy={d.cy}
            r={d.r}
            fill={`url(#${id}-d${i})`}
            style={{
              transformBox: "fill-box",
              transformOrigin: "center",
              animation: `${d.anim} ${d.dur}s ease-in-out infinite alternate`,
            }}
          />
        ))}
      </g>

      {/* Sheen over the upper half, then the bevel. */}
      <text {...t} fill={`url(#${id}-spec)`} aria-hidden>
        {text}
      </text>
      <text {...t} fill="#000" filter={`url(#${id}-bevel)`} aria-hidden>
        {text}
      </text>
    </svg>
  );
}
