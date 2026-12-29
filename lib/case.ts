// Rebuilds a problem from the person's own messages, oldest first. Server only.
//
// Four things are kept apart:
//   1. what the person wrote          -> Entry.question, never changed
//   2. facts read from those words    -> Known, always with the quote it came from
//   3. the model's interpretation     -> Entry.record.understanding, never used to decide a right
//   4. changes the person confirmed   -> Change
// A different value never replaces an established fact by itself. Either the person says it is a
// correction, or Haq asks. What only the model says, or what can be read in two ways, is a Doubt: it
// is kept, asked about, and counts for nothing until the person says yes. Case.trail has every value
// that changed, every one that is still a question, and every answer to one, each with its message.
import { casesOf, isEntry, MAX_ENTRIES, type CaseRecord, type Entry, type Quotes, type Understanding, type Unsure } from "./case-record.ts";
import { maybeNothingLeft, readAnswer } from "./answers.ts";
import { bearsOut, cameIn, isDue, isFromElsewhere, isRefund, isRefusal, labelledMoney, moneyIn, saysLeft, saysWhoseMoney } from "./claims.ts";
import { isOnlyCancellation, OTHER_PARTY, PROGRESS_OF, readChecked, saysAll, saysSent, statedOutcome, statedReading, statedStatus, type Progress } from "./complaint.ts";
import { addDays, readDate, sameDate, spanOf, type Span } from "./dates.ts";
import { airlinesIn, isNoName, isNotKnown, nameIn, originOf, readCost, readDetails, rupees, readOrigin, saysNotKnown, type DetailKey, type Origin } from "./details.ts";
import { CANCEL, doubtsCanceller, findNotice, findQuotes, FLIGHT, givesOtherNotice, groundIn, isBeforeDeparture, isFlying, isSameCause, isTimeAlone, isWeather, mayStillHappen, minutesIn, MISSED, NEGATION, normalize, readAccepted, readCause, readEvent, readFacts, readGround, saysNobody, TRAIN, whoCancelled, type Event, type Facts } from "./facts.ts";
import { evidenceFor } from "./attribution.ts";
import { doubtAt, doubtOf, saysUnsure } from "./doubt.ts";
import { compareRoutes, differsFrom, isForeign, isKnownRoute, isPlaceIn, routeIn, subjectOf, type Route, type Subject } from "./identity.ts";
import { isAbroad, isInIndia, placesIn, samePlace } from "./places.ts";
import type { Stage } from "./register/contacts.ts";
import { claimsOf, isUsable, standing, type Claim, type Evidence } from "./ledger.ts";
import { acknowledge, hasCome, isAwaiting, nextMoney, noComplaint, respond, send, stageOf, unsend, wasSent, type Complaint, type MoneyState } from "./states.ts";
import { areSpans, isPartOf, locate, textAt, type Span as Place } from "./words.ts";
import { reachedIn, type Reading } from "./understand.ts";

type Value = string | boolean;
export type Known = { value: Value; quote: string; minutes?: [number, number] }; // `minutes`: only for a time, what it comes to
// `india`: the flight starts or ends in India. `accepted`: they took the flight the airline gave instead.
export type FactKey = "cancelled" | "notice" | "cap" | "missedConnection" | "sameTicket" | "contactMissing" | "extraordinary" | "flightDate" | "india" | "accepted";
export const DETAILS = new Set<string>(["airline", "flightNumber", "pnr"]);
export type Change = { fact: FactKey | DetailKey; from: Known; to: Known; how: "corrected" | "confirmed" };
export type Pending = { fact: FactKey | "ticketCost"; from: Known; to: Known } | { fact: "route"; from: Known; to: Known; route: Route };

// ---------- Where every value comes from ----------

// stated     read by code in the person's own words
// extracted  the model pointed at the words, and code found them in the message and agreed
// confirmed  the person said yes when Haq asked
// inferred   only the model says so      }  neither ever changes a case.
// unclear    the words fit two readings  }  Haq asks, see Doubt
export type Basis = "stated" | "extracted" | "confirmed" | "inferred" | "unclear";
// `at`: where the words stand in `message`, which is the whole message as it was written.
export type Source = { entry: string; message: string; quote: string | null; at: Place | null };
// pending    not a change: it was said or inferred, and Haq has to ask. `to` is what it would become
// denied     the person said no to that. Nothing changed
// confirmed  they said yes to it
// answered   they answered Haq's question in their own words, or picked the problem from its list
// moved      an earlier message was put with this problem, or taken from it, because the person said so
export type Why = "first" | "news" | "corrected" | "confirmed" | "answered" | "pending" | "denied" | "moved";
// `about`: for an answer, the message and the words that Haq had asked about.
export type Update = { field: string; from: unknown; to: unknown; why: Why; basis: Basis; source: Source; about?: Source; byModel?: true; minutes?: [number, number] }; // `byModel`: only Sarvam reads the words that way
export type Doubt = ({ field: "status"; value: Understanding["status"]; basis: "inferred" | "unclear"; reached?: Unsure["reached"]; money?: Unsure["money"] } | { field: "notice"; value: string; basis: "unclear" } | { field: "fact"; fact: FactKey; value: Value; basis: "unclear" }) & { quote: string; source: Source };

// What was doubted is not used. Each of these would change what they can ask for, or what a letter claims, so Haq
// asks about it. How long the flight was, its date and its numbers are simply still missing.
const ASKED_ABOUT = new Set<string>(["missedConnection", "contactMissing", "accepted"]);
const nameOfDoubt = (one: Doubt) => (one.field === "fact" ? one.fact : one.field);
export type Case = {
  id: number;
  entries: Entry[];
  opening: string; // the original grievance, in the person's words
  subject: Subject | null; // what it is about, from the first message that says. It never changes
  facts: Partial<Record<FactKey, Known>>;
  details: Partial<Record<DetailKey, Known>>;
  event: Event; // what happened, from the last message that says. Only used when no flight was cancelled
  places: { from: string | null; to: string | null }; // in the person's words
  told: Span | null; // when they were told of the cancellation
  causeUnclear: Known | null; // a cause Haq cannot place. No amount until the person settles it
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
  outcome: "refused" | "no_reply" | "unsolved" | null;
  progress: Progress | null; // where the complaint stands, from the last message that says
  awaiting: boolean; // they have written to a step that has not answered yet
  stage: Stage; // the step that is open to them now
  // Money and the end of the problem are three separate things. None of them follows from another.
  refund: Known | null; // "full", "partial", "received" (how much is not said) or "outstanding"
  compensation: Known | null; // "received", "partial", "outstanding" or "refused". null: they have not said
  remaining: boolean | null; // whether they say that something is still open. null: not said, so Haq asks
  resolved: boolean; // nothing is open any more. Only they can say so
  closedBy: "word" | "confirmed" | null; // they said it themselves, or in answer to Haq's question
  doubts: Doubt[];
  complaint: Complaint; // each step for itself: sent, received, answered. `stage` and `awaiting` follow from it
  isUnstated: boolean; // the flight was cancelled, and the words do not say by whom
  evidence: Record<string, Evidence>; // for each message, how it came to be about this problem
  claims: Claim[]; // `trail` with the standing of each claim, see ledger.ts
  trail: Update[]; // every change to this problem, oldest first
  airline: string | null; // null when unknown, or when two were named
  noName: boolean; // they were asked which airline it was, and do not know
  otherAirline: boolean; // they were asked, and it is not one Haq has contacts for
  // The latest message.
  now: Request;
  open: CaseRecord["asks"] | null; // what Haq asked back
  kept: Pending | null; // they just said no to a change
  unused: string[]; // what the latest message says without being sure of it, in the person's words. Nothing rests on it
};
export type Request = Pick<Understanding, "wants" | "status"> & { topic: NonNullable<Understanding["topic"]> };
const NOTHING: Request = { wants: "nothing_specific", status: "not_said", topic: "not_said" };

// ---------- Checking what the page sends ----------

// null when anything is not exactly as this server would have written it.
export function parseHistory(value: unknown): Entry[] | null {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES || !value.every(isEntry)) return null;
  if (new Set(value.map(({ id }) => id)).size !== value.length) return null;
  if (value.some(({ question, record }) => record?.parts?.some(({ text, at }) => (at ? !areSpans(question, at) || textAt(question, at) !== text : !isPartOf(question, text))))) return null;
  const entries = value.flatMap(expand);
  for (const [i, { record }] of entries.entries()) {
    // "Both" is only ever about problems that are already there.
    if (record?.also?.some((id) => !entries.slice(0, i).some((entry) => entry.record?.case === id))) return null;
    if (record?.asked && (record.case !== null || record.settles)) return null;
    // "2" only means the second problem if Haq had just asked.
    if (record?.settles && (record.case === null || !entries[i - 1]?.record?.asked)) return null;
  }
  const joined = entries.reduce<Entry[] | null>((before, entry) => {
    if (!before) return null;
    const { settles, moves, case: id, also } = entry.record ?? {};
    const placed = settles ? join(before, id!, also) : moves ? move(before, moves, id!) : before;
    return placed && [...placed, entry];
  }, []);
  return joined;
}

// A message about several problems becomes one entry for each part, so that everything after this
// reads it as if the parts had been sent one by one.
export const expand = (entry: Entry): Entry[] =>
  entry.record?.parts?.map(({ text, at, ...record }, i) => ({ id: `${entry.id}/${i}`, question: text, whole: entry.question, ...(at && { at }), record: { ...record, ...(entry.record!.on && { on: entry.record!.on }) } })) ?? [entry];
// The last message, with all its parts.
export function latest(entries: Entry[]): Entry[] {
  const { whole, id } = entries.at(-1) ?? {};
  return whole === undefined ? entries.slice(-1) : entries.filter((entry) => entry.whole !== undefined && entry.id.slice(0, entry.id.lastIndexOf("/")) === id!.slice(0, id!.lastIndexOf("/")));
}

// The message Haq has just asked about joins the problem the person chose. A plain "ok" in
// between, which has no quotes at all, does not get in the way.
export function join(entries: Entry[], id: number, also?: number[]): Entry[] {
  const joined = [...entries];
  for (let i = joined.length - 1; joined[i]?.record?.asked; i--) {
    const { asked, ...record } = joined[i].record!;
    joined[i] = { ...joined[i], record: { ...record, case: id, ...(also && { also }), why: { by: also ? ("all" as const) : ("choice" as const), quote: null } } };
    if (asked && Object.keys(record.quotes).length) break;
  }
  return joined;
}

// "That was the train one": the message goes to the other problem, with what the person answered to Haq's
// questions about it. Nothing of it stays behind, because both problems are built again without it. null
// when there is no such message.
export function move(entries: Entry[], { entry: id, from }: { entry: string; from: number }, to: number): Entry[] | null {
  const at = entries.findIndex((entry) => entry.id === id && entry.record?.case === from);
  if (at < 0 || to === from || !entries.some(({ record }) => record?.case === to)) return null;
  return entries.map((entry, i) => (i === at || (i > at && entry.record?.case === from && entry.record.why?.by === "answer" && !entry.record.understanding) ? { ...entry, record: { ...entry.record!, case: to, why: { by: "moved" as const, quote: null } } } : entry));
}

export const caseIds = (entries: Entry[]) => [...new Set(entries.flatMap(({ record }) => record?.case ?? []))].sort((a, b) => a - b);
export const knownCases = (entries: Entry[]) => caseIds(entries).slice(-12); // the model may pick any of these
export const nextCase = (entries: Entry[]) => (caseIds(entries).at(-1) ?? 0) + 1;
export const activeCase = (entries: Entry[]) => entries.findLast(({ record }) => record?.case)?.record?.case ?? null;

// ---------- Short replies that need no model ----------

const plain = (text: string) => normalize(text).replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ").replace(/\s+/g, " ").trim();
const set = (words: string) => new Set(words.split("|").map((word) => plain(word)));
const YES = set("yes|yeah|yep|correct|yes correct|that is right|that's right|right|हाँ|हां|जी|जी हाँ|जी हां|सही|सही है|हाँ सही है|haan|haan ji|ji haan|ji|sahi hai|হ্যাঁ|হ্যা|হ্যাঁ ঠিক|জি|ঠিক|ha|haa|hya|hyan");
const NO = set("no|nope|wrong|नहीं|नही|जी नहीं|गलत|nahi|nahin|না|ভুল|na|naa");
// Thanks comes in many word orders, so every word has to be one of these, and one has to be a
// reply by itself. "Thanks, but it was 5 days" has other words, and goes to the model.
const REPLIES = set("thanks|thank|thankyou|thx|ty|ok|okay|great|understood|alright|fine|cool|nice|good|perfect|bye|got|धन्यवाद|शुक्रिया|ठीक|अच्छा|समझ|थैंक|थैंक्स|ओके|dhanyavad|dhanyawad|dhanyavaad|shukriya|theek|thik|accha|achha|acha|samajh|ধন্যবাদ|আচ্ছা|ঠিক|বুঝেছি|বুঝলাম|থ্যাঙ্ক|ওকে|dhonnobad|bujhechi|bujhlam");
const AROUND = set("you|so|very|much|a|lot|many|it|for|the|your|help|all|that|is|है|बहुत|चलो|चलिए|जी|गया|गई|आपका|आपको|यू|मदद|के|लिए|hai|bahut|bohot|chalo|ji|gaya|gayi|aapka|aapko|bhai|আছে|অনেক|আপনাকে|ইউ|ache|onek|apnake");

// Only when the whole message is made of these.
export function isAcknowledgement(question: string) {
  const words = plain(question).split(" ").filter(Boolean);
  if (!words.length) return /\p{Extended_Pictographic}/u.test(question);
  return words.every((word) => REPLIES.has(word) || AROUND.has(word)) && words.some((word) => REPLIES.has(word)) && !(words.includes("got") && !words.includes("it")) && !/\?\s*$/.test(question);
}

const THANK = /thank|\bcheers\b|\bthx\b|धन्यवाद|शुक्रिया|थैंक|dh?ann?[yi]a?[vw]a+d|shukriya|ধন্যবাদ|থ্যাঙ্ক|dhonn?obad/u;
const NEVER_MIND = /\bno (problem|worries|issue)s?\b|कोई बात नहीं|कोई नहीं|কোনো ব্যাপার না|\bkoi baat nahi\b/u;
export const isOnlyThanks = (question: string, quotes: Quotes, { happened, wants, status }: Understanding) =>
  THANK.test(normalize(question)) && !/[?\d]/.test(question) && !NEGATION.test(normalize(question).replace(NEVER_MIND, "")) && plain(question).split(" ").length <= 6 &&
  Object.values(quotes).every((quote) => quote === null) && happened === "not_said" && wants === "nothing_specific" && status === "not_said";

export function readYesNo(question: string) {
  const text = plain(question);
  return YES.has(text) ? "yes" : NO.has(text) ? "no" : null;
}

// The problems Haq lists when it asks which one a message is about: newest first, then a new one.
const LISTED = 8; // one digit is enough to answer
export const choices = (entries: Entry[]) => caseIds(entries).toReversed().slice(0, LISTED);

// "1 and 2": more than one of them. Only for news that can be the same for each.
export function readChoices(question: string, entries: Entry[], status: Understanding["status"] | undefined): number[] | null {
  const text = normalize(question).trim();
  if (!status || !SHARED.has(status) || !/^\d(?:\s*(?:,|&|and|aur|ar|o|और|আর|এবং|ও)\s*\d)+[.।!]?$/u.test(text)) return null;
  const picked = [...new Set((text.match(/\d/gu) ?? []).map((digit) => choices(entries)[Number(digit) - 1]))];
  return picked.length > 1 && picked.every(Boolean) ? picked : null;
}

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
  // The rule only knows "under 24 hours". 3 hours and 20 hours are still not the same thing.
  for (const key of ["notice", "cap"] as const) if (known[key]) known[key] = withMinutes(known[key]);
  const missed = normalize(said("missedConnectionQuote") ?? "");
  add("missedConnection", facts.missedConnection || (MISSED.test(missed) && NEGATION.test(missed) ? false : null), said("missedConnectionQuote"));
  add("sameTicket", facts.sameTicket, said("sameTicketQuote"));
  add("contactMissing", facts.contactMissing, said("contactQuote"));
  const cause = readCause(normalize(question), quotes);
  // A cause Haq cannot place is not a "no" to one it knows. See `causeUnclear` in buildCase().
  add("extraordinary", !cause || cause.kind === "unclear" ? null : cause.kind === "beyond", cause && (said("causeQuote") ?? shorten(cause.quote)));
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

const SAYS_NO = /^(no|nope|not yet|nahi|nahin|na)\b|^(नहीं|नही|না|এখনও না)(?=[\s,।.!]|$)/u;
const SAYS_YES = /^(yes|yeah|yep|haan|haa|ha|ji|hyan)\b|^(हाँ|हां|जी|হ্যাঁ|হ্যা|জি)(?=[\s,।.!]|$)/u;
const BEFORE_THAT = /\b(?:already|had|earlier|before that|pehle|pahle|age|agei|aagei)\b|पहले|আগে/u;
const YES_OR_NO = new Set<unknown>(["complained", "cancelled", "india", "status", "notice", "outstanding", "fact"]);
export const isYesOrNo = (asked: unknown) => YES_OR_NO.has(asked);
const STEPS = ["not_said", "airline", "nodal", "appellate", "airsewa"]; // the step each one is

// Whether what a message says happened may replace what is already known. A cancelled flight does not
// become a cancelled meal, or one that may still be cancelled, because a later message is read that way.
function nextEvent(known: Event, said: Event, question: string, corrects: boolean): Event {
  if (said === null) return known;
  if (known !== "cancelled" && known !== "unclear") return said;
  if (corrects || said === "cancelled") return said;
  // Late, or not let on: that does not undo a cancellation they told Haq about. "It was not cancelled"
  // is a question first, see Case.pending.
  if (known === "cancelled" && (said === "delay" || said === "denied" || said === "not")) return known;
  if (said === "maybe") return mayStillHappen(normalize(question)) ? said : known;
  return said === "other" || said === "unrelated" || said === "unclear" || (said === "passenger" && known === "cancelled") ? known : said;
}

// The value of everything that is remembered, for telling what a message changed.
// "2 din pehle", when Haq has just asked for the date as well, may be the day of the flight.
const LONG_TIME = /day|week|month|\bdin\b|haft|mahin|दिन|हफ|महीन|সপ্তাহ|দিন|মাস/u;
const FIELDS: Record<string, string[]> = { notice: ["noticeQuote"], cap: ["durationQuote"], missedConnection: ["missedConnectionQuote"], sameTicket: ["sameTicketQuote"], contactMissing: ["contactQuote"], extraordinary: ["causeQuote"], causeUnclear: ["causeQuote"], flightDate: ["flightDateQuote"], accepted: ["acceptedQuote"], from: ["fromQuote"], to: ["toQuote"], airline: ["airlineQuote"], event: ["cancelQuote", "cancelledThing"], cancelled: ["cancelQuote", "cancelledThing"], subject: ["cancelledThing"] };
const COMPLAINT_FIELDS = new Set(["status", "complained", "progress", "outcome", "refund", "compensation", "remaining", "resolved", "closedBy"]);
const MONEY_FIELDS = new Set(["refund", "compensation", "notice"]); // there the words themselves were read by code
function valuesOf(it: Case): Record<string, { value: unknown; quote: string | null; minutes?: [number, number] }> {
  const plain = { subject: it.subject, event: it.event, from: it.places.from, to: it.places.to, status: it.status === "not_said" ? null : it.status, complained: it.complained, progress: it.progress, outcome: it.outcome, remaining: it.remaining, resolved: it.resolved || null, closedBy: it.closedBy };
  return {
    ...Object.fromEntries(Object.entries(plain).filter(([, value]) => value !== null).map(([field, value]) => [field, { value, quote: null }])),
    ...it.facts, ...it.details, ...(it.causeUnclear && { causeUnclear: it.causeUnclear }), ...(it.refund && { refund: it.refund }), ...(it.compensation && { compensation: it.compensation }),
  };
}
// The message as it was written, and where in it these words stand.
function sourceOf({ id, question, whole = question, at }: Entry, words: string | null | undefined): Source {
  const here = words ? locate(question, words, normalize) : null;
  // A part begins later in the message, so its places are moved to where they are in the whole.
  const shift = (place: number) => { let left = place; for (const [start, end] of at ?? []) { if (left <= end - start) return start + left; left -= end - start + 1; } return place; };
  const span = here && ([shift(here[0]), shift(here[1])] as Place);
  return { entry: id, message: whole, quote: span ? whole.slice(...span) : null, at: span };
}
type Answer = { why: "confirmed" | "answered"; about?: Source } | null;
function changed(before: ReturnType<typeof valuesOf>, it: Case, entry: Entry, answer: Answer): Update[] {
  const { question, record } = entry;
  const now = valuesOf(it);
  const text = normalize(question);
  const { status = "not_said", statusQuote = null } = record?.understanding ?? {};
  const isModelRead = status !== "not_said" && statedReading(question)?.status !== status && !["complained", "refused", "no_reply", "unsolved", "refunded"].includes(status) && !(status === "not_sent" && bearsOut(status, text, statusQuote && normalize(statusQuote)));
  return [...new Set([...Object.keys(before), ...Object.keys(now)])].flatMap((field): Update[] => {
    const [from, to] = [before[field], now[field]];
    if (from?.value === to?.value && from?.quote === to?.quote) return [];
    const isComplaint = COMPLAINT_FIELDS.has(field);
    const pointed = isComplaint ? record?.understanding?.statusQuote : (FIELDS[field] ?? []).map((key) => record?.quotes[key]).find((quote) => findQuotes(text, quote).length > 0);
    const byCode = isComplaint ? MONEY_FIELDS.has(field) || statedReading(question) !== null : !pointed;
    // The airline's name is written out in full for the page, so there the person's own words are looked up.
    const words = [...(MONEY_FIELDS.has(field) ? [to?.quote, pointed] : [pointed, to?.quote]), typeof to?.value === "string" ? to.value : null].find((quote) => !!quote && locate(question, quote, normalize));
    const change = it.changes.findLast((one) => one.fact === field && one.to === (it.facts[field as FactKey] ?? it.details[field as DetailKey]));
    // "Cancelled", without a word for who did it: a question, and not yet a fact.
    if (field === "event" && to?.value === "unclear") return [{ field, from: from?.value ?? null, to: "cancelled", why: "pending", basis: "unclear", source: sourceOf(entry, words ?? question) }];
    const why: Why = answer ? answer.why : change ? change.how : !from ? "first" : CORRECTS.test(text) ? "corrected" : "news";
    return [{ field, from: from?.value ?? null, to: to?.value ?? null, why, basis: answer?.why === "confirmed" ? "confirmed" : byCode ? "stated" : "extracted", source: sourceOf(entry, words), ...(to?.minutes && { minutes: to.minutes }), ...(answer?.about && { about: answer.about }), ...(isModelRead && !answer && (field === "status" || field === "progress") && { byModel: true as const }) }];
  });
}

export function buildCase(all: Entry[], id: number): Case {
  const entries = all.filter(({ record }) => record?.case === id || record?.also?.includes(id));
  const built: Case = { id, entries, unused: [], opening: entries[0]?.question ?? "", subject: null, facts: {}, details: {}, unsure: [], event: null, places: { from: null, to: null }, told: null, causeUnclear: null, carrier: null, changes: [], pending: [], status: "not_said", complained: null, reported: false, outcome: null, progress: null, awaiting: false, stage: "first", refund: null, compensation: null, remaining: null, resolved: false, closedBy: null, doubts: [], complaint: noComplaint(), isUnstated: false, evidence: {}, claims: [], trail: [], airline: null, noName: false, otherAirline: false, now: NOTHING, open: null, kept: null };
  const { facts, details, changes } = built;
  let origin = null as { of: string; said: Origin } | null; // where they said an unknown airline is from

  let request = NOTHING;
  const deniedNotice: string[] = []; // times that they said were not how long before departure they were told
  let last = undefined as Entry | undefined;
  let entryNow = entries[0];
  let [listsTime, timeAsked, toldNew] = [false, false, false];
  let answer = null as Answer; // set when the message answers a question of Haq's
  const raised = new Map<unknown, Source>(); // where each open question comes from

  for (const entry of entries) {
    // Haq's last reply on this problem said that it needs to know how long before departure they were told.
    listsTime = all[all.indexOf(entry) - 1] === last && (timeAsked || (built.event === "cancelled" && !facts.notice && !facts.extraordinary?.value && !facts.contactMissing?.value && !built.doubts.length && !built.pending.length && !YES_OR_NO.has(built.open) && toldNew));
    timeAsked = false;
    last = entry;
    built.evidence[entry.id] = entry.record?.why ?? (entry.record?.settles ? { by: "choice", quote: null } : entry === entries[0] ? { by: "report", quote: null } : { by: "earlier", quote: null });
    const known = valuesOf(built);
    const [doubts, waiting] = [built.doubts, [...built.pending]];
    const { open } = built;
    answer = null;
    read(entry);
    agree();
    if (entry.record?.settles) built.trail.push({ field: "case", from: null, to: id, why: "answered", basis: "confirmed", source: sourceOf(entry, entry.question) });
    toldNew = JSON.stringify(valuesOf(built)) !== JSON.stringify(known) && built.now.wants === "nothing_specific" && built.now.status === "not_said";
    built.trail.push(...changed(known, built, entry, answer ?? (YES_OR_NO.has(open) && readYesNo(entry.question) ? { why: "confirmed" } : null)));
    for (const one of built.doubts) if (!doubts.includes(one)) built.trail.push({ field: nameOfDoubt(one), from: known[nameOfDoubt(one)]?.value ?? null, to: one.value, why: "pending", basis: one.basis, source: one.source });
    for (const one of built.pending) if (!waiting.some(({ fact, to }) => fact === one.fact && to.quote === one.to.quote)) {
      const source = sourceOf(entry, one.fact === "route" ? entry.question : one.to.quote);
      raised.set(one, source);
      built.trail.push({ field: one.fact, from: one.fact === "route" ? one.from.quote : one.from.value, to: one.fact === "route" ? one.to.quote : one.to.value, why: "pending", basis: "unclear", source });
    }
  }

  // What the person moved, on both sides: where it came from, and where it went.
  for (const { id: entry, question, record } of all) {
    if (record?.moves && (record.case === id || record.moves.from === id)) built.trail.push({ field: "case", from: record.moves.from, to: record.case, why: "moved", basis: "stated", source: sourceOf({ id: entry, question, record }, question), ...aboutOf(record.moves.entry) });
  }
  function aboutOf(moved: string) {
    const found = all.find((entry) => entry.id === moved);
    return found && { about: sourceOf(found, found.question) };
  }

  // They said no. Nothing changes, but that it was asked, and what they answered, stays on record.
  function deny(entry: Entry, field: string, from: unknown, to: unknown, about?: Source) {
    built.trail.push({ field, from, to, why: "denied", basis: "confirmed", source: sourceOf(entry, entry.question), ...(about && { about }) });
  }

  // Whether something says that this money is for this problem: the words name the airline or the ticket, the person
  // answered a question of Haq's or picked the problem, or its money is what they had been talking about. That it is
  // the only problem told so far is no proof, and money from a bank's own fee or a friend is never this money.
  function isTied(text: string, isAsked: boolean) {
    if (isAsked || ["answer", "choice", "moved"].includes(built.evidence[entryNow.id]?.by ?? "")) return true;
    if (isFromElsewhere(text)) return false;
    return !isOnlyProblem() || !!built.refund || !!built.compensation || airlinesIn(text).length > 0 || !!nameIn(text) || saysWhoseMoney(text);
  }
  // Worked out here and not taken from the record, which comes back from the page.
  function isOnlyProblem() {
    return !["answer", "choice", "moved", "report"].includes(built.evidence[entryNow.id]?.by ?? "") && caseIds(all.slice(0, all.indexOf(entryNow) + 1)).length === 1;
  }
  // What the message says about money, each kind for itself. It never closes the problem.
  function takeMoney(text: string, isAsked: boolean, corrects: boolean, labels: Understanding["money"] = [], costWords: string | null = null): boolean {
    // What a railway paid never counts for a flight, or an airline's money for a train.
    const isOurs = (quote: string) => (entryNow.record?.why?.by === "moved" ? true : built.subject === "flight" ? !groundIn(quote) || isFlying(quote) : built.subject === "train" || built.subject === "bus" ? !isFlying(quote) || groundIn(quote) === built.subject : true);
    const read = moneyIn(text);
    const money = (read.length ? read : labelledMoney(labels.map((one) => ({ ...one, quote: normalize(one.quote) })), text)).filter(({ quote }) => isOurs(quote) && !(costWords && quote.includes(costWords))); // "the ticket was 7200, not 6500" speaks of no refund
    if (read.length && !money.length) return false;
    // Told later than the problem itself, "they are not paying" is news too.
    const isKnown = cameIn(money) || !!built.complained || !!built.refund || !!built.compensation || isAsked || (built.trail.length > 0 && money.some(({ state, isRest }) => (state === "outstanding" || state === "promised") && !isRest));
    for (const { of, state, quote, isRest } of money) {
      // Before any money came, "no compensation yet" is just the problem itself. A refusal of it is news.
      if (!isKnown && state !== "refused") continue;
      if (doubtOf(text, quote)) {
        built.doubts.push({ field: "status", value: hasCome(state) ? "refunded" : "not_said", quote, basis: "unclear", source: sourceOf(entryNow, quote), money: { of, state: state === "outstanding" ? "not_received" : state } });
        return true;
      }
      const is = state;
      const next = nextMoney(built[of]?.value as MoneyState | undefined, is, corrects, !!isRest);
      if (next === "same") continue;
      if (hasCome(is) && !isTied(text, isAsked)) {
        built.doubts.push({ field: "status", value: "refunded", quote, basis: "unclear", source: sourceOf(entryNow, quote), money: { of, state: is as "received" } });
        return true;
      }
      // It came, and now it has not: both cannot be true, so neither replaces the other by itself.
      if (next === "conflict") {
        built.doubts.push({ field: "status", value: "not_said", quote, basis: "unclear", source: sourceOf(entryNow, quote), money: { of, state: is === "outstanding" ? "not_received" : is } });
        return false;
      }
      built[of] = { value: next, quote: shorten(quote) };
    }
    const compensation = built.compensation?.value;
    const isOpen = ((isKnown || money.some(({ state }) => state === "refused" || state === "promised")) && (money.some((one) => isDue(one) || one.state === "promised") || saysLeft(text))) || (cameIn(money) && (compensation === "outstanding" || compensation === "refused" || compensation === "partial"));
    if (isOpen) {
      built.remaining = true;
      built.resolved = false;
      built.closedBy = null;
    } else if (cameIn(money) && !built.resolved) built.remaining = null;
    return false;
  }

  function read(entry: Entry): void {
    entryNow = entry;
    // "Did Haq send it?" is answered at once. What they had asked before it still stands.
    if (built.now.wants === "sent") built.now = request;
    request = built.now;
    const text = normalize(entry.question);
    const corrects = CORRECTS.test(text);

    const asked = built.open;
    const before = built.now;
    built.open = entry.record?.asks ?? null;
    built.kept = null;
    built.unused = [];
    // Picking a problem from Haq's list says nothing by itself.
    if (entry.record?.settles && !entry.record.understanding && !Object.values(entry.record.quotes).some(Boolean)) return;
    // A train's facts never reach a flight, or a flight's a train, even from an old or altered record.
    if (isForeign(built.subject, entry.question, entry.record)) return;
    // "Both" moves each complaint, and carries no fact from one to the other.
    const isShared = !!entry.record?.also;
    if (!isShared) built.subject ??= subjectOf(entry.question, entry.record?.quotes ?? {});

    const unlisted = details.airline && originOf(String(details.airline.value)) === "unknown" ? details.airline : null;
    const reading = unlisted && !built.pending.length ? readOrigin(entry.question, unlisted.quote, asked) : null;
    if (reading) {
      origin = { of: String(unlisted!.value), said: reading };
      if (asked !== "origin") built.now = NOTHING; // not an answer, so nothing earlier is being repeated
      return;
    }
    // "I don't know", or "an Indian one" without a name: neither says which airline it was.
    if (!details.airline && !built.pending.length && isNoName(entry.question, asked)) {
      built.noName = built.otherAirline = true;
      if (asked !== "airline") built.now = NOTHING;
      return;
    }

    // A plain yes or no answers the question Haq asked last. What they wanted before it still stands.
    const doubt = built.doubts.find(({ field }) => field === asked);
    const said1 = built.pending.length ? null : readAnswer(entry.question, asked, entry.record?.understanding?.answer, doubt && { quote: doubt.quote, ...(doubt.field === "status" && { status: doubt.value }) });
    const reply = built.pending.length || YES_OR_NO.has(asked) ? readYesNo(entry.question) : null;
    // An answer with more beside it is noted, and the rest of the message is then read like any other.
    const goesOn = !!said1 && !said1.isOnly && !!entry.record?.understanding;
    // A status is asked about once. One that Haq has not asked about yet still waits.
    built.doubts = built.doubts.filter((one) => one !== doubt);
    // "It was two hours ago" is a no to "is that how long before departure?".
    const answered = reply ?? said1?.is ?? null;
    if (answered && doubt) {
      if (answered === "yes") answer = { why: reply ? "confirmed" : "answered", about: doubt.source };
      else deny(entry, nameOfDoubt(doubt), null, doubt.value, doubt.source);
      if (doubt.field === "notice") {
        if (answered === "yes") facts.notice = withMinutes({ value: doubt.value, quote: doubt.quote });
        else {
          deniedNotice.push(doubt.quote);
          timeAsked = true;
        }
      } else if (doubt.field === "fact") {
        if (answered === "yes") facts[doubt.fact] = { value: doubt.value, quote: doubt.quote };
        // What had been asked for before it is answered now.
        if (goesOn) built.now = before;
      } else {
        built.now = { ...NOTHING, status: answered === "yes" ? doubt.value : "not_said" };
        if (answered === "yes") {
          const { money } = doubt;
          if (money) built[money.of] = { value: money.state === "not_received" ? "outstanding" : money.of === "compensation" && money.state === "full" ? "received" : money.state, quote: shorten(doubt.quote) };
          else if (doubt.value === "refunded" && !built.refund) built.refund = { value: "received", quote: shorten(doubt.quote) };
          if (money) {
            const isOpen = !hasCome(money.state === "not_received" ? "outstanding" : money.state) || money.state === "partial";
            built.remaining = isOpen ? true : built.remaining && null;
            if (isOpen) [built.resolved, built.closedBy] = [false, null];
          }
          move(doubt.value, Math.max(0, STEPS.indexOf(doubt.reached ?? "")), (doubt.reached ?? "not_said") !== "not_said", true);
        }
      }
      if (!goesOn) return;
    }
    // "Is anything still outstanding?" Yes keeps the problem open, and only no closes it.
    const rest = asked !== "outstanding" || !(reply ?? said1) ? null : (reply ?? said1!.is) === "yes" ? "some" : "none";
    if (rest) {
      answer = { why: reply ? "confirmed" : "answered" };
      takeMoney(text, true, corrects);
      if (rest === "none") move("resolved", 0, false, true);
      else built.remaining = true;
      built.now = rest === "none" ? { ...NOTHING, status: "resolved" } : { ...before, status: "not_said" };
      if (!goesOn) return;
    }
    // "Which is right?" is answered with a yes or a no, or with the one that is right.
    const chosen = built.pending.length && !reply ? pickOne(text, built.pending[0]) : null;
    if ((reply || chosen) && built.pending.length) {
      const change = built.pending.shift()!;
      const picked = reply ?? chosen;
      const about = raised.get(change);
      if (picked === "yes") answer = { why: "confirmed", about };
      else deny(entry, change.fact, change.fact === "route" ? change.from.quote : change.from.value, change.fact === "route" ? change.to.quote : change.to.value, about);
      if (change.fact === "route") {
        if (picked === "yes") goes(change.route);
        else built.kept = change;
        return;
      }
      if (picked === "yes") {
        if (change.fact === "ticketCost") details.ticketCost = change.to;
        else facts[change.fact] = change.to;
        if (change.fact === "extraordinary") built.causeUnclear = null;
        if (change.fact === "cancelled") built.event = change.to.value === "airline" ? "cancelled" : "not";
        changes.push({ ...change, how: "confirmed" });
      } else built.kept = change;
      return;
    }
    // "They did", "no, I did myself": who it was, in answer to Haq's question.
    const canceller = asked !== "cancelled" || !(reply ?? said1) ? null : (reply ?? said1!.is) === "yes" ? "airline" : said1?.who === "passenger" && !reply ? "passenger" : "not";
    if (canceller) {
      answer = { why: reply ? "confirmed" : "answered", about: built.trail.findLast(({ field, why }) => field === "event" && why === "pending")?.source };
      facts.cancelled = { value: canceller === "airline" ? "airline" : "not", quote: shorten(entry.question) };
      built.event = canceller === "airline" ? "cancelled" : canceller;
      if (!goesOn) return;
    }
    if ((reply ?? said1) && asked === "india") {
      facts.india = { value: (reply ?? said1!.is) === "yes", quote: [built.places.from, built.places.to].filter(Boolean).join(" – ") || shorten(entry.question) };
      if (!goesOn) return;
    }
    // "Did you also submit the form?" A plain "yes, I pressed it" answers that as well.
    const submitted = asked === "submitted" ? (readYesNo(entry.question) ?? (SAYS_YES.test(text) ? "yes" : SAYS_NO.test(text) ? "no" : null)) : null;
    const { status: said0 = "not_said" } = entry.record?.understanding ?? {};
    if (submitted && (said0 === "not_said" || said0 === "filled")) {
      built.complaint = submitted === "yes" ? send(built.complaint) : unsend(built.complaint);
      follow();
      built.progress = submitted === "yes" ? "submitted" : "drafted";
      built.status = submitted === "yes" ? "complained" : "not_sent";
      built.now = { ...NOTHING, status: built.status };
      return;
    }
    const filed = reply ?? (asked === "complained" && (said0 === "not_said" || said0 === "complained" || said0 === "not_sent") ? said1?.is : null);
    if (filed) {
      built.complaint = filed === "yes" ? send(built.complaint) : unsend(built.complaint);
      if (filed === "yes") built.progress = built.reported ? "unresolved" : "submitted";
      // Only what they had told Haq about opens the next step. That they complained does not.
      if (filed === "yes" && built.reported && built.outcome) built.complaint = respond(built.complaint, built.outcome);
      built.reported = false;
      follow();
      if (!goesOn || reply) return;
    }

    const quotes: Quotes = isShared ? {} : (entry.record?.quotes ?? {});
    const quoted = (key: string) => (findQuotes(text, quotes[key]).length ? shorten(quotes[key]!, 40) : null);
    // Who cancelled was the question, and this message has answered it.
    if (!isShared && !canceller) built.event = nextEvent(built.event, readEvent(entry.question, quotes), entry.question, corrects);
    built.told = (quoted("toldDateQuote") && spanOf(readDate(quotes.toldDateQuote!, entry.record?.on)?.value ?? "--")) || built.told;
    const found = isShared ? {} : readEntry(entry, corrects);
    if (canceller) delete found.cancelled;
    // "I am not sure any more that the airline cancelled it": then nobody says so now.
    if (!isShared && !canceller && facts.cancelled?.value === "airline" && doubtsCanceller(entry.question)) {
      delete facts.cancelled;
      built.event = "unclear";
      built.pending = built.pending.filter(({ fact }) => fact !== "cancelled");
    }
    setAside(found, entry, corrects);
    // "I don't know": a connection that nobody is sure of is never claimed, so nothing has to wait for it.
    if (doubt?.field === "fact" && doubt.fact === "missedConnection" && isNotKnown(entry.question)) built.unused.push(doubt.quote);
    else if (doubt?.field === "fact" && !answered && found[doubt.fact] === undefined && !built.doubts.some((one) => one.field === "fact" && one.fact === doubt.fact)) built.doubts.push(doubt);
    // How long before they were told decides an amount. When the model pointed at nothing, code looks
    // too, and words that could also mean "ago" are asked about.
    // It is kept from the first time it is said, also while it is not settled who cancelled.
    const waiting = built.doubts.find(({ field }) => field === "notice") ?? (doubt?.field === "notice" ? doubt : undefined);
    const isTheirs = built.subject === "train" || built.subject === "bus" || built.event === "other" || built.event === "unrelated";
    // A time the model pointed at counts only when the person's words say what it is counted from, or when
    // it is the answer to Haq's "how long before departure?". Whatever the model made of it, Haq asks.
    const pointed = found.notice && !isBeforeDeparture(entry.question, quotes.noticeQuote!) ? found.notice : null;
    const isTheAnswer = (quote: string) => listsTime && !deniedNotice.includes(quote) && isTimeAlone(entry.question, quote) && !(asked === "date" && LONG_TIME.test(normalize(quote)));
    const given = found.notice;
    const isDoubted = !!given && isUnsettled(text, given.quote);
    if (isDoubted && facts.notice?.value === given.value && doubtOf(text, normalize(given.quote)) === "strong") delete facts.notice;
    const isOpen = (!!pointed && !isTheAnswer(pointed.quote)) || isDoubted;
    // Beside a time that is known, an unclear one is a question if it would change anything, and nothing otherwise.
    if (isOpen && (!facts.notice || facts.notice.value === found.notice?.value)) delete found.notice;
    const alone = listsTime ? findNotice(entry.question, true) : null;
    const heardAlone = isShared || isTheirs || found.notice || facts.notice ? null : alone && isTheAnswer(alone.quote) ? alone : findNotice(entry.question, asked === "notice" || deniedNotice.length > 0);
    const heard = heardAlone && { ...heardAlone, isSure: (heardAlone.isSure || isTheAnswer(heardAlone.quote)) && !isUnsettled(text, heardAlone.quote) };
    const told = heard ?? (isOpen && !facts.notice && !isTheirs ? { quote: given!.quote, isSure: false } : null);
    if (isDoubted && !facts.notice) delete found.notice;
    if (told?.isSure) found.notice = noticeOf(told.quote);
    else if (told && !deniedNotice.includes(told.quote) && told.quote !== waiting?.quote) built.doubts = [...built.doubts.filter(({ field }) => field === "fact"), { field: "notice", value: String(noticeOf(told.quote).value), quote: told.quote, basis: "unclear", source: sourceOf(entry, told.quote) }];
    else if (waiting && !found.notice && !built.doubts.includes(waiting)) built.doubts.push(waiting); // not answered, and not forgotten
    if (found.notice) {
      if (waiting) answer = { why: "answered", about: waiting.source };
      built.doubts = built.doubts.filter(({ field }) => field === "fact");
    }
    const ofGround = isShared || built.subject === "train" || built.subject === "bus";
    const cause = ofGround ? null : readCause(text, quotes);
    const newCause = cause && cause.kind !== "denied" ? (quoted("causeQuote") ? shorten(quotes.causeQuote!) : shorten(cause.quote)) : null;
    // "It was not fog" as a correction leaves no cause. Said any other way, the cause is in dispute.
    const known = facts.extraordinary;
    // "Maybe it was fog": it may take the compensation away, so Haq claims none, and does not say that it was fog.
    const isGuessed = !!cause && cause.kind !== "denied" && !!newCause && doubtOf(text, normalize(newCause.replace(/…$/u, ""))) !== null;
    if (cause && isGuessed && cause.kind !== "unclear") {
      delete found.extraordinary;
      if (cause.kind === "beyond" && known?.value !== true) built.causeUnclear ??= { value: true, quote: newCause! };
      else if (cause.kind !== "beyond") built.unused.push(newCause!);
    }
    const earlier = built.causeUnclear ?? known ?? null;
    const isNewCause = !!newCause && !!earlier && !isSameCause(earlier.quote, newCause);
    if (isGuessed && cause!.kind !== "unclear") {
      // Kept as an open cause, or not at all.
    } else if (cause?.kind === "unclear" && known && (!isNewCause || (known.value === true && isWeather(newCause!)))) {
      // The same cause, or more weather, said without a cancellation beside it.
    } else if (cause?.kind === "unclear" || (cause?.kind === "denied" && !corrects && !known)) {
      const to = { value: true, quote: newCause ?? shorten(cause!.quote) };
      // The newest reason is the one that counts. One Haq cannot place never leaves the old one standing.
      if (isNewCause) changes.push({ fact: "extraordinary", from: earlier!, to, how: "corrected" });
      if (known) delete facts.extraordinary;
      built.pending = built.pending.filter(({ fact }) => fact !== "extraordinary");
      built.causeUnclear = to;
    } else if (cause && built.causeUnclear) {
      const waiting = built.pending.find(({ fact }) => fact === "extraordinary");
      if (cause.kind === "airline" && isNewCause && !corrects && waiting?.to.value !== false) {
        // From a cause that names no amount to one that may: only once the person has confirmed it.
        built.pending.push({ fact: "extraordinary", from: built.causeUnclear, to: found.extraordinary ?? { value: false, quote: newCause! } });
        delete found.extraordinary;
      } else {
        if (isNewCause && found.extraordinary) changes.push({ fact: "extraordinary", from: built.causeUnclear, to: found.extraordinary, how: "corrected" });
        built.causeUnclear = null;
        built.pending = built.pending.filter((item) => item !== waiting);
      }
    } else if (known && found.extraordinary && known.value === found.extraordinary.value && isNewCause) {
      // Fog, and now a strike: the rule treats them alike, but the case has to say which it is.
      facts.extraordinary = found.extraordinary;
      changes.push({ fact: "extraordinary", from: known, to: found.extraordinary, how: "corrected" });
      delete found.extraordinary;
    }
    if (cause?.kind === "denied" && !facts.extraordinary) delete found.extraordinary;
    const way = ofGround ? { from: null, to: null } : routeIn(entry.question, quotes);
    const [from, to] = [way.from && shorten(way.from, 40), way.to && shorten(way.to, 40)];
    // The way of a flight they were offered instead is not the way of the cancelled one.
    const isOffer = entry.record?.understanding?.status === "offered_flight" || quoted("acceptedQuote") !== null;
    // A word nobody lists as a place is one only where the message uses it as one.
    const route: Route = { from: from && isPlaceIn(entry.question, from, !!to) ? from : null, to: to && isPlaceIn(entry.question, to, !!from) ? to : null };
    if ((route.from || route.to) && !(isOffer && built.places.from && built.places.to)) {
      const next = { from: route.from ?? built.places.from, to: route.to ?? built.places.to };
      const moves = (["from", "to"] as const).some((end) => built.places[end] && route[end] && samePlace(built.places[end], route[end]) === false);
      // Where the flight went is what tells it from the others. Another place is a correction, or a question.
      if (!moves || corrects) goes(next);
      else built.pending.push({ fact: "route", route: next, from: { value: "route", quote: routeName(built.places) }, to: { value: "route", quote: routeName(next) } });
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
      else if ((corrects || waiting?.to.value === to.value) && !(fact === "notice" && isOpen)) {
        facts[fact] = to;
        changes.push({ fact, from, to, how: waiting ? "confirmed" : "corrected" });
        settle();
      } else {
        settle();
        // Whether there was a cancellation at all comes before its details.
        built.pending[fact === "cancelled" ? "unshift" : "push"]({ fact, from, to });
      }
    }

    const said = isShared || ofGround ? {} : readDetails(entry.question, quotes.airlineQuote);
    // What the ticket cost is kept for the person. No amount that is due, and no letter, rests on it.
    delete said.ticketCost;
    const cost = isShared || ofGround ? null : readCost(entry.question, details.ticketCost?.value as string | undefined);
    if (cost && doubtAt(text, cost.start, cost.end)) built.unused.push(rupees(cost.to));
    else if (cost) {
      const to = { value: String(cost.to), quote: rupees(cost.to) };
      const from = details.ticketCost;
      if (!from) {
        details.ticketCost = to;
        // Said and corrected in one message: the first amount stays in the history.
        if (cost.from !== null && cost.from !== cost.to) changes.push({ fact: "ticketCost", from: { value: String(cost.from), quote: rupees(cost.from) }, to, how: "corrected" });
      }
      else if (from.value !== to.value && !cost.corrects && !corrects && built.event === "cancelled") built.pending.push({ fact: "ticketCost", from, to });
      else if (from.value !== to.value) {
        details.ticketCost = to;
        changes.push({ fact: "ticketCost", from, to, how: "corrected" });
        built.pending = built.pending.filter(({ fact }) => fact !== "ticketCost");
      }
    }
    for (const [key, { quote }] of Object.entries(said)) {
      const fact = key as DetailKey;
      const doubt = doubtOf(text, normalize(quote)) ?? (fact !== "airline" && hasOther(text, normalize(quote)) ? "strong" : null);
      // Who cancelled is one question, and which airline they flew with is another.
      if (!doubt || (fact === "airline" && CANCEL.test(text))) continue;
      if (doubt === "strong" && details[fact]?.value === said[fact]!.value) delete details[fact];
      if (fact !== "airline") built.unused.push(quote);
      delete said[fact];
    }
    // "The same as IndiGo then?" compares. It does not say that IndiGo was the airline.
    if (details.airline && said.airline && said.airline.value !== details.airline.value && COMPARES.test(text) && !corrects && !OPERATED.test(text)) delete said.airline;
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
    // "The airline says 130 minutes" is a detail, not an answer to a complaint.
    const isDetail = [quotes.durationQuote, quotes.noticeQuote].some((quote) => !!quote && findQuotes(normalize(understanding?.statusQuote ?? ""), quote).length > 0);
    const checked = isDetail || !understanding ? null : readChecked(entry.question, understanding.status, understanding.statusQuote);
    // Kept by an earlier version on Sarvam's word alone: here it is a question again.
    // "I think I already complained": asked about, whoever reads it that way.
    const isGuess = !!checked && GUESSED.has(checked.status) && isOnlyThought(entry.question, text, checked.quote);
    if (checked && isGuess) checked.isModelOnly = true;
    // A conversation saved before Haq knew better is read the same way.
    const isElse = !!understanding && isOnlyCancellation(entry.question, understanding.unsure?.quote ?? understanding.statusQuote);
    const unsure = (isElse && !understanding?.unsure?.money ? undefined : understanding?.unsure) ?? (checked?.isModelOnly ? { status: checked.status, quote: checked.quote ?? entry.question } : null);
    const read = checked?.isModelOnly ? { status: "not_said" as const, quote: null } : checked;
    if (read) now.status = read.status;
    // News of the complaint answers an earlier doubt about it. What became of money is a thing of its own.
    if (now.status !== "not_said") built.doubts = built.doubts.filter((one) => one.field !== "status" || (one.money && now.status !== "resolved"));
    const [refund, compensation] = [built.refund, built.compensation];
    const reached = STEPS.indexOf(reachedIn(entry.question, understanding && read ? { ...understanding, ...read } : understanding));

    // A form filled in after the complaint was sent does not take the sending back.
    if (now.status === "filled" && built.complained) now.status = "not_said";
    const wasReported = built.reported;
    const isHeld = takeMoney(text, asked === "outstanding", corrects, understanding?.money, cost && text.slice(cost.start, cost.end).trim());
    if (isHeld && now.status === "refunded") now.status = "not_said";
    // "The Jaipur one paid": the model pointed at the words, and they speak of money that came.
    if (now.status === "refunded" && !built.refund && !built.compensation) {
      const quote = read!.quote ?? entry.question;
      if (isTied(text, asked === "outstanding")) built.refund = { value: "received", quote: shorten(quote) };
      else {
        now.status = "not_said";
        built.doubts.push({ field: "status", value: "refunded", quote, basis: "unclear", source: sourceOf(entry, quote), money: { of: "refund", state: "received" } });
      }
    }
    // What has just been told in plain words is no longer a question.
    built.doubts = built.doubts.filter((one) => one.field !== "status" || one.source.entry === entry.id || !one.money || (one.money.of === "refund" ? built.refund === refund : built.compensation === compensation));
    for (const one of [unsure, ...(understanding?.waiting ?? [])]) {
      if (!one || (one.status !== "not_said" && !one.money && now.status !== "not_said") || built.doubts.some(({ source, field }) => field === "status" && source.entry === entry.id && !one.money)) continue;
      // The money has just been noted, and Haq asks whether anything is left. "Is it over?" would be the same question the
      // other way round, and "did money come?" is answered.
      const isNoted = built.refund !== refund || built.compensation !== compensation;
      if (isNoted && !one.money && (one.status === "resolved" || one.status === "refunded" || one.status === "decided")) continue;
      if (one.money?.state === "received" && built[one.money.of] && hasCome(built[one.money.of]!.value as MoneyState)) continue;
      if (one.money && (built[one.money.of]?.value === (one.money.state === "not_received" ? "outstanding" : one.money.state) || built.doubts.some((other) => other.field === "status" && other.source.entry === entry.id && other.money?.of === one.money!.of))) continue;
      built.doubts.push({ ...one, field: "status", value: now.status !== "not_said" && one.status === "refused" ? "not_said" : one.status, basis: "inferred", source: sourceOf(entry, one.quote) });
    }
    if (asked === "outstanding" && maybeNothingLeft(entry.question) && !answer && now.status === "not_said" && now.wants === "nothing_specific" && !built.resolved && !built.doubts.some(({ field }) => field === "status")) {
      built.doubts.push({ field: "status", value: "resolved", quote: entry.question.trim(), basis: "unclear", source: sourceOf(entry, entry.question) });
    }
    move(now.status, reached, ANSWERS.has(now.status) && saysSent(entry.question), false);
    // "Yes, I had written to them": the refusal they told Haq about came after that.
    if (built.complained && wasReported && asked === "complained" && !ANSWERS.has(now.status) && (SAYS_YES.test(text) || BEFORE_THAT.test(text))) {
      if (built.outcome) built.complaint = respond(built.complaint, built.outcome);
      built.progress = "unresolved";
    }
    if (now.wants === "letter") built.progress ??= "drafted";

    const isEmpty = now.wants === "nothing_specific" && now.status === "not_said";
    if (said.airline) built.noName = built.otherAirline = false;
    else if (asked === "operator" && !details.airline && saysNotKnown(entry.question)) built.noName = built.otherAirline = true;
    else if (asked === "airline" && isEmpty && !Object.values(entry.record?.quotes ?? {}).some(Boolean)) built.otherAirline = true;
    // An answer to Haq's own question goes back to what they had asked for.
    built.now = asked && (asked !== "date" || found.flightDate) && (asked !== "operator" || found.flightDate || said.airline) && (isEmpty || (asked === "complained" && built.complained && now.wants === "nothing_specific")) ? before : now;
  }
  // A fact that the person doubts, asks about or only supposes does not enter the case, and takes back the same one.
  function setAside(found: ReturnType<typeof readEntry>, entry: Entry, corrects: boolean) {
    const text = normalize(entry.question);
    for (const [key, to] of Object.entries(found)) {
      const fact = key as FactKey;
      if (fact === "cancelled" || fact === "notice" || fact === "extraordinary") continue; // who, and the two with questions of their own
      const doubt = doubtOf(text, normalize(to.quote.replace(/…$/u, "")));
      if (!doubt || (fact === "missedConnection" && ONE_THEY_MISSED.test(text))) continue;
      const from = facts[fact];
      if (from && from.value !== to.value) {
        // Said for certain before: that stands until they say which is right.
        if (!corrects || fact === "flightDate" || fact === "cap") built.pending = [...built.pending.filter((one) => one.fact !== fact), { fact, from, to }];
        delete found[fact];
        continue;
      }
      delete found[fact];
      if (from && doubt === "weak") continue;
      delete facts[fact];
      if (ASKED_ABOUT.has(fact) && to.value === true) built.doubts = [...built.doubts.filter((one) => !(one.field === "fact" && one.fact === fact)), { field: "fact", fact, value: to.value, quote: to.quote, basis: "unclear", source: sourceOf(entry, to.quote) }];
      else built.unused.push(to.quote);
    }
  }
  // The status and the progress say what the last news was. When what they rest on is taken back, they go with it, so
  // that "refunded" never stands beside "it has not come".
  function agree() {
    const isPaid = [built.refund, built.compensation].some((one) => one && hasCome(one.value as MoneyState));
    const isStale = (is: string | null) => (is === "refunded" && !isPaid && (!!built.refund || !!built.compensation)) || (is === "resolved" && !built.resolved);
    if (isStale(built.status)) built.status = "not_said";
    if (isStale(built.progress)) {
      const { steps } = built.complaint;
      const step = steps.findLast(({ sent }) => sent);
      built.progress = !step ? (built.complaint.isDenied ? "drafted" : null) : step.response === "refused" || step.response === "no_reply" || step.response === "unsolved" ? "unresolved" : step.response ? "decision" : step.acknowledged ? "acknowledged" : "submitted";
    }
  }
  // The complaint moves one step, on the person's own words or on their yes. `reached`: the step they
  // wrote to, if they said so. `isSent`: the same message says that they had complained.
  function move(status: Understanding["status"], reached: number, isSent: boolean, isConfirmed: boolean) {
    if (status !== "not_said") built.status = status;
    // Money that came neither closes a problem nor opens a closed one again.
    if (status !== "not_said" && status !== "refunded") {
      built.resolved = status === "resolved";
      built.closedBy = !built.resolved ? null : isConfirmed ? "confirmed" : "word";
      if (built.resolved) built.remaining = false;
    }
    // "I have not sent it yet" takes back an earlier "I sent it", unless a step has already answered.
    const at = reached - 1;
    if (status === "not_sent") built.complaint = unsend(built.complaint);
    else if (status !== "contacted" && (reached > 0 || status === "complained" || status === "acknowledged" || isSent)) built.complaint = send(built.complaint, at);
    if (status === "acknowledged") built.complaint = acknowledge(built.complaint, at);
    follow();
    if (status === "refused" || status === "no_reply" || status === "unsolved") {
      built.outcome = status;
      if (built.complained) built.complaint = respond(built.complaint, status, at);
      else built.reported = true;
    } else if (status === "decided" || status === "offered_flight" || status === "offered_refund") built.complaint = respond(built.complaint, status === "decided" ? "decided" : "offered", at);
    if (built.complained) built.reported = false;
    // A refusal at the airport is not an answer to a complaint, so the complaint has not moved.
    const progress = PROGRESS_OF[status];
    if (progress && !(progress === "unresolved" && !built.complained) && !(progress === "contacted" && built.complained)) built.progress = progress;
  }
  function follow() {
    built.complained = wasSent(built.complaint) ? true : built.complaint.isDenied ? false : built.complained && null;
  }
  function goes(places: Route) {
    built.places = places;
    const route = Object.values(places).filter((place) => place !== null);
    const inIndia = route.some(isInIndia);
    // One end in India is enough. A flight never touches India only if both ends are known to be
    // abroad. With any other name Haq does not guess: it asks.
    if (inIndia || (route.length === 2 && route.every(isAbroad))) facts.india = { value: inIndia, quote: route.join(" – ") };
  }
  built.isUnstated = built.event === "unclear" && entries.some(({ question, record }) => saysNobody(question, record?.quotes)) && !entries.some(({ question }) => whoCancelled(normalize(question)) === "unclear");
  built.claims = claimsOf(built);
  // The last check: nothing that matters stands on Sarvam's reading alone.
  if (isCovered(built) && !isUsable(standing(built.claims, "cancelled"))) {
    delete facts.cancelled;
    built.event = "unclear";
  }
  for (const kind of ["refund", "compensation"] as const) if (built[kind] && !isUsable(standing(built.claims, kind))) built[kind] = null;
  if (built.complained && !isUsable(standing(built.claims, "complained"))) [built.complaint, built.complained] = [noComplaint(), null];
  if (built.resolved && !isUsable(standing(built.claims, "resolved"))) [built.resolved, built.closedBy] = [false, null];
  built.awaiting = isAwaiting(built.complaint) && !built.resolved;
  built.stage = stageOf(built.complaint);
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

// "The connecting flight I missed was on the same ticket, I think": that they missed one is not in doubt.
const ONE_THEY_MISSED = /\b(?:i|we) missed (?:was|is|were|had)\b|\bmissed connect\w*(?: flight| train)? (?:was|is|were)\b/u;
// The words that say it, and not all that Sarvam quotes: "Did Haq send these? IndiGo refused" asks only the first.
const isOnlyThought = (question: string, text: string, quote: string | null) => {
  const words = statedOutcome(question)?.quote ?? statedStatus(question)?.quote ?? quote;
  return words ? doubtOf(text, normalize(words)) !== null : saysUnsure(text);
};
const GUESSED = new Set<Understanding["status"]>(["complained", "acknowledged", "refused", "no_reply", "unsolved", "decided", "resolved", "refunded"]);
// In doubt, or one of two times that the message gives.
function isUnsettled(text: string, quote: string): boolean {
  const words = normalize(quote.replace(/…$/u, ""));
  if (doubtOf(text, words)) return true;
  if (CORRECTS.test(text)) return false;
  return givesOtherNotice(text, words);
}
// "5 hours is right", "the second one": words for one of the two values and not for the other.
function pickOne(text: string, { from, to }: Pending): "yes" | "no" | null {
  if (/\?\s*$/.test(text) || text.split(" ").length > 14 || !/\b(?:right|correct|true|sahi|theek|thik)\b|सही|ठीक|ঠিক|সঠিক/u.test(text) || NEGATION.test(text)) return null;
  const [one, other] = [from, to].map(({ quote }) => text.includes(normalize(quote).replace(/…$/u, "")));
  return one === other ? null : other ? "yes" : "no";
}
const routeName = ({ from, to }: Route) => `${from ?? "…"} – ${to ?? "…"}`;
const noticeOf = (quote: string): Known => withMinutes({ value: readFacts(quote, { noticeQuote: quote }).notice as string, quote });
function withMinutes(known: Known): Known {
  const minutes = minutesIn(known.quote);
  return minutes ? { ...known, minutes } : known;
}
export const corrects = (text: string) => CORRECTS.test(text);
export const compares = (text: string) => COMPARES.test(text);
export const instead = (text: string) => INSTEAD.test(text);
// "ABC123 or ABC124": one of two.
const hasOther = (text: string, quote: string) => new RegExp(`(?<![\\p{L}\\p{N}])${quote}(?: \\S+){0,2}? (?:or|ya|ba|या|বা|অথবা|নাকি|naki) (?=\\S*\\d)`, "u").test(text);
const COMPARES = /\b(same(?! (?:day|date|week|weekend|month|year|morning|evening|night|afternoon|time|hour|thing|reason|story))|like|(?<!(?:less|more|fewer|earlier|later|sooner|longer|rather|other) )than|unlike|compared|jaisa|jaise(?! (?:hi|ki)\b)|jitna|jitne|moto|er moto)\b|जैसा|जैसे|जितना|जितने|মতো|মত(?![\p{L}\p{M}])/u;
const OPERATED = /operat|codeshare|code share|flown by|run by|ticket says|(?<!पता )चला(?! (?:गया|गई|कि))|চালা/u;

export const isCovered = ({ facts }: Case) => facts.cancelled?.value === "airline";
// A cancelled flight, also while nobody has said who cancelled it. For telling one problem from another.
const isCancelledFlight = (it: Case) => isCovered(it) || (it.event === "unclear" && it.subject === "flight");

// The question to put to the person, if any. Without a cancelled flight its details do not matter.
export const openQuestion = (it: Case) => (isCovered(it) || it.pending[0]?.fact === "cancelled" ? it.pending[0] : undefined);

// What the rule needs, in the form it has always used.
export function factsOf({ facts, carrier, causeUnclear }: Case): Facts {
  return {
    notice: (facts.notice?.value ?? null) as Facts["notice"],
    cap: (facts.cap?.value ?? null) as Facts["cap"],
    missedConnection: facts.missedConnection?.value === true,
    sameTicket: (facts.sameTicket?.value ?? null) as Facts["sameTicket"],
    contactMissing: facts.contactMissing?.value === true,
    extraordinary: facts.extraordinary?.value === true,
    ...(causeUnclear && facts.extraordinary?.value !== true && { causeUnclear: true as const }),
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
const isAboutFlight = (it: Case) => isCovered(it) || (it.event !== null && it.event !== "unrelated" && it.subject !== "train" && it.subject !== "bus") || it.entries.some(({ question }) => FLIGHT.test(normalize(question)));

const ASKS = /^(what|whats|what's|how|when|where|who|which|can|do|does|is|are|will)\b|\b(kya|kahan|kaha|kitn[aei]|kaun|kab|kaise|ky[ou]n|kothay|koto|kivabe|keno)\b|क्या|कहाँ|कहां|कितन|कौन|कैसे|क्यों|কোথায়|কত|কীভাবে|কেন/u;

// ---------- Two flights are two problems ----------

const ALSO = /\b(also|too|as well|another|second|other|separate\w*|bhi|doosr[ai]|dusr[ai]|alag|aur ek|ek aur|arek\w*|aro ek\w*|abar|o amar)\b|(^|\s)(भी|दूसरी|दूसरा|एक और|अलग)(?=\s|$)|আরেক|আরও এক|আরো এক|(^|\s)(ও|আবার|অন্য)(?=\s|$)|ফ্লাইটও|(ইন্ডিগো|আকাসা|স্পাইসজেট|এক্সপ্রেস|ইন্ডিয়া)ও/u;
export const flightCases = (entries: Entry[]) => caseIds(entries).filter((id) => {
  const it = buildCase(entries, id);
  // A cancelled train is not a second flight, so something has to say that this one flies.
  if (it.subject === "train" || it.subject === "bus" || it.subject === "other") return false;
  return isCovered(it) || !!it.details.airline || it.entries.some(({ question }) => FLIGHT.test(normalize(question)) && !TRAIN.test(normalize(question)));
});

// Where a message with a route of its own belongs. undefined: its route does not settle it.
function placeByRoute(question: string, quotes: Quotes, isCancelled: boolean, isOffer: boolean, entries: Entry[], fresh: number): number | null | undefined {
  const text = normalize(question);
  const route = routeIn(question, quotes);
  if ((!route.from && !route.to) || isOffer || CORRECTS.test(text)) return undefined;
  if (!isCancelled && !isKnownRoute(route)) return undefined; // perhaps not a place at all
  let isUnsure = false;
  const flights = flightCases(entries).map((id) => {
    const it = buildCase(entries, id);
    const is = compareRoutes(route, it.places);
    if (!isCancelled || is === "different") return { id, is };
    // Two airlines on one route are two flights. So are two flight numbers or two days, but there
    // it may also be a slip, so Haq asks.
    const other = differsFrom(it, question, quotes);
    if (is === "same" && (other.number || other.day)) isUnsure = true;
    return { id, is: other.airline && is === "same" ? ("different" as const) : is };
  });
  if (!flights.length) return undefined;
  if (isUnsure) return null;
  const same = flights.filter(({ is }) => is === "same");
  if (same.length === 1) return isCancelled && ALSO.test(text) ? null : same[0].id;
  if (!flights.every(({ is }) => is === "different")) return isCancelled && ALSO.test(text) && !same.length && flights.some(({ is }) => is === "different") ? null : undefined;
  // A route unlike any other. A whole one is a new flight; one end alone may be a slip.
  return isCancelled && ((route.from && route.to) || ALSO.test(text)) ? fresh : null;
}

// "The flight", "उस फ्लाइट के लिए": with two flights, that is either of them.
const ANY_FLIGHT = /\b(?:the|that|my|which|cancelled|other|first|second|last|earlier|previous) (?:cancelled )?flight\b|\b(?:us|usi|meri|pehli|dusri|doosri) flight\b|^flight\b|\bflight (?:ka|ki|ke|er|ta|tar|wala|wali)\b|(?:उस|उसी|मेरी|पहली|दूसरी|रद्द) (?:हुई )?(?:फ्लाइट|फ़्लाइट|उड़ान)|^(?:फ्लाइट|उड़ान)|(?:फ्लाइट|उड़ान) (?:का|की|के)|ফ্লাইট(?:ের|টার|টির|টা|টি)/u;
const THIS_ONE = /\b(?:this|is|isi|ei|current) flight\b|(?:इस|इसी) (?:फ्लाइट|उड़ान)|(?:এই|এ) ফ্লাইট/u;
const THIS_COMPLAINT = /\b(?:this|is|isi|ei) (?:complaint|case|shikayat|obhijog)\b|(?:इस|इसी) (?:शिकायत|केस|मामले)|এই (?:অভিযোগ|কেস)/u;
const RELATIVE = /\b(wife|husband|brother|sister|mother|father|mom|mum|dad|parents|son|daughter|cousin|uncle|aunt|friend|colleague|biwi|patni|pati|bhai|behen|behan|didi|maa|papa|pitaji|beta|beti|dost|bon|bou|baba|stri|swami|bondhu)\b|पत्नी|पति|भाई|बहन|दीदी|माँ|मां|पिता|पापा|बेट|दोस्त|স্ত্রী|স্বামী|ভাই|বোন|দাদা|দিদি|মা(?:য়ের|কে)|বাবা|ছেলে|মেয়ে|বন্ধু/u;

// A problem picked by name in reply to "Which problem is this about?": "the Goa one", "गोवा वाली".
const ONE_OF = /^(?:which|went|goes|going|flying|mean|meant|i|regarding|case|complaint|problem|please|with|and|this|he|liye|lie|vaala|vaale|waali|waala|waale|uske|uski|uska|wahi|jaane|jane|jana|jata|jati|jaati|jaata|baare|bare|me|mein|mai|chilo|chhilo|jeta|sheta|seta|jonno|jonne|jabar|byapare|byapar|tar|r|ei|oi|लिए|वही|जाने|जाना|जाती|बारे|में|मामला|मामले|वाला|शिकायत|केस|उस|उसके|उसकी|के|জন্য|জন্যে|ছিল|সেটা|সেটার|যেটার|যাওয়ার|ব্যাপারে|ব্যাপার|অভিযোগ|অভিযোগের|এর|র|ওই|the|a|one|ones|it|is|its|it's|was|flight|about|for|to|from|my|that|wali|wala|wale|vali|ka|ki|ke|er|ta|tar|se|jo|thi|hai|वाली|वाला|वाले|की|का|के|से|जो|थी|है|फ्लाइट|उड़ान|টা|টি|ফ্লাইট|ফ্লাইটটা|ফ্লাইটের|থেকে|যেটা)$/u;
export function readNamedChoice(question: string, entries: Entry[]): number | null {
  const text = normalize(question);
  const words = plain(question).split(" ").filter((word) => word && !ONE_OF.test(word));
  // Only names and small words. "The Goa one, they refused" says more, and is read as a message.
  if (!words.length || words.length > 5 || CANCEL.test(text) || isRefund(text) || isRefusal(text)) return null;
  const ids = choices(entries);
  const places = placesIn(question);
  const airline = readDetails(question).airline?.value;
  const fits = ids.filter((id) => {
    const it = buildCase(entries, id);
    const own = [it.places.from, it.places.to].flatMap((place) => (place ? placesIn(place) : []));
    const named = new Set(wordsOf(it.opening));
    return words.every((word) => named.has(word) || placesIn(word).some((place) => own.includes(place)) || (!!airline && it.details.airline?.value === airline && normalize(it.details.airline.quote).split(" ").includes(word)) || (!!airline && it.details.airline?.value === airline && !!readDetails(word).airline) || (groundIn(word) !== null && groundIn(word) === it.subject));
  });
  // Nothing here may point anywhere else as well.
  return fits.length === 1 && (places.length > 0 || !!airline || groundIn(text) !== null || wordsOf(question).length > 0) ? fits[0] : null;
}

// The one problem whose place, airline, flight number, train or bus this message names. null when
// it names none, or when what it names fits two.
export function namedCase(question: string, cases: Case[]): number | null {
  const text = normalize(question);
  const places = placesIn(question);
  const { airline, flightNumber } = readDetails(question);
  const ground = isFlying(question) ? null : groundIn(question);
  const tests = [
    places.length ? (it: Case) => places.some((place) => [it.places.from, it.places.to].some((own) => own && placesIn(own).includes(place))) : null,
    airline ? (it: Case) => it.details.airline?.value === airline.value : null,
    flightNumber ? (it: Case) => it.details.flightNumber?.value === flightNumber.value : null,
    // "I took a train instead" is not about a cancelled train.
    ground && !INSTEAD.test(text) ? (it: Case) => it.subject === ground : null,
  ].filter((one) => one !== null);
  const fits = tests.length ? cases.filter((it) => tests.every((fit) => fit(it))) : [];
  return fits.length === 1 ? fits[0].id : null;
}
const INSTEAD = /\b(?:took|take|taking|caught|booked|instead|by (?:train|bus)|se ga[iy]\w*|pakd\w*|pakad\w*|dhore|dhorlam|chore)\b|से (?:गया|गई|जाना)|पकड़|ধরে|ধরলাম|চড়ে/u;

const ANSWERS = new Set<Understanding["status"]>(["acknowledged", "no_reply", "refused", "unsolved", "decided", "offered_flight", "offered_refund", "refunded", "resolved"]);

// Where a word about a complaint belongs, when it does not say which one. One complaint that can
// have it, or Haq asks. The model's choice alone never settles it between two.
function placeUpdate(question: string, { label, understanding: { status, wants } }: Reading, cases: Case[], entries: Entry[]): number | null {
  const open = cases.filter((it) => !it.resolved);
  const left = open.length ? open : cases;
  const active = cases.find(({ id }) => id === activeCase(entries));
  // An answer to what Haq has just asked about this complaint.
  if (active && (active.open === "complained" || active.open === "submitted")) return active.id;
  const isAnswer = ANSWERS.has(status) || status === "not_said";
  const filed = left.filter((it) => it.complained);
  const flights = left.filter((it) => it.subject === "flight");
  let pool = isAnswer ? (filed.length ? filed : left) : left.filter((it) => !it.complained);
  if (!pool.length) pool = left;
  if (pool.length > 1 && isFlying(question) && flights.length === 1) pool = flights;
  if (pool.length === 1) return typeof label !== "number" || label === pool[0].id ? pool[0].id : null;
  if (active && THIS_COMPLAINT.test(normalize(question))) return active.id;
  // "I sent it", right after the letter for this one.
  const last = entries.at(-1)?.record;
  const justWritten = !isAnswer && !!active && label === active.id && last?.case === active.id && active.now.wants === "letter";
  // The problems it could be about, besides words that ask for something about the one in hand.
  const inHand = !isAnswer && wants !== "nothing_specific" && label === active?.id;
  return justWritten || inHand ? active!.id : null;
}

// "Both refused", "I sent all three", "सबने मना कर दिया": every open problem it means, or null when
// the number does not fit what is open.
const SHARED = new Set<Understanding["status"]>(["not_sent", "complained", "acknowledged", "no_reply", "refused", "unsolved", "decided", "refunded", "resolved", "contacted"]);
export const isShareable = (status: Understanding["status"] | undefined) => status !== undefined && SHARED.has(status);
export function allOf(question: string, status: Understanding["status"], count: number | null, entries: Entry[]): number[] | null {
  if (!SHARED.has(status)) return null;
  const airlines = airlinesIn(question);
  const cases = caseIds(entries).map((id) => buildCase(entries, id));
  const open = cases.filter((it) => !it.resolved && (!isFlying(question) || it.subject === "flight") && (!airlines.length || airlines.includes(String(it.details.airline?.value))));
  // Every airline they name has to be one of the problems.
  if (airlines.some((airline) => !open.some((it) => it.details.airline?.value === airline))) return null;
  const filed = open.filter((it) => it.complained);
  const unsent = open.filter((it) => !it.complained);
  // An answer needs a complaint, so each has to have one. Sending needs none yet.
  const pools = ANSWERS.has(status) ? (status === "resolved" || status === "refunded" ? [open, filed] : [filed]) : status === "complained" ? [open, unsent] : [open];
  const pool = pools.find((one) => (count === null ? one.length > 1 : one.length === count));
  return pool?.map(({ id }) => id) ?? null;
}

// The model's label is only accepted when the rest of its reading, and the message, agree with it.
// An empty list means Haq has to ask; several numbers mean the person said "both" or "all". Two readings are
// compared: `understanding`, made with the earlier problems in view, and `quotes`, made from the
// new message alone. Whatever is chosen is checked once more against what the problem is about.
// Also what Haq still has to ask about: a question belongs to a problem just as an answer does.
const statusOf = ({ status, unsure }: Understanding) => (status === "not_said" ? (unsure?.status ?? status) : status);

export function placeMessage(question: string, quotes: Quotes, reading: Reading, entries: Entry[], fresh: number): number[] {
  const { happened } = reading.understanding;
  const status = statusOf(reading.understanding);
  const event = readEvent(question, quotes);
  const isReport = event === "cancelled" || event === "unclear" || happened === "cancellation" || readGround(question, quotes) !== null;
  if (caseIds(entries).length > 1 && !isReport) {
    const all = saysAll(question);
    if (all && (all.count === 2 || status !== "not_said")) return (!all.isApart && allOf(question, status, all.count, entries)) || [];
  }
  const place = placeOne(question, quotes, reading, entries, fresh);
  if (place === null) return [];
  // What a railway or a bus company did never goes to a flight, whichever one the model picked.
  const outcome = ANSWERS.has(status) || isRefund(normalize(question)) || isRefusal(normalize(question));
  if ((outcome || saysMoney(question, reading)) && place !== fresh && !isFlying(question) && !readDetails(question).airline && groundIn(question) && !INSTEAD.test(normalize(question)) && buildCase(entries, place).subject === "flight") return [];
  // It would change something that matters, and nothing the person wrote says that it is this problem.
  if (place !== fresh && evidenceFor(question, quotes, reading, place, entries) === null) return [];
  return fits(question, quotes, buildCase(entries, place)) ? [place] : isReport || event === "unrelated" ? [fresh] : [];
}

// News of money that is no word about the complaint itself: "only half of it came".
export const saysMoney = (question: string, reading: Reading | null) => moneyIn(normalize(question)).length > 0 || labelledMoney((reading?.understanding.money ?? []).map((one) => ({ ...one, quote: normalize(one.quote) })), normalize(question)).length > 0;

// The last check before a message may change a problem.
export function fits(question: string, quotes: Quotes, it: Case) {
  if (!it.entries.length) return true; // a new one
  const ground = readGround(question, quotes);
  if (ground) return it.subject === ground;
  return !(readEvent(question, quotes) === "cancelled" && it.subject !== null && it.subject !== "flight" && subjectOf(question, quotes) === "flight");
}

// The last message was about two or more flights that are still open.
function wasAboutSeveral(entries: Entry[]) {
  if (entries.at(-1)?.record?.also) return true;
  const ids = entries.at(-1)?.whole === undefined ? [] : latest(entries).flatMap(({ record }) => casesOf(record));
  return !entries.at(-1)?.record?.asks && ids.map((id) => buildCase(entries, id)).filter((it) => it.subject === "flight" && !it.resolved).length > 1;
}

function placeOne(question: string, quotes: Quotes, reading: Reading, entries: Entry[], fresh: number): number | null {
  const { label, understanding } = reading;
  const { happened, wants, topic = "not_said" } = understanding;
  const status = statusOf(understanding);
  const text = normalize(question);
  const cases = caseIds(entries).map((id) => buildCase(entries, id));
  const subject = subjectOf(question, quotes);

  // A cancelled train or bus is never part of a flight problem, whatever the model says. The same
  // one again, in other words, is not a new problem.
  const ground = readGround(question, quotes);
  if (ground) return cases.find(({ id }) => id === label)?.subject === ground && cases.filter((it) => it.subject === ground).length === 1 && !ALSO.test(text) ? (label as number) : fresh;

  // "The railway one is settled": the only train there is, whichever problem the model picked and whatever it
  // calls the message. With two trains, or none, Haq asks.
  const named = isFlying(question) || INSTEAD.test(text) ? null : groundIn(question);
  if (named && cases.length > 1 && !CANCEL.test(text)) {
    const own = cases.filter((it) => it.subject === named);
    if (own.length === 1) return own[0].id;
    if (own.length > 1) return null;
  }

  const event = readEvent(question, quotes);
  const cancelled = event === "cancelled";
  const isCancelled = cancelled || event === "unclear" || happened === "cancellation";
  // The first cancelled flight, after a train, a bus or anything else that does not fly.
  if (isCancelled && subject === "flight" && cases.length && cases.every((it) => it.subject !== null && it.subject !== "flight")) return fresh;
  const byRoute = placeByRoute(question, quotes, isCancelled, status === "offered_flight" || findQuotes(text, quotes.acceptedQuote).length > 0, entries, fresh);
  if (byRoute !== undefined) return byRoute;

  const flights = flightCases(entries);
  const isQuiet = happened === "not_said" && !isCancelled && event !== "unrelated" && !OTHER_PARTY.test(text);
  if (isQuiet && cases.length > 1 && !CORRECTS.test(text) && !COMPARES.test(text)) {
    // The person's own words for one problem count for more than the model's number.
    const named = namedCase(question, cases);
    const active = cases.find(({ id }) => id === activeCase(entries));
    if (named !== null && (active?.open !== "airline" || named === active.id)) {
      if (status !== "not_said" || wants !== "nothing_specific" || label === named) return named;
      if (typeof label === "number") return null; // the words name one problem and the model another
    }
    // "The flight", when only one problem is a flight.
    const other = readDetails(question).airline;
    if (subject === "flight" && flights.length === 1 && (!other || other.value === buildCase(entries, flights[0]).details.airline?.value) && (status !== "not_said" || wants !== "nothing_specific")) return flights[0];
  }

  // Right after "both", a request that names neither could be for either.
  if (isQuiet && cases.length > 1 && wasAboutSeveral(entries) && !(typeof label === "number" && namesCase(question, label, entries)) && (wants !== "nothing_specific" || status !== "not_said")) return null;

  // What became of a complaint, with no word on which one: the only one there is, or Haq asks.
  const isUpdate = (status !== "not_said" || (saysMoney(question, reading) && wants === "nothing_specific")) && isQuiet;
  const isNamed = typeof label === "number" && namesCase(question, label, entries);
  if (isUpdate && cases.length > 1 && !isNamed) return placeUpdate(question, reading, cases, entries);
  // "They told me 2 hours before take-off", with one flight in hand that still lacks exactly that. It names
  // no other flight, and nothing in it is a second one.
  const waits = (it: Case) => isCancelledFlight(it) && !it.facts.notice && !it.resolved;
  const inHand = cases.find(({ id }) => id === activeCase(entries));
  if (happened === "not_said" && !cancelled && event !== "unrelated" && inHand && waits(inHand) && cases.filter(waits).length === 1 && label !== "new" && !ALSO.test(text) && !RELATIVE.test(text) && !OTHER_PARTY.test(text) && !CANCEL.test(text) && findNotice(question)?.isSure) {
    const other = differsFrom(inHand, question, quotes);
    if (!other.airline && !other.number && !other.day) return inHand.id;
  }
  if (label === "unclear" || label === "new") {
    const open = cases.filter((it) => !it.resolved);
    if (isUpdate && cases.length === 1) return cases[0].id;
    // With one problem open there is nothing to choose between. Only for a clear request: a message
    // that brings a fact still has to be placed by the person.
    const way = routeIn(question, quotes);
    const brings = !!way.from || !!way.to || Object.entries(quotes).some(([key, quote]) => !["event", "cancelledBy", "fromQuote", "toQuote"].includes(key) && findQuotes(text, quote).length > 0);
    if (isQuiet && event === null && !brings && label === "unclear" && open.length === 1 && wants !== "nothing_specific") return open[0].id;
    return label === "new" && (cancelled || happened !== "not_said") ? fresh : null;
  }

  const names = isNamed;
  if (!names && (label !== activeCase(entries) || (cases.length > 1 && POINTS.test(text)))) return null;
  const target = buildCase(entries, label);
  const details = readDetails(question, quotes.airlineQuote);
  // Never act for one flight when the words fit another as well.
  if (flights.length > 1 && flights.includes(label) && !names && ANY_FLIGHT.test(text) && !THIS_ONE.test(text) && (wants !== "nothing_specific" || status !== "not_said")) return null;
  const isTravel = FLIGHT.test(text) || TRAVEL.test(text) || Object.keys(details).length > 0;

  // Read by itself, this is about something other than a flight.
  if (event === "unrelated" && isAboutFlight(target) && !isTravel && !names) {
    const couldBeOther = cases.some((it) => it.id !== label && !isAboutFlight(it));
    return couldBeOther || wants !== "nothing_specific" || status !== "not_said" ? null : fresh;
  }
  if (isCancelledFlight(target)) {
    // Another cancelled flight of another airline is not this one.
    // It counts as one even when Haq would still have to ask whether it was cancelled.
    const other = differsFrom(target, question, quotes);
    const reports = (cancelled || event === "unclear") && !CORRECTS.test(text);
    if (reports && target.open !== "airline" && (other.airline || other.number || other.day)) return null;
    // "IndiGo also cancelled my wife's flight": the same airline does not make it the same flight.
    const relative = text.match(RELATIVE)?.[0];
    if (reports && (/\b(?:also|another|second|too|as well)\b|(^|\s)(?:भी|दूसरी)(?=\s)|\bbhi\b|আরেক|ফ্লাইটও/u.test(text) || (!!relative && !target.entries.some((entry) => normalize(entry.question).includes(relative))))) return null;
    if (happened !== "not_said" && happened !== "cancellation") return null;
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
  const isPlainQuestion = event === null && cases.length === 1 && (/\?\s*$/.test(question) || (happened === "not_said" && ASKS.test(text)) || (happened === "not_said" && topic !== "not_said"));
  const answers = !!target.open && happened === "not_said" && saysNotKnown(question);
  const isOnlyOne = cases.length === 1 && isQuiet && event === null;
  const ties = names || said || (isTravel && isAboutFlight(target)) || wants !== "nothing_specific" || status !== "not_said" || CORRECTS.test(text) || wordsOf(question).length === 0 || isPlainQuestion || answers || isOnlyOne;
  return ties ? label : null;
}

// ---------- What the model is told ----------

const RECENT = 6;
const ASKED = { airline: "which airline it was", complained: "whether they had already complained to the airline", cancelled: "whether the airline cancelled the flight itself", india: "whether the flight started or ended in India", submitted: "whether they also submitted the form they filled in", date: "the date of the flight", origin: "whether the airline is Indian", operator: "which airline operated the flight", status: "whether it understood right what happened to the complaint", notice: "whether that was how long before departure they were told", fact: "whether something they were not sure of is right", outstanding: "whether anything is still outstanding" };
const say = (text: string, most: number) => JSON.stringify(shorten(text, most));

// Short however long the conversation is: every problem's original words and established facts,
// then only the latest messages, including those Haq could not place or answer.
export function describe(entries: Entry[]) {
  const problems = knownCases(entries).map((id) => {
    const it = buildCase(entries, id);
    const known = [...Object.values(it.facts), ...Object.values(it.details)].map(({ quote }) => say(quote, 60));
    return [
      `Problem ${id} began with: ${say(it.opening, 300)}`,
      it.subject && it.subject !== "other" ? `It is about a ${it.subject}.` : "",
      known.length ? `Already known: ${[...new Set(known)].join("; ")}` : "",
      it.unsure.length || it.pending.length ? `Said in two ways: ${[...it.unsure.map(({ quotes }) => quotes), ...it.pending.map(({ from, to }) => [from.quote, to.quote])].map((pair) => pair.map((quote) => say(quote, 60)).join(" or ")).join("; ")}` : "",
      it.status !== "not_said" ? `Status: ${it.status}` : "",
      it.progress ? `Complaint: ${it.progress}` : "",
      it.refund ? `Refund: ${it.refund.value}` : "",
      it.compensation ? `Compensation: ${it.compensation.value}` : "",
      it.open ? `The assistant has just asked ${ASKED[it.open]}.` : "",
      isCovered(it) ? "The assistant explained the rule, gave steps and wrote a complaint letter." : "The assistant could not answer it.",
    ].filter(Boolean).join("\n");
  });
  const unplaced = entries.slice(0, -RECENT).filter(({ record }) => !record || record.asked).slice(-3);
  const recent = [...unplaced, ...entries.slice(-RECENT)].map(({ question, record }) => `[${record?.case ? `problem ${[record.case, ...(record.also ?? [])].join(" and ")}` : record && !record.asked ? "small talk" : "not answered"}] ${say(question, 300)}`);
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
