import type { Language, Text } from "@/lib/i18n";
import type { Stage } from "@/lib/register/contacts";
import { CopyButton } from "./copy-button";
import { GmailButton, type Gmail } from "./gmail-button";
import { Icon } from "./icons";

type Props = {
  t: Text;
  title: string;
  text: string;
  language: Language;
  gmail: Gmail;
  turnId: string;
  stage?: Stage; // who the letter is for. AirSewa takes complaints on its own site, so not by email.
  airline?: string | null;
};

// A letter to copy or to save as a draft. Nothing here sends it.
export function LetterBody({ t, title, text, language, gmail, turnId, stage = "first", airline = null }: Props) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3">
        <h3 className="flex items-center gap-2.5 text-xl font-semibold text-navy">
          <Icon name="document" />
          {title}
        </h3>
        <CopyButton t={t} text={text} />
      </div>
      <div className="px-5 py-6 sm:px-10 sm:py-8">
        <p lang={language} className="whitespace-pre-wrap break-words">
          {text.split(/(\[[^\]]+\])/).map((part, i) =>
            i % 2 ? <mark key={i} className="rounded bg-highlight px-1 text-charcoal">{part}</mark> : part,
          )}
        </p>
      </div>
      <p className="border-t border-line px-5 py-3 text-base text-slate sm:px-10">{t.fillIn}</p>
      {gmail.available && stage !== "airsewa" && <GmailButton t={t} gmail={gmail} turnId={turnId} language={language} complaint={text} stage={stage} airline={airline} />}
    </>
  );
}
