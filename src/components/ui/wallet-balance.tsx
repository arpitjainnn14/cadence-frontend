// From easyui by Suraj Maurya (MIT): https://github.com/Surajmaurya1/easyui
// Copied as published (what `npx shadcn add Surajmaurya1/easyui/...` installs).
// Cadence changes:
// - `motion.*` -> `m.*` so it runs under <LazyMotion> (see src/ui/MotionProvider.tsx)
// - an optional `total` prop (the whole monthly spend, not just the 3 cards)
// - a richer pouch: leather grain, stitched seam (groove + thread), a lit
//   pocket lip that casts a shadow onto the cards, deeper layered shadow,
//   debossed total. All of it is cheap to draw on phones: the grain is a
//   noise tile made once (no live SVG filter), the shadows are a box-shadow
//   and a gradient (no CSS filters), and the squish only scales the pouch
//   layers instead of rebuilding them.
// - GrainPattern is exported for the sign-in wallet (components/LoginWallet.tsx)
// - more motion: cards rise out of the pouch on first show, lift on hover and
//   press, tuck in with a little bounce while the pouch squishes, and amounts
//   count up when revealed. All of it is skipped with "reduce motion".
"use client";

import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, animate, m, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

/* -------------------------------------------------------------------------- */
/*  Wallet Balance — cards tucked in a pouch, tap the eye to reveal / hide      */
/*  Deps: react 19, framer-motion, tailwindcss. No other imports.              */
/*                                                                             */
/*  <WalletBalance />                                                          */
/*  <WalletBalance accounts={myAccounts} visible={v} onVisibleChange={setV} /> */
/* -------------------------------------------------------------------------- */

export type WalletAccount = {
  id: string;
  name: string;
  balance: number;
  /** Brand mark. Swap the typographic stand-ins for official SVGs here. */
  logo: ReactNode;
  /** Any CSS background color for the card */
  background: string;
  /** Color of the amount text on the card */
  amountColor?: string;
};

export type WalletBalanceProps = {
  /** Up to 3 accounts are shown (the layout fits three cards) */
  accounts?: WalletAccount[];
  /** Controlled visibility */
  visible?: boolean;
  /** Uncontrolled initial visibility (default true) */
  defaultVisible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  /** ISO currency used on the cards (default "USD") */
  currency?: string;
  locale?: string;
  totalLabel?: string;
  /** Cadence: override the total (defaults to the sum of the shown accounts). */
  total?: number;
  className?: string;
  style?: React.CSSProperties;
};

/* ------------------------------ Design space ------------------------------- */
// Everything is authored on a 340×400 stage, then scaled to the container width.

const STAGE_W = 340;
const STAGE_H = 400;
const CARD_W = 266;
const CARD_H = 130;
const CARD_LEFT = (STAGE_W - CARD_W) / 2;
const HIDE_SCALE = 0.89;
const MAX_CARDS = 3;
const POCKET_TOP = 179;

const visibleTop = (i: number) => 13 + i * 49.5; // fanned out
const hiddenTop = (i: number) => 75 + i * 35; // tucked into the pouch

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const BACK_PATH = "M20 112C20 102 28 96 38 96H302C312 96 320 102 320 112V316A66 66 0 0 1 254 382H86A66 66 0 0 1 20 316Z";
const FRONT_PATH = `M30 198C30 188 41 ${POCKET_TOP} 54 ${POCKET_TOP}L286 ${POCKET_TOP}C299 ${POCKET_TOP + 1} 310 188 310 198V322A56 56 0 0 1 254 378H86A56 56 0 0 1 30 322Z`;
const STITCH_PATH = "M38 199C38 192 46 187 56 187L284 187C294 187 302 192 302 199V322A48 48 0 0 1 254 370H86A48 48 0 0 1 38 322Z";
// Pressed-into-leather look for the total.
const DEBOSS = "0 -1px 0 rgba(0,0,0,0.45), 0 1px 0 rgba(255,255,255,0.06)";

/**
 * Leather grain: a small tile of light and dark specks, drawn once on a canvas
 * and reused as an SVG pattern. (A live feTurbulence filter looked the same
 * but was recomputed on every redraw, which lagged on phones.)
 */
let noiseUrl: string | null = null;
function noiseTile(): string {
  if (noiseUrl !== null) return noiseUrl;
  noiseUrl = "";
  if (typeof document === "undefined") return noiseUrl;
  const size = 256; // drawn at 2× the pattern size, so each speck is half a unit: a fine grain
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return noiseUrl;
  const img = ctx.createImageData(size, size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd() < 0.5 ? 0 : 255; // dark or light speck
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.round(rnd() * 26); // up to ~10% opacity
  }
  ctx.putImageData(img, 0, 0);
  noiseUrl = c.toDataURL("image/png");
  return noiseUrl;
}

export function GrainPattern({ id }: { id: string }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={128} height={128}>
      <image href={noiseTile()} width={128} height={128} />
    </pattern>
  );
}
const MONO = 'var(--font-mono, "JetBrains Mono", ui-monospace, "SF Mono", "Space Mono", Menlo, Consolas, monospace)';
const MASK = "******";

/* ------------------------------ Brand stand-ins ----------------------------- */

function StripeMark() {
  return (
    <span className="text-[22px] font-bold lowercase leading-none tracking-[-0.045em] text-white">
      stripe
    </span>
  );
}

function WiseMark() {
  return (
    <span className="flex items-center gap-[3px] text-[#163300]">
      <svg viewBox="0 0 17 16" className="h-[14px] w-[15px]" aria-hidden>
        <path fill="currentColor" d="M12.2 0 5 8.4h4.6L6.7 15.6 17 4.2h-5.1L14.4 0z" />
      </svg>
      <span className="text-[21px] font-extrabold italic uppercase leading-none tracking-[-0.04em]">
        wise
      </span>
    </span>
  );
}

function PayPalMark() {
  return (
    <span className="text-[21px] font-extrabold italic leading-none tracking-[-0.04em]">
      <span className="text-[#253b80]">Pay</span>
      <span className="text-[#179bd7]">Pal</span>
    </span>
  );
}

export const DEFAULT_ACCOUNTS: WalletAccount[] = [
  { id: "stripe", name: "Stripe", balance: 32495, logo: <StripeMark />, background: "#a9a6f0", amountColor: "#5f5c98" },
  { id: "wise", name: "Wise", balance: 45654, logo: <WiseMark />, background: "#a0d67b", amountColor: "#4f7a3b" },
  { id: "paypal", name: "PayPal", balance: 345865, logo: <PayPalMark />, background: "#dedede", amountColor: "#6d6d6d" },
];

/* ------------------------------- Small parts -------------------------------- */

// Crossfades between a real value and its mask. The real value is never in the
// DOM while hidden.
function Swap({
  show,
  value,
  mask = MASK,
  className = "",
  maskClassName = "",
}: {
  show: boolean;
  value: ReactNode;
  mask?: string;
  className?: string;
  maskClassName?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <span className="relative inline-flex">
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={show ? "value" : "mask"}
          className={`whitespace-nowrap ${show ? className : maskClassName || className}`}
          // Opacity + a tiny slide (a blur here re-rasterised the text every frame on phones).
          initial={{ opacity: 0, y: reduce ? 0 : 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reduce ? 0 : -4 }}
          transition={{ duration: reduce ? 0 : 0.18, ease: EASE_OUT }}
        >
          {show ? value : mask}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

// Counts from 0 up to the value when it appears (e.g. on reveal), then
// animates between values. Renders the final number straight away with
// "reduce motion".
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const text = useTransform(mv, (v) => format(Math.round(v)));
  useEffect(() => {
    const c = animate(mv, value, { duration: reduce ? 0 : 0.9, ease: EASE_OUT });
    return () => c.stop();
  }, [value, mv, reduce]);
  return <m.span>{text}</m.span>;
}

function EyeIcon({ open }: { open: boolean }) {
  const reduce = useReducedMotion();
  const t = { duration: reduce ? 0 : 0.28, ease: EASE_OUT };
  return (
    <m.svg
      viewBox="0 0 34 24"
      className="h-[22px] w-[31px] overflow-visible"
      initial={false}
      animate={{ color: open ? "#a4d37e" : "#44593a" }}
      transition={t}
      aria-hidden
    >
      <path d="M1.5 12C5.5 5 10.5 1.5 17 1.5S28.5 5 32.5 12c-4 7-9 10.5-15.5 10.5S5.5 19 1.5 12Z" fill="currentColor" />
      <circle cx="17" cy="12" r="6.6" fill="#243420" />
      <circle cx="17" cy="12" r="3.6" fill="currentColor" />
      {/* slash draws in when hidden: dark underlay cuts the eye, light stroke on top */}
      <m.path
        d="M5 22.5 29 1.5"
        stroke="#243420"
        strokeWidth={5}
        strokeLinecap="round"
        fill="none"
        initial={false}
        animate={{ pathLength: open ? 0 : 1, opacity: open ? 0 : 1 }}
        transition={t}
      />
      <m.path
        d="M5 22.5 29 1.5"
        stroke="#9aa890"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
        initial={false}
        animate={{ pathLength: open ? 0 : 1, opacity: open ? 0 : 1 }}
        transition={t}
      />
    </m.svg>
  );
}

/* -------------------------------- Component --------------------------------- */

export function WalletBalance({
  accounts = DEFAULT_ACCOUNTS,
  visible,
  defaultVisible = true,
  onVisibleChange,
  currency = "USD",
  locale = "en-US",
  totalLabel = "Total Balance",
  total: totalOverride,
  className = "",
  style,
}: WalletBalanceProps) {
  const uid = useId().replace(/:/g, "");
  const reduce = useReducedMotion();

  const [inner, setInner] = useState(defaultVisible);
  const isVisible = visible ?? inner;
  const toggle = () => {
    const next = !isVisible;
    if (visible === undefined) setInner(next);
    onVisibleChange?.(next);
  };

  const list = accounts.slice(0, MAX_CARDS);
  const sum = useMemo(() => list.reduce((s, a) => s + a.balance, 0), [list]);
  const total = totalOverride ?? sum;
  const money = useMemo(
    () => new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }),
    [locale, currency],
  );
  const plain = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }), [locale]);

  // Scale the fixed stage to whatever width we're given (mobile friendly)
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setScale(el.clientWidth / STAGE_W);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // First show: cards rise out of the pouch one after another. After that,
  // toggles use a quick stagger; tucking in has a touch more bounce.
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);
  const spring = (delay: number) =>
    reduce
      ? { duration: 0 }
      : ({ type: "spring", duration: isVisible ? 0.6 : 0.55, bounce: isVisible ? 0.24 : 0.36, delay } as const);
  // The pouch "receives" the cards: a small squash on each toggle. Done by
  // scaling the two pouch layers (a cheap GPU transform), not by remounting them.
  const backRef = useRef<SVGSVGElement>(null);
  const frontRef = useRef<SVGSVGElement>(null);
  const firstToggle = useRef(true);
  useEffect(() => {
    if (firstToggle.current) {
      firstToggle.current = false;
      return;
    }
    if (reduce) return;
    const opts = { duration: 0.5, delay: isVisible ? 0 : 0.12, ease: EASE_OUT };
    const runs = [backRef.current, frontRef.current]
      .filter((el): el is SVGSVGElement => !!el)
      .map((el) => animate(el, { scaleY: [1, 0.968, 1.008, 1] }, opts));
    return () => runs.forEach((r) => r.stop());
  }, [isVisible, reduce]);

  return (
    <div
      ref={wrapRef}
      role="group"
      aria-label="Wallet balances"
      className={`relative mx-auto w-full max-w-[400px] select-none ${className}`}
      style={{
        aspectRatio: `${STAGE_W} / ${STAGE_H}`,
        fontFamily: "var(--font-sans, 'Geist', sans-serif)",
        ...style,
      }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `scale(${scale ?? 1})`,
          opacity: scale === null ? 0 : 1,
        }}
      >
        {/* Shadow under the pouch: a box-shadow on a pouch-shaped box (drawn once and cached). */}
        <div
          aria-hidden
          className="absolute"
          style={{
            left: 20,
            top: 96,
            width: 300,
            height: 286,
            borderRadius: "18px 18px 66px 66px",
            boxShadow: "0 26px 30px rgba(20,30,14,0.34), 0 6px 10px rgba(0,0,0,0.16)",
          }}
        />

        {/* Back of the pouch */}
        <svg
          ref={backRef}
          viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
          width={STAGE_W}
          height={STAGE_H}
          className="absolute inset-0"
          style={{ transformOrigin: "50% 100%", willChange: "transform" }}
          aria-hidden
        >
          <defs>
            <linearGradient id={`${uid}-back`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b4f30" />
              <stop offset="55%" stopColor="#2f4026" />
              <stop offset="100%" stopColor="#26341e" />
            </linearGradient>
            {/* Where the cards slide in, the inside of the pouch is darker. */}
            <linearGradient id={`${uid}-depth`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(0,0,0,0.38)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0)" />
            </linearGradient>
            <clipPath id={`${uid}-back-clip`}>
              <path d={BACK_PATH} />
            </clipPath>
            <GrainPattern id={`${uid}-grain-back`} />
          </defs>
          <path d={BACK_PATH} fill={`url(#${uid}-back)`} />
          <g clipPath={`url(#${uid}-back-clip)`}>
            <rect x="0" y="0" width={STAGE_W} height={STAGE_H} fill={`url(#${uid}-grain-back)`} />
            <rect x="20" y="96" width="300" height="70" fill={`url(#${uid}-depth)`} />
          </g>
          {/* rim highlight */}
          <path d={BACK_PATH} fill="none" stroke="rgba(255,255,255,0.07)" />
        </svg>

        {/* Cards */}
        {list.map((a, i) => {
          const n = list.length;
          const delay = (isVisible ? i : n - 1 - i) * 0.03;
          return (
            <m.div
              key={a.id}
              className="absolute will-change-transform"
              style={{
                left: CARD_LEFT,
                top: 0,
                width: CARD_W,
                height: CARD_H,
                zIndex: i + 1,
                transformOrigin: "50% 0%",
              }}
              initial={reduce ? false : { y: hiddenTop(i) + 40, scale: HIDE_SCALE }}
              animate={{
                y: isVisible ? visibleTop(i) : hiddenTop(i),
                scale: isVisible ? 1 : HIDE_SCALE,
              }}
              transition={spring(mounted.current ? delay : 0.15 + i * 0.08)}
            >
              {/* Inner layer lifts on hover/press, independent of the tuck animation above. */}
              <m.div
                className="h-full w-full overflow-hidden rounded-[18px]"
                style={{
                  background: `linear-gradient(180deg, rgba(255,255,255,0.28), rgba(255,255,255,0) 45%), ${a.background}`,
                  boxShadow:
                    "inset 0 1px 0 rgba(255,255,255,0.65), 0 -1px 0 rgba(0,0,0,0.04), 0 6px 14px rgba(0,0,0,0.10)",
                }}
                whileHover={reduce || !isVisible ? undefined : { y: -8 }}
                whileTap={reduce ? undefined : { scale: 0.985 }}
                transition={{ type: "spring", stiffness: 380, damping: 26, mass: 0.6 }}
              >
              <div className="flex h-[40px] items-center justify-between px-[16px]">
                <span aria-label={a.name} className="flex items-center">
                  {a.logo}
                </span>
                <span
                  className="text-[15px] font-medium tabular-nums tracking-[0.05em]"
                  style={{ fontFamily: MONO, color: a.amountColor ?? "rgba(0,0,0,0.45)" }}
                >
                  <Swap show={isVisible} value={<CountUp value={a.balance} format={(n) => money.format(n)} />} />
                </span>
              </div>
              </m.div>
            </m.div>
          );
        })}

        {/* The pocket's lip casts a soft shadow up onto the cards: a static gradient strip. */}
        <div
          aria-hidden
          className="pointer-events-none absolute"
          style={{
            left: 34,
            width: 272,
            top: POCKET_TOP - 16,
            height: 18,
            zIndex: 9,
            background: "linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.24))",
            WebkitMaskImage: "linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)",
            maskImage: "linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)",
          }}
        />

        {/* Front pocket */}
        <svg
          ref={frontRef}
          viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
          width={STAGE_W}
          height={STAGE_H}
          className="pointer-events-none absolute inset-0"
          style={{ zIndex: 10, transformOrigin: "50% 100%", willChange: "transform" }}
          aria-hidden
        >
          <defs>
            <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2c4025" />
              <stop offset="50%" stopColor="#23331d" />
              <stop offset="100%" stopColor="#1c2917" />
            </linearGradient>
            <clipPath id={`${uid}-front-clip`}>
              <path d={FRONT_PATH} />
            </clipPath>
            <GrainPattern id={`${uid}-grain-front`} />
          </defs>
          <path d={FRONT_PATH} fill={`url(#${uid}-front)`} stroke="rgba(255,255,255,0.05)" />
          <g clipPath={`url(#${uid}-front-clip)`}>
            <rect x="0" y="0" width={STAGE_W} height={STAGE_H} fill={`url(#${uid}-grain-front)`} />
          </g>
          {/* lit lip along the top edge of the pocket */}
          <path
            d={`M30 198C30 188 41 ${POCKET_TOP} 54 ${POCKET_TOP}L286 ${POCKET_TOP}C299 ${POCKET_TOP + 1} 310 188 310 198`}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={1.5}
          />
          {/* stitched seam: a dark groove with a light thread on top */}
          <path d={STITCH_PATH} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth={1.8} transform="translate(0 0.8)" />
          <path
            d={STITCH_PATH}
            fill="none"
            stroke="rgba(196,214,170,0.72)"
            strokeWidth={1.1}
            strokeDasharray="4 3.2"
            strokeLinecap="round"
          />
        </svg>

        {/* Total + toggle (above the pocket) */}
        <div className="absolute inset-x-0 text-center" style={{ top: 191, zIndex: 11 }}>
          <div className="flex h-[36px] items-center justify-center">
            <span style={{ textShadow: DEBOSS }}>
              <Swap
                show={isVisible}
                value={<CountUp value={total} format={(n) => plain.format(n)} />}
                className="text-[28px] font-medium tabular-nums tracking-[0.1em] text-[#e0e6d8]"
                maskClassName="text-[26px] font-medium tracking-[0.34em] text-[#a2aa98]"
              />
            </span>
          </div>
          <p className="mt-[2px] text-[15px] tracking-[0.01em] text-[#8c9b83]" style={{ textShadow: DEBOSS }}>
            {totalLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={toggle}
          aria-pressed={isVisible}
          aria-label={isVisible ? "Hide balances" : "Show balances"}
          className="absolute flex h-[56px] w-[56px] items-center justify-center rounded-full outline-none transition-transform duration-150 ease-out [-webkit-tap-highlight-color:transparent] active:scale-[0.92] focus-visible:ring-2 focus-visible:ring-[#a4d37e]/70"
          style={{ left: STAGE_W / 2 - 28, top: 306, zIndex: 12 }}
        >
          <EyeIcon open={isVisible} />
        </button>
      </div>

      <span className="sr-only" aria-live="polite">
        {isVisible ? `Total balance ${plain.format(total)}` : "Balances hidden"}
      </span>
    </div>
  );
}

/* ---------------------------------- Demo ----------------------------------- */

export function WalletBalanceDemo() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-[#eef2d9] via-[#f3f4ee] to-[#f1f1f1] p-6">
      <WalletBalance className="max-w-[360px]" />
    </div>
  );
}

export default WalletBalance;
