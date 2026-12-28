// The booking details in a message: airline, flight number, PNR and date. Read by code, without a
// model, so the page can use it too when it chooses which old messages to keep.
import { normalize } from "./facts.ts";
import { AIRLINES } from "./register/contacts.ts";

export type DetailKey = "airline" | "flightNumber" | "pnr" | "date";
type Detail = { value: string; quote: string };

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
export function readDetails(question: string): Partial<Record<DetailKey, Detail>> {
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

// "IndiGo", "it was Air India" or "इंडिगो थी": nothing else to read, so no model is needed.
const FILLER = /\b(it'?s|it|was|is|the|with|by|airlines?|flight|thi|tha|hai|se|chhilo)\b|एयरलाइन|फ्लाइट|(^|\s)(थी|था|है|से)(?=\s|$)|এয়ারলাইন|ফ্লাইট|(^|\s)(ছিল|এর)(?=\s|$)/gu;
export function isOnlyAirline(question: string) {
  const text = normalize(question).replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ");
  const name = NAMES.find(([pattern]) => pattern.test(text))?.[0];
  return !!name && !text.replace(name, " ").replace(FILLER, " ").trim();
}
