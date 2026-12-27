import { LANGUAGES, type Language } from "@/lib/i18n";
import { Icon } from "./icons";
import { Logo } from "./logo";

// First launch. Every line is in its own language, so nobody needs English to start.
export function LanguageGate({ onChoose }: { onChoose: (language: Language) => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-9 px-5 py-10">
      <h1 className="flex items-center gap-4 text-4xl font-semibold leading-none text-navy">
        <Logo className="size-14 shrink-0" />
        <span className="flex flex-wrap gap-x-3">
          <span lang="bn">হক</span>
          <span lang="hi">हक़</span>
          <span lang="en">Haq</span>
        </span>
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
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cream text-navy transition-colors group-hover:bg-terracotta">
                <Icon name="arrow" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
