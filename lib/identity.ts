// What a problem is about, and whether a message can belong to it. Decided by code from the
// person's own words: flights, trains and buses are never one problem, whatever the model says.
import { readDetails } from "./details.ts";
import { sameDate, readDate } from "./dates.ts";
import type { CaseRecord, Quotes } from "./case-record.ts";
import type { Case } from "./case.ts";
import { OTHER_PARTY } from "./complaint.ts";
import { findQuotes, groundIn, isFlying, normalize, readEvent, readGround } from "./facts.ts";
import { isAbroad, isInIndia, placesIn, samePlace } from "./places.ts";

export type Subject = "flight" | "train" | "bus" | "other";
// Belongs to a flight although it is not the flight: a cancelled meal or seat.
export const ON_BOARD = /\b(?:meal|food|seat|wheelchair|lounge|baggage|luggage|khana|khabar)\b|खाना|भोजन|सीट|सामान|খাবার|সিট/u;

// null: the message does not say.
export function subjectOf(question: string, quotes: Quotes): Subject | null {
  const text = normalize(question);
  const ground = readGround(question, quotes);
  if (ground) return ground;
  const event = readEvent(question, quotes);
  if (isFlying(question) || readDetails(question).airline) return "flight";
  if (event === "unrelated" || OTHER_PARTY.test(text)) return "other";
  if (event === "other") return groundIn(question) ?? (ON_BOARD.test(text) ? "flight" : "other");
  if (event === "cancelled" || event === "maybe" || event === "delay" || event === "denied") return "flight";
  return groundIn(question);
}

// A message about one kind of thing never adds a fact to a problem about another.
export const isForeign = (subject: Subject | null, question: string, record: CaseRecord | null) => {
  if (!subject || !record || record.settles) return false;
  const ground = readGround(question, record.quotes);
  if (subject === "flight") return ground !== null;
  return readEvent(question, record.quotes) === "cancelled" && ground === null && subjectOf(question, record.quotes) === "flight";
};

// ---------- One flight or two ----------

export type Route = { from: string | null; to: string | null };
// Only words that can be a place. "उनके" is not one, although the model has pointed at it.
const NOT_A_PLACE = /^(?:the|a|my|our|your|their|his|her|it|them|they|there|here|home|airline|airport|company|un|unke|unko|inke|inko|oder|ora|उनके|उनको|उन्हें|उनकी|इनके|इसके|उसके|वहाँ|वहां|यहाँ|एयरलाइन|ওদের|তাদের|ওরা|ওখানে|এখানে|এয়ারলাইন)$/u;
export function routeIn(question: string, quotes: Quotes): Route {
  const text = normalize(question);
  const said = (key: string) => {
    const quote = findQuotes(text, quotes[key]).length ? quotes[key]! : null;
    return quote && !NOT_A_PLACE.test(normalize(quote).trim()) ? quote : null;
  };
  return { from: said("fromQuote"), to: said("toQuote") };
}
// "To Rewari", "Rewari se", "রেওয়াড়ি থেকে". The model has pointed at "after this" as a destination,
// so a word in no list has to stand where a place stands. Both ends together are enough.
const TO_PLACE = /\b(?:to|from|for|towards|via|at|near|reach|leaving|between|and) $/u;
const PLACE_THEN = /^\S{0,4}? ?(?:se|to|theke|tak|jana|jane|ja|wali|wala|jabar|jawar|porjonto|er flight|flight|airport|sector|से|तक|जाना|जाने|जा|की|वाली|वाला|থেকে|পর্যন্ত|যাওয়ার|যাবার|যাচ্ছ|ফ্লাইট|বিমানবন্দর)(?![\p{L}\p{M}])|^(?:ের|র)? ফ্লাইট|^\s*(?:-|–|→)/u;
export function isPlaceIn(question: string, place: string, hasOther: boolean) {
  if (hasOther || isKnownRoute({ from: place, to: null })) return true;
  const text = normalize(question);
  const at = text.indexOf(normalize(place).replace(/…$/u, ""));
  return at >= 0 && (TO_PLACE.test(text.slice(0, at)) || PLACE_THEN.test(text.slice(at + normalize(place).length)) || /(?:से|থেকে|theke|\bse|-|–|→) $/u.test(text.slice(0, at)) || text === normalize(place));
}
export const isKnownRoute = ({ from, to }: Route) => [from, to].every((place) => !place || isInIndia(place) || isAbroad(place) || placesIn(place).length > 0);

// "same", "different", or null when too little is known. The way back is a different flight.
export function compareRoutes(one: Route, other: Route): "same" | "different" | null {
  const ends = [one.from && other.from ? samePlace(one.from, other.from) : null, one.to && other.to ? samePlace(one.to, other.to) : null];
  if (ends.includes(false)) return "different";
  return ends.every((end) => end === true) ? "same" : null;
}

// Whether a reported cancellation names another airline, flight number or day than the problem has.
export function differsFrom(it: Case, question: string, quotes: Quotes, on?: string) {
  const said = readDetails(question, quotes.airlineQuote);
  const has = (key: "airline" | "flightNumber") => !!said[key] && !!it.details[key] && said[key]!.value !== it.details[key]!.value;
  const known = it.facts.flightDate?.value as string | undefined;
  const day = findQuotes(normalize(question), quotes.flightDateQuote).length && quotes.flightDateQuote !== quotes.noticeQuote ? readDate(quotes.flightDateQuote!, on)?.value : undefined;
  return { airline: has("airline"), number: has("flightNumber"), day: !!known && !!day && sameDate(known, day) === null };
}
