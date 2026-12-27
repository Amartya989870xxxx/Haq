// What is remembered about each message, and the only shape it may have. The page keeps it and
// sends it back; the server checks it here and then works everything out again from the person's
// own words (see case.ts). It never holds a right, an amount, a contact or an outcome.

export const QUOTES = ["cancelQuote", "cancelledBy", "noticeQuote", "durationQuote", "missedConnectionQuote", "sameTicketQuote", "contactQuote", "causeQuote"];
export type Quotes = Record<string, string | null>;

// The model's reading of a message. Only these words are possible, and none of them decides a right.
export const HAPPENED = ["cancellation", "delay", "denied_boarding", "other", "not_said"] as const;
export const WANTS = ["contact", "explanation", "letter", "next_step", "evidence", "nothing_specific"] as const;
export const STATUSES = ["complained", "no_reply", "refused", "offered_flight", "offered_refund", "resolved", "not_said"] as const;
export type Understanding = { happened: (typeof HAPPENED)[number]; wants: (typeof WANTS)[number]; status: (typeof STATUSES)[number]; statusQuote: string | null };

export type CaseRecord = {
  quotes: Quotes; // words the model pointed at. Checked against the message every time they are used.
  case: number | null; // which problem in this conversation it is about. null: not known
  asked?: true; // Haq asked which problem this message is about
  settles?: true; // this message is the answer to that question
  understanding?: Understanding;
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
    isObject(value) && only(value, ["happened", "wants", "status", "statusQuote"]) &&
    HAPPENED.includes(value.happened as never) && WANTS.includes(value.wants as never) && STATUSES.includes(value.status as never) &&
    (value.statusQuote === null || isText(value.statusQuote, MAX_LENGTH))
  );
}

export function isQuotes(value: unknown): value is Quotes {
  return isObject(value) && only(value, QUOTES) && Object.values(value).every((quote) => quote === null || isText(quote, MAX_LENGTH));
}

export function isRecord(value: unknown): value is CaseRecord {
  if (!isObject(value) || !only(value, ["quotes", "case", "asked", "settles", "understanding"]) || !isQuotes(value.quotes)) return false;
  if (value.case !== null && !(Number.isInteger(value.case) && (value.case as number) >= 1 && (value.case as number) <= MAX_CASES)) return false;
  if ([value.asked, value.settles].some((mark) => mark !== undefined && mark !== true)) return false;
  return value.understanding === undefined || isUnderstanding(value.understanding);
}

export function isEntry(value: unknown): value is Entry {
  return (
    isObject(value) && only(value, ["id", "question", "record"]) && isText(value.id, 64) && value.id !== "" &&
    isText(value.question, MAX_LENGTH) && value.question.trim() !== "" && (value.record === null || isRecord(value.record))
  );
}
