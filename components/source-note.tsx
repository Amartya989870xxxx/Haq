import { sourceLink } from "@/lib/answer-parts";
import type { Text } from "@/lib/i18n";

// The official document behind a reply, and whether a legal professional has checked Haq's use of it.
export function SourceNote({ t, source, reviewed }: { t: Text; source: string; reviewed?: boolean }) {
  const link = sourceLink(source);
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="font-semibold text-navy">{t.source}</h3>
        {!reviewed && <p className="text-base font-medium text-charcoal">{t.unreviewed}</p>}
      </div>
      <p lang="en" className="text-base text-slate">{source}</p>
      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-cobalt underline underline-offset-4 hover:text-navy">
          {t.openSource}
        </a>
      )}
    </>
  );
}
