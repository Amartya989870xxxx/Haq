// Makes cases.json, the recorded conversations on /demo. Run with: node lib/demo/record.mjs
// The replies come from Haq's own answer route. Sarvam is not called: what it would have picked out of
// each message is written below by hand. The airline, the passengers and the bookings are invented.
import { writeFileSync } from "node:fs";
import { POST } from "../../app/api/answer/route.ts";
import { buildCase, parseHistory } from "../case.ts";
import { addTurn, newConversation, previousMessages, takenCases } from "../conversations.ts";

const QUIET = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said" };

// `news` and `facts` stand in for Sarvam. `shows` and `note` are ours, for the reader of the page.
const SCRIPTS = [
  {
    language: "en", passenger: "Asha", route: "Jaipur to Kochi",
    about: "From the first message to a complaint draft, with one missing fact asked for on the way.",
    turns: [
      { say: "My Kalpanik Air flight from Jaipur to Kochi was cancelled. I was told 3 hours before departure.", facts: { event: "flight_cancelled", cancelledBy: "not_stated", airlineQuote: "Kalpanik Air", fromQuote: "Jaipur", toQuote: "Kochi", noticeQuote: "3 hours before departure" }, shows: "Clarification", note: "Asha didn’t say who cancelled the flight, and the rule depends on it. Haq asks instead of assuming." },
      { say: "The airline cancelled it. My PNR is ZX4T9Q and the flight was on 14 December 2026.", facts: { flightDateQuote: "14 December 2026" }, shows: "The rule, applied", note: "Haq can’t verify this airline, so it names no amount and says what to ask in writing." },
      { say: "What should I keep as proof?", news: { wants: "evidence" }, shows: "Evidence", note: "A list for this case, without repeating the whole answer." },
      { say: "Write the complaint letter", news: { wants: "letter" }, shows: "Complaint draft", note: "The date and PNR come from Asha’s messages. What Asha never said stays marked as a blank." },
      { say: "Did you send it to the airline?", shows: "An honest limit", note: "Haq prepares drafts. It does not submit complaints." },
    ],
  },
  {
    language: "hi", passenger: "Imran", route: "Lucknow to Pune",
    about: "A correction, a refusal by the airline, and a letter to the next person in line.",
    turns: [
      { say: "काल्पनिक एयर ने मेरी लखनऊ से पुणे की फ्लाइट 6 घंटे पहले रद्द कर दी।", facts: { event: "flight_cancelled", cancelledBy: "airline", airlineQuote: "काल्पनिक एयर", fromQuote: "लखनऊ", toQuote: "पुणे", noticeQuote: "6 घंटे पहले" }, shows: "Clarification", note: "“6 hours before” could mean before departure or before something else. Haq asks for a yes or no." },
      { say: "हाँ", shows: "The rule, applied", note: "Imran says yes, so the time can now be used." },
      { say: "माफ़ कीजिए, उड़ान से 4 घंटे पहले बताया था, 6 नहीं।", facts: { noticeQuote: "उड़ान से 4 घंटे पहले" }, shows: "Correction", note: "Imran corrects it to 4 hours. Haq replaces the old value and says that the result stays the same." },
      { say: "मैंने शिकायत भेज दी थी, एयरलाइन ने मना कर दिया", news: { status: "refused", statusQuote: "एयरलाइन ने मना कर दिया" }, shows: "The next step", note: "The airline refused, so the new draft is for its Nodal Officer. Haq has no checked contact for this airline and won’t guess one." },
    ],
  },
  {
    language: "bn", passenger: "Mitali", route: "Kolkata to Guwahati",
    about: "Part of a refund arrives, and a second problem is kept apart from the first.",
    turns: [
      { say: "কাল্পনিক এয়ার আমার কলকাতা থেকে গুয়াহাটির ফ্লাইট ছাড়ার ৫ দিন আগে বাতিল করেছে।", facts: { event: "flight_cancelled", cancelledBy: "airline", airlineQuote: "কাল্পনিক এয়ার", fromQuote: "কলকাতা", toQuote: "গুয়াহাটি", noticeQuote: "ছাড়ার ৫ দিন আগে" }, shows: "The rule, applied", note: "Mitali was told 5 days before departure. Haq says that the rule adds no compensation with this much notice." },
      { say: "কী কী কাগজ রাখব?", news: { wants: "evidence" }, shows: "Evidence", note: "Mitali asks which papers to keep." },
      { say: "অর্ধেক টাকা ফেরত পেয়েছি", news: { status: "refunded", statusQuote: "অর্ধেক টাকা ফেরত পেয়েছি" }, shows: "Progress", note: "Half the money came back. Haq notes a part refund and keeps the case open." },
      { say: "আমার পুরীর ট্রেনও বাতিল হয়েছে", news: { case: "new", happened: "cancellation", problemQuote: "আমার পুরীর ট্রেনও বাতিল হয়েছে" }, facts: { event: "something_else_cancelled", cancelledThing: "ট্রেন" }, shows: "An honest limit", note: "A cancelled train is a different problem. Haq keeps it apart and says that it has no rule for trains." },
      { say: "ফ্লাইটের অভিযোগের চিঠি লিখে দিন", news: { case: "1", wants: "letter" }, shows: "Complaint draft", note: "The draft is about the flight only, and it mentions the part refund." },
    ],
  },
];

// What the case file on the page shows. Haq keeps more than this for its own use.
const FIELDS = ["airline", "from", "to", "flightDate", "pnr", "notice", "cancelled", "outcome", "refund"];

export async function record() {
  const before = { fetch: globalThis.fetch, key: process.env.SARVAM_API_KEY, rules: process.env.HAQ_UNREVIEWED_RULES };
  Object.assign(process.env, { SARVAM_API_KEY: "test-key", HAQ_UNREVIEWED_RULES: "local" });
  try {
    const cases = [];
    for (const { turns, ...about } of SCRIPTS) cases.push({ ...about, ...(await converse(turns, about.language)) });
    return cases;
  } finally {
    globalThis.fetch = before.fetch;
    for (const [name, value] of [["SARVAM_API_KEY", before.key], ["HAQ_UNREVIEWED_RULES", before.rules]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

async function converse(script, language) {
  let conversation = newConversation();
  const turns = [];
  for (const [i, { say, news, facts, shows, note }] of script.entries()) {
    const id = `t${i}`;
    conversation = addTurn(conversation, { id, question: say, language, status: "answering" });
    globalThis.fetch = async (_url, init) => {
      const isNews = JSON.parse(init.body).messages[0].content.includes('"happened"');
      return Response.json({ choices: [{ message: { content: JSON.stringify(isNews ? { ...QUIET, ...news } : { event: null, cancelledBy: null, ...facts }) } }] });
    };
    const body = JSON.stringify({ question: say, languageCode: `${language}-IN`, history: previousMessages(conversation, id), taken: takenCases(conversation, id) });
    const res = await POST(new Request("http://localhost/api/answer", { method: "POST", body }));
    if (!res.ok) throw new Error(`${res.status}: ${say}`);
    const answer = await res.json();
    conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)) };
    const { owed, steps, complaint, source, message, reply } = answer;
    if (!owed && !message && !reply) throw new Error(`no reply: ${say}`);
    turns.push({
      question: say, shows, note,
      owed,
      text: reply?.text ?? (message ? [message] : undefined),
      steps: steps ?? reply?.steps,
      letter: complaint ?? reply?.letter?.text,
      source: source ?? reply?.source,
    });
  }
  const history = parseHistory(previousMessages(addTurn(conversation, { id: "end", question: "x", language, status: "answering" }), "end"));
  const facts = buildCase(history, 1).claims
    .filter(({ field, source }) => FIELDS.includes(field) && source.quote)
    .map(({ field, source, status }) => ({ field, quote: source.quote, status }));
  return { turns, facts };
}

export const FILE = new URL("./cases.json", import.meta.url);
export const format = (cases) => `${JSON.stringify(cases, null, 2)}\n`;

if (import.meta.main) writeFileSync(FILE, format(await record()));
