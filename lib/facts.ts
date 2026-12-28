// Reads facts from the passenger's own words. The model only points at quotes; this code checks
// that the passenger really said them, and decides what they mean.
import { FLIGHT_CANCELLATION as RULE } from "./register/rules.ts";

type Range = [min: number, max: number]; // minutes
export type Notice = "twoWeeks" | "oneDay" | "late" | null;
export type Facts = {
  notice: Notice;
  cap: Cap | null;
  missedConnection: boolean;
  sameTicket: boolean | null;
  contactMissing: boolean;
  extraordinary: boolean;
  airline?: "foreign" | "unknown" | "unnamed"; // not established to be Indian, so no amount: paragraph 3.6.1 does or may apply
};
export type Cap = (typeof RULE.compensation)[number]["rupees"];

const HOUR = 60;
const DAY = 24 * HOUR;
const TWO_WEEKS = 14 * DAY;

export function normalize(text: string) {
  return text
    .normalize("NFC")
    .replace(/\p{Nd}/gu, (d) => {
      const digit = (d.codePointAt(0)! - 0x966) % 0x80; // Indian-script digits
      return digit >= 0 && digit <= 9 ? String(digit) : d;
    })
    .replace(/[‘’]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const NUMBER_WORDS = new Map<string, number>(
  Object.entries({
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, "छह": 6, "छः": 6, "छे": 6, "सात": 7,
    "आठ": 8, "नौ": 9, "दस": 10, "बारह": 12, "चौदह": 14, "पंद्रह": 15, "पन्द्रह": 15, "बीस": 20,
    "तीस": 30, "चालीस": 40, "पैंतालीस": 45, "पचास": 50, "नब्बे": 90, "डेढ़": 1.5, "ढाई": 2.5, "आधा": 0.5, "आधे": 0.5,
    "এক": 1, "দুই": 2, "দু": 2, "তিন": 3, "চার": 4, "পাঁচ": 5, "ছয়": 6, "সাত": 7, "আট": 8, "নয়": 9,
    "দশ": 10, "বারো": 12, "চোদ্দ": 14, "চৌদ্দ": 14, "পনেরো": 15, "কুড়ি": 20, "বিশ": 20, "তিরিশ": 30,
    "ত্রিশ": 30, "চল্লিশ": 40, "পঁয়তাল্লিশ": 45, "পঞ্চাশ": 50, "নব্বই": 90, "দেড়": 1.5, "আড়াই": 2.5, "আধ": 0.5, "আধা": 0.5,
  }).map(([word, n]) => [word.normalize("NFC"), n]),
);
const FRACTIONS = new Map<string, number>(
  Object.entries({ "साढ़े": 0.5, "सवा": 0.25, "पौने": -0.25, "সাড়ে": 0.5, "সওয়া": 0.25, "পৌনে": -0.25 }).map(
    ([word, n]) => [word.normalize("NFC"), n],
  ),
);
const UNITS: [RegExp, number][] = [
  [/^(m|mins?|minutes?|मिनट.*|মিনিট.*)$/u, 1],
  [/^(h|hrs?|hours?|घंट.*|घण्ट.*|घन्ट.*|ঘণ্ট.*|ঘন্ট.*|ঘণ্টা.*)$/u, HOUR],
  [/^(days?|दिन.*|দিন.*)$/u, DAY],
  [/^(weeks?|हफ्त.*|हफ़्त.*|सप्ताह.*|সপ্তাহ.*)$/u, 7 * DAY],
];
export const TIME_WORD = /hour|hr|minute|day|week|घंट|घण्ट|मिनट|दिन|हफ|सप्ताह|ঘণ্ট|ঘন্ট|মিনিট|দিন|সপ্তাহ/u;
const CONNECTORS = /^(to|or|से|या|থেকে|বা)$/u;

// "2 hours 30 minutes" -> [150, 150]. Anything unclear -> null, so the fact stays unknown.
function readTime(quote: string, context: string): Range | null {
  const words =
    quote
      .replace(/(\d{1,2}):(\d{2})\s*(?:hours?|hrs?|h)\b/g, "$1 hours $2 minutes")
      .replace(/\d+:\d+/g, " clock ")
      .replace(/(\d)(?=\p{L})/gu, "$1 ")
      .replace(/ and (?:a )?half\b/g, " plushalf")
      .replace(/\bhalf (?:an? )?hour/g, "0.5 hour")
      .match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? [];

  const times: { range: Range; unit: number }[] = [];
  let numbers: number[] = [];
  let fraction = 0;
  words.forEach((word, i) => {
    const unit = UNITS.find(([pattern]) => pattern.test(word))?.[1];
    const number = /^\d/.test(word) ? Number(word) : NUMBER_WORDS.get(word);
    if (unit) {
      if (!numbers.length && /^(an?)$/.test(words[i - 1] ?? "")) numbers = [1];
      if (numbers.length === 1 || numbers.length === 2) {
        times.push({ range: [Math.min(...numbers) * unit, Math.max(...numbers) * unit], unit });
      }
      numbers = [];
    } else if (word === "plushalf") {
      if (numbers.length) numbers[numbers.length - 1] += 0.5;
      else if (times.length) {
        const last = times[times.length - 1];
        last.range = [last.range[0] + last.unit / 2, last.range[1] + last.unit / 2];
      }
    } else if (number !== undefined) {
      const previous = numbers[numbers.length - 1];
      const isWordPair = !/^\d/.test(word) && !/^\d/.test(words[i - 1] ?? "") && previous >= 20 && number < 10;
      if (isWordPair && /^[a-z]+$/.test(word)) numbers[numbers.length - 1] += number; // "forty five"
      else numbers.push(number + fraction);
      fraction = 0;
    } else if (FRACTIONS.has(word)) {
      fraction = FRACTIONS.get(word)!;
    } else if (!CONNECTORS.test(word)) {
      numbers = [];
      fraction = 0;
    }
  });

  if (times.length === 2 && times[0].unit === HOUR && times[1].unit === 1) {
    const [h, m] = times;
    times.splice(0, 2, { range: [h.range[0] + m.range[0], h.range[1] + m.range[1]], unit: 1 });
  }
  if (times.length !== 1 || numbers.length) return null; // "1 hour 20" is unclear
  const { range: [min, max], unit } = times[0];

  if (/at least|minimum|कम से कम|কমপক্ষে|অন্তত/u.test(context)) return [min, Infinity];
  if (/\b(less than|under|within|below)\b|से कम|के अंदर|के भीतर|কম|মধ্যে/u.test(context)) return [0, max - 1];
  if (/\b(more than|over|above)\b|ज्यादा|ज़्यादा|अधिक|বেশি/u.test(context)) return [min + 1, Infinity];
  if (/\b(up to|at most|maximum)\b/u.test(context)) return [0, max];
  if (/\b(about|around|approx\w*|almost|nearly|roughly)\b|लगभग|करीब|क़रीब|तकरीबन|প্রায়|মোটামুটি/u.test(context)) {
    const slack = Math.max(15, max * 0.1);
    return [min - slack, max + slack];
  }
  // "One day before" can be the evening before a morning flight, so it may be under 24 hours.
  if (unit === DAY && min === DAY && max === DAY) return [1, 2 * DAY - 1];
  return [min, max];
}

// True when the quote is only part of a longer time, such as "1 hour" from "1 hour 30 minutes".
function isClipped(before: string, after: string) {
  const next = after.trim().replace(/^(and|और|আর|ও) /u, "").replace(/^a half/, "half").split(/[\s-]/)[0];
  return (
    /(-|–|\b(to|or|and a|hours?|hrs?|hours? and)|\s(या|বা|साढ़े|सवा|पौने|সাড়ে|সওয়া|পৌনে|घंटे|घंटा|ঘণ্টা|ঘন্টা))\s*$/u.test(before) ||
    /^(\d|half)/.test(next) || NUMBER_WORDS.has(next)
  );
}

const BEFORE = /\b(before|prior|advance|notice|earlier)\b|पहले|আগে/u;
const NOT_DURATION = /\b(late|delay\w*|wait\w*|layover|stuck|ago)\b|देर|इंतज|দেরি|অপেক্ষা/u;
const NOT_TOLD =
  /\b(without|no)( any)?( prior| advance)? (notice|information|informing|telling|warning)\b|\b(not|never|didn't|wasn't|weren't)( \w+)? (inform|informed|tell|told|notify|notified)\b|बिना (बताए|बताये|सूचना)|(बताया|सूचना|जानकारी) (ही )?(नहीं|नही)|(नहीं|नही) बताया|না জানিয়ে|জানায়নি|জানায় নি|জানানো হয়নি|জানানো হয় নি|বলেনি/u;
const ABOUT_REASON = /\b(why|reason)\b|क्यों|कारण|वजह|কেন|কারণ/u;
const FEW_HOURS = /\bfew (hours|minutes)\b|कुछ (घंट|घण्ट|घन्ट|मिनट)|কয়েক (ঘণ্ট|ঘন্ট|মিনিট)/u;
export const NEGATION = /\b(not|no|never|without|wrong|incorrect)\b|n't\b|नहीं|नही|बिना|गलत|ग़लत|(^|\s)না(\s|$)|নি(\s|$)|ভুল|ছাড়া/u;
export const MISSED = /\bmiss(ed)?\b|मिस|छूट|মিস|ছুটে/u;
const TICKET = /ticket|टिकट|টিকিট|টিকেট/u;
const SAME = /\b(same|single|one)\b|एक ही|একই/u;
const DIFFERENT = /\b(different|separate\w*|another|two)\b|अलग|আলাদা/u;
const CONTACT = /phone|mobile|number|e-?mail|contact|फोन|फ़ोन|मोबाइल|नंबर|ईमेल|संपर्क|ফোন|মোবাইল|নম্বর|নাম্বার|ইমেল|ইমেইল|যোগাযোগ/u;
// Causes named in paragraphs 1.4 and 1.5. Other causes, such as a technical fault, stay unknown.
const EXTRAORDINARY =
  /\b(fog|foggy|weather|storm\w*|thunderstorm|cyclone|heavy rain\w*|rain|flood\w*|earthquake|snow\w*|volcan\w*|natural disaster|riot\w*|war|strike|insurrection|political instability|explosion|security (risk|threat|reason)\w*|bomb threat|air traffic|atc|government order|airspace)\b|मौसम|कोहर|तूफान|तूफ़ान|बारिश|बाढ़|भूकंप|हड़ताल|दंग|युद्ध|কুয়াশ|আবহাওয়া|ঝড়|বৃষ্টি|বন্যা|ভূমিকম্প|ধর্মঘট|দাঙ্গা|যুদ্ধ/u;

export const FLIGHT = /flight|plane|airline|indigo|फ्लाइट|फ़्लाइट|उड़ान|विमान|एयरलाइन|ফ্লাইট|বিমান|এয়ারলাইন/u;
export const TRAIN = /\b(train|railway|bus)\b|ट्रेन|रेल|ট্রেন|রেল/u;
export const CANCEL = /cancel|cancil|\bcansel|\bradd?\b|\bbatil|कैंसिल|कैंसल|कैन्सिल|रद्द|ক্যানসেল|ক্যান্সেল|ক্যানসিল|বাতিল/u;
export const NOT_CANCELLED = /\b(not|n't)( been| yet| actually)? cancel|(कैंसिल|कैंसल|रद्द) (नहीं|नही)|cancel (nahi|nahin)|বাতিল (হয়নি|হয় নি)/u;

// Finds a model quote in the question. Returns null when the passenger never said it.
export function findQuotes(question: string, value: unknown) {
  if (typeof value !== "string") return [];
  const quote = normalize(value).replace(/^["'“”.,\s]+|["'“”.,।?!\s]+$/gu, "");
  if (quote.length < 2) return [];
  const found: { quote: string; before: string; after: string }[] = [];
  for (let at = question.indexOf(quote); at !== -1; at = question.indexOf(quote, at + 1)) {
    const end = at + quote.length;
    // Not a match inside a longer word or number: "2 hours" in "12 hours", "5 hours" in "1.5 hours".
    if (/[\p{L}\p{M}\p{N}]$|\d[.,:]$/u.test(question.slice(0, at)) || /\d$/.test(quote) && /^[.,:]?\d/.test(question.slice(end))) continue;
    found.push({
      quote,
      before: question.slice(Math.max(0, at - 18), at).split(/[.,;।?!]/u).pop()!,
      after: question.slice(end, end + 30).split(/[.,;।?!]/u)[0],
    });
  }
  return found;
}

function readNotice(question: string, value: unknown): Notice {
  for (const { quote, before, after } of findQuotes(question, value)) {
    const near = quote + after;
    if (NOT_TOLD.test(quote) && !ABOUT_REASON.test(near)) return "late";
    if (!BEFORE.test(near) || /\bago\b/.test(near)) continue;
    if (FEW_HOURS.test(quote)) return "late";
    if (isClipped(before, after)) continue;
    const range = readTime(quote, before + quote + after.slice(0, 14));
    if (!range) continue;
    if (range[1] < DAY) return "late";
    if (range[0] >= TWO_WEEKS) return "twoWeeks";
    if (range[0] >= DAY) return "oneDay";
  }
  return null;
}

function readCap(question: string, value: unknown): Cap | null {
  for (const { quote, before, after } of findQuotes(question, value)) {
    const near = quote + after.slice(0, 10);
    if (BEFORE.test(near) || NOT_DURATION.test(near) || /day|week|दिन|हफ|দিন|সপ্তাহ/u.test(quote)) continue;
    if (isClipped(before, after)) continue;
    const range = readTime(quote, before + quote + after.slice(0, 14));
    if (!range) continue;
    // Only when the whole range is inside one band. "About 2 hours" could be either side of it.
    const band = RULE.compensation.find((_, i) => range[0] > (RULE.compensation[i - 1]?.upToMinutes ?? -Infinity) && range[1] <= RULE.compensation[i].upToMinutes);
    if (band) return band.rupees;
  }
  return null;
}

export function readFacts(rawQuestion: string, raw: Record<string, unknown>): Facts {
  const question = normalize(rawQuestion);
  const quoteOf = (key: string) => findQuotes(question, raw[key])[0];
  const missed = quoteOf("missedConnectionQuote")?.quote ?? "";
  const ticket = quoteOf("sameTicketQuote")?.quote ?? "";
  const contact = quoteOf("contactQuote")?.quote ?? "";
  const cause = quoteOf("causeQuote");

  let sameTicket: boolean | null = null;
  if (TICKET.test(ticket)) {
    if (DIFFERENT.test(ticket) || NEGATION.test(ticket)) sameTicket = false;
    else if (SAME.test(ticket)) sameTicket = true;
  }
  return {
    notice: readNotice(question, raw.noticeQuote),
    cap: readCap(question, raw.durationQuote),
    missedConnection: MISSED.test(missed) && !NEGATION.test(missed),
    sameTicket,
    contactMissing: CONTACT.test(contact) && NEGATION.test(contact),
    extraordinary: !!cause && EXTRAORDINARY.test(cause.quote) && !NEGATION.test(cause.before + cause.quote),
  };
}

// ---------- What happened ----------

// "maybe" is a cancellation that may still come. "other" is something else that was cancelled, such
// as a meal. "unrelated" is not about a flight. "unclear" means the model's label and the person's
// words do not agree, so Haq asks. null: this message does not say.
export type Event = "cancelled" | "maybe" | "delay" | "denied" | "passenger" | "not" | "other" | "unrelated" | "unclear" | null;

const words = (pattern: RegExp) => pattern.source;
const FLIGHT_NOUN = /flights?|plane|फ्लाइट|फ़्लाइट|उड़ान|विमान|ফ্লাইট|বিমান/u;
// "will be cancelled", "may cancel", "कैंसिल हो सकती है", "cancel ho jayegi", "বাতিল হতে পারে".
const POSSIBLE = new RegExp(
  `\\b(?:will|might|may|could|can|would|going to|likely to|about to)\\b(?: [^\\s.,;?!]+){0,4}? (?:(?:be|get|been) cancel|cancel\\b)` +
  `|\\bif\\b(?: [^\\s.,;?!]+){1,5} cancel` +
  `|(?:${words(CANCEL)})[^\\s.,;।?!]*(?: हो| कर| ho| kar)? ?(?:सक|जाए|जाय|होग|होने वाल|करेंग|करेग|sak|jaa?ye?g|hog[ia]|hone wal|kareng)` +
  `|(?:${words(CANCEL)}) ?(?:হতে পার|হবে|হয়ে যাবে|করতে পার|করবে)`, "u");
// A flight named as the thing that was cancelled, a few words apart at most.
const FLIGHT_THEN_CANCEL = new RegExp(`(?:${words(FLIGHT_NOUN)})(?: [^\\s.,;।?!]+){0,4}? (?:${words(CANCEL)})|cancel\\w* (?:\\S+ ){0,3}?flight\\b`, "u");
const LISTED_SCRIPT = /[a-z\u0900-\u09ff]/u; // scripts the word lists cover

// Whether the thing that was cancelled is a flight, and not something belonging to one: "my flight",
// "the 7 pm IndiGo flight to Goa", but not "flight meal" or "फ्लाइट का खाना".
function isFlightItself(quote: string) {
  if (!LISTED_SCRIPT.test(quote)) return true;
  if (/^(?:it|this|that|इसे|उसे|यह|वह|এটি|সেটি)$/u.test(quote)) return false;
  const thing = quote.replace(new RegExp(`(?:${words(CANCEL)}).*$`, "u"), "").trim() || quote;
  if (/^(6e|ai|ix|qp|sg|s5|ic|[a-z]{2}) ?-?\d{2,4}$/.test(thing)) return true;
  const at = [...thing.matchAll(new RegExp(words(FLIGHT), "gu"))].at(-1);
  if (!at) return false;
  const after = thing.slice(at.index + at[0].length).replace(/^[\p{L}\p{M}]*/u, "").replace(/^(?: (?:का|की|के|ka|ki|ke|র|এর))/u, " of").trim();
  if (after.startsWith("of ")) return false;
  return !after || /^(?:to|from|on|at|no|number|for|by|was|is|has|got|which|today|yesterday|tomorrow|this|scheduled|से|को|थी|है|se|ko|thi|hai|থেকে|টি|টা|[a-z0-9]{0,2}\d)/u.test(after);
}

// Code and model have to agree before anything counts as a cancelled flight.
export function readEvent(rawQuestion: string, raw: Record<string, unknown>): Event {
  const question = normalize(rawQuestion);
  const { event } = raw;
  if (raw.cancelledBy === "passenger" || event === "passenger_cancelled") return "passenger";
  const isLate = event === "flight_delayed" ? "delay" : event === "boarding_denied" ? "denied" : null;
  if (NOT_CANCELLED.test(question)) return isLate ?? "not";

  const possible = POSSIBLE.test(question);
  const said = saysCancelled(question, raw);
  const thing = findQuotes(question, raw.cancelledThing)[0]?.quote;
  const isFlight = !thing || isFlightItself(thing);
  if (event === undefined) return !said ? null : possible ? "maybe" : isFlight ? "cancelled" : "other"; // an old record
  if (event === "flight_cancelled") return said && isFlight && !possible ? "cancelled" : "unclear";
  if (event === "flight_may_be_cancelled") return "maybe";
  if (event === "something_else_cancelled") return "other";
  if (said && !possible && isFlight && FLIGHT_THEN_CANCEL.test(question)) return "unclear";
  return isLate ?? (event === "other_problem" ? "unrelated" : null);
}

// The model's quote is only needed for languages the word lists do not cover.
function saysCancelled(question: string, raw: Record<string, unknown>) {
  if (CANCEL.test(question)) return FLIGHT.test(question) || !TRAIN.test(question) && findQuotes(question, raw.cancelQuote).length > 0;
  const quote = findQuotes(question, raw.cancelQuote)[0]?.quote;
  return !!quote && !LISTED_SCRIPT.test(quote);
}

const OWN = /\b(own|myself|bought|new ticket)\b|खुद|ख़ुद|अपने पैसे|\bkhud\b|নিজে/u;
// true only when they say they took the flight the airline gave. An offer is not that.
export function readAccepted(rawQuestion: string, raw: Record<string, unknown>): boolean | null {
  const quote = findQuotes(normalize(rawQuestion), raw.acceptedQuote)[0]?.quote;
  if (!quote || OWN.test(quote)) return null;
  return !NEGATION.test(quote);
}
