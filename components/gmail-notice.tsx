import type { Text } from "@/lib/i18n";
import { Icon } from "./icons";

// Shown above the message box while Gmail is switched off. It only informs: nothing here connects.
export function GmailNotice({ t }: { t: Text }) {
  const { name, status, text } = t.gmail.off;
  return (
    <details data-gmail-off className="group mb-2 rounded-2xl border border-line bg-white text-base shadow-soft">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-2xl px-4 py-2 leading-snug [&::-webkit-details-marker]:hidden">
        <Icon name="mail" className="size-5 text-slate" />
        <span className="min-w-0 flex-1 text-sm leading-snug text-slate sm:text-base sm:leading-snug">
          <span className="font-medium text-navy">{name}</span> — <span className="whitespace-nowrap">{status}</span>
        </span>
        <Icon name="plus" className="size-5 text-slate group-open:rotate-45" />
      </summary>
      <div className="max-h-[35dvh] space-y-2 overflow-y-auto px-4 pb-3 leading-snug">
        {text.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      </div>
    </details>
  );
}
