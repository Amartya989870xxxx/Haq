// What is remembered about each message, and the only shape it may have. The page keeps it and
// sends it back; the server checks it here and then works everything out again from the person's
// own words (see case.ts). It never holds a right, an amount, a contact or an outcome.

export const QUOTES = ["cancelQuote", "cancelledBy", "noticeQuote", "durationQuote", "missedConnectionQuote", "sameTicketQuote", "contactQuote", "causeQuote", "event", "cancelledThing", "flightDateQuote", "toldDateQuote", "fromQuote", "toQuote", "airlineQuote", "acceptedQuote"];
export type Quotes = Record<string, string | null>;

// `event` is not a quote but one of these labels, for the message read by itself. facts.ts checks it
// against the words. Records from before it existed do not have it.
export const EVENTS = ["flight_cancelled", "flight_may_be_cancelled", "flight_delayed", "boarding_denied", "passenger_cancelled", "something_else_cancelled", "other_problem"];

// The model's reading of a message. Only these words are possible, and none of them decides a right.
export const HAPPENED = ["cancellation", "delay", "denied_boarding", "other", "not_said"] as const;
export const WANTS = ["contact", "explanation", "letter", "next_step", "evidence", "nothing_specific"] as const;
export const STATUSES = ["complained", "no_reply", "refused", "offered_flight", "offered_refund", "resolved", "not_said"] as const;
export const REACHED = ["airline", "nodal", "appellate", "airsewa", "not_said"] as const; // who the person has already complained to
export const TOPICS = ["amount", "rule", "process", "not_said"] as const; // what they want explained
export type Understanding = {
  happened: (typeof HAPPENED)[number];
  wants: (typeof WANTS)[number];
  status: (typeof STATUSES)[number];
  statusQuote: string | null;
  // Missing in records from before follow-up replies existed.
  reached?: (typeof REACHED)[number];
  reachedQuote?: string | null;
  topic?: (typeof TOPICS)[number];
};

// What Haq asked the person in its reply. The next message is read as the answer to it.
// "origin", whether an airline is Indian, is no longer asked, but saved conversations still have it.
export const ASKS = ["airline", "complained", "cancelled", "india", "date", "origin", "operator"] as const;

export type CaseRecord = {
  quotes: Quotes; // words the model pointed at. Checked against the message every time they are used.
  case: number | null; // which problem in this conversation it is about. null: not known
  asked?: true; // Haq asked which problem this message is about
  settles?: true; // this message is the answer to that question
  understanding?: Understanding;
  asks?: (typeof ASKS)[number];
  on?: string; // the day this server read the message. What "yesterday" in it means
};

// One earlier message. `record` is null when Haq never managed to read it.
export type Entry = { id: string; question: string; record: CaseRecord | null };

export const MAX_ENTRIES = 60;
export const MAX_LENGTH = 1000;
export const MAX_CASES = 999;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const only = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key));
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

function isUnderstanding(value: unknown): value is Understanding {
  return (
    isObject(value) && only(value, ["happened", "wants", "status", "statusQuote", "reached", "reachedQuote", "topic"]) &&
    HAPPENED.includes(value.happened as never) && WANTS.includes(value.wants as never) && STATUSES.includes(value.status as never) &&
    (value.statusQuote === null || isText(value.statusQuote, MAX_LENGTH)) &&
    (value.reached === undefined || REACHED.includes(value.reached as never)) &&
    (value.reachedQuote === undefined || value.reachedQuote === null || isText(value.reachedQuote, MAX_LENGTH)) &&
    (value.topic === undefined || TOPICS.includes(value.topic as never))
  );
}

export function isQuotes(value: unknown): value is Quotes {
  return isObject(value) && only(value, QUOTES) && Object.values(value).every((quote) => quote === null || isText(quote, MAX_LENGTH));
}

export function isRecord(value: unknown): value is CaseRecord {
  if (!isObject(value) || !only(value, ["quotes", "case", "asked", "settles", "understanding", "asks", "on"]) || !isQuotes(value.quotes)) return false;
  if (value.case !== null && !(Number.isInteger(value.case) && (value.case as number) >= 1 && (value.case as number) <= MAX_CASES)) return false;
  if (value.on !== undefined && !(typeof value.on === "string" && /^\d{4}-\d\d-\d\d$/.test(value.on) && !Number.isNaN(Date.parse(value.on)))) return false;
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
