// Rebuilds a problem from the person's own messages, oldest first. Server only.
//
// Four things are kept apart:
//   1. what the person wrote          -> Entry.question, never changed
//   2. facts read from those words    -> Known, always with the quote it came from
//   3. the model's interpretation     -> Entry.record.understanding, never used to decide a right
//   4. changes the person confirmed   -> Change
// A different value never replaces an established fact by itself. Either the person says it is a
// correction, or Haq asks.
import { isEntry, MAX_ENTRIES, type CaseRecord, type Entry, type Quotes, type Understanding } from "./case-record.ts";
import { addDays, readDate, sameDate, spanOf, type Span } from "./dates.ts";
import { isNoName, originOf, readDetails, readOrigin, saysNotKnown, type DetailKey, type Origin } from "./details.ts";
import { CANCEL, findQuotes, FLIGHT, MISSED, NEGATION, normalize, readAccepted, readEvent, readFacts, TRAIN, type Event, type Facts } from "./facts.ts";
import { isAbroad, isInIndia } from "./places.ts";
import { STAGES, type Stage } from "./register/contacts.ts";
import { reachedIn, type Reading } from "./understand.ts";

type Value = string | boolean;
export type Known = { value: Value; quote: string };
// `india`: the flight starts or ends in India. `accepted`: they took the flight the airline gave instead.
export type FactKey = "cancelled" | "notice" | "cap" | "missedConnection" | "sameTicket" | "contactMissing" | "extraordinary" | "flightDate" | "india" | "accepted";
export const DETAILS = new Set<string>(["airline", "flightNumber", "pnr"]);
export type Change = { fact: FactKey | DetailKey; from: Known; to: Known; how: "corrected" | "confirmed" };
export type Pending = { fact: FactKey; from: Known; to: Known };

export type Case = {
  id: number;
  entries: Entry[];
  opening: string; // the original grievance, in the person's words
  facts: Partial<Record<FactKey, Known>>;
  details: Partial<Record<DetailKey, Known>>;
  event: Event; // what happened, from the last message that says. Only used when no flight was cancelled
  places: { from: string | null; to: string | null }; // in the person's words
  told: Span | null; // when they were told of the cancellation
  // The airline they named. `origin` comes from Haq's lists only. `said` is what the person claims
  // about one in no list, and "unknown" there means they do not know. null: no airline is settled.
  carrier: { name: string; origin: Origin; said: Origin | null } | null;
  unsure: { fact: DetailKey | FactKey; quotes: string[] }[]; // details said in two ways
  changes: Change[];
  pending: Pending[]; // two values, and the person has not said which is right
  status: Understanding["status"];
  // Where the complaint stands. It moves forward only on the person's own words.
  complained: boolean | null; // null: they have not said
  reported: boolean; // refused or left without a reply, but not known whether they had complained
  outcome: "refused" | "no_reply" | null;
  stage: Stage; // the step that is open to them now
  resolved: boolean;
  airline: string | null; // null when unknown, or when two were named
  noName: boolean; // they were asked which airline it was, and do not know
  otherAirline: boolean; // they were asked, and it is not one Haq has contacts for
  // The latest message.
  now: Request;
  open: CaseRecord["asks"] | null; // what Haq asked back
  kept: Pending | null; // they just said no to a change
};
export type Request = Pick<Understanding, "wants" | "status"> & { topic: NonNullable<Understanding["topic"]> };
const NOTHING: Request = { wants: "nothing_specific", status: "not_said", topic: "not_said" };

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
export const knownCases = (entries: Entry[]) => caseIds(entries).slice(-12); // the model may pick any of these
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
const LISTED = 8; // one digit is enough to answer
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

const shorten = (text: string, most = 90) => {
  const words = text.replace(/\s+/g, " ").trim();
  return words.length <= most ? words : `${words.slice(0, words.lastIndexOf(" ", most) > 0 ? words.lastIndexOf(" ", most) : most)}…`;
};

function readEntry({ question, record }: Entry, corrects = false): Partial<Record<FactKey, Known>> {
  if (!record) return {};
  const { quotes } = record;
  const facts = readFacts(question, quotes);
  const said = (key: string) => (findQuotes(normalize(question), quotes[key]).length ? shorten(quotes[key]!) : null);
  const known: Partial<Record<FactKey, Known>> = {};
  const add = (fact: FactKey, value: Value | null, quote: string | null) => {
    if (value !== null && quote) known[fact] = { value, quote };
  };
  const event = readEvent(question, quotes);
  const byAirline = event === "cancelled";
  // "Sorry, it was only delayed" takes the cancellation back. A delay by itself does not: a flight
  // can be delayed first and cancelled later.
  const notAirline = event === "passenger" || event === "not" || (corrects && (event === "delay" || event === "denied" || event === "maybe" || event === "other"));
  add("cancelled", byAirline ? "airline" : notAirline ? "not" : null, said("cancelQuote") ?? shorten(question));
  add("notice", facts.notice, said("noticeQuote"));
  add("cap", facts.cap, said("durationQuote"));
  const missed = normalize(said("missedConnectionQuote") ?? "");
  add("missedConnection", facts.missedConnection || (MISSED.test(missed) && NEGATION.test(missed) ? false : null), said("missedConnectionQuote"));
  add("sameTicket", facts.sameTicket, said("sameTicketQuote"));
  add("contactMissing", facts.contactMissing, said("contactQuote"));
  add("extraordinary", facts.extraordinary, said("causeQuote"));
  add("accepted", readAccepted(question, quotes), said("acceptedQuote"));
  // The same words cannot say both how long before and on which day.
  const date = quotes.flightDateQuote !== quotes.noticeQuote && said("flightDateQuote") ? readDate(quotes.flightDateQuote!, record.on) : null;
  add("flightDate", date?.value ?? null, date?.quote ?? null);
  return known;
}

// "Actually", "sorry", "5 days, not 3 hours". Without one of these, a different value is a question.
const CORRECTS =
  /\b(actually|sorry|correction|mistake\w*|mistaken|i meant|i mean|wrong|wrongly|incorrect|galti|galat|asal mein|asole|bhul|maaf)\b|^no\b|[,.;] ?not \d|(^|\s)(असल में|दरअसल|गलत|ग़लत|गलती|ग़लती|सॉरी|माफ|माफ़|আসলে|ভুল|সরি|দুঃখিত)|^(नहीं|नही|না)[,\s]/u;

const OTHER_NUMBER = new Set<string>(["notice", "cap"]);
const digits = (text: string) => normalize(text).match(/\d+/g)?.join() ?? "";

// ---------- Rebuilding a problem ----------

const SAYS_YES = /^(yes|yeah|yep|haan|haa|ha|ji|hyan)\b|^(हाँ|हां|जी|হ্যাঁ|হ্যা|জি)(?=[\s,।.!]|$)/u;
const YES_OR_NO = new Set<unknown>(["complained", "cancelled", "india"]);
const STEPS = ["not_said", "airline", "nodal", "appellate", "airsewa"]; // the step each one is

export function buildCase(all: Entry[], id: number): Case {
  const entries = all.filter(({ record }) => record?.case === id);
  const built: Case = { id, entries, opening: entries[0]?.question ?? "", facts: {}, details: {}, unsure: [], event: null, places: { from: null, to: null }, told: null, carrier: null, changes: [], pending: [], status: "not_said", complained: null, reported: false, outcome: null, stage: "first", resolved: false, airline: null, noName: false, otherAirline: false, now: NOTHING, open: null, kept: null };
  const { facts, details, changes } = built;
  let tried = 0; // the furthest step they have written to: 1 is the airline itself, 4 is AirSewa
  let failed = 0; // the furthest step that did not solve it
  let origin: { of: string; said: Origin } | null = null; // where they said an unknown airline is from

  for (const entry of entries) {
    const text = normalize(entry.question);
    const corrects = CORRECTS.test(text);

    const asked = built.open;
    const before = built.now;
    built.open = entry.record?.asks ?? null;
    built.kept = null;
    // Picking a problem from Haq's list says nothing by itself.
    if (entry.record?.settles) continue;

    const unlisted = details.airline && originOf(String(details.airline.value)) === "unknown" ? details.airline : null;
    const reading = unlisted && !built.pending.length ? readOrigin(entry.question, unlisted.quote, asked) : null;
    if (reading) {
      origin = { of: String(unlisted!.value), said: reading };
      if (asked !== "origin") built.now = NOTHING; // not an answer, so nothing earlier is being repeated
      continue;
    }
    // "I don't know", or "an Indian one" without a name: neither says which airline it was.
    if (!details.airline && !built.pending.length && isNoName(entry.question, asked)) {
      built.noName = built.otherAirline = true;
      if (asked !== "airline") built.now = NOTHING;
      continue;
    }

    // A plain yes or no answers the question Haq asked last. What they wanted before it still stands.
    const reply = built.pending.length || YES_OR_NO.has(asked) ? readYesNo(entry.question) : null;
    if (reply && built.pending.length) {
      const change = built.pending.shift()!;
      if (reply === "yes") {
        facts[change.fact] = change.to;
        changes.push({ ...change, how: "confirmed" });
      } else built.kept = change;
      continue;
    }
    if (reply && asked === "cancelled") {
      facts.cancelled = { value: reply === "yes" ? "airline" : "not", quote: shorten(entry.question) };
      built.event = reply === "yes" ? "cancelled" : "not";
      continue;
    }
    if (reply && asked === "india") {
      facts.india = { value: reply === "yes", quote: [built.places.from, built.places.to].filter(Boolean).join(" – ") || shorten(entry.question) };
      continue;
    }
    if (reply) {
      built.complained = reply === "yes";
      built.reported = false;
      if (reply === "yes") tried = failed = Math.max(failed, 1);
      continue;
    }

    const quotes = entry.record?.quotes ?? {};
    const quoted = (key: string) => (findQuotes(text, quotes[key]).length ? shorten(quotes[key]!, 40) : null);
    built.event = readEvent(entry.question, quotes) ?? built.event;
    built.told = (quoted("toldDateQuote") && spanOf(readDate(quotes.toldDateQuote!, entry.record?.on)?.value ?? "--")) || built.told;
    const found = readEntry(entry, corrects);
    const [from, to] = [quoted("fromQuote"), quoted("toQuote")];
    if (from || to) {
      // A new pair of places replaces the old one. One place alone joins the one already known.
      built.places = from && to ? { from, to } : { from: from ?? built.places.from, to: to ?? built.places.to };
      const route = Object.values(built.places).filter((place) => place !== null);
      const inIndia = route.some(isInIndia);
      // One end in India is enough. A flight never touches India only if both ends are known to be
      // abroad. With any other name Haq does not guess: it asks.
      if (inIndia || (route.length === 2 && route.every(isAbroad))) found.india = { value: inIndia, quote: route.join(" – ") };
    }

    for (const [key, to] of Object.entries(found)) {
      const fact = key as FactKey;
      const from = facts[fact];
      const waiting = built.pending.find((item) => item.fact === fact);
      const settle = () => (built.pending = built.pending.filter((item) => item !== waiting));
      const same = fact === "flightDate" && from ? sameDate(from.value as string, to.value as string) : null;
      if (!from) facts[fact] = to;
      else if (same) {
        settle();
        if (same !== from.value) facts[fact] = { ...to, value: same };
      } else if (from.value === to.value) {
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

    const said = readDetails(entry.question, quotes.airlineQuote);
    if ((asked === "airline" || asked === "operator") && said.airline) built.unsure = built.unsure.filter(({ fact }) => fact !== "airline");
    for (const [key, to] of Object.entries(said)) {
      const fact = key as DetailKey;
      const from = details[fact];
      if (!from) details[fact] = to;
      else if (from.value !== to.value && (corrects || (fact === "airline" && (asked === "airline" || asked === "origin" || asked === "operator")))) {
        details[fact] = to;
        changes.push({ fact, from, to, how: "corrected" });
        built.unsure = built.unsure.filter((item) => item.fact !== fact);
      } else if (from.value !== to.value && !built.unsure.some((item) => item.fact === fact)) built.unsure.push({ fact, quotes: [from.quote, to.quote] });
    }

    const understanding = entry.record?.understanding;
    const now = { wants: understanding?.wants ?? "nothing_specific", topic: understanding?.topic ?? "not_said", status: NOTHING.status } as Request;
    // Counts only when the person's own words in this message say so.
    if (understanding && findQuotes(text, understanding.statusQuote).length) now.status = understanding.status;
    const reached = STEPS.indexOf(reachedIn(entry.question, understanding));

    if (now.status !== "not_said") {
      built.status = now.status;
      built.resolved = now.status === "resolved";
    }
    if (reached > 0 || now.status === "complained") {
      built.complained = true;
      tried = Math.max(tried, reached, 1);
    }
    if (now.status === "refused" || now.status === "no_reply") {
      built.outcome = now.status;
      if (built.complained) failed = Math.max(failed, reached > 0 ? reached : tried);
      else built.reported = true;
    } else if (built.complained && built.reported && asked === "complained" && SAYS_YES.test(text)) {
      failed = Math.max(failed, 1); // "Yes, I emailed them": the refusal came after it
    }
    if (built.complained) built.reported = false;

    const isEmpty = now.wants === "nothing_specific" && now.status === "not_said";
    if (said.airline) built.noName = built.otherAirline = false;
    else if (asked === "operator" && !details.airline && saysNotKnown(entry.question)) built.noName = built.otherAirline = true;
    else if (asked === "airline" && isEmpty && !Object.values(entry.record?.quotes ?? {}).some(Boolean)) built.otherAirline = true;
    // An answer to Haq's own question goes back to what they had asked for.
    built.now = asked && (asked !== "date" || found.flightDate) && (asked !== "operator" || found.flightDate || said.airline) && (isEmpty || (asked === "complained" && built.complained && now.wants === "nothing_specific")) ? before : now;
  }
  built.stage = STAGES[Math.min(Math.max(failed, tried - 1), STAGES.length - 1)];
  const airline = built.unsure.some(({ fact }) => fact === "airline") ? null : details.airline?.value;
  // Haq has contacts only for the airlines in its register.
  const known = typeof airline === "string" && !airline.includes(":");
  built.airline = known ? airline : null;
  if (airline && !known) built.otherAirline = true;
  if (typeof airline === "string") {
    const listed = originOf(airline);
    const said = listed === "unknown" && origin?.of === airline ? origin.said : null;
    built.carrier = { name: details.airline!.quote, origin: listed, said };
  } else if (details.airline) {
    // Two airlines were named. If both are Indian, which one it was does not matter for the amount.
    const names = built.unsure.flatMap(({ fact, quotes }) => (fact === "airline" ? quotes : []));
    if (names.every((name) => originOf(String(readDetails(name).airline?.value)) === "indian")) built.carrier = { name: details.airline.quote, origin: "indian", said: null };
  }
  return built;
}

export const isCovered = ({ facts }: Case) => facts.cancelled?.value === "airline";

// The question to put to the person, if any. Without a cancelled flight its details do not matter.
export const openQuestion = (it: Case) => (isCovered(it) || it.pending[0]?.fact === "cancelled" ? it.pending[0] : undefined);

// What the rule needs, in the form it has always used.
export function factsOf({ facts, carrier }: Case): Facts {
  return {
    notice: (facts.notice?.value ?? null) as Facts["notice"],
    cap: (facts.cap?.value ?? null) as Facts["cap"],
    missedConnection: facts.missedConnection?.value === true,
    sameTicket: (facts.sameTicket?.value ?? null) as Facts["sameTicket"],
    contactMissing: facts.contactMissing?.value === true,
    extraordinary: facts.extraordinary?.value === true,
    ...(carrier?.origin !== "indian" && { airline: carrier ? carrier.origin : "unnamed" }),
  };
}

// The days the event may have happened on: from being told to the flight itself. The rule does not
// say which of the two decides, so ruleFor() needs both inside one version. null: no date is known.
const NOTICE_DAYS: Record<string, number> = { late: 1, oneDay: 14 };
const BOOKED_AHEAD = 365; // airlines sell tickets about a year ahead
export function eventSpan({ facts, told }: Case): Span | null {
  const flight = spanOf((facts.flightDate?.value as string | undefined) ?? "--");
  if (!flight) return told && [told[0], addDays(told[1], BOOKED_AHEAD)];
  const earliest = told ? told[0] : addDays(flight[0], -(NOTICE_DAYS[String(facts.notice?.value)] ?? BOOKED_AHEAD));
  return [earliest < flight[0] ? earliest : flight[0], flight[1]];
}

// ---------- Which problem a new message belongs to ----------

// A cancelled train or bus is never part of a flight problem, whatever the model says.
export function isOtherTransport(question: string) {
  const text = normalize(question);
  return TRAIN.test(text) && CANCEL.test(text) && !FLIGHT.test(text);
}

// Going back to another problem needs a word that belongs to that one alone, such as "landlord"
// or the airline. "What about the other one?" fits any of them, so Haq asks.
const COMMON = /^(what|about|other|one|that|this|these|those|the|and|but|was|were|has|have|had|for|with|from|they|them|their|you|your|not|did|does|how|who|when|where|why|which|will|can|now|please|problem|happened|case|issue|still|again|है|हैं|था|थी|का|की|के|को|से|में|ने|और|नहीं|मेरा|मेरी|मेरे|क्या|हुआ|रहा|रही|hai|tha|thi|mera|meri|mere|kya|hua|raha|rahi|nahi|aur|আমার|কী|কি|হয়েছে|না|এর)$/u;
const wordsOf = (text: string) => (normalize(text).match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []).filter((word) => !COMMON.test(word));
function namesCase(question: string, id: number, entries: Entry[]) {
  const about = (one: number) => {
    const { opening, details } = buildCase(entries, one);
    return wordsOf([opening, ...Object.values(details).map(({ quote }) => quote)].join(" "));
  };
  const others = new Set(caseIds(entries).filter((one) => one !== id).flatMap(about));
  const own = new Set(about(id).filter((word) => !others.has(word)));
  return wordsOf(question).some((word) => own.has(word));
}

// "The other one", "that problem", "दूसरे वाले": points at a problem without saying which.
const POINTS = /\b(other|second|first|third|last|previous|earlier|old|that|another) (one|thing|problem|case|issue|matter|complaint|grievance)s?\b|(दूसर|पहल|पिछल|उस|उसी)[\p{L}\p{M}]* (वाल|समस्या|मामल|मामला|केस|शिकायत|दिक्कत|परेशानी)|\b(doosr|dusr|pehl|pahl|pichl|us)\w* (wal|vaal|val|problem|samasya|mamla|mamle|case|shikayat|dikkat)|(অন্য|আগের|দ্বিতীয়|প্রথম|সেই|ওই) ?(টা|টি|সমস্যা|বিষয়|কেস|অভিযোগ|ব্যাপার)/u;
// Words about travel or about the claim itself, which tie a message to a flight problem.
const TRAVEL = /airport|airline|airways|boarding|luggage|baggage|\bpnr\b|ticket|terminal|check-?in|departure|\bowed?\b|\bclaim|\brights?\b|refund|compensation|connecting|air ?sewa|nodal|appellate|एयरपोर्ट|हवाई|टिकट|सामान|रिफंड|मुआवज|नोडल|বিমানবন্দর|এয়ারপোর্ট|টিকিট|রিফান্ড|ক্ষতিপূরণ|নোডাল/u;
const isAboutFlight = (it: Case) => isCovered(it) || (it.event !== null && it.event !== "unrelated") || it.entries.some(({ question }) => FLIGHT.test(normalize(question)));

// The model's label is only accepted when the rest of its reading, and the message, agree with it.
// null means Haq has to ask. Two readings are compared: `understanding`, made with the earlier
// problems in view, and `quotes`, made from the new message alone.
export function placeMessage(question: string, quotes: Quotes, { label, understanding }: Reading, entries: Entry[], fresh: number): number | null {
  const { happened, wants, status } = understanding;
  if (isOtherTransport(question)) return fresh;
  const event = readEvent(question, quotes);
  const cancelled = event === "cancelled";
  const text = normalize(question);
  if (label === "unclear") return null;
  if (label === "new") return cancelled || happened !== "not_said" ? fresh : null;

  const names = namesCase(question, label, entries);
  if (!names && (label !== activeCase(entries) || (caseIds(entries).length > 1 && POINTS.test(text)))) return null;
  const target = buildCase(entries, label);
  const details = readDetails(question, quotes.airlineQuote);
  const isTravel = FLIGHT.test(text) || TRAVEL.test(text) || Object.keys(details).length > 0;

  // Read by itself, this is about something other than a flight.
  if (event === "unrelated" && isAboutFlight(target) && !isTravel && !names) {
    const couldBeOther = caseIds(entries).some((id) => id !== label && !isAboutFlight(buildCase(entries, id)));
    return couldBeOther || wants !== "nothing_specific" || status !== "not_said" ? null : fresh;
  }
  if (isCovered(target)) {
    // Another cancelled flight of another airline is not this one.
    const another = cancelled && !CORRECTS.test(text) && target.open !== "airline" && (["airline", "flightNumber"] as const).some((key) => details[key] && target.details[key] && details[key]!.value !== target.details[key]!.value);
    if (another || (happened !== "not_said" && happened !== "cancellation")) return null;
  } else {
    // The first mention of a cancelled flight does not belong in a problem about something else.
    if (cancelled && !isAboutFlight(target)) return fresh;
    // The model says it is this problem and also that it describes one not listed. Only the
    // person's own words for this problem settle that.
    if (happened !== "not_said" && !names) return null;
  }
  // Something has to tie the message to the problem. The model's word alone does not.
  const said = Object.entries(quotes).some(([key, quote]) => key !== "event" && key !== "cancelledBy" && findQuotes(text, quote).length > 0);
  // With one problem there is nothing to mix up, and a question adds no facts to it.
  const isPlainQuestion = event === null && caseIds(entries).length === 1 && /\?\s*$/.test(question);
  const ties = names || said || (isTravel && isAboutFlight(target)) || wants !== "nothing_specific" || status !== "not_said" || CORRECTS.test(text) || wordsOf(question).length === 0 || isPlainQuestion;
  return ties ? label : null;
}

// ---------- What the model is told ----------

const RECENT = 6;
const ASKED = { airline: "which airline it was", complained: "whether they had already complained to the airline", cancelled: "whether the airline cancelled the flight itself", india: "whether the flight started or ended in India", date: "the date of the flight", origin: "whether the airline is Indian", operator: "which airline operated the flight" };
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
      it.open ? `The assistant has just asked ${ASKED[it.open]}.` : "",
      isCovered(it) ? "The assistant explained the rule, gave steps and wrote a complaint letter." : "The assistant could not answer it.",
    ].filter(Boolean).join("\n");
  });
  const unplaced = entries.slice(0, -RECENT).filter(({ record }) => !record || record.asked).slice(-3);
  const recent = [...unplaced, ...entries.slice(-RECENT)].map(({ question, record }) => `[${record?.case ? `problem ${record.case}` : record && !record.asked ? "small talk" : "not answered"}] ${say(question, 300)}`);
  return `${problems.join("\n\n")}\n\nLatest messages, oldest first:\n${recent.join("\n")}`;
}

// The request behind a message that Haq had to ask about belongs to that message, not to the "1"
// that answered it, so both are read together.
export const withoutLatest = (entries: Entry[]) => {
  let end = entries.length - 1;
  if (entries[end]?.record?.settles) while (end > 0) {
    end--;
    if (Object.keys(entries[end].record?.quotes ?? {}).length) break;
  }
  return entries.slice(0, Math.max(0, end));
};

export const nameOf = (entries: Entry[], id: number) => shorten(buildCase(entries, id).opening, 60);
