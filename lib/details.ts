// The booking details in a message: airline, flight number and PNR. Read by code, without a
// model, so the page can use it too when it chooses which old messages to keep.
import { findQuotes, normalize } from "./facts.ts";
import { AIRLINES } from "./register/contacts.ts";

export type DetailKey = "airline" | "flightNumber" | "pnr";
type Detail = { value: string; quote: string };

const NAMES: [RegExp, string][] = [
  [/air india express|एयर इंडिया एक्सप्रेस|এয়ার ইন্ডিয়া এক্সপ্রেস/u, "air-india-express"],
  [/air india|एयर इंडिया|এয়ার ইন্ডিয়া/u, "air-india"],
  [/indigo|इंडिगो|इंडीगो|ইন্ডিগো/u, "indigo"],
  [/akasa|अकासा|আকাসা/u, "akasa"],
  [/spice ?jet|स्पाइसजेट|স্পাইসজেট/u, "spicejet"],
  [/star air|स्टार एयर|স্টার এয়ার/u, "star-air"],
  [/fly ?91|फ्लाई ?91|ফ্লাই ?91/u, "fly91"],
];

// Airlines Haq has no contact for. The value says whether paragraph 3.6.1, on foreign airlines, may
// apply. "AirAsia" is in neither list, because an Indian and a foreign airline both used that name.
const OTHER_INDIAN = /\b(vistara|alliance air|go ?first|go ?air|fly ?big|jet airways|trujet|india ?one air)\b|विस्तारा|गो फर्स्ट|ভিস্তারা/u;
const FOREIGN = /\b(emirates|etihad|qatar airways|lufthansa|british airways|air france|klm|singapore airlines|scoot|thai airways|thai lion|malaysia airlines|batik air|cathay pacific|srilankan( airlines)?|saudia|flynas|flydubai|air arabia|oman air|salam ?air|gulf air|kuwait airways|jazeera airways|turkish airlines|swiss air|virgin atlantic|united airlines|american airlines|delta air ?lines|air canada|qantas|japan airlines|ana airways|korean air|vietjet|vietnam airlines|biman|us-bangla|nepal airlines|buddha air|druk ?air|bhutan airlines|ethiopian airlines|kenya airways|air mauritius|egyptair|finnair|austrian airlines|aeroflot|air astana|uzbekistan airways)\b|एमिरेट्स|एतिहाद|कतर एयरवेज|लुफ्थांसा|এমিরেটস|ইতিহাদ|কাতার এয়ারওয়েজ|বিমান বাংলাদেশ/u;
const GENERIC = /^((the|my|an?|this|that) )?(airlines?|airways|flight|company|carrier|plane)$|^(एयरलाइन|फ्लाइट|विमान|এয়ারলাইন|ফ্লাইট|বিমান)/u;

function readAirline(text: string): Detail | undefined {
  const known = NAMES.find(([pattern]) => pattern.test(text))?.[1];
  if (known) return { value: known, quote: AIRLINES.find(({ id }) => id === known)!.name };
  const indian = text.match(OTHER_INDIAN)?.[0];
  const foreign = text.match(FOREIGN)?.[0];
  const name = indian ?? foreign;
  return name ? { value: `${indian ? "indian" : "foreign"}:${name}`, quote: name.replace(/(^|\s)[a-z]/g, (letter) => letter.toUpperCase()) } : undefined;
}
// A name in no list: Haq does not know where the airline is from, so it is not taken to be Indian.
function readOther(text: string, named?: string | null): Detail | undefined {
  const [found] = findQuotes(text, named);
  if (!found || GENERIC.test(found.quote) || /\d/.test(found.quote)) return undefined;
  return { value: `foreign:${found.quote}`, quote: named!.trim() };
}
export const isForeign = (airline: unknown) => typeof airline === "string" && airline.startsWith("foreign:");

// Helps the model and letters. The only thing it decides is that a foreign airline gets no amount.
// `named` is the airline's name as the model pointed at it, for one that is in none of the lists.
export function readDetails(question: string, named?: string | null): Partial<Record<DetailKey, Detail>> {
  const text = normalize(question);
  const airline = readAirline(text) ?? readOther(text, named);
  const flight = text.match(/\b(6e|ai|ix|qp|sg|s5|ic) ?-?(\d{2,4})\b/);
  const pnr = text.match(/\bpnr\b[^a-z0-9]{0,3}(?:(?:is|no|number)\b[^a-z0-9]{0,3})*((?=[a-z]*\d|[a-z]{6}\b)[a-z0-9]{6})\b/);
  return {
    ...(airline && { airline }),
    ...(flight && { flightNumber: { value: (flight[1] + flight[2]).toUpperCase(), quote: flight[0].toUpperCase() } }),
    ...(pnr && { pnr: { value: pnr[1].toUpperCase(), quote: pnr[1].toUpperCase() } }),
  };
}

// "IndiGo", "it was Air India" or "इंडिगो थी": nothing else to read, so no model is needed.
const FILLER = /\b(it'?s|it|was|is|the|with|by|airlines?|flight|thi|tha|hai|se|chhilo)\b|एयरलाइन|फ्लाइट|(^|\s)(थी|था|है|से)(?=\s|$)|এয়ারলাইন|ফ্লাইট|(^|\s)(ছিল|এর)(?=\s|$)/gu;
export function isOnlyAirline(question: string) {
  const text = normalize(question).replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ");
  const name = [...NAMES.map(([pattern]) => pattern), OTHER_INDIAN, FOREIGN].find((pattern) => pattern.test(text));
  return !!name && !text.replace(name, " ").replace(FILLER, " ").trim();
}
