import type { Metadata } from "next";
import { PlainPage } from "@/components/plain-page";

export const metadata: Metadata = {
  title: "Privacy: what Haq does with your words",
  description: "What Haq sends, what stays in your browser, and what it can’t promise.",
};

// Every sentence here describes what the code does. Change it together with the code. See docs/deployment.md.
const PARTS: { title: string; points: string[] }[] = [
  {
    title: "What you type",
    points: [
      "Your message, and the earlier messages in that conversation, go to Haq’s server so that it can reply.",
      "Haq’s rule has had no legal review yet. Where Haq Airline Beta is closed, the server only replies that the answer is waiting for a legal check, and does not pass your message on to Sarvam AI.",
      "Where Haq Airline Beta is open, the app says so. Your message, recent earlier messages in that conversation and a summary of your case are then sent to Sarvam AI, which picks out the facts.",
      "Haq’s server has no database of conversations, and its own error log does not include what you wrote.",
    ],
  },
  {
    title: "What you say aloud",
    points: [
      "The microphone is used only after you tap the microphone button and your browser allows it.",
      "The recording goes to Haq’s server. Where voice is set up, the server sends it to Sarvam AI to be written down, even where Haq Airline Beta is closed. Where it is not set up, you get a message that voice is not available.",
      "Haq’s server does not save the recording.",
    ],
  },
  {
    title: "What stays in your browser",
    points: [
      "Your conversations, your language and your other choices are saved in this browser’s own storage. They are not encrypted there, and they have no end date.",
      "Anyone who can use this browser can open Haq and read them. On a shared phone or computer, delete them when you finish.",
      "You can delete conversations one at a time from the list. Clearing this site’s data in your browser removes them all.",
    ],
  },
  {
    title: "The demo page",
    points: [
      "The three cases are fictional and were recorded in advance. Reading them sends no question to Haq or to Sarvam AI.",
      "The video is played by Google Drive. Opening the demo page connects your browser to Google, which handles that under its own privacy policy.",
    ],
  },
  {
    title: "Gmail",
    points: [
      "Saving a letter as a Gmail draft is an optional part of the prototype. It appears only where it has been set up, and works only after you connect your account.",
      "Where it is set up, Haq creates drafts. It does not send email or read your inbox.",
      "Google’s permission is kept encrypted on Haq’s server for up to 7 days, or until you disconnect.",
      "Haq’s own cookies are used only for this. One lasts up to 10 minutes and protects the sign-in. The other lasts up to 7 days and links this browser to your Gmail connection. They hold random codes, not your Google permission or your messages.",
    ],
  },
  {
    title: "Limits on use",
    points: ["Where usage limits are set up, Haq turns your internet address into a code and counts requests against it for up to a day."],
  },
  {
    title: "What Haq can’t promise",
    points: [
      "The company that hosts this site handles your connection, including your internet address, under its own terms. So do Sarvam AI and Google when they are used. Haq does not control how long they keep data.",
      "Haq is a prototype. Its privacy and security have not been independently reviewed.",
      "Please don’t enter ID numbers, card or bank details, or anything you would not want others to see.",
    ],
  },
];

export default function Page() {
  return (
    <PlainPage here="/privacy">
      <div className="max-w-3xl pt-8 lg:pt-14">
        <h1 className="text-4xl font-semibold leading-tight text-navy sm:text-5xl">What Haq does with your words</h1>
        <p className="mt-3 text-xl">Haq needs no account. This page describes what the current prototype does, including what it can’t promise.</p>
        {PARTS.map(({ title, points }) => (
          <section key={title} className="pt-9">
            <h2 className="text-2xl font-semibold text-navy">{title}</h2>
            <ul className="mt-2 list-disc space-y-2 pl-5">{points.map((point) => <li key={point}>{point}</li>)}</ul>
          </section>
        ))}
      </div>
    </PlainPage>
  );
}
