import type { Metadata } from "next";
import Link from "next/link";
import { CasePicker } from "@/components/demo/case-picker";
import { RecordedCaseView } from "@/components/demo/recorded-case";
import { PlainPage } from "@/components/plain-page";
import CASES from "@/lib/demo/cases.json";
import { DEMO_VIDEO_URL, playerOf } from "@/lib/demo/video";
import { isLanguage, LANGUAGES } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Haq demo: three fictional cases",
  description: "A video and three prerecorded conversations in English, Hindi and Bengali that show how Haq handles a cancelled flight. Fictional cases, not legal advice.",
};

const link = "font-medium text-cobalt underline underline-offset-4 hover:text-navy";
const player = playerOf(DEMO_VIDEO_URL);

// Everything here was recorded in advance (lib/demo/record.mjs). The page calls no route and no model.
export default function Page() {
  return (
    <PlainPage here="/demo">
      <section className="grid items-center gap-x-12 gap-y-8 pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pt-14">
        <div>
          <h1 className="text-4xl font-semibold leading-tight text-navy sm:text-5xl">See how Haq handles a cancelled flight</h1>
          <p className="mt-3 text-xl">You say what happened in your own language. Haq asks for what is missing, keeps track of the facts and drafts the complaint.</p>
          <p role="note" className="mt-5 rounded-2xl border border-coral bg-white p-4 font-medium text-navy">
            Demonstration using fictional cases. Responses are illustrative, have not been independently reviewed by a lawyer and are not legal advice.
          </p>
          <a href="#cases" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-navy px-6 font-medium text-white transition-colors hover:bg-navy-light">Read the three cases</a>
        </div>
        <section aria-labelledby="video">
          <h2 id="video" className="text-xl font-semibold text-navy">Watch the demo video</h2>
          <div className="mt-3 aspect-video overflow-hidden rounded-2xl bg-navy shadow-raised">
            {player ? (
              <iframe src={player} title="Haq product demonstration video" allow="autoplay; fullscreen" allowFullScreen className="size-full" />
            ) : (
              <p className="flex size-full items-center justify-center p-6 text-center text-white">The demo video is not here yet. The three cases below show the same journey.</p>
            )}
          </div>
          {player && <p className="mt-2 text-base text-slate">Recorded on a development version of Haq. The video names a real airline, and its answers and compensation amount have not been reviewed by a lawyer. Anything the app itself answers is experimental and not legally reviewed. Played from Google Drive. <a href={DEMO_VIDEO_URL} target="_blank" rel="noreferrer" className={`${link} inline-flex min-h-11 items-center`}>Open the video in a new tab</a></p>}
        </section>
      </section>

      <section id="cases" className="scroll-mt-4 pt-14">
        <h2 className="text-3xl font-semibold text-navy">Three fictional cases</h2>
        <p className="mt-2 max-w-3xl">The passengers, the bookings and “Kalpanik Air” are invented (“kalpanik” means imaginary). Haq’s own code wrote these replies in advance. None of these three cases is a live AI answer.</p>
        <CasePicker
          items={CASES.map(({ language, ...recorded }) => ({
            language,
            english: { hi: "Hindi", bn: "Bengali" }[language],
            name: LANGUAGES.find(({ code }) => code === language)!.name,
            route: recorded.route,
            panel: isLanguage(language) && <RecordedCaseView language={language} {...recorded} />,
          }))}
        />
      </section>

      <section className="pt-16">
        <h2 className="text-3xl font-semibold text-navy">What is real, and what is not live yet</h2>
        <div className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
          <div>
            <h3 className="text-xl font-semibold text-navy">Real, in the prototype</h3>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>The wording, the questions, the case facts and the letters above come from Haq’s own answer code.</li>
              <li>The rule is an official DGCA document, linked under the full answers and letters.</li>
              <li>Haq names no compensation amount here, because it can’t verify an invented airline.</li>
            </ul>
          </div>
          <div>
            <h3 className="text-xl font-semibold text-navy">Not live yet</h3>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              <li>For the three written cases, no AI model was called. We wrote by hand what Sarvam AI would pick out of each message.</li>
              <li>No qualified person has reviewed the rule yet. The app either says that an answer is waiting for a legal check, or, where Haq Airline Beta is open, marks its answers as experimental.</li>
              <li>Haq has not yet passed its own acceptance test for understanding messages safely.</li>
              <li>A fluent reader still has to check the Hindi and Bengali.</li>
            </ul>
          </div>
        </div>
        <p className="mt-6">See also <Link href="/privacy" className={link}>what happens to your words when you use the app</Link>.</p>
      </section>
    </PlainPage>
  );
}
