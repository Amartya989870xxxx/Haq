// The booking details in a message: airline, flight number and PNR. Read by code, without a
// model, so the page can use it too when it chooses which old messages to keep.
import { findQuotes, normalize } from "./facts.ts";
import { AIRLINES } from "./register/contacts.ts";

export type DetailKey = "airline" | "flightNumber" | "pnr" | "ticketCost";
type Detail = { value: string; quote: string };

const NAMES: [RegExp, string][] = [
  [/air india express|एयर इंडिया एक्सप्रेस|এয়ার ইন্ডিয়া এক্সপ্রেস/u, "air-india-express"],
  [/air india|एयर इंडिया|এয়ার ইন্ডিয়া/u, "air-india"],
  [/indigo|इंडिगो|इंडीगो|ইন্ডিগো/u, "indigo"],
  [/akasa|[अआ]कासा|আকাসা/u, "akasa"],
  [/spice ?jet|स्पाइसजेट|স্পাইসজেট/u, "spicejet"],
  [/star air|स्टार एयर|স্টার এয়ার/u, "star-air"],
  [/fly ?91|फ्लाई ?91|ফ্লাই ?91/u, "fly91"],
];

// Airlines Haq has no contact for. Being in a list is the only thing that makes one Indian or foreign
// here, which decides whether paragraph 3.6.1 applies. A name in neither list is unknown, never foreign.
const OTHER_INDIAN = /\b(vistara|alliance air|go ?first|go ?air|fly ?big|jet airways|trujet|india ?one air)\b|विस्तारा|गो फर्स्ट|ভিস্তারা/u;
const FOREIGN = /\b(emirates|etihad|qatar airways|lufthansa|british airways|air france|klm|singapore airlines|scoot|thai airways|thai lion|malaysia airlines|batik air|cathay pacific|srilankan( airlines)?|saudia|flynas|flydubai|air arabia|oman air|salam ?air|gulf air|kuwait airways|jazeera airways|turkish airlines|swiss air|virgin atlantic|united airlines|american airlines|delta air ?lines|air canada|qantas|japan airlines|ana airways|korean air|vietjet|vietnam airlines|biman|us-bangla|nepal airlines|buddha air|druk ?air|bhutan airlines|ethiopian airlines|kenya airways|air mauritius|egyptair|finnair|austrian airlines|aeroflot|air astana|uzbekistan airways)\b|एमिरेट्स|एतिहाद|कतर एयरवेज|लुफ्थांसा|এমিরেটস|ইতিহাদ|কাতার এয়ারওয়েজ|বিমান বাংলাদেশ/u;
// An Indian and a foreign airline both used this name.
const EITHER = /\bair ?asia\b|एयर ?एशिया|এয়ার ?এশিয়া/u;
// Not a name: "the airline", "my flight", "an Indian airline", "विदेशी एयरलाइन".
const GENERIC = /^((the|my|an?|this|that|some|one|ek|koi) )*((indian|foreign|desi|videshi|bideshi|domestic|international|private|local|low ?cost|budget) ?)*(airlines?|airways|flight|company|carrier|plane)?$|^((कोई|एक|किसी|भारतीय|विदेशी|इंडियन|देसी) ?)*(एयरलाइन|फ्लाइट|विमान|कंपनी|$)|^((কোনো|একটি|একটা|ভারতীয়|বিদেশি|বিদেশী|দেশি) ?)*(এয়ারলাইন|ফ্লাইট|বিমান|$)/u;
const SAME_NAME = / (airlines?|airways|एयरलाइंस|एयरलाइन्स|एयरलाइन|এয়ারলাইন্স|এয়ারলাইনস|এয়ারলাইন)$/u;

// Every airline in Haq's list that a text names.
export const airlinesIn = (question: string) => [...new Set(NAMES.filter(([pattern]) => pattern.test(normalize(question))).map(([, id]) => id))].filter((id, _i, all) => !(id === "air-india" && all.includes("air-india-express")));

function readAirline(text: string): Detail | undefined {
  const known = NAMES.find(([pattern]) => pattern.test(text))?.[1];
  if (known) return { value: known, quote: AIRLINES.find(({ id }) => id === known)!.name };
  const indian = text.match(OTHER_INDIAN)?.[0];
  const foreign = text.match(FOREIGN)?.[0];
  const name = indian ?? foreign ?? text.match(EITHER)?.[0];
  return name ? { value: `${indian ? "indian" : foreign ? "foreign" : "unknown"}:${name}`, quote: /^air ?asia$/.test(name) ? "AirAsia" : name.replace(/(^|\s)[a-z]/g, (letter) => letter.toUpperCase()) } : undefined;
}
// The airline's name as it stands in the message, Indian or foreign.
export const nameIn = (text: string): string | undefined => [...NAMES.map(([pattern]) => pattern), OTHER_INDIAN, FOREIGN].map((pattern) => text.match(pattern)?.[0]).find(Boolean);
// A name in no list: Haq does not know where the airline is from, and does not guess.
function readOther(text: string, named?: string | null): Detail | undefined {
  const [found] = findQuotes(text, named);
  if (!found || GENERIC.test(found.quote) || /\d/.test(found.quote)) return undefined;
  return { value: `unknown:${found.quote.replace(SAME_NAME, "")}`, quote: named!.trim() };
}

export type Origin = "indian" | "foreign" | "unknown";
// Every airline in the contact register is Indian.
export function originOf(airline: string): Origin {
  if (AIRLINES.some(({ id }) => id === airline)) return "indian";
  return airline.startsWith("indian:") ? "indian" : airline.startsWith("foreign:") ? "foreign" : "unknown";
}

const INDIAN_WORD = "indian?|bharatiya|bhartiya|desi|भारतीय|भारत|इंडियन|ভারতীয়|ভারতের";
const FOREIGN_WORD = "foreign|videshi|bideshi|विदेशी|বিদেশি|বিদেশী";
const ORIGIN_FILLER = /\b(it'?s|it|is|this|that|was|an?|the|from|airlines?|carrier|company|hai|ek|yeh|ye|ji|to)\b|एयरलाइन|कंपनी|(^|\s)(है|यह|ये|एक|की|जी|तो)(?=\s|$)|এয়ারলাইন|(^|\s)(এটা|এটি|একটি|একটা)(?=\s|$)/gu;
const NOT_KNOWN = /\b(i )?(really )?(don't|dont|do not) know\b|\b(i'm |im |i am )?not sure\b|\bno idea\b|\b(i )?(don't|dont|do not|can't|cannot) remember\b|याद नहीं|\byaad nahin?\b|মনে নেই|\bmone nei\b|\bcan't say\b|(मुझे )?(पता नहीं|नहीं पता|मालूम नहीं|नहीं मालूम)|\b(mujhe )?(pata nahin?|nahin? pata|maloom nahin?)\b|(আমি )?(জানি না|জানিনা)|\b(ami )?jani na\b/u;
const YES_WORD = /^(yes|yeah|yep|haan|haa|ha|hyan|हाँ|हां|जी|হ্যাঁ|হ্যা)(?![\p{L}\p{M}])/u;
const NO_WORD = /^(no|nope|nahin?|na|नहीं|नही|না)(?![\p{L}\p{M}])/u;

// "I don't know", "मुझे पता नहीं": nothing else in the message.
export function isNotKnown(question: string) {
  const text = normalize(question).replace(/’/g, "'").replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ").replace(/\s+/g, " ").trim();
  return NOT_KNOWN.test(text) && !text.replace(NOT_KNOWN, " ").replace(ORIGIN_FILLER, " ").replace(ORIGIN_FILLER, " ").trim();
}

// What a message that says nothing else claims about where the airline is from: "it's an Indian
// airline" at any time, "I don't know" after a question about the airline, or "yes" where a saved
// conversation asked whether it is Indian. It is only their word, so it never decides the origin.
// Two claims that do not fit together ("yes, foreign") give null.
export function readOrigin(question: string, name: string, open: string | null | undefined): Origin | null {
  const asked = open === "origin";
  if ((asked || open === "operator") && isNotKnown(question)) return "unknown";
  let text = normalize(question).replace(/’/g, "'").replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ").replace(normalize(name), " ").replace(/\s+/g, " ").trim();
  const rest = () => text.replace(ORIGIN_FILLER, " ").replace(ORIGIN_FILLER, " ").trim();
  const said = new Set<Origin>();
  const take = (pattern: RegExp, means: Origin) => {
    if (!pattern.test(text)) return;
    said.add(means);
    text = text.replace(pattern, " ").trim();
  };
  if (asked) {
    take(YES_WORD, "indian");
    take(NO_WORD, "foreign");
  }
  for (const [word, means, opposite] of [[INDIAN_WORD, "indian", "foreign"], [FOREIGN_WORD, "foreign", "indian"]] as const) {
    const one = `(?<![\\p{L}\\p{M}])(?:${word.normalize("NFC")})(?![\\p{L}\\p{M}])`;
    take(new RegExp(`(?:not|isn't|isnt)(?: an?)? ${one}|${one}(?: (?:airlines?|एयरलाइन|এয়ারলাইন))? (?:nahin?|नहीं|नही|নয়|না)(?![\\p{L}\\p{M}])`.normalize("NFC"), "u"), opposite);
    take(new RegExp(one, "u"), means);
  }
  return said.size === 1 && !rest() ? [...said][0] : null;
}

export const saysNotKnown = (question: string) => NOT_KNOWN.test(normalize(question).replace(/’/g, "'"));

// The same for someone who has named no airline: they do not know it, or only say "an Indian airline".
export const isNoName = (question: string, open: string | null | undefined) =>
  ((open === "operator" || open === "airline") && isNotKnown(question)) || readOrigin(question, "", null) !== null;

// A booking reference is the PNR under another name. Six letters without a digit are a word ("PNR thanks"), unless
// they are written in capitals.
const PNR = /(?:\bpnr\b|\b(?:booking|reservation) (?:ref(?:erence)?|code|number|id)\b|\brecord locator\b|पीएनआर|पी एन आर|बुकिंग (?:नंबर|रेफरेंस|कोड)|পিএনআর|পি এন আর|বুকিং (?:নম্বর|রেফারেন্স|কোড))[^a-z0-9]{0,4}(?:(?:is|was|no|number|code|might be|may be|hai|holo|hocche)\b[^a-z0-9]{0,3})*(?:(?:है|হল|হলো)[^a-z0-9]{0,3})?((?=[a-z]*\d|[a-z]{6}\b)[a-z0-9]{6})\b/u;
function readPnr(question: string, text: string): string | undefined {
  const found = text.match(PNR)?.[1].toUpperCase();
  return found && (/\d/.test(found) || question.includes(found)) ? found : undefined;
}

// ---------- What the ticket cost ----------

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;
const UNIT = "rupees?|rupaye|rupay|rupya|rupaiye|rs|inr|taka|/-|रुपये|रुपए|रुपया|रु|টাকা|টাকার|রুপি";
type Amount = { rupees: number; start: number; end: number; hasUnit: boolean };
function amountsAt(text: string): Amount[] {
  const pattern = new RegExp(`(₹|\\brs\\.?|\\binr|\\brupees|रु\\.?)? ?(?<![\\p{L}\\p{N}.,])(\\d{1,3}(?:,\\d{2,3})+|\\d{3,7})(\\.\\d{1,2})?(?![\\p{L}\\d])(?: ?(${UNIT})(?![\\p{L}\\p{M}]))?`, "gu");
  return [...text.matchAll(pattern)].map((found) => ({ rupees: Number(found[2].replaceAll(",", "") + (found[3] ?? "")), start: found.index, end: found.index + found[0].length, hasUnit: !!(found[1] || found[4]) }));
}
export const amountsIn = (question: string) => amountsAt(normalize(question)).filter(({ hasUnit, rupees }) => hasUnit || rupees >= 1000).map(({ rupees }) => rupees);

const TICKET = /\b(?:tickets?|(?:air ?)?fare|kiraya|bhada|bhara)\b|टिकट|टिकिट|किराया|টিকিট|ভাড়া/u;
const COST = /\b(?:cost\w*|price\w*|fare|paid|pay|bought|booked|buy|spent|worth|amount|was|were|daa?m|keemat|kimat|kimot|kiraya|bhada|bhara|kharid\w*|liya|li|tha|thi|chilo|chhilo|kinechi|kinechilam|kete\w*)\b|कीमत|दाम|किराया|खरीद|लिया|ली|था|थी|দাম|মূল্য|ভাড়া|কিনেছি|কিনেছিলাম|কেটেছি|ছিল/u;
// Another amount: money back, money asked for or offered, a fee, or something else that was paid for.
const OTHER_MONEY = /refund|compens|\b(?:airlines?|indigo|akasa|spicejet|air india|they) (?:has |have |had )?(?:paid|pays?|sent|transferred)\b|\b(?:offer\w*|vouchers?|credits?|receiv\w*|got|gave|return\w*|back|seat|(?:paid|pay|pays|gave|give|sent) (?:me|us)|fees?|charges?|charged|penalty|deduct\w*|hotel|food|meals?|taxi|cab|bus|train|insurance|baggage|difference|extra|new|another|other|second|next|replacement|want|need|demand|claim|guarantee|owe[sd]?|wapa?s|wapis|mila|mili|mile|milenge|milega|muaa?v?[wv]?[jz]a|chahiye|na(?:ya|yi)|doosr\w*|dusr\w*|ferot|peyechi\w*|pelam|pabo|khoti\w*|chai|notun|onno)\b|रिफंड|रिफ़ंड|वापस|मुआवज|मिला|मिले|मिलेग|चाहिए|होटल|नया|नई|नए|दूसर|शुल्क|রিফান্ড|ফেরত|পেয়েছি|পেলাম|পাব|ক্ষতিপূরণ|চাই|হোটেল|নতুন|অন্য|ফি(?!\p{M})/u;
const FIXES = /\b(?:actually|sorry|correction|correct|mistake\w*|meant|mean|wrong\w*|incorrect|change|instead|galti|galat|asal mein|asole|bhul|maaf)\b|असल में|दरअसल|गलत|गलती|सॉरी|माफ|আসলে|ভুল|সরি|দুঃখিত/u;
// "I need to correct that", "ठीक करना है": what they need is a correction, and not money.
const TO_FIX = /\b(?:need|want|have|would like|like) (?:you )?to (?:correct|change|fix|update|edit)\b|\b(?:theek|thik|sahi|change|correct) (?:karna|karni|karwana) (?:chahiye|chahta|chahti|hai)|\b(?:thik|change|correct) korte chai\b|(?:ठीक|सही) (?:करना|करनी) (?:चाहिए|चाहता|चाहती|है)|(?:ঠিক|সংশোধন) করতে চাই/gu;
const NOT_BEFORE = /(?:\bnot|\bfrom|\binstead of|\brather than|\bisn't|\bwasn't)(?: (?:for|rs|inr))? ?$/u;
const NOT_AFTER = /^ ?(?:(?:ka|ki|ke|का|की|के) )?(?:nah?in?|noy|noi|na|नहीं|नही|নয়|না|থেকে|se)(?![\p{L}\p{M}])/u;
const FLIGHT_NUMBER = /\b(?:6e|ai|ix|qp|sg|s5|ic|pnr) ?-?\d+|\bflight(?: number| no)? ?\d+/gu;
const A_YEAR = /(?:\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\p{L}*|जनवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर|জানুয়ারি|ফেব্রুয়ারি|মার্চ|এপ্রিল|মে|জুন|জুলাই|আগস্ট|সেপ্টেম্বর|অক্টোবর|নভেম্বর|ডিসেম্বর),? 20\d\d/gu;
export type Cost = { to: number; from: number | null; corrects: boolean; start: number; end: number };

// The ticket and an amount have to be said together. `known`: the cost Haq already has, so "not ₹6,500 but ₹7,200" is
// read without the word ticket. Never a refund, a compensation or an offer. null: nothing that is certainly its cost.
export function readCost(question: string, known?: string | null): Cost | null {
  const blank = (found: string) => " ".repeat(found.length);
  // Same length throughout, so that the places stay those of the message.
  const text = normalize(question).replace(FLIGHT_NUMBER, blank).replace(A_YEAR, blank);
  const cut = /[;!?।\n]|(?<!\brs)\.(?!\d)|,(?!\d)|\s(?=(?:and|but|so|then|aur|lekin|और|लेकिन|আর|কিন্তু)\s)/gu;
  let [kept, from] = ["", 0];
  for (const end of [...[...text.matchAll(cut)].map(({ index }) => index), text.length]) {
    const piece = text.slice(from, end);
    kept += OTHER_MONEY.test(piece.replace(TO_FIX, " ")) ? blank(piece) : piece;
    from = end;
  }
  const amounts = amountsAt(kept).filter(({ hasUnit, rupees }) => hasUnit || rupees >= 1000);
  const isDenied = ({ start, end }: Amount) => NOT_BEFORE.test(kept.slice(0, start)) || NOT_AFTER.test(kept.slice(end));
  const old = amounts.filter(isDenied);
  // "I booked it for ₹6,500. It was ₹7,200, not ₹6,500": the one they take back is not said twice.
  const said = amounts.filter((one) => !isDenied(one) && !old.some(({ rupees }) => rupees === one.rupees));
  if (said.length !== 1) return null;
  const isTicket = TICKET.test(kept) && COST.test(kept);
  const isKnown = !!known && old.some(({ rupees }) => rupees === Number(known));
  if (!isKnown && !(isTicket && amounts.some(({ hasUnit }) => hasUnit)) && !(isTicket && /\b(?:cost|price|fare|daa?m|keemat|kimat|kimot|kiraya)|कीमत|दाम|किराया|দাম|মূল্য|ভাড়া/u.test(kept))) return null;
  return { to: said[0].rupees, from: old[0]?.rupees ?? null, corrects: old.length > 0 || FIXES.test(text), start: said[0].start, end: said[0].end };
}

// Helps the model and letters. The only thing it decides is that an amount is named for an airline
// in the Indian lists, and for no other.
// `named` is the airline's name as the model pointed at it, for one that is in none of the lists.
export function readDetails(question: string, named?: string | null): Partial<Record<DetailKey, Detail>> {
  const text = normalize(question);
  const airline = readAirline(text) ?? readOther(text, named);
  const flight = text.match(/\b(6e|ai|ix|qp|sg|s5|ic) ?-?(\d{2,4})\b/);
  const pnr = readPnr(question, text);
  const cost = readCost(question);
  return {
    ...(airline && { airline }),
    ...(flight && { flightNumber: { value: (flight[1] + flight[2]).toUpperCase(), quote: flight[0].toUpperCase() } }),
    ...(pnr && { pnr: { value: pnr, quote: pnr } }),
    ...(cost && { ticketCost: { value: String(cost.to), quote: rupees(cost.to) } }),
  };
}

// "IndiGo", "it was Air India" or "इंडिगो थी": nothing else to read, so no model is needed.
const FILLER = /\b(it'?s|it|was|is|the|with|by|airlines?|flight|thi|tha|hai|se|chhilo)\b|एयरलाइन|फ्लाइट|(^|\s)(थी|था|है|से)(?=\s|$)|এয়ারলাইন|ফ্লাইট|(^|\s)(ছিল|এর)(?=\s|$)/gu;
export function isOnlyAirline(question: string) {
  const text = normalize(question).replace(/[^\p{L}\p{M}\p{N}\s']/gu, " ");
  const name = [...NAMES.map(([pattern]) => pattern), OTHER_INDIAN, FOREIGN, EITHER].find((pattern) => pattern.test(text));
  return !!name && !text.replace(name, " ").replace(FILLER, " ").trim();
}
