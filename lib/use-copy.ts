import { useEffect, useRef, useState } from "react";

const RESET_MS = 1500;

export function useCopy() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(0); // Only the newest click may change the button.

  useEffect(
    () => () => {
      latest.current = -1;
      clearTimeout(timer.current);
    },
    [],
  );

  async function copy(text: string) {
    const click = ++latest.current;
    clearTimeout(timer.current);
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      copied = false;
    }
    if (click !== latest.current) return;
    setState(copied ? "copied" : "failed");
    // The error stays until the next try, so there is time to read it.
    if (copied) timer.current = setTimeout(() => setState("idle"), RESET_MS);
  }

  return { state, copy };
}
