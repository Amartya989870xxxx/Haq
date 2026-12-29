import Link from "next/link";
import { LANGUAGES, type Language } from "@/lib/i18n";
import { Icon } from "./icons";
import { Logo } from "./logo";

// First launch. Every line is in its own language, so nobody needs English to start.
export function LanguageGate({ onChoose }: { onChoose: (language: Language) => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-9 px-5 py-10">
      <h1 className="text-4xl font-semibold leading-none text-navy">
        <Link href="/" className="flex w-fit items-center gap-4">
          <Logo className="size-14 shrink-0" />
          <span className="flex flex-wrap gap-x-3">
            <span lang="bn">হক</span>
            <span lang="hi">हक़</span>
            <span lang="en">Haq</span>
          </span>
        </Link>
      </h1>
      <ul className="space-y-3">
        {LANGUAGES.map(({ code, name, start, free }) => (
          <li key={code} lang={code}>
            <button type="button" onClick={() => onChoose(code)} className="surface group flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:border-blue hover:shadow-raised">
              <span>
                <span className="block text-2xl font-semibold text-navy">{name}</span>
                <span className="block">{start}</span>
                <span className="block text-base text-slate">{free}</span>
              </span>
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cream text-navy transition-colors group-hover:bg-coral">
                <Icon name="arrow" />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <nav aria-label="Demo, Privacy" className="flex flex-wrap justify-center gap-x-8 text-base">
        {([["/demo", "ডেমো", "डेमो", "Demo"], ["/privacy", "গোপনীয়তা", "गोपनीयता", "Privacy"]] as const).map(([href, bn, hi, en]) => (
          <Link key={href} href={href} className="flex min-h-11 items-center gap-2 font-medium text-navy underline underline-offset-4 hover:text-cobalt">
            <span lang="bn">{bn}</span>
            <span lang="hi">{hi}</span>
            <span lang="en">{en}</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}
