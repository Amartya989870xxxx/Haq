// Reads a date the person wrote. A day is only ever as exact as their own words: "20 December" has
// no year, and "last year" is a whole range. Days are YYYY-MM-DD, in India's time.
import { normalize } from "./facts.ts";

export type Span = [from: string, to: string];
// "2026-12-20", "--12-20" when no year was given, or "2022-01-01/2022-12-31" for a range.
export type DateValue = string;

const DAY_MS = 86_400_000;
export const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
export const indiaToday = (now = Date.now()) => new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const isDay = (text: unknown): text is string => typeof text === "string" && /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)) && addDays(text, 0) === text;

const MONTHS = [
  "jan(?:uary)?|जनवरी|জানুয়ারি", "feb(?:ruary)?|फरवरी|फ़रवरी|ফেব্রুয়ারি", "mar(?:ch)?|मार्च|মার্চ", "apr(?:il)?|अप्रैल|এপ্রিল", "may|मई|মে", "june?|जून|জুন",
  "july?|जुलाई|জুলাই", "aug(?:ust)?|अगस्त|আগস্ট|অগস্ট", "sept?(?:ember)?|सितंबर|सितम्बर|সেপ্টেম্বর", "oct(?:ober)?|अक्टूबर|अक्तूबर|অক্টোবর", "nov(?:ember)?|नवंबर|नवम्बर|নভেম্বর", "dec(?:ember)?|दिसंबर|दिसम्बर|ডিসেম্বর",
].map((names) => names.normalize("NFC"));
const MONTH = MONTHS.map((names) => `(${names})`).join("|");
const END = "(?![\\p{L}\\p{M}])";
const START = "(?<![\\p{L}\\p{M}\\p{N}])";
const YEAR = "(?:,? ?((?:19|20)\\d\\d)(?!\\d))?";
// Each reads into day, month and year. Written day first, as in India.
const NAMED = new RegExp(`${START}(\\d{1,2})(?:st|nd|rd|th)?(?: of)?[ -]?(?:${MONTH})${END}[-]?${YEAR}`, "gu");
const NAMED_FIRST = new RegExp(`${START}(?:${MONTH})${END} (\\d{1,2})(?:st|nd|rd|th)?(?!\\d)${YEAR}`, "gu");
const ISO = /(?<!\d)((?:19|20)\d\d)-(\d\d)-(\d\d)(?!\d)/g;
const SLASHED = /(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d\d)(?![\d/-])/g;
const MONTH_YEAR = new RegExp(`(?<!\\d(?:st|nd|rd|th)? ?)${START}(?:${MONTH})${END},? ?((?:19|20)\\d\\d)(?!\\d)`, "gu");
const ONLY_YEAR = /(?<![\d,])(?:19|20)\d\d(?![\d,])/g;

type Found = { value: DateValue; quote: string };
const pad = (n: number) => String(n).padStart(2, "0");
const monthOf = (groups: (string | undefined)[]) => groups.findIndex(Boolean) + 1;

function dayOf(day: number, month: number, year: string | undefined): DateValue | null {
  const value = `${year ?? "2024"}-${pad(month)}-${pad(day)}`; // a leap year, so "29 February" can be a day
  if (!isDay(value)) return null;
  return year ? value : value.replace("2024", "-");
}

// Every calendar date in the text, in the order written.
function calendarDates(text: string): Found[] {
  const found: (Found & { at: number })[] = [];
  const add = (match: RegExpMatchArray, value: DateValue | null) => {
    const at = match.index!;
    if (found.some((one) => at < one.at + one.quote.length && one.at < at + match[0].length)) return;
    if (value) found.push({ value, quote: match[0].trim(), at });
  };
  for (const m of text.matchAll(ISO)) add(m, dayOf(Number(m[3]), Number(m[2]), m[1]));
  for (const m of text.matchAll(NAMED)) add(m, dayOf(Number(m[1]), monthOf(m.slice(2, 14)), m[14]));
  for (const m of text.matchAll(NAMED_FIRST)) add(m, dayOf(Number(m[13]), monthOf(m.slice(1, 13)), m[14]));
  for (const m of text.matchAll(SLASHED)) {
    const [first, second, year] = [Number(m[1]), Number(m[2]), m[3].length === 2 ? `20${m[3]}` : m[3]];
    add(m, second > 12 ? dayOf(second, first, year) : dayOf(first, second, year));
  }
  return found.sort((a, b) => a.at - b.at);
}

const AGO = /ago|before|back|पहले|पूर्व|pehle|pahle|আগে|age/u;
const COUNTS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5, ek: 1, do: 2, teen: 3, char: 4, "এক": 1, "দুই": 2, "তিন": 3, "চার": 4, "পাঁচ": 5 };
const UNIT: [RegExp, number][] = [
  [/^(days?|दिन|din|দিন)/u, 1], [/^(weeks?|हफ्त|हफ़्त|सप्ताह|hafte?|সপ্তাহ)/u, 7],
  [/^(months?|महीन|mahin|মাস|mas$)/u, 31], [/^(years?|साल|वर्ष|saal|sal$|বছর|bochor)/u, 366],
];
const LAST = /\b(last|past|previous|pichh?l[aei]|goto)\b|पिछल|(^|\s)গত/u;

// Words such as "yesterday" mean something only next to the day they were written on.
function relativeSpan(text: string, on: string): Span | null {
  if (/day before yesterday|परसों|\bparson?\b|পরশু/u.test(text)) return [addDays(on, -2), addDays(on, /day before/.test(text) ? -2 : 2)];
  if (/\byesterday\b|\blast night\b|গতকাল|\bgotokal\b/u.test(text)) return [addDays(on, -1), addDays(on, -1)];
  if (/\btomorrow\b|আগামীকাল|\bagamikal\b/u.test(text)) return [addDays(on, 1), addDays(on, 1)];
  if (/\b(today|tonight|this (morning|afternoon|evening))\b|(^|\s)आज|\baaj\b|(^|\s)আজ/u.test(text)) return [on, on];
  // "कल" is both yesterday and tomorrow.
  if (/(^|\s)कल(?![\p{L}\p{M}])|\bkal\b|(^|\s)কাল(?![\p{L}\p{M}])/u.test(text)) return [addDays(on, -1), addDays(on, 1)];
  const words = text.match(/\d+|[\p{L}\p{M}]+/gu) ?? [];
  const at = words.findIndex((word) => UNIT.some(([pattern]) => pattern.test(word)));
  if (at < 0) return null;
  const size = UNIT.find(([pattern]) => pattern.test(words[at]))![1];
  if (LAST.test(text)) return [addDays(on, -2 * size), addDays(on, size === 1 ? 0 : -1)];
  const count = Number(words[at - 1]) || COUNTS[words[at - 1]];
  if (!count || !AGO.test(text)) return null;
  const slack = size === 1 ? 1 : size; // "two years ago" may be one and a half
  return [addDays(on, -count * size - slack), addDays(on, Math.min(0, -count * size + slack))];
}

// The same words with the capitals the person used.
const asWritten = (raw: string, quote: string) => raw.normalize("NFC").match(new RegExp(quote.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"), "iu"))?.[0] ?? quote;

// `on` is the day the message was written. Without it "yesterday" stays unknown.
export function readDate(rawQuote: string, on?: string): Found | null {
  const text = normalize(rawQuote);
  const exact = calendarDates(text);
  if (exact.length) return exact.length === 1 ? { value: exact[0].value, quote: asWritten(rawQuote, exact[0].quote) } : null; // two dates: not clear which
  const month = [...text.matchAll(MONTH_YEAR)];
  if (month.length === 1) {
    const first = `${month[0][13]}-${pad(monthOf(month[0].slice(1, 13)))}-01`;
    return { value: `${first}/${addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1)}`, quote: month[0][0] };
  }
  // "2022" by itself, not next to other numbers or as part of "6E 2022".
  const isYear = text.match(/\d+/g)?.length === 1 && !/\b(ai|ix|qp|sg|ic|flight|no|number) ?-?\d/.test(text);
  const years = (isYear && text.match(ONLY_YEAR)) || [];
  if (years.length === 1) return { value: `${years[0]}-01-01/${years[0]}-12-31`, quote: rawQuote.trim() };
  const span = on && !years.length ? relativeSpan(text, on) : null;
  return span && { value: span.join("/"), quote: rawQuote.trim() };
}

// The days it may be. null when there is no year.
export function spanOf(value: DateValue): Span | null {
  if (value.startsWith("--")) return null;
  const [from, to = from] = value.split("/");
  return [from, to];
}
// A single day, so it can go in a letter in the person's own words.
export const isOneDay = (value: unknown) => typeof value === "string" && !value.includes("/");

// "20 December" and "20 December 2026" are the same day said twice. The fuller one is kept.
export function sameDate(a: DateValue, b: DateValue): DateValue | null {
  if (a === b) return a;
  const [loose, exact] = a.startsWith("--") || (a.includes("/") && !b.startsWith("--")) ? [a, b] : [b, a];
  if (loose.startsWith("--")) {
    if (isOneDay(exact)) return exact.endsWith(loose.slice(1)) ? exact : null;
    const [from, to] = spanOf(exact)!;
    const days = [from.slice(0, 4), to.slice(0, 4)].map((year) => year + loose.slice(1));
    return days.some((day) => day >= from && day <= to) ? loose : null;
  }
  const [from, to] = spanOf(loose)!;
  const [start, end] = spanOf(exact)!;
  return start <= to && end >= from ? exact : null;
}

const FILLER = /\b(it|was|is|its|it's|the|on|my|flight|date|for|of|tha|thi|hai|ko|ki|chhilo|se)\b|फ्लाइट|फ़्लाइट|तारीख|(^|\s)(थी|था|है|को|की)(?=\s|$)|ফ্লাইট|তারিখ|(^|\s)(ছিল|এর)(?=\s|$)/gu;
// "20 December", "it was on 20/12/2026": nothing else to read, so no model is needed.
export function readOnlyDate(question: string): string | null {
  const text = normalize(question);
  const found = calendarDates(text);
  if (found.length !== 1) return null;
  return text.replace(found[0].quote, " ").replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ").replace(FILLER, " ").trim() ? null : asWritten(question, found[0].quote);
}

const LONG = { en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], hi: ["जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"], bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"] };
export const longDate = (day: string, lang: keyof typeof LONG) => `${Number(day.slice(8))} ${LONG[lang][Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
