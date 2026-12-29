"use client";

import { useState, type ReactNode } from "react";

type Item = { language: string; name: string; english?: string; route: string; panel: ReactNode };

// One recorded case at a time. All of them are in the page; the others are only hidden.
export function CasePicker({ items }: { items: Item[] }) {
  const [shown, setShown] = useState(items[0].language);
  return (
    <>
      <div role="group" aria-label="Choose a case" className="mt-6 grid gap-3 sm:grid-cols-3">
        {items.map(({ language, name, english, route }) => (
          <button
            key={language}
            type="button"
            aria-pressed={language === shown}
            onClick={() => setShown(language)}
            className="surface flex min-h-14 items-baseline justify-between gap-3 px-5 py-3 text-left transition-colors hover:border-blue aria-pressed:border-navy aria-pressed:bg-navy aria-pressed:text-white sm:block"
          >
            <span className="block text-xl font-semibold"><span lang={language}>{name}</span>{english && ` ${english}`}</span>
            <span className="block text-base">{route}</span>
          </button>
        ))}
      </div>
      {items.map(({ language, panel }) => <div key={language} hidden={language !== shown} data-case={language}>{panel}</div>)}
    </>
  );
}
