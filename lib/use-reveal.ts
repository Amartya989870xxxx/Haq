import { useEffect, useState, useSyncExternalStore } from "react";

const MS_PER_WORD = 26;
const MAX_MS = 2400; // Long answers speed up instead of taking longer.
const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(notify: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

// How many of `total` words to show. The full answer is already here, so this follows the
// clock: a slow device or a hidden tab skips ahead rather than falling behind.
export function useReveal(total: number, active: boolean) {
  const calm = useReducedMotion();
  const animate = active && !calm;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!animate) return;
    const duration = Math.min(MAX_MS, total * MS_PER_WORD);
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function tick() {
      const progress = Math.min(1, (performance.now() - startedAt) / duration);
      setShown(Math.ceil(progress * total));
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [animate, total]);

  return animate ? shown : total;
}
