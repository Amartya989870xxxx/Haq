import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLink } from "./brand-link";
import { SiteNav } from "./site-nav";

const link = "inline-flex min-h-11 items-center px-2 font-medium text-navy underline-offset-4 hover:text-cobalt hover:underline sm:px-3";

// The frame of the pages that are only read: /demo and /privacy.
export function PlainPage({ here, children }: { here: "/demo" | "/privacy"; children: ReactNode }) {
  const links = (
    <>
      {here !== "/demo" && <Link href="/demo" className={link}>Demo</Link>}
      {here !== "/privacy" && <Link href="/privacy" className={link}>Privacy</Link>}
      <Link href="/app" className={link}>Open Haq</Link>
    </>
  );
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-7xl items-center px-4 md:px-8"><BrandLink name="Haq" /></div>
        <SiteNav here={here} />
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 md:px-8">{children}</main>
      <footer className="mt-16 border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 pb-28 pt-6 text-base text-slate md:px-8">
          <p>General information, not legal advice. Haq is not a government service.</p>
          <nav aria-label="Footer" className="-mx-2 flex">{links}</nav>
        </div>
      </footer>
    </div>
  );
}
