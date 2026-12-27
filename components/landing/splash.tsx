"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

// The same condition as .for-phones in landing.css.
const PHONE = "(max-width: 47.99rem), (max-height: 30rem) and (pointer: coarse)";

export function Splash() {
  const router = useRouter();

  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // `replace`, so the back button leaves Haq instead of playing the splash again.
    function check() {
      clearTimeout(timer);
      if (phone.matches) timer = setTimeout(() => router.replace("/app"), still ? 500 : 1500);
    }
    check();
    phone.addEventListener("change", check);
    return () => {
      clearTimeout(timer);
      phone.removeEventListener("change", check);
    };
  }, [router]);

  return (
    <Link href="/app" replace aria-label="Open Haq" className="for-phones splash">
      <svg viewBox="0 0 64 64" className="size-28" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#0b1433" />
        <path className="splash-bubble" d="M20 13h24a9 9 0 0 1 9 9v15a9 9 0 0 1-9 9H31l-10 8v-8h-1a9 9 0 0 1-9-9V22a9 9 0 0 1 9-9Z" fill="#fbfaf7" />
        <path className="splash-bar" d="M22.5 24.5h19" pathLength="1" />
        <path className="splash-bar" d="M22.5 34.5h19" pathLength="1" />
      </svg>
      <span className="splash-names" aria-hidden="true">
        <span lang="hi">हक़</span>
        <span>Haq</span>
        <span lang="bn">হক</span>
      </span>
    </Link>
  );
}
