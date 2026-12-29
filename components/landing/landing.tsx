import { Instrument_Sans } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { LogoMark } from "@/components/logo";
import { sourceLink } from "@/lib/answer-parts";
import SAMPLE from "@/lib/guide-sample.json";
import { en } from "@/lib/i18n/en";
import { Flaps, Focus, Heading, Letter, Pen, Wave } from "./bits";
import { Closing } from "./closing";
import { CREDITS } from "./credits";
import { Features } from "./features";
import "./landing.css";
import queue from "./photos/queue.jpg";
import typist from "./photos/typist.jpg";
import { Showcase } from "./showcase";
import { Steps } from "./steps";
import { Walls } from "./walls";

// Only this page uses it. The app keeps Anek, which is drawn for all three of its scripts.
const display = Instrument_Sans({ variable: "--font-display", subsets: ["latin", "latin-ext"], axes: ["wdth"] });

const { answer } = SAMPLE.en;
const [told, choice, amount, exceptions] = answer.owed.split(/(?<=\.) /);
const DOCUMENT = sourceLink(answer.source)!;

const NAV = [
  ["#about", "What is Haq?"],
  ["#how", "How it works"],
  ["#features", "Features"],
  ["#faq", "FAQ"],
];

const question = (language: "en" | "hi" | "bn") => <div className="sheet-say" lang={language}><Wave /><p>{SAMPLE[language].question}</p></div>;
const note = (title: string, text: string) => <div className="sheet-note"><b>{title}</b><p>{text}</p></div>;
const letter = (language: "en" | "hi" | "bn") => <div className="sheet-letter" lang={language}><Letter language={language} lines={4} /></div>;

const STEPS = [
  { title: "Explain your problem", text: "Type it, or tap and speak. Use your own words, in Hindi, Bengali or English. There is no form to fill in.", sheets: [question("en"), question("hi"), question("bn")] },
  { title: "Understand your rights", text: "Haq picks the facts out of your words and applies the official rule. If a detail is missing, it asks you.", sheets: [note(en.owed, told), note("How much", amount), note(en.source, answer.source.split(", paragraph")[0])] },
  { title: "Discover your options", text: "See what you can ask for, and when the airline does not have to pay.", sheets: [note("What the airline must give you", choice), note("When nothing is due", exceptions), note("How much", amount)] },
  { title: "Generate your complaint", text: "Haq writes the letter and names the rule in it. The parts only you know are marked for you to fill in.", sheets: [letter("en"), letter("hi"), letter("bn")] },
  { title: "Take the next step", text: "Copy the letter or save it as a Gmail draft, then send it yourself. If the airline doesn’t help, Haq tells you where to go.", sheets: answer.steps.map((step, i) => note(`Step ${i + 1}`, step)) },
];

// Only the first row is built, and it can be seen only in the demo. Keep this honest: it is a promise to the person reading it.
const COVERAGE = [
  { area: "Flights cancelled by the airline", detail: "In India: refunds, other flights and compensation", ready: true },
  { area: "More travel problems", detail: "Delays, denied boarding, trains and buses", ready: false },
  { area: "Consumer rights", detail: "Faulty goods, refunds and warranties", ready: false },
  { area: "Banking complaints", detail: "Wrong charges and blocked accounts", ready: false },
  { area: "Work", detail: "Unpaid wages, notice and dismissal", ready: false },
  { area: "Public services", detail: "Certificates, pensions and delayed applications", ready: false },
  { area: "Police and legal procedures", detail: "Reporting a crime, and what happens next", ready: false },
  { area: "Talking to a legal professional", detail: "Scheduled one-to-one sessions", ready: false },
];

const PRINCIPLES = [
  ["Official sources first", "The rules come from government documents, and every answer links to the one it used."],
  ["No invented law", "AI only picks the facts out of your message. The rule, the amounts and the wording are fixed in advance."],
  ["Doubt is shown", "If an answer depends on something you haven’t said, Haq asks. If it doesn’t cover your problem, it says so."],
  ["You stay in charge", "Haq never sends anything for you. You check the letter and press send."],
];

const FAQ = [
  { q: "What can Haq help me with today?", a: "For now, this site is a demonstration. The prototype covers flights that an airline has cancelled, and the demo page shows it with three fictional cases. No legal professional has reviewed the rule yet. Where Haq Airline Beta is open, the app gives experimental answers about a cancelled flight and marks each one. Where it is closed, the app tells you so. Everything else listed above is planned." },
  { q: "Is this legal advice?", a: "No. Haq gives general information about official rules. It isn’t a lawyer, and its wording has not yet been reviewed by one. Each answer links to the official document so you can check it. For free legal help, you can call the legal aid helpline 15100." },
  { q: "Which languages can I use?", a: "Haq is built for Hindi, Bengali and English, typed or spoken. The demo has one case in each language. Voice depends on a speech service and may not be available on this site." },
  { q: "Will Haq send emails for me?", a: "No. Haq only prepares drafts, and you send them yourself. The prototype can also save a letter as a Gmail draft, but only where that has been set up." },
  { q: "Do I need an account?", a: "No. You can open the demo and the app without one." },
];

export function Landing() {
  return (
    <div className={`for-desktops landing ${display.variable}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-navy focus:px-5 focus:py-3 focus:text-white">Skip to the main content</a>

      <header className="dock">
        <Link href="/" aria-label="Haq, top of the page" className="dock-mark"><LogoMark className="w-6" /></Link>
        <nav aria-label="Main">
          {NAV.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          <Link href="/demo">Demo</Link>
        </nav>
        <Link href="/app" className="dock-open">Open Haq</Link>
      </header>

      <main id="main">
        <section className="hero">
          <Walls />
          <div className="hero-centre">
            <span className="hero-mark"><LogoMark className="w-[56%]" /></span>
            <p className="hero-status">Haq <span><i />Prototype, with a recorded demo</span></p>
            <h1>Know your rights. <span className="quiet block">Know your next step.</span></h1>
            <p className="hero-text">Haq is being built to explain your rights in your own language and draft the complaint. See it in three fictional cases.</p>
            <div className="hero-actions">
              <Link href="/demo" className="pill pill-dark"><span>See the demo</span><Icon name="arrow" className="size-5" /></Link>
              <a href="#about" className="pill pill-light"><span>Discover Haq</span></a>
            </div>
            <label className="hero-pause">
              <input type="checkbox" aria-label="Pause the moving pictures" className="sr-only" />
              <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
                <path className="when-moving" d="M7 5h3.5v14H7ZM13.5 5H17v14h-3.5Z" />
                <path className="when-paused" d="M8 5v14l11-7Z" />
              </svg>
              <span className="when-moving">Pause the pictures</span>
              <span className="when-paused">Play the pictures</span>
            </label>
          </div>
        </section>

        <section id="about" className="about">
          <h2 className="sr-only">What is Haq?</h2>
          <div className="about-words">
            <p><Focus>Haq means “right”. It is something that</Focus> <Pen stroke="marker"><Focus>already belongs to you.</Focus></Pen></p>
            <p><Focus>But most rights are</Focus> <Pen stroke="circle"><Focus>hard to find</Focus></Pen> <Focus>when you need them. When an airline cancels your flight, the rule that protects you sits deep in a long official document.</Focus></p>
            <p><Focus>So Haq starts with you. You</Focus> <Pen stroke="line"><Focus>say what happened,</Focus></Pen> <Focus>and it finds the rule, explains what you can ask for, and writes the letter.</Focus></p>
          </div>
          <div className="plain rise">
            <div className="paper" aria-hidden="true">
              {Array.from({ length: 23 }, (_, i) => <i key={i} style={{ width: `${[96, 88, 93, 71, 97, 90, 84, 95, 62][i % 9]}%` }} className={i === 11 ? "paper-line" : ""} />)}
            </div>
            <div className="plain-answer">
              <p className="plain-label">From pages of official text to the part about you</p>
              <p className="plain-lead">{told}</p>
              <p>{choice}</p>
              <p className="plain-source"><Icon name="document" className="size-5" />{en.source}: {answer.source.split(", Section")[0]}</p>
            </div>
          </div>
        </section>

        <section id="how">
          <Steps steps={STEPS}><Heading strong="5 steps" quiet="from “what happened?” to a plan" className="text-center" /></Steps>
        </section>

        <section id="coverage" className="coverage scroll-mt-4">
          <Heading strong="The prototype covers one problem." quiet="You can see it in the demo. The rest are planned." className="max-w-[24ch] !text-white" />
          <table className="board">
            <caption className="sr-only">What Haq covers now and what is planned</caption>
            <thead className="sr-only"><tr><th scope="col">Area</th><th scope="col">For example</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {COVERAGE.map(({ area, detail, ready }) => (
                <tr key={area} data-ready={ready || undefined}>
                  <th scope="row">{area}</th>
                  <td>{detail}</td>
                  <td><Flaps text={ready ? "IN DEMO" : "PLANNED"} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <Features />
        <Showcase />

        <section id="why" className="why scroll-mt-4">
          <figure className="why-photo">
            <Image src={typist} alt="A typist sits at a typewriter on a Kolkata pavement, face hidden behind one hand, with papers alongside." sizes="50vw" placeholder="blur" className="drift" />
            <figcaption>A street typist in Kolkata. People have long needed help putting a problem into official words.</figcaption>
          </figure>
          <div className="why-words">
            <Heading strong="A right you can’t use is only a sentence in a document." quiet="Haq exists to make it usable." />
            <dl>
              {PRINCIPLES.map(([title, text]) => <div key={title} className="rise"><dt>{title}</dt><dd>{text}</dd></div>)}
            </dl>
          </div>
          <figure className="why-second rise"><Image src={queue} alt="People stand in a long line outside an airport terminal at night." sizes="24vw" placeholder="blur" /></figure>
        </section>

        {/* The closing scene lies underneath, and this last page lifts off it. */}
        <div className="last">
          <section id="faq" className="faqs">
            <Heading strong="Before you start." quiet="FAQ" className="text-center" />
            <div className="faq-list">
              {FAQ.map(({ q, a }) => (
                <details key={q} name="faq" className="faq rise">
                  <summary>{q}<Icon name="plus" className="size-6" /></summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </section>
          <Closing />
        </div>
      </main>

      <footer className="footer">
        <div className="wrap">
          <div className="footer-top">
            <div>
              <p className="footer-name"><LogoMark className="w-9" />Haq</p>
              <p className="mt-4 max-w-sm">General information, not legal advice. Haq is not a government service.</p>
            </div>
            <nav aria-label="Footer">
              <ul>
                {NAV.map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}
                <li><Link href="/demo">Demo</Link></li>
                <li><Link href="/app">Open Haq</Link></li>
              </ul>
              <ul>
                <li><a href={DOCUMENT} target="_blank" rel="noreferrer">DGCA rule on cancelled flights (PDF)</a></li>
                <li><a href="https://airsewa.gov.in" target="_blank" rel="noreferrer">AirSewa</a></li>
                <li><a href="tel:15100">Legal aid helpline 15100</a></li>
              </ul>
            </nav>
          </div>
          <div id="privacy" className="footer-privacy">
            <h2>Privacy</h2>
            <p>When voice or Haq Airline Beta is on, your words are sent to Sarvam AI, which turns speech into text and reads your message. <Link href="/privacy" className="underline">Read the privacy page</Link></p>
            <p>Your conversations are saved only in your own browser. You can delete them there at any time.</p>
            <p>Where Gmail is set up and you connect it, Haq keeps that permission encrypted for up to 7 days, or until you disconnect. It saves drafts and never reads or sends your email.</p>
          </div>
          <details className="footer-credits">
            <summary>Photo credits <Icon name="plus" className="size-5" /></summary>
            <p>From Wikimedia Commons, cropped, toned and arranged. The edited pictures are shared under the same licences.</p>
            <ul>
              {CREDITS.map(({ what, by, page, licence, terms }) => (
                <li key={what}><a href={page} target="_blank" rel="noreferrer">{what}</a>, {by}, <a href={terms} target="_blank" rel="noreferrer">{licence}</a></li>
              ))}
            </ul>
          </details>
        </div>
      </footer>
    </div>
  );
}
