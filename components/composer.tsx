import type { RefObject } from "react";
import { LANGUAGES, type ErrorKey, type Text } from "@/lib/i18n";
import type { Preferences } from "@/lib/preferences";
import type { RecorderState } from "@/lib/use-recorder";
import { GmailNotice } from "./gmail-notice";
import { Icon } from "./icons";
import { MicButton, RecordingPanel } from "./mic-button";

type Props = {
  t: Text;
  input: RefObject<HTMLTextAreaElement | null>;
  draft: string;
  onDraft: (draft: string) => void;
  onSend: () => void;
  busy: boolean;
  first: boolean; // nothing asked yet
  recorder: { state: RecorderState; secondsLeft: number; stop: () => void };
  onSpeak: () => void;
  answerLanguage: Preferences["answer"];
  onAnswerLanguage: (language: Preferences["answer"]) => void;
  error: ErrorKey | null;
  onDismiss: () => void;
  beta: boolean; // Haq Airline Beta is open
  gmailOff: boolean; // this site has no Gmail, so the person is told
  onResend: (() => void) | null; // sends a recording that did not get through, when there is one
};

export function Composer(props: Props) {
  const { t, input, draft, onDraft, onSend, busy, first, recorder, onSpeak, answerLanguage, onAnswerLanguage, error, onDismiss, beta, gmailOff, onResend } = props;
  const starting = recorder.state === "starting";
  const canSend = draft.trim() !== "" && !busy && !starting;

  return (
    <div className="shrink-0 px-3 pb-3 md:px-6 md:pb-4">
      <div className="mx-auto max-w-3xl">
        {error && (
          <div role="alert" className="appear mb-2 flex items-start gap-2 rounded-2xl border border-coral bg-white py-2 pl-4 pr-1 shadow-soft">
            <div className="flex-1 py-1.5">
              <p>{t.errors[error]}</p>
              {onResend && (
                <>
                  <p className="mt-1">{t.recordingKept}</p>
                  <button type="button" onClick={onResend} disabled={busy} className="mb-1 mt-3 min-h-11 rounded-full bg-navy px-5 font-medium text-white transition-colors not-disabled:hover:bg-navy-light disabled:opacity-50">{t.retry}</button>
                </>
              )}
            </div>
            <button type="button" onClick={onDismiss} aria-label={t.dismiss} className="icon-button">
              <Icon name="close" />
            </button>
          </div>
        )}

        {gmailOff && <GmailNotice t={t} />}

        <form
          className="rounded-3xl border border-line bg-white p-2.5 shadow-raised transition-colors focus-within:border-slate"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSend) onSend();
          }}
        >
          {recorder.state === "recording" ? (
            <RecordingPanel t={t} secondsLeft={recorder.secondsLeft} onStop={recorder.stop} />
          ) : (
            <>
              {first && <MicButton large quiet={false} disabled={busy || starting} onClick={onSpeak} label={starting ? t.allowMic : t.tapToSpeak} />}
              <textarea
                data-guide="ask"
                ref={input}
                value={draft}
                onChange={(e) => onDraft(e.target.value)}
                onKeyDown={(e) => {
                  // Enter sends, but not while an Indian-language keyboard is still composing.
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (canSend) onSend();
                  }
                }}
                aria-label={t.heading}
                placeholder={t.placeholder}
                maxLength={1000}
                rows={1}
                className="field-sizing-content block max-h-40 min-h-12 w-full resize-none bg-transparent px-3 py-2.5 text-lg leading-7 outline-none placeholder:text-slate"
              />
              <div className="flex items-center gap-2">
                <label data-guide="language" className="mr-auto min-w-0">
                  <span className="sr-only">{t.answerLanguage}</span>
                  <select value={answerLanguage} onChange={(e) => onAnswerLanguage(e.target.value as Preferences["answer"])} className="select max-w-full truncate border-transparent text-slate">
                    <option value="same">{t.answerLanguage}: {t.sameAsQuestion}</option>
                    {LANGUAGES.map(({ code, name }) => (
                      <option key={code} value={code}>{t.answerLanguage}: {name}</option>
                    ))}
                  </select>
                </label>
                {!first && <MicButton large={false} quiet={draft.trim() !== ""} disabled={busy || starting} onClick={onSpeak} label={t.speak} />}
                <button type="submit" disabled={!canSend} aria-label={t.send} title={t.send} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy text-white transition enabled:hover:bg-navy-light disabled:bg-cream disabled:text-slate">
                  <Icon name="send" />
                </button>
              </div>
              {starting && !first && <p role="status" className="px-3 pt-2 text-navy">{t.allowMic}</p>}
            </>
          )}
        </form>
        <p className="mt-2 text-center text-sm leading-snug text-slate">{beta ? t.beta.coverage : t.coverage}</p>
      </div>
    </div>
  );
}
