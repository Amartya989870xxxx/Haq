import type { Turn } from "@/lib/conversations";
import type { Text } from "@/lib/i18n";
import { AnswerView } from "./answer-view";
import type { Gmail } from "./gmail-button";
import { Logo } from "./logo";
import { AnswerSkeleton } from "./skeleton";

type Props = {
  t: Text;
  turn: Turn;
  latest: boolean;
  busy: boolean; // another message is being answered, so trying this one again has to wait
  animate: boolean;
  gmail: Gmail;
  onRetry: () => void;
  onEdit: () => void; // puts the question back in the box, for one that failed
  onAddDetails: () => void; // Haq remembers the conversation, so only the new details are needed
};

export function TurnView({ t, turn, latest, busy, animate, gmail, onRetry, onEdit, onAddDetails }: Props) {
  const settled = turn.status === "done" || turn.status === "failed";
  return (
    <section id={`turn-${turn.id}`} className="turn pb-10 pt-6">
      <div className="flex flex-col items-end">
        {turn.question === null ? (
          <div className="appear w-64 max-w-[85%] space-y-3 rounded-3xl rounded-br-lg bg-cream p-4">
            <p role="status" className="text-slate">{t.transcribing}</p>
            <div className="shimmer h-4 rounded-full" />
          </div>
        ) : (
          <h2 className="appear max-w-[85%] whitespace-pre-wrap break-words rounded-3xl rounded-br-lg bg-cream px-5 py-3 text-navy">{turn.question}</h2>
        )}
        {latest && settled && (
          <button type="button" onClick={turn.status === "failed" ? onEdit : onAddDetails} className="min-h-11 px-2 text-base text-slate underline-offset-4 hover:text-navy hover:underline">{t.edit}</button>
        )}
      </div>

      {turn.question !== null && (
        <div className="mt-4 sm:flex sm:gap-4">
          <Logo className="mb-3 size-8 shrink-0" />
          <div className="min-w-0 flex-1">
            {turn.status === "answering" && <AnswerSkeleton label={t.answering} />}
            {turn.status === "failed" && (
              <div role="alert" className="appear rounded-2xl border border-coral bg-white p-5">
                <p>{t.errors[turn.failure ?? "answerFailed"]}</p>
                <p className="mt-1">{t.notRead}</p>
                {!busy && (
                  <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-full bg-navy px-5 font-medium text-white transition-colors hover:bg-navy-light">{t.retry}</button>
                )}
              </div>
            )}
            {turn.answer && (
              <>
                <p role="status" className="sr-only">{latest ? t.answerReady : ""}</p>
                {/* An older answer is never animated, so a new question completes it at once. */}
                {turn.answer.beta && (
                  <p data-beta-label className="mb-3 text-base leading-snug text-slate">
                    <strong className="mr-1 inline-block rounded-full bg-navy px-3 py-0.5 text-sm font-semibold text-white">{t.beta.label}</strong> {t.beta.check}
                  </p>
                )}
                <AnswerView t={t} answer={turn.answer} language={turn.language} animate={latest && animate} onAddDetails={onAddDetails} gmail={gmail} turnId={turn.id} />
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
