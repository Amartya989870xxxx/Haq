"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { SECTIONS } from "@/lib/sections";
import { Icon } from "./icons";
import { LogoMark } from "./logo";
import "./site-nav.css";

const PAGES = [["/demo", "Demo"], ["/privacy", "Privacy"]] as const;

// The main navigation of the landing, demo and privacy pages. Small screens get the same links in a menu.
export function SiteNav({ here }: { here: "/" | "/demo" | "/privacy" }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = () => menu.current?.removeAttribute("open");

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !menu.current?.open) return;
      close();
      menu.current.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  const links = (
    <>
      {SECTIONS.map(([id, label]) => (here === "/" ? <a key={id} href={`#${id}`}>{label}</a> : <Link key={id} href={`/#${id}`}>{label}</Link>))}
      {PAGES.map(([href, label]) => <Link key={href} href={href} aria-current={href === here ? "page" : undefined}>{label}</Link>)}
    </>
  );
  // Next.js keeps a page that was left, so the menu has to be closed by hand.
  return (
    <div className="dock" onClick={(event) => (event.target as Element).closest("a") && close()}>
      <Link href="/" aria-label={here === "/" ? "Haq, top of the page" : "Haq, home"} className="dock-mark"><LogoMark className="w-6" /></Link>
      <nav aria-label="Main" className="dock-links">{links}</nav>
      <details ref={menu} className="dock-menu">
        <summary><Icon name="menu" className="size-5" />Menu</summary>
        <nav aria-label="Main">{links}</nav>
      </details>
      <Link href="/app" className="dock-open">Open Haq</Link>
    </div>
  );
}
