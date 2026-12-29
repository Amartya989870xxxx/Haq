// What is remembered about each message, and the only shape it may have. The page keeps it and
// sends it back; the server checks it here and then works everything out again from the person's
// own words (see case.ts). It never holds a right, an amount, a contact or an outcome.

import { EVIDENCE, type Evidence } from "./ledger.ts";

export const QUOTES = ["cancelQuote", "cancelledBy", "noticeQuote", "durationQuote", "missedConnectionQuote", "sameTicketQuote", "contactQuote", "causeQuote", "causeKind", "event", "cancelledThing", "flightDateQuote", "toldDateQuote", "fromQuote", "toQuote", "airlineQuote", "acceptedQuote"];
export type Quotes = Record<string, string | null>;

// `causeKind` is a label too: it may only take an amount away, see readCause() in facts.ts.
// `event` is not a quote but one of these labels, for the message read by itself. facts.ts checks it
// against the words. Records from before it existed do not have it.
export const EVENTS = ["flight_cancelled", "flight_may_be_cancelled", "flight_delayed", "boarding_denied", "passenger_cancelled", "something_else_cancelled", "other_problem"];

// The model's reading of a message. Only these words are possible, and none of them decides a right.
export const HAPPENED = ["cancellation", "delay", "denied_boarding", "other", "not_said"] as const;
export const WANTS = ["contact", "explanation", "letter", "next_step", "evidence", "sent", "nothing_specific"] as const;
export const STATUSES = ["not_sent", "filled", "complained", "acknowledged", "no_reply", "refused", "unsolved", "decided", "offered_flight", "offered_refund", "resolved", "contacted", "refunded", "not_said"] as const; // the last two but one are read by code: the model is not asked for them
export const REACHED = ["airline", "nodal", "appellate", "airsewa", "not_said"] as const; // who the person has already complained to
export const TOPICS = ["amount", "rule", "process", "not_said"] as const; // what they want explained
// `reached`: the step that the words name, for an answer to a complaint. `money`: it is about money, and this is what became of it.
export type Unsure = { status: (typeof STATUSES)[number]; quote: string; reached?: (typeof REACHED)[number]; money?: { of: (typeof MONEY_OF)[number]; state: (typeof MONEY_STATES)[number] } };
export type Understanding = {
  happened: (typeof HAPPENED)[number];
  wants: (typeof WANTS)[number];
  status: (typeof STATUSES)[number];
  statusQuote: string | null;
  // Missing in records from before follow-up replies existed.
  reached?: (typeof REACHED)[number];
  reachedQuote?: string | null;
  topic?: (typeof TOPICS)[number];
  // Read by the model alone: the person's words do not settle it. It changes nothing until they say yes.
  unsure?: Unsure;
  // More of the same, when one message says several such things. Each is asked about in its turn.
  waiting?: Unsure[];
  // The model's reading of an answer to Haq's question, and of money. Labels on the person's words: see
  // readAnswer() and labelledMoney(), which check both against the message each time.
  answer?: { is: "yes" | "no"; quote: string };
  money?: { of: (typeof MONEY_OF)[number]; state: (typeof MONEY_STATES)[number]; quote: string }[];
};
export const MONEY_OF = ["refund", "compensation"] as const;
export const MONEY_STATES = ["full", "partial", "received", "not_received", "promised", "refused"] as const;
export const MAX_MONEY = 4;

// What Haq asked the person in its reply. The next message is read as the answer to it.
// "origin", whether an airline is Indian, is no longer asked, but saved conversations still have it.
export const ASKS = ["airline", "complained", "cancelled", "india", "date", "origin", "operator", "submitted", "status", "notice", "outstanding", "fact"] as const;

// One part of a message that is about several problems. See lib/parts.ts. `at`: where its words stand
// in the message. Records from before it existed do not have it.
export type PartRecord = { text: string; at?: [number, number][]; quotes: Quotes; case: number | null; also?: number[]; asked?: true; understanding?: Understanding; asks?: (typeof ASKS)[number]; why?: Evidence };

export type CaseRecord = {
  quotes: Quotes; // words the model pointed at. Checked against the message every time they are used.
  case: number | null; // which problem in this conversation it is about. null: not known
  also?: number[]; // the other problems it is about, when the person says "both". Only its status counts there
  parts?: PartRecord[]; // only for a message about several problems. Then `case` is null and everything is in here
  asked?: true; // Haq asked which problem this message is about
  settles?: true; // this message is the answer to that question
  understanding?: Understanding;
  asks?: (typeof ASKS)[number];
  // How the problem was chosen, with the words that did it: see Evidence in ledger.ts. Records from before it
  // existed do not have it.
  why?: Evidence;
  // "That was the train one": the message `entry` was about `from`, and belongs to `case` instead.
  moves?: { entry: string; from: number };
  on?: string; // the day this server read the message. What "yesterday" in it means
};

// One earlier message. `record` is null when Haq never managed to read it.
// `whole`: only inside the server, on one part of a message, with the message it was cut from.
// `at`: where the words of that part stand in it.
export type Entry = { id: string; question: string; record: CaseRecord | null; whole?: string; at?: [number, number][] };

// Every problem a record is about.
export const casesOf = (record: CaseRecord | null | undefined): number[] =>
  !record ? [] : record.parts ? record.parts.flatMap((part) => casesOf(part)) : record.case === null ? [] : [record.case, ...(record.also ?? [])];
export const isAsked = (record: CaseRecord | null | undefined) => !!(record?.asked || record?.parts?.at(-1)?.asked);

export const MAX_ENTRIES = 60;
export const MAX_LENGTH = 1000;
export const MAX_CASES = 999;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const only = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key));
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

function isUnsure(value: unknown) {
  if (!isObject(value) || !only(value, ["status", "quote", "reached", "money"]) || !STATUSES.includes(value.status as never) || !isText(value.quote, MAX_LENGTH)) return false;
  if (value.reached !== undefined && !REACHED.includes(value.reached as never)) return false;
  const { money } = value;
  if (money !== undefined && !(isObject(money) && only(money, ["of", "state"]) && MONEY_OF.includes(money.of as never) && MONEY_STATES.includes(money.state as never))) return false;
  return value.status !== "not_said" || money !== undefined;
}
const isEvidence = (value: unknown) => isObject(value) && only(value, ["by", "quote"]) && EVIDENCE.includes(value.by as never) && (value.quote === null || isText(value.quote, MAX_LENGTH));

function isUnderstanding(value: unknown): value is Understanding {
  return (
    isObject(value) && only(value, ["happened", "wants", "status", "statusQuote", "reached", "reachedQuote", "topic", "unsure", "waiting", "answer", "money"]) &&
    HAPPENED.includes(value.happened as never) && WANTS.includes(value.wants as never) && STATUSES.includes(value.status as never) &&
    (value.statusQuote === null || isText(value.statusQuote, MAX_LENGTH)) &&
    (value.reached === undefined || REACHED.includes(value.reached as never)) &&
    (value.reachedQuote === undefined || value.reachedQuote === null || isText(value.reachedQuote, MAX_LENGTH)) &&
    (value.topic === undefined || TOPICS.includes(value.topic as never)) &&
    (value.answer === undefined || (isObject(value.answer) && only(value.answer, ["is", "quote"]) && (value.answer.is === "yes" || value.answer.is === "no") && isText(value.answer.quote, MAX_LENGTH))) &&
    (value.money === undefined || (Array.isArray(value.money) && value.money.length >= 1 && value.money.length <= MAX_MONEY && value.money.every((one) => isObject(one) && only(one, ["of", "state", "quote"]) && MONEY_OF.includes(one.of as never) && MONEY_STATES.includes(one.state as never) && isText(one.quote, MAX_LENGTH)))) &&
    (value.unsure === undefined || (isUnsure(value.unsure))) &&
    (value.waiting === undefined || (value.unsure !== undefined && Array.isArray(value.waiting) && value.waiting.length >= 1 && value.waiting.length <= MAX_MONEY && value.waiting.every(isUnsure)))
  );
}

export function isQuotes(value: unknown): value is Quotes {
  return isObject(value) && only(value, QUOTES) && Object.values(value).every((quote) => quote === null || isText(quote, MAX_LENGTH));
}

const isOthers = (also: unknown, first: unknown) =>
  Array.isArray(also) && also.length > 0 && also.length <= 12 && first !== null && new Set([first, ...also]).size === also.length + 1 && also.every((id) => Number.isInteger(id) && id >= 1 && id <= MAX_CASES);

// Each part has the same rules as a message of its own. Only the last may still be a question.
function areParts(value: unknown): value is PartRecord[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 4) return false;
  const areGood = value.every((part, i) => {
    if (!isObject(part) || !only(part, ["text", "at", "quotes", "case", "also", "asked", "understanding", "asks", "why"]) || !isText(part.text, MAX_LENGTH) || !part.text.trim()) return false;
    const record: Record<string, unknown> = { ...part };
    delete record.text;
    delete record.at;
    if (part.at !== undefined && !(Array.isArray(part.at) && part.at.length >= 1 && part.at.length <= 40 && part.at.every((span) => Array.isArray(span) && span.length === 2 && span.every((end) => Number.isInteger(end) && end >= 0 && end <= MAX_LENGTH)))) return false;
    return isRecord(record) && (record.asked ? record.case === null && i === value.length - 1 : record.case !== null);
  });
  const ids = areGood ? (value as PartRecord[]).flatMap((part) => casesOf(part)) : [];
  return areGood && new Set(ids).size === ids.length;
}

export function isRecord(value: unknown): value is CaseRecord {
  if (!isObject(value) || !only(value, ["quotes", "case", "also", "parts", "asked", "settles", "understanding", "asks", "why", "moves", "on"]) || !isQuotes(value.quotes)) return false;
  if (value.case !== null && !(Number.isInteger(value.case) && (value.case as number) >= 1 && (value.case as number) <= MAX_CASES)) return false;
  if (value.parts !== undefined && !(areParts(value.parts) && value.case === null && !Object.keys(value.quotes).length && only(value, ["quotes", "case", "parts", "on"]))) return false;
  if (value.also !== undefined && !isOthers(value.also, value.case)) return false;
  if (value.on !== undefined && !(typeof value.on === "string" && /^\d{4}-\d\d-\d\d$/.test(value.on) && !Number.isNaN(Date.parse(value.on)))) return false;
  if (value.why !== undefined && !(isEvidence(value.why) && value.case !== null)) return false;
  if (value.moves !== undefined && !(isObject(value.moves) && only(value.moves, ["entry", "from"]) && isText(value.moves.entry, 80) && Number.isInteger(value.moves.from) && value.case !== null && value.moves.from !== value.case && !value.parts)) return false;
  if ([value.asked, value.settles].some((mark) => mark !== undefined && mark !== true)) return false;
  if (value.asks !== undefined && (!ASKS.includes(value.asks as never) || value.case === null)) return false;
  return value.understanding === undefined || isUnderstanding(value.understanding);
}

export function isEntry(value: unknown): value is Entry {
  return (
    isObject(value) && only(value, ["id", "question", "record"]) && isText(value.id, 64) && value.id !== "" &&
    isText(value.question, MAX_LENGTH) && value.question.trim() !== "" && (value.record === null || isRecord(value.record))
  );
}
