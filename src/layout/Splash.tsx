// The opening splash: a handwritten "hello" (components/ui/hello-script.tsx)
// shown while the app finds out whether you're signed in and loads Home's data.
//
// - It stays until the word is written, then leaves as soon as the app is ready.
// - If the app isn't ready yet (backend waking up), the word breathes gently.
// - Once per app open: after it leaves it never comes back, e.g. on sign out.
// - With "reduce motion" it isn't shown; the plain loading outline is.
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { HelloScript, WRITE_MS } from "../components/ui/hello-script";

// The writing, plus a beat to read it.
const MIN_MS = WRITE_MS + 250;

export function Splash({ ready }: { ready: boolean }) {
  const reduce = useReducedMotion();
  const [written, setWritten] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setWritten(true), MIN_MS);
    return () => clearTimeout(t);
  }, []);

  // Latch: once it has left, stay gone.
  const leaving = ready && written;
  useEffect(() => {
    if (leaving) setGone(true);
  }, [leaving]);

  const show = !reduce && !gone && !leaving;

  return (
    <AnimatePresence>
      {show && (
        <m.div
          key="splash"
          className="fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-bg"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <div style={written ? { animation: "helloWait 2.4s ease-in-out infinite" } : undefined}>
            <HelloScript />
          </div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
