import type { Language, Text } from "@/lib/i18n";
import { contactFor, findAirline, type Stage } from "@/lib/register/contacts";
import type { Reply } from "@/lib/reply";
import type { Gmail } from "./gmail-button";
import { LetterBody } from "./letter";
import { SourceNote } from "./source-note";

type Props = { t: Text; reply: Reply; language: Language; gmail: Gmail; turnId: string };
const link = "font-medium text-cobalt underline underline-offset-4 hover:text-navy";

// A short answer to a follow-up. Only the parts this message asked for are shown.
export function ReplyCard({ t, reply, language, gmail, turnId }: Props) {
  const { text, steps, contact, letter, source } = reply;
  return (
    <article className="appear space-y-5">
      <div className="space-y-5 rounded-2xl border border-line bg-cream p-5">
        <div lang={language} className="space-y-2">
          {text.map((sentence, i) => <p key={i}>{sentence}</p>)}
        </div>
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
        {contact && <ContactBox t={t} airlineId={contact.airline} stage={contact.stage} />}
      </div>
      {letter && (
        <section className="surface overflow-hidden">
          <LetterBody t={t} title={t.reply.letter[letter.stage]} text={letter.text} language={language} gmail={gmail} turnId={turnId} stage={letter.stage} airline={letter.airline} />
        </section>
      )}
      {source && (
        <footer className="border-l-4 border-blue pl-4">
          <SourceNote t={t} source={source} reviewed={reply.reviewed} />
        </footer>
      )}
    </article>
  );
}

// Read from the register when it is shown, never from the saved reply, so it cannot be out of date
// or changed in the browser's storage.
function ContactBox({ t, airlineId, stage }: { t: Text; airlineId: string | null; stage: Stage }) {
  const contact = contactFor(airlineId, stage);
  if (!contact) return null;
  const { email, website, phone, page, checked } = contact;
  const airline = findAirline(airlineId ?? "")?.name ?? "";
  return (
    <section className="rounded-xl border border-blue bg-white p-4">
      <h3 className="font-semibold text-navy">{stage === "airsewa" ? "AirSewa" : t.reply.contact[stage](airline)}</h3>
      <dl className="mt-2 space-y-2">
        {email && <Row label={t.reply.email}><span className="break-all font-medium">{email}</span></Row>}
        {phone && (
          <Row label={phone.kind === "whatsapp" ? t.reply.whatsapp : phone.kind === "general" ? t.reply.generalPhone : t.reply.phone}>
            {phone.numbers.map((number) => <a key={number} href={`tel:${number.replace(/[^+\d]/g, "")}`} className={`${link} mr-4 inline-flex min-h-11 items-center`}>{number}</a>)}
          </Row>
        )}
        {website && <Row label={t.reply.website}><a href={website} target="_blank" rel="noreferrer" className={`${link} inline-flex min-h-11 items-center break-all`}>{new URL(website).hostname}</a></Row>}
      </dl>
      {!phone && stage !== "airsewa" && <p className="mt-2 text-base text-slate">{t.reply.noPhone}</p>}
      <p className="mt-2 text-base text-slate">
        {stage !== "airsewa" && <><a href={page} target="_blank" rel="noreferrer" className={link}>{t.gmail.addressSource}</a>. </>}
        {t.reply.checked(checked)}
      </p>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-base text-slate">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
