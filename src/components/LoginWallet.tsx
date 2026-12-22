// The sign-in screen's wallet: the Home wallet's green leather pouch with four
// pastel cards peeking out of it. The sign-in screen has no data, so the cards
// are the seeded looks from lib/cardStyle.ts (IDFC FIRST pink, slice lilac,
// Axis Scapia mint, HDFC blue), never your own cards.
//
// It reacts to the form:
// - typing your email: a card pops up to peek, a different one per letter
// - in the password field: the cards sink a little (shy) and wiggle as you type
// - wrong password: the wallet shakes and the front card gets a "Declined" stamp
// - show password: the front card rises and flips to its back (magnetic
//   strip, signature panel, CVV)
// - signed in: the cards tuck in, the pouch squashes, then the whole wallet
//   zooms up and fades as Home takes over (Login.tsx waits for it)
// Only transforms and opacity are animated. With "reduce motion" it's a still
// picture: cards fanned out, nothing moves.
import { animate, m, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useId, useRef } from "react";
import type { PaymentMethod } from "../api/types";
import type { CardLook } from "../lib/cardStyle";
import { cardLook } from "../lib/cardStyle";
import { CardArt } from "./CardArt";
import { GrainPattern } from "./ui/wallet-balance";

export type WalletMood = "idle" | "email" | "password";

interface Props {
  mood: WalletMood;
  /** Bumped on every keystroke: the cards react to typing. */
  tick: number;
  /** Signed in: tuck the cards in and zoom away. */
  done?: boolean;
  /** Wrong password: stamp the front card. */
  declined?: boolean;
  /** Bumped to shake the wallet. */
  shake?: number;
  /** Show password is on: the front card shows its back. */
  flipped?: boolean;
}

// Seeded looks only (the same presets the demo data uses).
const seeded = (bank: string, name: string, network: PaymentMethod["network"]): PaymentMethod => ({
  id: `${bank}-${name}`,
  type: "credit_card",
  bank,
  name,
  network,
  display_name: `${bank} ${name}`.replace(/^slice slice$/, "slice"),
  has_image: false,
  is_active: true,
  color: null,
  balance: null,
});
export const LOGIN_CARDS = [
  cardLook(seeded("HDFC Bank", "MoneyBack+", "visa")),
  cardLook(seeded("Axis", "Scapia", "mastercard")),
  cardLook(seeded("slice", "slice", "rupay")),
  cardLook(seeded("IDFC FIRST", "Millennia", "visa")),
];

// Stage (px). Cards are 200 wide at the credit-card ratio.
export const STAGE_W = 280;
export const STAGE_H = 232;
const CARD_W = 200;
const CARD_LEFT = (STAGE_W - CARD_W) / 2;
const LIP = 130; // top of the front pocket
const cardTop = (i: number) => i * 28;

const BACK = "M16 64C16 56 22 50 30 50H250C258 50 264 56 264 64V188A40 40 0 0 1 224 228H56A40 40 0 0 1 16 188Z";
const FRONT = `M22 ${LIP + 12}C22 ${LIP + 5} 27 ${LIP} 34 ${LIP}H246C253 ${LIP} 258 ${LIP + 5} 258 ${LIP + 12}V190A36 36 0 0 1 222 226H58A36 36 0 0 1 22 190Z`;
const STITCH = `M29 ${LIP + 14}C29 ${LIP + 10} 32 ${LIP + 7} 37 ${LIP + 7}H243C248 ${LIP + 7} 251 ${LIP + 10} 251 ${LIP + 14}V189A29 29 0 0 1 222 219H58A29 29 0 0 1 29 189Z`;

const SPRING = { type: "spring", stiffness: 420, damping: 22, mass: 0.7 } as const;

export function LoginWallet({ mood, tick, done = false, declined = false, shake = 0, flipped = false }: Props) {
  const uid = useId().replace(/:/g, "");
  const reduce = !!useReducedMotion();
  const n = LOGIN_CARDS.length;

  // Per-card nudge layers (a pop or a wiggle), separate from the main position.
  const nudgeY = [useMotionValue(0), useMotionValue(0), useMotionValue(0), useMotionValue(0)];
  const nudgeR = [useMotionValue(0), useMotionValue(0), useMotionValue(0), useMotionValue(0)];
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduce || done || tick === 0) return;
    // A different card each keystroke, front to back and round again.
    const k = n - 1 - (tick % n);
    if (mood === "password") {
      const dir = tick % 2 ? 1 : -1;
      const a = animate(nudgeR[k], [0, 2.2 * dir, -1.2 * dir, 0], { duration: 0.42, ease: "easeOut" });
      return () => a.stop();
    }
    const tilt = tick % 2 ? 2.4 : -2.4;
    const a = animate(nudgeY[k], [0, -10, 0], { duration: 0.5, ease: "easeOut" });
    const b = animate(nudgeR[k], [0, tilt, 0], { duration: 0.5, ease: "easeOut" });
    return () => (a.stop(), b.stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  // Where each card sits: fanned out, a little lower while you type a password, tucked in when done.
  const shift = done ? 56 : mood === "password" ? 14 : mood === "email" ? -4 : 0;

  // Wrong password: a quick head-shake, side to side.
  const shakeX = useMotionValue(0);
  useEffect(() => {
    if (!shake || reduce) return;
    const a = animate(shakeX, [0, -12, 10, -8, 6, -3, 0], { duration: 0.5, ease: "easeOut" });
    return () => a.stop();
  }, [shake, reduce, shakeX]);

  // The pouch squashes as the cards land in it.
  const pouch = useMotionValue(1);
  useEffect(() => {
    if (!done || reduce) return;
    const a = animate(pouch, [1, 0.94, 1.02, 1], { duration: 0.5, delay: 0.12, ease: "easeOut" });
    return () => a.stop();
  }, [done, reduce, pouch]);

  return (
    <m.div
      aria-hidden
      className="relative mx-auto select-none"
      style={{ width: STAGE_W, height: STAGE_H, x: shakeX }}
      initial={false}
      // Done: glide down toward where Home's wallet sits, growing a little, and fade as Home appears.
      animate={done && !reduce ? { scale: 1.12, y: 250, opacity: 0 } : { scale: 1, y: 0, opacity: 1 }}
      transition={done ? { duration: 0.5, delay: 0.4, ease: [0.55, 0, 0.6, 1] } : { duration: 0.3 }}
    >
      {/* Shadow under the pouch */}
      <div
        className="absolute"
        style={{
          left: 16,
          top: 50,
          width: 248,
          height: 178,
          borderRadius: "14px 14px 40px 40px",
          boxShadow: "0 22px 26px -6px rgba(20,30,14,0.36), 0 5px 9px rgba(0,0,0,0.16)",
        }}
      />
      {/* Back of the pouch */}
      <m.svg
        viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
        width={STAGE_W}
        height={STAGE_H}
        className="absolute inset-0"
        style={{ scaleY: pouch, transformOrigin: "50% 100%" }}
      >
        <defs>
          <linearGradient id={`${uid}-back`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b4f30" />
            <stop offset="100%" stopColor="#26341e" />
          </linearGradient>
          <linearGradient id={`${uid}-depth`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(0,0,0,0.4)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </linearGradient>
          <clipPath id={`${uid}-bc`}>
            <path d={BACK} />
          </clipPath>
          <GrainPattern id={`${uid}-g1`} />
        </defs>
        <path d={BACK} fill={`url(#${uid}-back)`} />
        <g clipPath={`url(#${uid}-bc)`}>
          <rect width={STAGE_W} height={STAGE_H} fill={`url(#${uid}-g1)`} />
          <rect x="16" y="50" width="248" height="60" fill={`url(#${uid}-depth)`} />
        </g>
        <path d={BACK} fill="none" stroke="rgba(255,255,255,0.07)" />
      </m.svg>

      {/* Cards, clipped at the bottom of the pouch so tucked cards stay inside it */}
      <div className="absolute inset-0" style={{ clipPath: "inset(-120px -60px 8px -60px)" }}>
      {LOGIN_CARDS.map((look, i) => (
        <m.div
          key={look.bank}
          className="absolute will-change-transform"
          style={{ left: CARD_LEFT, top: 0, width: CARD_W, zIndex: i + 1 }}
          initial={reduce ? false : { y: cardTop(i) + 80, scale: 0.94 }}
          animate={{
            // The front card rises to show its back while the password is shown.
            y: cardTop(i) + shift + (done ? i * -6 : 0) + (flipped && i === n - 1 && !done ? -54 : 0),
            scale: done ? 0.94 : 1,
          }}
          transition={
            reduce
              ? { duration: 0 }
              : { type: "spring", duration: 0.6, bounce: done ? 0.2 : 0.3, delay: done ? (n - 1 - i) * 0.04 : first.current ? 0.15 + i * 0.07 : i * 0.02 }
          }
        >
          <m.div style={{ y: nudgeY[i], rotate: nudgeR[i], transformOrigin: "50% 100%" }} transition={SPRING}>
            {i === n - 1 ? <FrontCard look={look} declined={declined} flipped={flipped} reduce={reduce} /> : <CardArt look={look} />}
          </m.div>
        </m.div>
      ))}
      </div>

      {/* The pocket's lip shades the cards just above it. */}
      <div
        className="pointer-events-none absolute"
        style={{
          left: 30,
          width: 220,
          top: LIP - 14,
          height: 15,
          zIndex: 9,
          background: "linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.22))",
          WebkitMaskImage: "linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)",
          maskImage: "linear-gradient(to right, transparent, #000 10%, #000 90%, transparent)",
        }}
      />

      {/* Front pocket, with the Cadence ring debossed in the leather */}
      <m.svg
        viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
        width={STAGE_W}
        height={STAGE_H}
        className="pointer-events-none absolute inset-0"
        style={{ zIndex: 10, scaleY: pouch, transformOrigin: "50% 100%" }}
      >
        <defs>
          <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2c4025" />
            <stop offset="100%" stopColor="#1c2917" />
          </linearGradient>
          <clipPath id={`${uid}-fc`}>
            <path d={FRONT} />
          </clipPath>
          <GrainPattern id={`${uid}-g2`} />
        </defs>
        <path d={FRONT} fill={`url(#${uid}-front)`} />
        <g clipPath={`url(#${uid}-fc)`}>
          <rect width={STAGE_W} height={STAGE_H} fill={`url(#${uid}-g2)`} />
        </g>
        <path
          d={`M22 ${LIP + 12}C22 ${LIP + 5} 27 ${LIP} 34 ${LIP}H246C253 ${LIP} 258 ${LIP + 5} 258 ${LIP + 12}`}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth={1.5}
        />
        <path d={STITCH} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth={1.6} transform="translate(0 0.7)" />
        <path d={STITCH} fill="none" stroke="rgba(196,214,170,0.7)" strokeWidth={1} strokeDasharray="3.6 3" strokeLinecap="round" />
        {/* Debossed logo: the renewal ring and its dot, pressed into the leather. */}
        <g transform={`translate(${STAGE_W / 2 - 21} ${LIP + 26}) scale(0.35)`}>
          <g transform="translate(0 1.6)" stroke="rgba(255,255,255,0.09)" fill="none" strokeWidth={11} strokeLinecap="round">
            <path d="M60 30 A30 30 0 1 1 33.5 46" />
          </g>
          <path d="M60 30 A30 30 0 1 1 33.5 46" fill="none" stroke="rgba(0,0,0,0.42)" strokeWidth={11} strokeLinecap="round" />
          <circle cx="44" cy="35" r="7" fill="rgba(255,255,255,0.09)" />
          <circle cx="44" cy="33.5" r="7" fill="rgba(0,0,0,0.42)" />
        </g>
      </m.svg>
    </m.div>
  );
}

/** The front card: flips to its back, and takes the "Declined" stamp. */
function FrontCard({ look, declined, flipped, reduce }: { look: CardLook; declined: boolean; flipped: boolean; reduce: boolean }) {
  return (
    <div style={{ perspective: 900 }}>
      <m.div
        className="relative"
        style={{ transformStyle: "preserve-3d" }}
        initial={false}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 24 }}
      >
        <div style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>
          <CardArt look={look} />
          {declined && <Stamp reduce={reduce} />}
        </div>
        <div
          className="absolute inset-0"
          style={{ transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
        >
          <CardBack look={look} />
        </div>
      </m.div>
    </div>
  );
}

/** A red rubber stamp that thumps onto the card. */
function Stamp({ reduce }: { reduce: boolean }) {
  return (
    <m.span
      className="absolute top-[6px] right-[8px] rounded-[5px] px-[6px] py-[1px] text-[12px] font-extrabold tracking-[0.14em] uppercase"
      style={{
        color: "#c0262d",
        border: "2px solid #c0262d",
        boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.35), inset 0 0 0 3px #c0262d33",
        background: "rgba(255,255,255,0.28)",
        rotate: -9,
      }}
      initial={reduce ? false : { scale: 2.2, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 18, mass: 0.6 }}
    >
      Declined
    </m.span>
  );
}

/** The back of a card: magnetic strip, signature panel with the CVV, fine print. */
function CardBack({ look }: { look: CardLook }) {
  return (
    <div className="w-full" style={{ containerType: "inline-size" }}>
      <div
        className="relative w-full overflow-hidden"
        style={{
          aspectRatio: "1.586",
          borderRadius: "5cqw",
          background: `linear-gradient(180deg, rgba(255,255,255,0.28), rgba(255,255,255,0) 45%), ${look.bg}`,
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.65), 0 2px 6px rgba(0,0,0,0.12)",
        }}
      >
        <div className="absolute inset-x-0" style={{ top: "9%", height: "19%", background: "linear-gradient(180deg,#2b2b2b,#111 60%,#262626)" }} />
        <div className="absolute flex items-center" style={{ left: "7cqw", right: "7cqw", top: "36%", height: "14%", gap: "3cqw" }}>
          <div
            className="h-full flex-1"
            style={{
              borderRadius: "1cqw",
              background: "repeating-linear-gradient(-45deg,#fafaf7 0 3px,#ecebe6 3px 6px)",
            }}
          />
          <span
            className="grid h-full place-items-center font-semibold italic tabular-nums"
            style={{ fontSize: "4.4cqw", padding: "0 2.4cqw", borderRadius: "1cqw", background: "#fff", color: "#333" }}
          >
            •••
          </span>
        </div>
        <span className="absolute font-semibold" style={{ left: "7cqw", top: "53%", fontSize: "3.8cqw", color: look.sub }}>
          CVV stays secret. So does your password.
        </span>
      </div>
    </div>
  );
}
