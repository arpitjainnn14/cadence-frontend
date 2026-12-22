// "hello" written by hand, one continuous stroke, like the greeting on a new
// iPhone or Mac. The line is drawn from left to right (a dash the length of
// the whole path sliding into place), straight on the app's background: no
// pane, bevel or shadow. Colours are --hello-* in index.css, one set per theme.
import { useId } from "react";

/** How long the pen takes; Splash waits for it. */
export const WRITE_MS = 1500;

const PATH =
  "M18 146 C48 132 88 84 92 46 C94 20 74 18 67 46 C59 80 54 118 49 152 C54 118 74 92 94 92 C112 92 107 116 104 132 C101 149 110 155 124 150 C152 141 176 120 173 103 C170 87 147 90 141 113 C135 138 149 154 170 152 C202 148 236 92 240 48 C242 18 221 18 215 48 C207 92 204 152 229 152 C258 150 290 92 294 48 C296 18 275 18 269 48 C261 92 258 152 283 152 C304 152 311 132 319 116 C327 99 341 91 354 92 C377 94 378 150 347 152 C317 153 314 112 338 98 C355 90 366 108 384 107 C395 106 402 101 408 95";

export function HelloScript({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 426 176" className={`block h-auto w-[min(300px,74vw)] ${className}`} role="img" aria-label="Hello">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="18" y1="0" x2="408" y2="0">
          <stop offset="0" style={{ stopColor: "var(--hello-1)" }} />
          <stop offset="0.35" style={{ stopColor: "var(--hello-2)" }} />
          <stop offset="0.68" style={{ stopColor: "var(--hello-3)" }} />
          <stop offset="1" style={{ stopColor: "var(--hello-4)" }} />
        </linearGradient>
      </defs>
      <path
        d={PATH}
        pathLength={1}
        fill="none"
        stroke={`url(#${id})`}
        strokeWidth={12}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1 2"
        style={{ animation: `helloWrite ${WRITE_MS}ms cubic-bezier(.45,.05,.35,1) both` }}
      />
    </svg>
  );
}
