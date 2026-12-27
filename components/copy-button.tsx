"use client";

import type { Text } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { Icon } from "./icons";

export function CopyButton({ t, text }: { t: Text; text: string }) {
  const { state, copy } = useCopy();
  const copied = state === "copied";
  return (
    <>
      <button
        type="button"
        onClick={() => copy(text)}
        className={`flex min-h-11 items-center justify-center rounded-full border px-4 font-medium transition-colors ${
          copied ? "border-navy bg-navy text-white" : "border-line bg-white text-navy hover:border-blue"
        }`}
      >
        {/* Both labels share one grid cell, so the button never changes width. */}
        <span className="grid">
          {[false, true].map((done) => (
            <span key={String(done)} aria-hidden={done !== copied} className={`col-start-1 row-start-1 flex items-center justify-center gap-2 ${done === copied ? "" : "invisible"}`}>
              <Icon name={done ? "check" : "copy"} />
              {done ? t.copied : t.copy}
            </span>
          ))}
        </span>
      </button>
      <span role="status" className="sr-only">{copied ? t.copied : ""}</span>
      {state === "failed" && <p role="alert" className="w-full text-terracotta-dark">{t.errors.copyFailed}</p>}
    </>
  );
}
