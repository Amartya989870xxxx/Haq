import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";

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
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 md:px-8">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 text-2xl font-semibold leading-none text-navy" aria-label="Haq, home">
            <Logo className="size-9 shrink-0" />
            Haq
          </Link>
          <nav aria-label="Main" className="flex">{links}</nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 md:px-8">{children}</main>
      <footer className="mt-16 border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-6 text-base text-slate md:px-8">
          <p>General information, not legal advice. Haq is not a government service.</p>
          <nav aria-label="Footer" className="-mx-2 flex">{links}</nav>
        </div>
      </footer>
    </div>
  );
}
