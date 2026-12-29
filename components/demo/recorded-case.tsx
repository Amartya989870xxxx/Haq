import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { SourceNote } from "@/components/source-note";
import { splitOwed } from "@/lib/answer-parts";
import { TEXT, type Language } from "@/lib/i18n";

export type Turn = { question: string; shows: string; note: string; owed?: string; text?: string[]; steps?: string[]; letter?: string; source?: string };
export type RecordedCase = { passenger: string; route: string; about: string; turns: Turn[]; facts: { field: string; quote: string; status: string }[] };

const FIELDS: Record<string, string> = {
  airline: "Airline, not verified by Haq",
  from: "From",
  to: "To",
  flightDate: "Flight date",
  pnr: "PNR",
  notice: "When they were told",
  cancelled: "Cancelled by the airline",
  outcome: "The airline’s answer",
  refund: "Refund",
};
// How Haq holds each fact. See lib/ledger.ts.
const STATUS: Record<string, string> = { reported: "As told", confirmed: "Confirmed", corrected: "Replaced" };

export function RecordedCaseView({ language, passenger, route, about, turns, facts }: RecordedCase & { language: Language }) {
  return (
    <div className="mt-8 grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div>
        <h3 className="text-2xl font-semibold text-navy">{passenger}, {route}</h3>
        <p className="mt-1">{about}</p>
        <ol>{turns.map((turn, i) => <li key={i} className="pt-8"><RecordedTurn turn={turn} language={language} /></li>)}</ol>
      </div>
      <aside className="surface p-5 lg:sticky lg:top-6" aria-label={`${passenger}’s case file`}>
        <h3 className="flex items-center gap-2.5 text-xl font-semibold text-navy"><Icon name="document" />Case file</h3>
        <p className="mt-1 text-base text-slate">What Haq has noted by the end, in {passenger}’s own words.</p>
        <dl className="mt-3 divide-y divide-line">
          {facts.map(({ field, quote, status }) => (
            <div key={quote + field} className="py-2.5">
              <dt className="flex items-baseline justify-between gap-3 text-base text-slate">
                {FIELDS[field]}
                <span className={status === "confirmed" ? "font-medium text-cobalt" : ""}>{STATUS[status]}</span>
              </dt>
              <dd lang={language} className="text-navy">{status === "corrected" ? <s className="text-slate">{quote}</s> : quote}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 border-t border-line pt-3 text-base text-slate">Each fact keeps the words it came from. “Confirmed” means that it came in a reply to Haq’s question.</p>
      </aside>
    </div>
  );
}

function RecordedTurn({ turn, language }: { turn: Turn; language: Language }) {
  const t = TEXT[language];
  const { question, shows, note, owed, text, steps, letter, source } = turn;
  const { explanation, missing } = owed ? splitOwed(owed) : { explanation: text ?? [], missing: null };
  return (
    <>
      <div className="border-l-4 border-cobalt pl-4 text-base">
        <p className="font-semibold text-navy">{shows}</p>
        <p>{note}</p>
      </div>
      <p lang={language} className="ml-auto mt-4 w-fit max-w-[85%] break-words rounded-3xl rounded-br-lg bg-cream px-5 py-3 text-navy">{question}</p>
      <div className="mt-4 sm:flex sm:gap-4">
        <Logo className="mb-3 size-8 shrink-0" />
        <div className="min-w-0 flex-1 space-y-5 rounded-2xl border border-line bg-white p-5">
          <p className="text-base font-medium text-slate">Prerecorded reply</p>
          <div lang={language} className="space-y-2">
            {explanation.map((sentence, i) => <p key={i} className={owed && i === 0 ? "text-xl font-medium leading-relaxed text-navy" : ""}>{sentence}</p>)}
          </div>
          {missing && (
            <div lang={language} className="rounded-2xl border border-blue bg-blue-light p-4">
              <p className="font-semibold text-navy">{t.missing}</p>
              <p className="mt-1">{missing}</p>
            </div>
          )}
          {steps && (
            <ol lang={language} className="space-y-3">
              {steps.map((step, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-6 shrink-0 font-semibold tabular-nums text-cobalt">{i + 1}.</span>
                  <span className="min-w-0">{step}</span>
                </li>
              ))}
            </ol>
          )}
          {/* No copy or Gmail button: this letter is about nobody. A full answer has its first draft folded away. */}
          {letter && (
            <details open={!owed} className="rounded-xl border border-line">
              <summary lang={language} className="min-h-11 cursor-pointer px-4 py-2.5 font-semibold text-navy">{t.complaint}</summary>
              <p lang={language} className="whitespace-pre-wrap break-words border-t border-line px-4 py-5 sm:px-8">
                {letter.split(/(\[[^\]]+\])/).map((part, i) => (i % 2 ? <mark key={i} className="rounded bg-highlight px-1 text-charcoal">{part}</mark> : part))}
              </p>
            </details>
          )}
          {source && <div lang={language} className="border-l-4 border-blue pl-4"><SourceNote t={t} source={source} reviewed={false} /></div>}
        </div>
      </div>
    </>
  );
}
