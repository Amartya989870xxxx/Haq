// Which problem a message is about, and what in the person's own words says so. Sarvam gives a number
// too. It is never a reason to pick a problem: at most it makes Haq ask.
import { readAnswer } from "./answers.ts";
import type { Entry, Quotes, Understanding } from "./case-record.ts";
import { buildCase, caseIds, isCovered, namedCase, readNamedChoice, saysMoney, type Case } from "./case.ts";
import { claimsIn, COMPLAINT, moneyIn, NOT, speaksOfMoney } from "./claims.ts";
import { readDetails } from "./details.ts";
import { CANCEL, findNotice, findQuotes, groundIn, isFlying, normalize, readCause, readDoer, TIME_WORD } from "./facts.ts";
import { differsFrom, isKnownRoute, routeIn } from "./identity.ts";
import type { Evidence } from "./ledger.ts";
import { placesIn, samePlace } from "./places.ts";
import type { Reading } from "./understand.ts";
import { locate } from "./words.ts";

const COMPLAINT_NEWS = new Set<Understanding["status"]>(["complained", "acknowledged", "no_reply", "refused", "unsolved", "decided", "offered_flight", "offered_refund", "resolved", "refunded", "not_sent", "filled", "contacted"]);

// What may change money, a step, the end of a problem, or what the rule gives.
export function isConsequential(question: string, quotes: Quotes, reading: Reading | null): boolean {
  const said = reading?.understanding;
  const text = normalize(question);
  if (said && (COMPLAINT_NEWS.has(said.status) || said.unsure)) return true;
  if (saysMoney(question, reading) || findQuotes(text, quotes.acceptedQuote).length > 0) return true;
  return [quotes.noticeQuote, quotes.durationQuote].some((quote) => findQuotes(text, quote).length > 0) || findNotice(question) !== null || (readCause(text, quotes) !== null && !/\?\s*$/u.test(question));
}

// The words themselves, as they stand in the message.
const within = (question: string, ...words: (string | null | undefined)[]) => {
  const at = words.map((one) => (one ? locate(question, one, normalize) : null)).find((one) => one !== null);
  return at ? question.slice(...at) : null;
};

// Words that only one of the problems has, and that name something: not "refund", "cancelled" or "5 hours".
const GENERIC = (word: string) => CANCEL.test(word) || speaksOfMoney(word) || COMPLAINT.test(word) || TIME_WORD.test(word) || /^\d/u.test(word) || word.length < 4;
const wordsOf = (text: string): string[] => normalize(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
export function ownWord(question: string, id: number, cases: Case[]): string | null {
  const has = (it: Case) => wordsOf([it.opening, ...Object.values(it.details).map(({ quote }) => quote)].join(" "));
  const others = new Set(cases.filter((it) => it.id !== id).flatMap(has));
  const target = cases.find((it) => it.id === id);
  const names = target ? has(target).filter((word) => !GENERIC(word) && !others.has(word) && isName(word, target)) : [];
  return wordsOf(question).find((word) => names.includes(word)) ?? null;
}
// Of a flight, only what identifies it. Of anything else, who or what it is about: "landlord", "phone".
const isName = (word: string, it: Case) =>
  it.subject === "flight" || isCovered(it)
    ? placesIn(word).length > 0 || Object.values(it.details).some(({ quote }) => wordsOf(quote).includes(word)) || Object.values(it.places).some((place) => !!place && wordsOf(place).includes(word))
    : !STORY.test(word);
const STORY = /^(?:what|with|that|this|they|them|their|have|been|from|said|says|told|will|would|could|just|also|after|before|again|still|money|because|when|where|which|there|then|does|didn|don|not|nahi|mera|meri|mere|kiya|raha|rahi|amar|kore|hoyeche|yesterday|today|week|days?|month|never|only|very|other|another)$/u;

// Something in the message belongs to another airline, route, train or bus than this problem has.
export function pointsElsewhere(question: string, quotes: Quotes, it: Case): boolean {
  const ground = isFlying(question) ? null : groundIn(question);
  if (it.subject === "flight" && ground && (moneyIn(normalize(question)).length > 0 || claimsIn(normalize(question)).length > 0 || !INSTEAD.test(normalize(question)))) return true;
  const other = differsFrom(it, question, quotes);
  return other.airline || other.number;
}
const INSTEAD = /\b(?:took|take|taking|caught|booked|book|instead|by (?:train|bus)|se ga[iy]\w*|pakd\w*|pakad\w*|dhore|dhorlam|chore|jana|jaana|going)\b|से (?:गया|गई|जाना|जा)|पकड़|ধরে|ধরলাম|চড়ে|ট্রেনে|বাসে/u;

// A new report, which is never an answer: it names an airline or a way that this problem does not have.
export function reportsAnother(question: string, it: Case): boolean {
  const text = normalize(question);
  if (!CANCEL.test(text)) return false;
  const { airline, flightNumber } = readDetails(question);
  if ((airline && it.details.airline && airline.value !== it.details.airline.value) || (flightNumber && it.details.flightNumber && flightNumber.value !== it.details.flightNumber.value)) return true;
  const own = Object.values(it.places).filter((place) => place !== null);
  const named = placesIn(question);
  return own.length > 0 && named.length > 0 && named.every((place) => own.every((one) => !placesIn(one).includes(place) && samePlace(one, place) !== true));
}

const SENDING = new Set<Understanding["status"]>(["complained", "not_sent", "filled"]);
// Whether it answers what Haq has just asked about this very problem.
export function answersAbout(question: string, reading: Reading | null, it: Case): boolean {
  const { open } = it;
  if (!open || /\?\s*$/u.test(question)) return false;
  const { status = "not_said", answer } = reading?.understanding ?? {};
  const doubt = it.doubts.find(({ field }) => field === open);
  if (readAnswer(question, open, answer, doubt && { quote: doubt.quote, ...(doubt.field === "status" && { status: doubt.value }) })) return true;
  if (open === "complained" || open === "submitted") return SENDING.has(status);
  if (open === "cancelled") return readDoer(question).who !== null;
  if (open === "outstanding") return status === "resolved" || moneyIn(normalize(question)).length > 0;
  return open === "notice" && findNotice(question, true) !== null;
}

// null: nothing in the words says that it is this one, and it would matter. Then Haq asks.
export function evidenceFor(question: string, quotes: Quotes, reading: Reading | null, id: number, entries: Entry[]): Evidence | null {
  const ids = caseIds(entries);
  if (!ids.includes(id)) return { by: "report", quote: null };
  const cases = ids.map((one) => buildCase(entries, one));
  const it = cases.find((one) => one.id === id)!;
  const active = entries.findLast(({ record }) => record?.case)?.record?.case === id;
  if (active && answersAbout(question, reading, it)) return { by: "answer", quote: null };
  if (ids.length === 1) return isConsequential(question, quotes, reading) && pointsElsewhere(question, quotes, it) ? null : { by: "only", quote: null };
  const { airline, flightNumber } = readDetails(question);
  const place = placesIn(question).find((one) => Object.values(it.places).some((own) => !!own && placesIn(own).includes(one)));
  const route = routeIn(question, quotes);
  if (namedCase(question, cases) === id) return { by: "name", quote: within(question, airline?.quote, flightNumber?.quote, route.from, route.to, place, question.match(/\S+/gu)?.find((word) => groundIn(word))) };
  // "The railway one": the only train there is.
  const ground = isFlying(question) ? null : groundIn(question);
  if (ground && it.subject === ground && cases.filter(({ subject }) => subject === ground).length === 1) return { by: "name", quote: within(question, question.match(/\S+/gu)?.find((one) => groundIn(one))) };
  const word = ownWord(question, id, cases);
  if (word) return { by: "name", quote: within(question, word) };
  const way = (["from", "to"] as const).filter((end) => route[end] && it.places[end] && samePlace(route[end]!, it.places[end]!) === true);
  if (way.length && isKnownRoute(route)) return { by: "name", quote: within(question, route[way[0]]) };
  // "The flight": the only one there is among other things.
  const flights = cases.filter((one) => one.subject === "flight");
  const flight = question.match(/\S+/gu)?.find((one) => isFlying(one));
  if (flight && !airline && flights.length === 1 && flights[0].id === id) return { by: "name", quote: within(question, flight) };
  // Haq has just said that it needs the time for this one, and no other problem lacks it.
  const lacks = (one: Case) => (isCovered(one) || one.isUnstated) && !one.facts.notice && !one.resolved;
  if (active && lacks(it) && cases.filter(lacks).length === 1 && findNotice(question, true)?.isSure && !reading?.understanding.unsure && (reading?.understanding.status ?? "not_said") === "not_said") return { by: "answer", quote: null };
  // The same for how long the flight was.
  const lacksLength = (one: Case) => (isCovered(one) || one.isUnstated) && !one.facts.cap && !one.resolved;
  if (active && lacksLength(it) && cases.filter(lacksLength).length === 1 && findQuotes(normalize(question), quotes.durationQuote).length > 0 && !findNotice(question) && !readCause(normalize(question), quotes) && !saysMoney(question, reading) && !reading?.understanding.unsure && (reading?.understanding.status ?? "not_said") === "not_said") return { by: "answer", quote: null };
  return isConsequential(question, quotes, reading) ? null : { by: "context", quote: null };
}

// ---------- "That was the train one" ----------

const THAT = /\b(?:that|it|this|those) (?:was|is|were)\b|\b(?:that's|it's|i meant|i mean|i was talking|meant)\b|\b(?:w[oa]h?|vo|ye|yeh|us|oi|oita|ota|eta|seta|sheta|ogulo)\b|(?:^|\s)(?:वह|वो|यह|ये|उस|मेरा मतलब)(?=\s)|(?:^|\s)(?:ওই|ওটা|এটা|সেটা|ওইটা)(?=\s|$)|\b(?:sorry|wrong|galat|galti|bhul)\b|गलत|ভুল/u;
const LINKS = /[,;.।]|\s(?=(?:not|and not)\s)/u;

// The person says which problem the message before this one was about. Only when they say nothing else, and
// only for a message that Haq has put with another problem.
export function readMove(question: string, entries: Entry[]): { entry: string; from: number; to: number } | null {
  const text = normalize(question);
  if (/\?\s*$/u.test(question) || text.split(" ").length > 12 || !THAT.test(text) || CANCEL.test(text)) return null;
  const last = entries.findLast(({ record }) => record && !(record.case === null && !Object.values(record.quotes).some(Boolean)));
  const from = last?.record?.case;
  if (!last?.record || !from || last.record.also || last.record.settles || last.record.moves || entries.indexOf(last) < entries.length - 2) return null;
  const said = last.record.understanding;
  if (!isConsequential(last.question, last.record.quotes, said ? { label: "unclear", understanding: said } : null)) return null;
  // Not the message that a problem began with, or the problem would be gone.
  if (entries.find(({ record }) => record?.case === from) === last) return null;
  // "The train one, not the flight": what it was not says nothing about where it belongs.
  const pieces = text.split(LINKS).filter((one) => one.trim() && !NOT.test(one));
  const named = pieces.map((one) => (moneyIn(one).length || claimsIn(one).length ? null : namedCase(one, caseIds(entries).map((id) => buildCase(entries, id))) ?? readNamedChoice(one, entries))).filter((id) => id !== null);
  return new Set(named).size === 1 && named[0] !== from ? { entry: last.id, from, to: named[0]! } : null;
}
