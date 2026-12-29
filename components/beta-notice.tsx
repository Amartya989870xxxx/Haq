import type { Text } from "@/lib/i18n";

// Shown in the conversation while Haq Airline Beta is open. It cannot be closed.
export function BetaNotice({ t }: { t: Text }) {
  const { name, text, sent } = t.beta;
  return (
    <aside data-beta className="mt-5 rounded-2xl border border-blue bg-blue-light px-5 py-4 text-base leading-snug">
      <p className="font-semibold text-navy">{name}</p>
      <p className="mt-1">{text}</p>
      <p className="mt-2 text-slate">{sent}</p>
    </aside>
  );
}
