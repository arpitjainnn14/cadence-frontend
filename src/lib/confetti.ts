// A short burst of confetti and spinning coins in the card pastels, for a
// successful sign-in. No library: one canvas, appended to <body> so it keeps
// playing while the sign-in screen gives way to Home, removed when done.
// Skipped with "reduce motion".

const COLORS = ["#b3c6f2", "#f2b1b8", "#a6dccd", "#d1b9f8", "#f6d59a", "#c2b9f0", "#f4b9a8"];
const COIN = { face: "#f3c25b", edge: "#b8862a", shine: "#fff1c4" };

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  coin: boolean;
  spin: number;
}

/** Fires a burst from (x, y) in page pixels. Returns a function that stops it early. */
export function burst(x: number, y: number, { count = 70, ms = 1600 } = {}): () => void {
  if (typeof window === "undefined") return () => {};
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const canvas = document.createElement("canvas");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: `${w}px`,
    height: `${h}px`,
    pointerEvents: "none",
    zIndex: "200",
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return () => {};
  }
  ctx.scale(dpr, dpr);

  const bits: Bit[] = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9; // mostly upward
    const speed = 7 + Math.random() * 8;
    const coin = i % 5 === 0;
    return {
      x: x + (Math.random() - 0.5) * 60,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      size: coin ? 9 + Math.random() * 3 : 5 + Math.random() * 5,
      color: COLORS[i % COLORS.length],
      coin,
      spin: Math.random() * Math.PI * 2,
    };
  });

  const t0 = performance.now();
  let last = t0;
  let raf = 0;
  const frame = (now: number) => {
    const dt = Math.min(2, (now - last) / 16.7); // in 60fps frames
    last = now;
    const t = (now - t0) / ms;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
    for (const b of bits) {
      b.vy += 0.32 * dt; // gravity
      b.vx *= 0.985;
      b.vy *= 0.985;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
      b.spin += 0.25 * dt;
      ctx.save();
      ctx.translate(b.x, b.y);
      if (b.coin) {
        // A coin seen spinning: an ellipse whose width follows the spin.
        const sx = Math.max(0.15, Math.abs(Math.cos(b.spin)));
        ctx.scale(sx, 1);
        ctx.beginPath();
        ctx.arc(0, 0, b.size, 0, Math.PI * 2);
        ctx.fillStyle = COIN.edge;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -0.8, b.size - 1.6, 0, Math.PI * 2);
        ctx.fillStyle = COIN.face;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-b.size * 0.3, -b.size * 0.35, b.size * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = COIN.shine;
        ctx.fill();
      } else {
        ctx.rotate(b.rot);
        ctx.scale(1, Math.cos(b.spin)); // paper fluttering
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
      }
      ctx.restore();
    }
    if (t < 1) raf = requestAnimationFrame(frame);
    else canvas.remove();
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    canvas.remove();
  };
}
