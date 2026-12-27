// Rebuilds a problem from the person's own messages, oldest first. Server only.
//
// Four things are kept apart:
//   1. what the person wrote          -> Entry.question, never changed
//   2. facts read from those words    -> Known, always with the quote it came from
//   3. the model's interpretation     -> Entry.record.understanding, never used to decide a right
//   4. changes the person confirmed   -> Change
// A different value never replaces an established fact by itself. Either the person says it is a
// correction, or Haq asks.
import { isEntry, MAX_ENTRIES, type Entry, type Quotes, type Understanding } from "./case-record.ts";
import { CANCEL, findQuotes, FLIGHT, isAirlineCancellation, MISSED, NEGATION, normalize, NOT_CANCELLED, readFacts, TRAIN, type Facts } from "./facts.ts";
import { AIRLINES } from "./register/contacts.ts";
import type { Reading } from "./understand.ts";

type Value = string | boolean;
export type Known = { value: Value; quote: string };
export type FactKey = "cancelled" | "notice" | "cap" | "missedConnection" | "sameTicket" | "contactMissing" | "extraordinary";
export type DetailKey = "airline" | "flightNumber" | "pnr" | "date";
export const DETAILS = new Set<string>(["airline", "flightNumber", "pnr", "date"]);
export type Change = { fact: FactKey | DetailKey; from: Known; to: Known; how: "corrected" | "confirmed" };
export type Pending = { fact: FactKey; from: Known; to: Known };

export type Case = {
  id: number;
  entries: Entry[];
  opening: string; // the original grievance, in the person's words
  facts: Partial<Record<FactKey, Known>>;
  details: Partial<Record<DetailKey, Known>>;
  unsure: { fact: DetailKey | FactKey; quotes: string[] }[]; // details said in two ways
  changes: Change[];
  pending: Pending[]; // two values, and the person has not said which is right
  wants: Understanding["wants"];
  status: Understanding["status"];
};

// ---------- Checking what the page sends ----------

// null when anything is not exactly as this server would have written it.
export function parseHistory(value: unknown): Entry[] | null {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES || !value.every(isEntry)) return null;
  if (new Set(value.map(({ id }) => id)).size !== value.length) return null;
  for (const [i, { record }] of value.entries()) {
    if (record?.asked && (record.case !== null || record.settles)) return null;
    // "2" only means the second problem if Haq had just asked.
    if (record?.settles && (record.case === null || !value[i - 1]?.record?.asked)) return null;
  }
  return value.reduce<Entry[]>((before, entry) => [...(entry.record?.settles ? join(before, entry.record.case!) : before), entry], []);
}

// The message Haq has just asked about joins the problem the person chose. A plain "ok" in
// between, which has no quotes at all, does not get in the way.
export function join(entries: Entry[], id: number): Entry[] {
  const joined = [...entries];
  for (let i = joined.length - 1; joined[i]?.record?.asked; i--) {
    const { asked, ...record } = joined[i].record!;
    joined[i] = { ...joined[i], record: { ...record, case: id } };
    if (asked && Object.keys(record.quotes).length) break;
  }
  return joined;
}

export const caseIds = (entries: Entry[]) => [...new Set(entries.flatMap(({ record }) => record?.case ?? []))].sort((a, b) => a - b);
export const knownCases = (entries: Entry[]) => caseIds(entries).slice(-8); // the model may pick any of these
export const nextCase = (entries: Entry[]) => (caseIds(entries).at(-1) ?? 0) + 1;
export const activeCase = (entries: Entry[]) => entries.findLast(({ record }) => record?.case)?.record?.case ?? null;

// ---------- Short replies that need no model ----------

const plain = (text: string) => normalize(text).replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ").replace(/\s+/g, " ").trim();
const set = (words: string) => new Set(words.split("|").map((word) => plain(word)));
const YES = set("yes|yeah|yep|correct|yes correct|that is right|that's right|right|हाँ|हां|जी|जी हाँ|जी हां|सही|सही है|हाँ सही है|haan|haan ji|ji haan|ji|sahi hai|হ্যাঁ|হ্যা|হ্যাঁ ঠিক|জি|ঠিক|haa|hyan");
const NO = set("no|nope|wrong|नहीं|नही|जी नहीं|गलत|nahi|nahin|না|ভুল|naa");
const THANKS = set(
  "thanks|thank you|thank you so much|thank you very much|thanks a lot|many thanks|thx|ty|ok|okay|ok thanks|ok thank you|okay thanks|okay thank you|great|great thanks|got it|understood|alright|fine|cool|nice|good|perfect|bye|" +
  "धन्यवाद|बहुत धन्यवाद|बहुत बहुत धन्यवाद|शुक्रिया|ठीक|ठीक है|अच्छा|ठीक है धन्यवाद|समझ गया|समझ गई|थैंक यू|ओके|dhanyavad|dhanyawad|shukriya|theek hai|thik hai|accha|achha|samajh gaya|samajh gayi|" +
  "ধন্যবাদ|অনেক ধন্যবাদ|আচ্ছা|ঠিক আছে|ঠিক আছে ধন্যবাদ|বুঝেছি|বুঝলাম|থ্যাঙ্ক ইউ|ওকে|dhonnobad|thik ache|accha thik ache|bujhechi",
);

// Only when the whole message is one of these. "Thanks, but it was 5 days" goes to the model.
export function isAcknowledgement(question: string) {
  const text = plain(question);
  return THANKS.has(text) || (text === "" && /\p{Extended_Pictographic}/u.test(question));
}

export function readYesNo(question: string) {
  const text = plain(question);
  return YES.has(text) ? "yes" : NO.has(text) ? "no" : null;
}

// The problems Haq lists when it asks which one a message is about: newest first, then a new one.
const LISTED = 4;
export const choices = (entries: Entry[]) => caseIds(entries).toReversed().slice(0, LISTED);

// `fresh` is the number a new problem would get.
export function readChoice(question: string, entries: Entry[], fresh: number): number | null {
  const listed = choices(entries);
  const number = /^\d$/.test(plain(question)) ? Number(plain(question)) : null;
  if (number !== null && number >= 1 && number <= listed.length + 1) return listed[number - 1] ?? fresh;
  const reply = listed.length === 1 ? readYesNo(question) : null;
  return reply === "yes" ? listed[0] : reply === "no" ? fresh : null;
}

// ---------- Reading one message ----------

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
const DATE = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)? (?:${MONTHS})[a-z]*\\b(?: \\d{4})?|\\b(?:${MONTHS})[a-z]* \\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?\\b|\\d{1,2} (?:जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर|জানুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর)`, "u");
const NAMES: [RegExp, string][] = [
  [/air india express|एयर इंडिया एक्सप्रेस|এয়ার ইন্ডিয়া এক্সপ্রেস/u, "air-india-express"],
  [/air india|एयर इंडिया|এয়ার ইন্ডিয়া/u, "air-india"],
  [/indigo|इंडिगो|इंडीगो|ইন্ডিগো/u, "indigo"],
  [/akasa|अकासा|আকাসা/u, "akasa"],
  [/spice ?jet|स्पाइसजेट|স্পাইসজেট/u, "spicejet"],
  [/star air|स्टार एयर|স্টার এয়ার/u, "star-air"],
  [/fly ?91|फ्लाई ?91|ফ্লাই ?91/u, "fly91"],
];

// Helps the model and later letters. Never used to decide a right, so a wrong guess is harmless.
function readDetails(question: string): Partial<Record<DetailKey, Known>> {
  const text = normalize(question);
  const airline = NAMES.map(([pattern, id]) => ({ id, found: text.match(pattern)?.[0] })).find(({ found }) => found);
  const flight = text.match(/\b(6e|ai|ix|qp|sg|s5|ic) ?-?(\d{2,4})\b/);
  const pnr = text.match(/\bpnr\b[^a-z0-9]{0,3}(?:(?:is|no|number)\b[^a-z0-9]{0,3})*((?=[a-z]*\d|[a-z]{6}\b)[a-z0-9]{6})\b/);
  const date = text.match(DATE);
  return {
    ...(airline && { airline: { value: airline.id, quote: AIRLINES.find(({ id }) => id === airline.id)!.name } }),
    ...(flight && { flightNumber: { value: (flight[1] + flight[2]).toUpperCase(), quote: flight[0].toUpperCase() } }),
    ...(pnr && { pnr: { value: pnr[1].toUpperCase(), quote: pnr[1].toUpperCase() } }),
    ...(date && { date: { value: date[0], quote: date[0] } }),
  };
}

const shorten = (text: string, most = 90) => {
  const words = text.replace(/\s+/g, " ").trim();
  return words.length <= most ? words : `${words.slice(0, words.lastIndexOf(" ", most) > 0 ? words.lastIndexOf(" ", most) : most)}…`;
};

function readEntry({ question, record }: Entry): Partial<Record<FactKey, Known>> {
  if (!record) return {};
  const { quotes } = record;
  const facts = readFacts(question, quotes);
  const said = (key: string) => (findQuotes(normalize(question), quotes[key]).length ? shorten(quotes[key]!) : null);
  const known: Partial<Record<FactKey, Known>> = {};
  const add = (fact: FactKey, value: Value | null, quote: string | null) => {
    if (value !== null && quote) known[fact] = { value, quote };
  };
  const byAirline = isAirlineCancellation(question, quotes);
  const notAirline = quotes.cancelledBy === "passenger" || NOT_CANCELLED.test(normalize(question));
  add("cancelled", byAirline ? "airline" : notAirline ? "not" : null, said("cancelQuote") ?? shorten(question));
  add("notice", facts.notice, said("noticeQuote"));
  add("cap", facts.cap, said("durationQuote"));
  const missed = normalize(said("missedConnectionQuote") ?? "");
  add("missedConnection", facts.missedConnection || (MISSED.test(missed) && NEGATION.test(missed) ? false : null), said("missedConnectionQuote"));
  add("sameTicket", facts.sameTicket, said("sameTicketQuote"));
  add("contactMissing", facts.contactMissing, said("contactQuote"));
  add("extraordinary", facts.extraordinary, said("causeQuote"));
  return known;
}

// "Actually", "sorry", "5 days, not 3 hours". Without one of these, a different value is a question.
const CORRECTS =
  /\b(actually|sorry|correction|mistake\w*|mistaken|i meant|i mean|wrong|wrongly|incorrect|galti|galat|asal mein|asole|bhul|maaf)\b|^no\b|[,.;] ?not \d|(^|\s)(असल में|दरअसल|गलत|ग़लत|गलती|ग़लती|सॉरी|माफ|माफ़|আসলে|ভুল|সরি|দুঃখিত)|^(नहीं|नही|না)[,\s]/u;

const OTHER_NUMBER = new Set<string>(["notice", "cap"]);
const digits = (text: string) => normalize(text).match(/\d+/g)?.join() ?? "";

// ---------- Rebuilding a problem ----------

export function buildCase(all: Entry[], id: number): Case {
  const entries = all.filter(({ record }) => record?.case === id);
  const built: Case = { id, entries, opening: entries[0]?.question ?? "", facts: {}, details: {}, unsure: [], changes: [], pending: [], wants: "nothing_specific", status: "not_said" };
  const { facts, details, changes } = built;

  for (const entry of entries) {
    const text = normalize(entry.question);
    const corrects = CORRECTS.test(text);

    // A plain yes or no answers the question Haq asked last.
    const reply = built.pending.length && !entry.record?.settles ? readYesNo(entry.question) : null;
    if (reply) {
      const { fact, from, to } = built.pending.shift()!;
      if (reply === "yes") {
        facts[fact] = to;
        changes.push({ fact, from, to, how: "confirmed" });
      }
      continue;
    }

    for (const [key, to] of Object.entries(readEntry(entry))) {
      const fact = key as FactKey;
      const from = facts[fact];
      const waiting = built.pending.find((item) => item.fact === fact);
      const settle = () => (built.pending = built.pending.filter((item) => item !== waiting));
      if (!from) facts[fact] = to;
      else if (from.value === to.value) {
        // The rule treats 3 and 4 hours alike, so there is nothing to ask. The record still shows it.
        settle();
        if (!OTHER_NUMBER.has(fact) || digits(from.quote) === digits(to.quote)) continue;
        if (corrects) {
          facts[fact] = to;
          changes.push({ fact, from, to, how: "corrected" });
        } else if (!built.unsure.some((item) => item.fact === fact)) built.unsure.push({ fact, quotes: [from.quote, to.quote] });
      }
      else if (corrects || waiting?.to.value === to.value) {
        facts[fact] = to;
        changes.push({ fact, from, to, how: waiting ? "confirmed" : "corrected" });
        settle();
      } else {
        settle();
        // Whether there was a cancellation at all comes before its details.
        built.pending[fact === "cancelled" ? "unshift" : "push"]({ fact, from, to });
      }
    }

    for (const [key, to] of Object.entries(readDetails(entry.question))) {
      const fact = key as DetailKey;
      const from = details[fact];
      if (!from) details[fact] = to;
      else if (from.value !== to.value && corrects) {
        details[fact] = to;
        changes.push({ fact, from, to, how: "corrected" });
        built.unsure = built.unsure.filter((item) => item.fact !== fact);
      } else if (from.value !== to.value && !built.unsure.some((item) => item.fact === fact)) built.unsure.push({ fact, quotes: [from.quote, to.quote] });
    }

    const understanding = entry.record?.understanding;
    if (understanding) {
      if (understanding.wants !== "nothing_specific") built.wants = understanding.wants;
      // Counts only when the person's own words in this message say so.
      if (understanding.status !== "not_said" && findQuotes(text, understanding.statusQuote).length) built.status = understanding.status;
    }
  }
  return built;
}

export const isCovered = ({ facts }: Case) => facts.cancelled?.value === "airline";

// The question to put to the person, if any. Without a cancelled flight its details do not matter.
export const openQuestion = (it: Case) => (isCovered(it) || it.pending[0]?.fact === "cancelled" ? it.pending[0] : undefined);

// What the rule needs, in the form it has always used.
export function factsOf({ facts }: Case): Facts {
  return {
    notice: (facts.notice?.value ?? null) as Facts["notice"],
    cap: (facts.cap?.value ?? null) as Facts["cap"],
    missedConnection: facts.missedConnection?.value === true,
    sameTicket: (facts.sameTicket?.value ?? null) as Facts["sameTicket"],
    contactMissing: facts.contactMissing?.value === true,
    extraordinary: facts.extraordinary?.value === true,
  };
}

// ---------- Which problem a new message belongs to ----------

// A cancelled train or bus is never part of a flight problem, whatever the model says.
export function isOtherTransport(question: string) {
  const text = normalize(question);
  return TRAIN.test(text) && CANCEL.test(text) && !FLIGHT.test(text);
}

// The model's label is only accepted when the rest of its reading, and the message, agree with it.
// null means Haq has to ask.
export function placeMessage(question: string, quotes: Quotes, { label, understanding: { happened } }: Reading, entries: Entry[], fresh: number): number | null {
  if (isOtherTransport(question)) return fresh;
  const cancelled = isAirlineCancellation(question, quotes);
  if (label === "unclear") return null;
  if (label === "new") return cancelled || happened !== "not_said" ? fresh : null;
  const target = buildCase(entries, label);
  if (isCovered(target)) return happened === "not_said" || happened === "cancellation" ? label : null;
  // The first mention of a cancelled flight does not belong in a problem about something else.
  if (cancelled && !FLIGHT.test(normalize(target.entries.map((entry) => entry.question).join(" ")))) return fresh;
  return label;
}

// ---------- What the model is told ----------

const RECENT = 6;
const say = (text: string, most: number) => JSON.stringify(shorten(text, most));

// Short however long the conversation is: every problem's original words and established facts,
// then only the latest messages, including those Haq could not place or answer.
export function describe(entries: Entry[]) {
  const problems = knownCases(entries).map((id) => {
    const it = buildCase(entries, id);
    const known = [...Object.values(it.facts), ...Object.values(it.details)].map(({ quote }) => say(quote, 60));
    return [
      `Problem ${id} began with: ${say(it.opening, 300)}`,
      known.length ? `Already known: ${[...new Set(known)].join("; ")}` : "",
      it.unsure.length || it.pending.length ? `Said in two ways: ${[...it.unsure.map(({ quotes }) => quotes), ...it.pending.map(({ from, to }) => [from.quote, to.quote])].map((pair) => pair.map((quote) => say(quote, 60)).join(" or ")).join("; ")}` : "",
      it.status !== "not_said" ? `Status: ${it.status}` : "",
      isCovered(it) ? "The assistant explained the rule, gave steps and wrote a complaint letter." : "The assistant could not answer it.",
    ].filter(Boolean).join("\n");
  });
  const unplaced = entries.slice(0, -RECENT).filter(({ record }) => !record || record.asked).slice(-RECENT);
  const recent = [...unplaced, ...entries.slice(-RECENT)].map(({ question, record }) => `[${record?.case ? `problem ${record.case}` : record && !record.asked ? "small talk" : "not answered"}] ${say(question, 300)}`);
  return `${problems.join("\n\n")}\n\nLatest messages, oldest first:\n${recent.join("\n")}`;
}

export const nameOf = (entries: Entry[], id: number) => shorten(buildCase(entries, id).opening, 60);
