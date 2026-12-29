"use client";

import Link from "next/link";
import { countWords, firstWords, splitOwed } from "@/lib/answer-parts";
import type { CaseRecord, Quotes } from "@/lib/case-record";
import type { Reply } from "@/lib/reply";
import type { Language, Text } from "@/lib/i18n";
import { useReveal } from "@/lib/use-reveal";
import type { Gmail } from "./gmail-button";
import { LetterBody } from "./letter";
import { ReplyCard } from "./reply-card";
import { SourceNote } from "./source-note";

// An earlier message that could not be read when it was sent, and has been read since.
type Recovered = { id: string; record: CaseRecord };

export type Answer =
  | {
      covered: false;
      beta?: boolean; // from Haq Airline Beta, and shown as experimental
      waiting?: boolean; // there is a rule, but nobody has signed it off
      message?: string; // Haq asks something back, or answers a thank you
      reply?: Reply; // a short answer to a follow-up
      record?: CaseRecord;
      recovered?: Recovered;
    }
  | {
      covered: true;
      beta?: boolean;
      owed: string;
      steps: string[];
      complaint: string;
      source: string;
      reviewed?: boolean; // by a legal professional. Missing in answers saved before this was recorded.
      // Not shown. Sent back with the next message, so Haq remembers what was already said.
      record?: CaseRecord;
      recovered?: Recovered;
      // Used instead of `record` in answers saved by an earlier version.
      quotes?: Quotes;
      follows?: boolean;
    };

type Props = {
  t: Text;
  answer: Answer;
  language: Language;
  animate: boolean;
  onAddDetails: () => void;
  gmail: Gmail;
  turnId: string;
};

export function AnswerView(props: Props) {
  const { t, answer, language } = props;
  if (answer.covered) return <CoveredAnswer {...props} answer={answer} />;
  if (answer.reply) return <ReplyCard {...props} reply={answer.reply} />;
  if (answer.message) return <section className="appear rounded-2xl border border-line bg-cream p-5"><p lang={language}>{answer.message}</p></section>;
  return (
    <section className="appear rounded-2xl border border-line bg-cream p-5">
      <h3 className="text-xl font-semibold text-navy">{answer.waiting ? t.waitingTitle : t.uncoveredTitle}</h3>
      <p className="mt-1">{answer.waiting ? t.waiting : t.uncovered}</p>
      {answer.waiting && <Link href="/demo" className="mt-1 inline-flex min-h-11 items-center font-medium text-cobalt underline underline-offset-4 hover:text-navy">{t.seeDemo}</Link>}
    </section>
  );
}

// The whole text is on the page from the start, with the rest still transparent. Lines never
// jump, nothing can be cut off, and screen readers get the full answer at once.
function Reveal({ text, shown }: { text: string; shown: number }) {
  const visible = firstWords(text, shown);
  if (visible.length === text.length) return text;
  return (
    <>
      {visible}
      {visible && <span className="cursor" aria-hidden="true" />}
      <span className="opacity-0">{text.slice(visible.length)}</span>
    </>
  );
}

function CoveredAnswer({ t, answer, language, animate, onAddDetails, gmail, turnId }: Props & { answer: Extract<Answer, { covered: true }> }) {
  const { explanation, missing } = splitOwed(answer.owed);
  const texts = [...explanation, ...(missing ? [missing] : []), ...answer.steps];
  const starts = texts.map((_, i) => texts.slice(0, i).reduce((sum, text) => sum + countWords(text), 0));
  const total = texts.reduce((sum, text) => sum + countWords(text), 0);
  const shown = useReveal(total, animate);
  const done = shown >= total;
  const firstStep = texts.length - answer.steps.length;
  const fade = (visible: boolean) => `transition-opacity duration-300 ${visible ? "" : "opacity-0"}`;

  return (
    <article className="space-y-8">
      <section data-guide="answer">
        <h3 className="appear text-2xl font-semibold text-navy">{t.owed}</h3>
        <div lang={language} className="mt-2 space-y-3">
          {explanation.map((sentence, i) => (
            <p key={i} className={i === 0 ? "text-xl font-medium leading-relaxed text-navy" : ""}>
              <Reveal text={sentence} shown={shown - starts[i]} />
            </p>
          ))}
        </div>
        {missing && (
          <div className={`mt-5 rounded-2xl border border-blue bg-blue-light p-4 ${fade(shown > starts[explanation.length])}`}>
            <h4 className="font-semibold text-navy">{t.missing}</h4>
            <p lang={language} className="mt-1"><Reveal text={missing} shown={shown - starts[explanation.length]} /></p>
            <button type="button" inert={!done} onClick={onAddDetails} className="mt-3 min-h-11 rounded-full bg-navy px-5 font-medium text-white transition-colors hover:bg-navy-light">
              {t.addDetails}
            </button>
          </div>
        )}
      </section>

      <section data-guide="authority" className={fade(shown > starts[firstStep])}>
        <h3 className="text-xl font-semibold text-navy">{t.steps}</h3>
        <ol lang={language} className="mt-3 space-y-3">
          {answer.steps.map((step, i) => (
            <li key={i} className={`flex gap-3 ${fade(shown > starts[firstStep + i])}`}>
              <span className="w-6 shrink-0 font-semibold tabular-nums text-cobalt">{i + 1}.</span>
              <span className="min-w-0"><Reveal text={step} shown={shown - starts[firstStep + i]} /></span>
            </li>
          ))}
        </ol>
      </section>

      <section data-guide="letter" inert={!done} className={`surface overflow-hidden ${fade(done)}`}>
        <LetterBody t={t} title={t.complaint} text={answer.complaint} language={language} gmail={gmail} turnId={turnId} />
      </section>

      <footer data-guide="source" inert={!done} className={`border-l-4 border-blue pl-4 delay-150 ${fade(done)}`}>
        <SourceNote t={t} source={answer.source} reviewed={answer.reviewed} />
      </footer>
    </article>
  );
}
