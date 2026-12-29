// Reads facts from the passenger's own words. The model only points at quotes; this code checks
// that the passenger really said them, and decides what they mean.
import { nameIn } from "./details.ts";
import { ON_BOARD } from "./identity.ts";
import { doubtAt } from "./doubt.ts";
import { idea, isRefund, isRefusal, NOT } from "./claims.ts";
import { FLIGHT_CANCELLATION as RULE } from "./register/rules.ts";
import { isAbroad, isInIndia, placesIn } from "./places.ts";

type Range = [min: number, max: number]; // minutes
export type Notice = "twoWeeks" | "oneDay" | "late" | null;
export type Facts = {
  notice: Notice;
  cap: Cap | null;
  missedConnection: boolean;
  sameTicket: boolean | null;
  contactMissing: boolean;
  extraordinary: boolean;
  causeUnclear?: true; // a cause was given that Haq cannot place, so neither compensation nor an amount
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

const oneToSixty = (list: string) => Object.fromEntries(list.split(" ").flatMap((same, i) => same.split("|").map((word) => [word, i + 1])));
const NUMBER_WORDS = new Map<string, number>(
  Object.entries({
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
    "डेढ़": 1.5, "ढाई": 2.5, "आधा": 0.5, "आधे": 0.5, "नब्बे": 90, "দেড়": 1.5, "আড়াই": 2.5, "আধ": 0.5, "আধা": 0.5, "নব্বই": 90,
    // One to sixty, in order. A number Haq does not know would leave the time out.
    ...oneToSixty("एक दो तीन चार पाँच|पांच छह|छः|छे|छ: सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह|पन्द्रह सोलह सत्रह अठारह|अट्ठारह उन्नीस बीस इक्कीस बाईस|बाइस तेईस|तेइस चौबीस पच्चीस छब्बीस सत्ताईस|सत्ताइस अट्ठाईस|अठाईस|अट्ठाइस उनतीस|उन्तीस तीस इकतीस|इकत्तीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस|उन्तालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस|चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन|अठावन उनसठ साठ"),
    ...oneToSixty("এক দুই|দু তিন চার পাঁচ|পাচ ছয়|ছ সাত আট নয় দশ এগারো|এগার বারো|বার তেরো|তের চোদ্দ|চৌদ্দ|চোদ্দো পনেরো|পনের ষোলো|ষোল সতেরো|সতের আঠারো|আঠার উনিশ কুড়ি|বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আটাশ|আঠাশ উনত্রিশ ত্রিশ|তিরিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ উনচল্লিশ চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ উনপঞ্চাশ|ঊনপঞ্চাশ পঞ্চাশ একান্ন বাহান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন উনষাট ষাট"),
  }).map(([word, n]) => [word.normalize("NFC"), n]),
);
// Hindi and Bengali in Latin letters. Spelled by ear, so these are patterns. Many are English words
// too ("do", "at"), so they count only right before a unit of time.
const ROMAN_NUMBERS: [RegExp, number][] = [
  [/^a?adh[aio]$/, 0.5], [/^(ek|akta?)$/, 1], [/^(d[ae]dh|de?rh|der)$/, 1.5], [/^(do|dui|du)$/, 2], [/^(a?dhai|dhaai|a?a?rai)$/, 2.5],
  [/^t(ee|i)n$/, 3], [/^cha+r$/, 4], [/^pa+n?ch$/, 5], [/^chh?(e|ah|oy|ay)$/, 6], [/^sa+t$/, 7], [/^a+t?t?h?t?$/, 8], [/^(nau|noy|noi)$/, 9],
  [/^(das|dus|dosh)$/, 10], [/^bar(ah|o)$/, 12], [/^(chaudah|choudd?o|chodd?o)$/, 14], [/^(pandrah|ponero)$/, 15], [/^(bee?s|bis|kuri|bish)$/, 20],
  [/^(tee?s|tis|tirish|trish)$/, 30], [/^(chaa?lis|chollish)$/, 40], [/^(paintaa?lis|poytallish)$/, 45], [/^(pach+aa?s|ponchash)$/, 50],
];
// The only words that come before a number in these languages and change it. Any spelling must be
// known here: "সোয়া দুই ঘণ্টা" (2:15) read without its first word is a different amount.
const FRACTIONS: [RegExp, number][] = [
  [/^(सा[ढड]़?े|সাড়ে|সাড়ে|সাডে|sa+[dr]h?e+y?|share|shaa?re)$/u, 0.5],
  [/^(सवा|সওয়া|সোয়া|সওয়া|সোয়া|sa+[vw]+a+|sh?o[wy]a+)$/u, 0.25],
  [/^(पौने|पौन|পৌনে|পৌন|পোনে|pa?[uo]+ne?)$/u, -0.25],
];
// Every word that raises the number after it begins with an "s" sound. One that is spelled in a way
// Haq does not know ("savva do ghante") would make the time too short, so it makes it unclear.
const HARMLESS = /^(sirf|sir|se|so|ke|safar|samay|shudhu|shomoy|sorry|spicejet|star|सिर्फ|सिर्फ़|सफर|सफ़र|से|समय|शायद|সময়|শুধু|সফর|স্পাইসজেট|স্টার)$/u;
const mayRaise = (word: string) => /^(s|स|শ|স)/u.test(word) && !HARMLESS.test(word) && fractionOf(word) === undefined && !NUMBER_WORDS.has(word) && romanNumber(word) === undefined;
const fractionOf = (word: string) => FRACTIONS.find(([pattern]) => pattern.test(word))?.[1];
const UNITS: [RegExp, number][] = [
  [/^(m|mins?|minutes?|मिनट.*|মিনিট.*)$/u, 1],
  [/^(h|hrs?|hours?|gh[aoe]+n+t+[a-z]*|घंट.*|घण्ट.*|घन्ट.*|ঘণ্ট.*|ঘন্ট.*|ঘণ্টা.*)$/u, HOUR],
  [/^(days?|din|dino|दिन.*|দিন.*)$/u, DAY],
  [/^(weeks?|ha?ft[aeoy]+n?|sa?pta+h\w*|shopt?aho?|हफ्त.*|हफ़्त.*|सप्ताह.*|সপ্তাহ.*)$/u, 7 * DAY],
  [/^(months?|mahin[ae]|mash|maas|महीन.*|माह|মাস.*)$/u, 28 * DAY], // the shortest month
];
const isUnit = (word = "") => UNITS.some(([pattern]) => pattern.test(word));
const romanNumber = (word: string) => ROMAN_NUMBERS.find(([pattern]) => pattern.test(word))?.[1];
export const TIME_WORD = /hour|hr|minute|day|week|gh[aoe]+nt|\bdin\b|\bhaft|घंट|घण्ट|मिनट|दिन|हफ|सप्ताह|ঘণ্ট|ঘন্ট|মিনিট|দিন|সপ্তাহ/u;
const CONNECTORS = /^(to|or|से|या|থেকে|বা)$/u;

// "2 hours 30 minutes" -> [150, 150]. Anything unclear -> null, so the fact stays unknown.
function readTime(quote: string, context: string): Range | null {
  const words =
    quote
      .replace(/(\d{1,2}):(\d{2})\s*(?:hours?|hrs?|h)\b/g, "$1 hours $2 minutes")
      .replace(/\d+:\d+/g, " clock ")
      .replace(/\b(\d+) ?h ?([0-5]\d)\b(?! ?m)/g, "$1 hours $2 minutes") // "1h30"
      .replace(/(\d)(?=\p{L})/gu, "$1 ")
      .replace(/ and (?:a )?half\b/g, " plushalf")
      .replace(/ and (?:a )?quarter\b/g, " plusquarter")
      .replace(/\b(?:a |one )?quarter (?:of an|to|past)\b|\bquarters?\b/g, " unclear ") // "three quarters of an hour"
      .replace(/\bhalf (?:an? )?hour/g, "0.5 hour")
      .match(/\d+(?:\.\d+)?|[\p{L}\p{M}]+/gu) ?? [];

  const times: { range: Range; unit: number }[] = [];
  let numbers: number[] = [];
  let fraction = 0;
  let isUnclear = false;
  words.forEach((word, i) => {
    const unit = UNITS.find(([pattern]) => pattern.test(word))?.[1];
    const number = /^\d/.test(word) ? Number(word) : (NUMBER_WORDS.get(word) ?? (isUnit(words[i + 1]) ? romanNumber(word) : undefined));
    if (unit) {
      if (!numbers.length && /^(an?)$/.test(words[i - 1] ?? "")) numbers = [1];
      else if (!numbers.length && fraction) numbers = [1 + fraction]; // "सवा घंटा" is 1:15
      fraction = 0;
      if (numbers.length === 1 || numbers.length === 2) {
        times.push({ range: [Math.min(...numbers) * unit, Math.max(...numbers) * unit], unit });
      }
      numbers = [];
    } else if (word === "plushalf" || word === "plusquarter") {
      const more = word === "plushalf" ? 0.5 : 0.25;
      if (numbers.length) numbers[numbers.length - 1] += more;
      else if (times.length) {
        const last = times[times.length - 1];
        last.range = [last.range[0] + last.unit * more, last.range[1] + last.unit * more];
      }
    } else if (word === "unclear") {
      isUnclear = true;
    } else if (number !== undefined) {
      const previous = numbers[numbers.length - 1];
      const isWordPair = !/^\d/.test(word) && !/^\d/.test(words[i - 1] ?? "") && previous >= 20 && number < 10;
      if (isWordPair && /^[a-z]+$/.test(word)) numbers[numbers.length - 1] += number; // "forty five"
      else numbers.push(number + fraction);
      fraction = 0;
    } else if (fractionOf(word) !== undefined && (isUnit(words[i + 1]) || isUnit(words[i + 2]))) {
      fraction = fractionOf(word)!;
    } else if (!CONNECTORS.test(word)) {
      if ((numbers.length || romanNumber(words[i - 1] ?? "") !== undefined) && /^(and|aur|ar|और|আর|ও)$/u.test(word)) isUnclear = true; // "ek aur aadha ghanta"
      if (times.length && i === words.length - 1 && romanNumber(word) !== undefined) isUnclear = true; // "do ghante das"
      const next = words[i + 1] ?? "";
      if (mayRaise(word) && isUnit(words[i + 2]) && (/^\d/.test(next) || NUMBER_WORDS.has(next) || romanNumber(next) !== undefined)) isUnclear = true;
      numbers = [];
      fraction = 0;
    }
  });

  if (times.length === 2 && times[0].unit === HOUR && times[1].unit === 1) {
    const [h, m] = times;
    times.splice(0, 2, { range: [h.range[0] + m.range[0], h.range[1] + m.range[1]], unit: 1 });
  }
  if (times.length !== 1 || numbers.length || isUnclear) return null; // "1 hour 20" is unclear
  const { range: [min, max], unit } = times[0];

  if (/at least|minimum|\bkam ?se ?kam\b|\b(ontoto|komp?okkhe)\b|कम से कम|কমপক্ষে|অন্তত/u.test(context)) return [min, Infinity];
  if (/\b(less than|under|within|below)\b|\b(se kam|ke andar|ke bhitar|kom|moddhe)\b|से कम|के अंदर|के भीतर|কম|মধ্যে/u.test(context)) return [0, max - 1];
  if (/\b(more than|over|above)\b|\b([zj]y?a+da+|adhik|beshi)\b|ज्यादा|ज़्यादा|अधिक|বেশি/u.test(context)) return [min + 1, Infinity];
  if (/\b(up to|at most|maximum)\b/u.test(context)) return [0, max];
  if (/\b(about|around|approx\w*|almost|nearly|roughly|kar[ei]+b|lagbhag|ta[kq]r[ie]+ban|pra+y|motamuti)\b|लगभग|करीब|क़रीब|तकरीबन|প্রায়|মোটামুটি/u.test(context)) {
    const slack = Math.max(15, max * 0.1);
    return [min - slack, max + slack];
  }
  // "One day before" can be the evening before a morning flight, so it may be under 24 hours.
  if (unit === DAY && min === DAY && max === DAY) return [1, 2 * DAY - 1];
  return [min, max];
}

// True when the quote is only part of a longer time, such as "1 hour" from "1 hour 30 minutes".
function isClipped(before: string, after: string) {
  const [next, second] = after.trim().replace(/^(and|aur|ar|और|আর|ও) /u, "").replace(/^a (half|quarter)/, "$1").split(/[\s-]/);
  const last = before.trim().split(/[\s-]/).at(-1)!;
  return (
    fractionOf(last) !== undefined || /^gh[aoe]+nt/.test(last) || (mayRaise(last) && !/[a-z]/.test(last)) || (isUnit(second) && romanNumber(next) !== undefined) ||
    /(-|–|\b(to|or|and a|hours?|hrs?|hours? and)|\s(या|বা|साढ़े|सवा|पौने|সাড়ে|সওয়া|পৌনে|घंटे|घंटा|ঘণ্টা|ঘন্টা))\s*$/u.test(before) ||
    /^(\d|half|quarter)/.test(next) || NUMBER_WORDS.has(next)
  );
}

const BEFORE = /\b(hours?|hrs?|minutes?|mins?) (to go|left)\b|\b(before|beforehand|prior|advance|notice|warning|earlier|ahead|p[ae]h[ae]?le|a+ge|agey)\b|पहले|আগে/u;
const NOT_DURATION = /\b(late|delay\w*|wait\w*|layover|stuck|ago|deri|int[ae]?[zj]a+r|op[eo]kkha)\b|\bder (se|ho|hu|tak)|देर|इंतज|দেরি|অপেক্ষা/u;
const NOT_TOLD =
  /\b(without|no)( any)?( prior| advance)? (notice|information|informing|telling|warning)\b|\b(not|never|didn't|wasn't|weren't)( \w+)? (inform|informed|tell|told|notify|notified)\b|\bbina (bata|soochna|suchna)|\bbata\w* (hi )?nah?in?\b|\bnah?in? bata|\bna janiye|\bjana[iy]+ ?ni\b|बिना (बताए|बताये|सूचना)|(बताया|सूचना|जानकारी) (ही )?(नहीं|नही)|(नहीं|नही) बताया|না জানিয়ে|জানায়নি|জানায় নি|জানানো হয়নি|জানানো হয় নি|বলেনি/u;
const ABOUT_REASON = /\b(why|reason|ky[ou]+n?|keno|wajah|karon|karan)\b|क्यों|कारण|वजह|কেন|কারণ/u;
const FEW_HOURS = /\bfew (hours|minutes)\b|\b(kuch|koyek) (gh[ao]nt|min)|कुछ (घंट|घण्ट|घन्ट|मिनट)|কয়েক (ঘণ্ট|ঘন্ট|মিনিট)/u;
// "কোম্পানি", "আপনি" and "তিনি" only end like "not".
export const NEGATION = /\b(not|no|never|without|wrong|incorrect)\b|n't\b|नहीं|नही|बिना|गलत|ग़लत|(^|\s)না(\s|$)|(?<!(?:^|\s)(?:কোম্পা|আপ|তি|যি|উ|ই|এম|অম|জা|পা|রা|শুনা|রাজধা))নি(\s|$)|ভুল|ছাড়া/u;
export const MISSED = /\bmiss(ed)?\b|मिस|छूट|মিস|ছুটে/u;
const TICKET = /ticket|टिकट|টিকিট|টিকেট/u;
const SAME = /\b(same|single|one)\b|एक ही|একই/u;
const DIFFERENT = /\b(different|separate\w*|another|two)\b|अलग|আলাদা/u;
const CONTACT = /phone|mobile|number|e-?mail|contact|फोन|फ़ोन|मोबाइल|नंबर|ईमेल|संपर्क|ফোন|মোবাইল|নম্বর|নাম্বার|ইমেল|ইমেইল|যোগাযোগ/u;
// ---------- Why it was cancelled ----------

// Weather, by kind, in every script. It is one of the causes named in paragraphs 1.4 and 1.5.
const WEATHER = new RegExp([
  "\\b(?:weather|fog\\w*|mist|misty|haze|hazy|smog\\w*|(?:low|poor|bad|zero|no) visibility|visibility|(?:thunder|sand|dust|snow|hail|ice|rain|wind)?storm\\w*|thunder\\w*|lightning|cyclon\\w*|hurricane|typhoon|tornado\\w*|squall\\w*|gales?|nor'? ?wester\\w*|(?:strong|high|heavy|gusty|cross) ?winds?|crosswinds?|rain\\w*|downpour|cloudburst|monsoon|hail\\w*|snow\\w*|blizzard|sleet|icing|icy|flood\\w*|waterlog\\w*|heat ?wave|sandstorm|volcan\\w*)\\b",
  "\\b(?:mausam|mosam|koh[a]?r[ae]|kuh[ae]+s+a|dhundh?(?! ?(?:rah|lo\\b|na|ne|kar|li|di|k[ea]))|ba+rish\\w*|varsha|to+fa+n\\w*|tufa+n\\w*|a+ndhi|andhad|chakra?va+t|ola ?vrishti|ole (?:gir|pad)\\w*|barf ?ba+ri|himpa+t|ba+dh|visibility)\\b",
  "\\b(?:abo?h[ao]+wa\\w*|kua+s?ha\\w*|kuyas?ha\\w*|dho[nm]?[aoy]*as?ha\\w*|jh?o+r(?: ?brishti)?|ka+l ?b[ao]is?h?a+kh?i\\w*|ghurni ?jh?o+r\\w*|brishti\\w*|shila ?brishti|bojro\\w*|tushar\\w*|bonna\\w*)\\b",
  "मौसम|कोहर|कुहर|कुहास|धुंध|धुन्ध|धुँध|स्मॉग|दृश्यता|विज़िबिलिटी|विजिबिलिटी|आँधी|आंधी|अंधड़|तूफान|तूफ़ान|चक्रवात|बवंडर|बिजली (?:गिर|कड़क|चमक)|तेज़? हवा|बारिश|वर्षा|वृष्टि|ओले|ओला गिर|बर्फ|बर्फ़|हिमपात|मॉनसून|मानसून|बाढ़|जलभराव",
  "আবহাওয়া|কুয়াশ|ধোঁয়াশ|ধোয়াশ|দৃশ্যমান|ভিজিবিলিটি|ঝড়|ঝোড়ো|ঝঞ্ঝা|কাল ?বৈশাখ|ঘূর্ণি|সাইক্লোন|বজ্র|টর্নেডো|দমকা|বৃষ্টি|বর্ষণ|শিলা|তুষার|বরফ|বন্যা|জলমগ্ন",
].join("|").normalize("NFC"), "u");
// The other causes named there.
const LISTED = new RegExp(
  "\\b(?:earthquake|natural disaster|riot\\w*|war|strike|insurrection|political instability|explosion|security (?:risk|threat|reason)\\w*|bomb threat|air traffic|atc|government order|airspace|hart?a+l|dhormoghot)\\b|भूकंप|हड़ताल|दंग|युद्ध|ভূমিকম্প|ধর্মঘট|দাঙ্গা|যুদ্ধ".normalize("NFC"), "u");
// Faults of the aircraft, and too few crew. The rule does not name them as exceptions, so the general
// answer stands, with its condition. Anything vaguer, such as "operational reasons", is not here.
const AIRCRAFT = /\b(?:techni(?:cal|k[ae]l)|takni[kq]i|mechanical|engine|snag|jantrik|projuktigoto)\b|तकनीकी|टेक्निकल|इंजन|প্রযুক্তিগত|যান্ত্রিক|টেকনিক্যাল|ইঞ্জিন/u;
const CREW = /\b(?:crew|pilots?|staff|cabin crew)\b|क्रू|पायलट|स्टाफ|ক্রু|পাইলট|কর্মী/u;
const TOO_FEW = /\b(?:short\w*|no|not|lack\w*|unavailab\w*|without|missing|nah?in?|kami|kam|na|nei|abh?ab|chh?ilo na)\b|नहीं|कमी|अभाव|নেই|না(?![\p{L}\p{M}])|অভাব|কম/u;
const ELSEWHERE = /\b(?:airports?|runway|radar|baggage system|server|government)\b|एयरपोर्ट|हवाई ?अड्ड|रनवे|বিমানবন্দর|এয়ারপোর্ট|রানওয়ে/u;
const NO_REASON =
  /\b(?:no|without|any|didn't|did not|never)\b[^.,;]{0,25}\b(?:reason|explanation|why)\b|\breason (?:was |is )?(?:not|never|un)\w*|\b(?:bina|koi) (?:wajah|karan)|\b(?:wajah|karan|karon) (?:\S+ )?(?:nah?in?|jana[yi]? ?ni|bole ?ni)|(?:बिना|कोई) (?:वजह|कारण)|(?:वजह|कारण) (?:\S+ )?(?:नहीं|नही)|কারণ (?:\S+ )?(?:জানায়নি|বলেনি|জানা যায়নি|জানি না)|কোনো কারণ/u;
const SEES = /visib|दृश्यता|विज़?िबिलिटी|দৃশ্যমান|ভিজিবিলিটি/u; // "no visibility" is the cause itself
const DENIED_BEFORE = /\b(?:not|no|never|isn't|wasn't|weren't)(?: \w+){0,3} ?$/u;
const DENIED_AFTER = /^\s*(?:\S+ )?(?:nah?in?|नहीं|नही|না|ছিল না|chh?ilo na|na)(?![\p{L}\p{M}])/u;

// beyond   named in 1.4 or 1.5, or the model says it is weather: no amount
// airline  a fault of the aircraft, or too few crew
// denied   a listed cause that they say was not there
// unclear  a cause Haq cannot place. No amount until it is settled
export type Cause = { kind: "beyond" | "airline" | "denied" | "unclear"; quote: string };
type Found = ReturnType<typeof findQuotes>[number];
function classify({ quote, before, after }: Found, label: unknown): Cause {
  if (WEATHER.test(quote) || LISTED.test(quote) || label === "weather") {
    const denied = !SEES.test(quote) && (NEGATION.test(quote) || DENIED_BEFORE.test(before) || DENIED_AFTER.test(after));
    const other = AIRCRAFT.test(quote) || CREW.test(quote);
    if (denied && other) return { kind: "unclear", quote };
    return { kind: denied ? "denied" : other && !LISTED.test(quote) && !WEATHER.test(quote) ? "unclear" : "beyond", quote };
  }
  const isAirline = !ELSEWHERE.test(quote + after) && (AIRCRAFT.test(quote) || (CREW.test(quote) && TOO_FEW.test(quote + after)));
  return { kind: isAirline ? "airline" : "unclear", quote };
}

// "because of X", "X ki wajah se", "X-এর কারণে". Not "because of the cancellation".
const GIVES_CAUSE = [
  /\b(?:because of|due to|owing to|on account of|thanks to|citing|blam(?:ed|ing)(?: it on)?|reason (?:was|is|given was|given is)|said it was|saying it was)(?! (?:this|that|it|which|the cancel|cancel))(?: [^\s.,;?!]+){1,6}/u,
  /(?:[^\s.,;?!]+ ){1,4}(?:ki wajah se|ke wajah se|ke karan|ke kaaran|ke chalte|er karone|er karon|er dorun)\b/u,
  /(?:[^\s.,;।?!]+ ){1,4}(?:की वजह से|के कारण|के चलते)|(?:[^\s.,;।?!]+ ){0,3}[^\s.,;।?!]+ ?(?:এর কারণে|র কারণে|কারণে|দরুন)/u,
];
const NOT_A_CAUSE = new RegExp(`cancel|cancil|cansel|\\bradd?\\b|\\bbatil|कैंसिल|कैंसल|रद्द|ক্যানসেল|বাতিল|^(?:is|isi|us|usi|इस|इसी|उस|उसी|এই|সেই) |^(?:is|us|इस|उस|এই|সেই) ?(?:ki|ke|की|के)`, "u");

// Faults, too few crew and the other listed causes, when nothing points at them: "ab bol rahe hain
// staff kam tha". Only beside a cancellation, or words for what was said or given as the reason.
const FAULT = new RegExp(`(?:${AIRCRAFT.source})\\S*(?: \\S+){0,2}? (?:fault|issue|problem|snag|failure|glitch|reasons?|kharabi|kharab|dikkat|gadbad\\w*|truti|golojog|खराब\\S*|ख़राब\\S*|दिक्कत|गड़बड़\\S*|समस्या|ত্রুটি\\S*|গোলযোগ\\S*|সমস্যা\\S*|গণ্ডগোল)`.normalize("NFC"), "u");
const SHORT_OF_CREW = new RegExp("\\b(?:short of|shortage of|lack of|no|not enough|too few) (?:crew|pilots?|(?:cabin )?staff)\\b|\\b(?:crew|pilots?|staff)(?: \\w+)? (?:short\\w*|unavailab\\w*|kam\\b|ki kami|nah?in? th|nah?in? mil|chh?ilo na|nei\\b|na thaka\\w*)|(?:क्रू|पायलट|स्टाफ)(?: \\S+)? (?:कम|की कमी|नहीं थ|नहीं मिल)|(?:ক্রু|পাইলট|কর্মী)(?: \\S+)? (?:কম|ছিল না|নেই|অভাব|না থাকা)".normalize("NFC"), "u");
const TELLS = /\b(?:reason|because|due|claim\w*|say(?:s|ing)?|said|told|blam\w*|excuse|explanation|wrote|mail|wajah|karan|karon|bol\w*|keh\w*|kah\w*|likh\w*|bata\w*|jana\w*)\b|वजह|कारण|कह|बोल|लिख|बता|কারণ|বল|জানা|লিখ/u;
// "They have changed the reason", "वजह बदल दी".
const REASON = "(?:reason|explanation|excuse|story|cause|wajah|karan|karon|वजह|कारण|কারণ)";
const NEW_REASON = new RegExp(`\\b(?:chang\\w*|new|different|another|switched)\\b(?: \\S+){0,3}? ${REASON}|${REASON}\\S*(?: \\S+){0,3}? (?:(?:chang\\w*|different|badal\\w*|alag|bodl\\w*|onno|notun)\\b|बदल|अलग|নতুন|বদল|পাল্ট|অন্য)|(?:नई|नया|दूसर\\S*|নতুন|অন্য|আলাদা|\\b(?:nayi|naya|dusr[ia]|notun|onno|alada)) ${REASON}`.normalize("NFC"), "u");
const IS_REASON = /\b(?:reason|cause) (?:was|is|given (?:was|is))\b|\b(?:wajah|karan|karon) (?:thi|tha|hai|chhilo|chilo|holo)\b|(?:वजह|कारण) (?:थी|था|है)|কারণ (?:ছিল|হল)/u;
const LEADS = /^(?:(?:rahe|raha|rahi|hain|ekhon|bolche\S*|bolchhe|kehte|kahte|bol|कहते|बोले|रहे|এখন|বলছে|বলেছে|hai|ki|ke|that|it|was|because|due|to|of|the|a|an|they|say|says|said|now|je|bole|bola|है|हैं|था|कि|की|के|वजह|कारण|যে|বলছে)\s+)+/u;
const TRAILS = /(?:\s+(?:isliye|so|hence|and|tai|cancel\S*|इसलिए|और|তাই|আর|বলে))+$/u;
const around = (text: string, pattern: RegExp) => text.match(new RegExp(`(?:\\S+ ){0,2}?(?:${pattern.source})\\S*(?: \\S+){0,2}`, "u"))?.[0].trim().replace(LEADS, "").replace(TRAILS, "") || null;

export const isWeather = (quote: string) => WEATHER.test(normalize(quote));
// "fog" and "the thick fog" are one cause. "fog" and "a strike" are two.
export function isSameCause(one: string, other: string) {
  const [a, b] = [one, other].map((quote) => normalize(quote).replace(/…$/, ""));
  const word = (text: string) => [WEATHER, LISTED, AIRCRAFT, CREW].map((group) => text.match(group)?.[0]).find(Boolean);
  return a.includes(b) || b.includes(a) || (word(a) !== undefined && word(a) === word(b));
}

// "IndiGo cancelled the Goa flight 5 hours before" tells what happened, not why. Without the airline,
// the places, the time and the cancelling itself, a quoted cause has to have something left.
const EVENT_WORDS = new RegExp(`^(?:${"cancel\\S*|cancil\\S*|cansel\\S*|radd?|batil|nirast|कैंसिल|कैंसल|रद्द|निरस्त|ক্যানসেল\\S*|বাতিল\\S*"}|flights?|planes?|airlines?|फ्लाइट|फ़्लाइट|उड़ान|विमान|एयरलाइन|ফ্লাইট\\S*|বিমান|উড়ান|এয়ারলাইন|the|a|an|my|our|me|on|to|from|for|of|it|was|were|is|has|had|been|got|and|also|too|before|hours?|ne|se|ki|ka|ke|ko|meri|mera|hamari|wali|bhi|kar|di|diya|gay[aei]|ho|hui|hua|kore|korlo|korech?h?e|holo|hoyech?h?e|theke|amar|er|ta|o|age|pehle|ने|से|की|का|के|को|मेरी|मेरा|हमारी|वाली|भी|कर|दी|दिया|गई|गया|हो|हुई|है|थी|पहले|থেকে|আমার|আমাদের|করে|করেছে|করল|দিয়েছে|দিল|হয়েছে|হল|টা|আগে)$`.normalize("NFC"), "u");
function saysWhy(question: string, quote: string, raw: Record<string, unknown>) {
  if ([WEATHER, LISTED, AIRCRAFT, CREW].some((group) => group.test(quote)) || GIVES_CAUSE.some((pattern) => pattern.test(quote))) return true;
  const known = ["airlineQuote", "fromQuote", "toQuote", "noticeQuote", "flightDateQuote", "cancelledThing"].flatMap((key) => findQuotes(question, raw[key]).slice(0, 1).map(({ quote: one }) => one));
  const rest = known.sort((a, b) => b.length - a.length).reduce((text, one) => text.replace(one, " "), quote);
  return (rest.match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).some((word) => word.length > 2 && !EVENT_WORDS.test(word) && !isInIndia(word) && !isAbroad(word)); // two letters are the ending of a name
}

// The model's quote first. Without one, Haq looks for itself: a cause that was missed would
// otherwise bring an amount that may not be due.
export function readCause(question: string, raw: Record<string, unknown>): Cause | null {
  const [found] = findQuotes(question, raw.causeQuote);
  if (found && !NO_REASON.test(found.quote) && saysWhy(question, found.quote, raw)) return classify(found, raw.causeKind);
  const weather = question.match(WEATHER)?.[0];
  if (weather) {
    const at = question.indexOf(weather);
    const words = weather + question.slice(at + weather.length).match(/^[\p{L}\p{M}'-]*/u)![0];
    const cause = classify({ quote: words, before: question.slice(Math.max(0, at - 18), at), after: question.slice(at + words.length, at + words.length + 30).split(/[.,;।?!]/u)[0] }, null);
    // Beside a cancellation it is the reason. By itself it may be about something else, so it is not settled.
    return cause.kind === "beyond" && !CANCEL.test(question) && !IS_REASON.test(question) ? { ...cause, kind: "unclear" } : cause;
  }
  for (const pattern of GIVES_CAUSE) {
    const quote = question.match(pattern)?.[0].trim();
    if (quote && !NOT_A_CAUSE.test(quote) && !NO_REASON.test(quote)) return classify({ quote, before: "", after: "" }, null);
  }
  if (CANCEL.test(question) || TELLS.test(question)) {
    for (const clause of question.split(/[.,;।?!]+/u)) {
      for (const pattern of [FAULT, SHORT_OF_CREW, LISTED]) {
        const quote = around(clause, pattern);
        const cause = quote ? classify({ quote, before: "", after: "" }, null) : null;
        if (cause && (cause.kind !== "unclear" || pattern !== SHORT_OF_CREW)) return pattern === SHORT_OF_CREW ? { kind: "airline", quote: quote! } : cause;
      }
    }
  }
  // The reason is no longer the one they gave, and this does not say what it is now.
  const changed = /\?\s*$/.test(question) ? null : question.match(NEW_REASON)?.[0];
  return changed ? { kind: "unclear", quote: changed } : null;
}

export const FLIGHT = /flight|plane|airline|indigo|प्लेन|প্লেন|फ्लाइट|फ़्लाइट|उड़ान|विमान|एयरलाइन|ফ্লাইট|বিমান|এয়ারলাইন/u;
export const CANCEL = /cancel|cancil|\bcansel|\bradd?\b|\bbatil|\bnirast|कैंसिल|कैंसल|कैन्सिल|रद्द|निरस्त|ক্যানসেল|ক্যান্সেল|ক্যানসিল|বাতিল/u;
// Other ways people say it. Never enough alone: see saysItAnotherWay().
const SCRAPPED = /\b(?:call(?:ed|ing)? (?:(?:it|the|my|our) (?:\w+ )?)?off|scrap(?:ped|ping)?|scrubbed|axed|nixed|binned|shelved|annulled|withdrawn|withdrew)\b/u;
const ANOTHER_WAY = new RegExp(`${SCRAPPED.source}|\\b(?:dropped|pulled(?: the plug)?|grounded|aborted|band (?:kar|ho)|hata di|bondho (?:kor|ho))|बंद (?:कर|हो)|हटा दी|বন্ধ (?:কর|হ)|তুলে (?:নি|দি)`, "u");

// Trains, by kind and by name. "राजधानी" and "রাজধানী" also mean a capital city, so there the next word decides.
const RAIL = new RegExp([
  "\\b(?:trains?|railways?|rail(?:er|gari)?|rel(?:way|er|gari)?|irctc|vande ?bharat|raj?dh?a+ni|sh?[ao]t+a+bdi|dur[ao]nto|tejas express|gari?b ?rath|hums[ae]fa?r|sampark ?kranti|amrit bharat|intercity)\\b",
  "ट्रेन|ट्रैन|रेल|आईआरसीटीसी|वंदे ?भारत|राजधानी(?= (?:भी |ही )?(?:एक्सप्रेस|ट्रेन|रद्द|कैंसिल|कैंसल|निरस्त|वाली))|शताब्दी|दुरंतो|दुरन्तो|तेजस एक्सप्रेस|गरीब ?रथ|हमसफ़?र|संपर्क क्रांति",
  "ট্রেন|রেল|শতাব্দী|বন্দে ?ভারত|রাজধানী(?:টা|টি|ও)?(?= (?:এক্সপ্রেস|ট্রেন|বাতিল|ক্যানসেল))|দুরন্ত|গরিব ?রথ|হামসফর",
].join("|").normalize("NFC"), "u");
// "बस" and "বাস" are also other words, so they count only beside a word about buses.
const BUS = new RegExp("\\b(?:bus|buses|redbus|volvo|roadways)\\b|(?:मेरी|हमारी|वाली) बस(?= )|(?<![\\p{L}\\p{M}])बस (?:वाल|की |का |के |ने |टिकट|रद्द|कैंसिल|कैंसल|ऑपरेटर|कंपनी|सेवा)|(?:আমার|আমাদের|রাতের) বাস(?![\\p{L}\\p{M}])|(?<![\\p{L}\\p{M}])বাস(?:ের|টা|টি|ওয়ালা)? (?:বাতিল|ক্যানসেল|কোম্পানি|টিকিট|অপারেটর|মালিক)".normalize("NFC"), "u");
export const TRAIN = new RegExp(`${RAIL.source}|${BUS.source}`, "u");
// Words that only flying explains: the flight itself, an airline by name, a flight number.
const FLYING = new RegExp(`${FLIGHT.source}|\\b(?:airways|airlines|air india|akasa|spice ?jet|star air|fly ?91|vistara|(?:6e|qp|sg|s5) ?-?\\d{2,4})\\b|इंडिगो|एयर इंडिया|[अआ]कासा|स्पाइसजेट|स्टार एयर|ইন্ডিগো|এয়ার ইন্ডিয়া|আকাসা|স্পাইসজেট|স্টার এয়ার`.normalize("NFC"), "u");
export const isFlying = (question: string) => FLYING.test(normalize(question));

// "My ferry", "my ride", "the hotel": the person names what was cancelled, it does not fly, and nothing
// else in the message does. A word that could stand for a flight, a place or a number leaves it open.
const MAY_FLY = /\b(?:it|this|that|one|trip|journey|travel|booking|bookings|ticket|tickets|service|route|sector|pnr|departure|connection|return|everything|plan|yatra|safar|jatra|air|jet|charter|helicopter|yeh?|woh?|eta|ota|seta)\b|यात्रा|सफ़र|सफर|टिकट|बुकिंग|सेवा|यह|वह|ये|वो|যাত্রা|টিকিট|বুকিং|এটা|ওটা|সেটা|\d/u;
function isSomethingElse(question: string, raw: Record<string, unknown>) {
  const [thing] = findQuotes(question, raw.cancelledThing);
  if (!thing || FLYING.test(question) || findQuotes(question, raw.airlineQuote).length || findQuotes(question, raw.fromQuote).length || findQuotes(question, raw.toQuote).length) return false;
  const noun = thing.quote.replace(new RegExp(CANCEL.source, "gu"), " ").replace(/\b(?:my|our|the|a|an|mera|meri|amar)\b|(?:मेरा|मेरी|हमारी|हमारा|আমার|আমাদের)(?= )/gu, " ").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").trim();
  return noun.length > 2 && noun.split(/\s+/).length <= 3 && !MAY_FLY.test(noun) && CANCEL.test(question);
}

// Something happened to the journey itself: cancelled in any words, or late.
const LATE = /\b(?:delay\w*|late|der se|deri)\b|देर से|देरी|लेट|विलंब|দেরি|লেট|বিলম্ব/u;
export const isReported = (question: string) => {
  const text = normalize(question);
  return !NOT_CANCELLED.test(text) && !NOT_SCRAPPED.test(text) && (CANCEL.test(text) || SCRAPPED.test(text) || LATE.test(text));
};

export type Ground = "train" | "bus";
export const groundIn = (question: string): Ground | null => (RAIL.test(normalize(question)) ? "train" : BUS.test(normalize(question)) ? "bus" : null);
// Which train or bus the person says was cancelled. Decided from their words. The model's quote only
// helps when one sentence names a flight as well. null: none, or it was the flight.
export function readGround(rawQuestion: string, raw: Record<string, unknown>): Ground | null {
  const question = normalize(rawQuestion);
  const ground = groundIn(question);
  if (!ground) return null;
  const thing = findQuotes(question, raw.cancelledThing)[0]?.quote ?? "";
  const isThing = groundIn(thing) !== null && !FLYING.test(thing);
  const says = (text: string) => CANCEL.test(text) || SCRAPPED.test(text);
  const clauses = question.split(/[.,;!?।\n]+|\s(?:so|and|but|because|then|isliye|aur|lekin|tai|kintu|इसलिए|और|लेकिन|তাই|কিন্তু|আর)\s/u).filter(says);
  if (!clauses.length) return isThing && (raw.event === "flight_cancelled" || raw.event === "something_else_cancelled") ? ground : null;
  if (clauses.some((text) => FLYING.test(text))) return isThing && clauses.length === 1 ? ground : null;
  return clauses.some((text) => groundIn(text)) || !FLYING.test(question) ? ground : null;
}
export const NOT_CANCELLED = /\b(not|n't)( been| yet| actually)? cancel|(कैंसिल|कैंसल|रद्द) (नहीं|नही)|cancel (nahi|nahin)|বাতিল (হয়নি|হয় নি)/u;

// Sarvam sometimes copies a word with one letter changed. Then these are the person's own words, as they wrote
// them. Never for a number, a "not", a place or an airline: a different one there is a different fact. The same
// text back when nothing in the message is that close.
export function ownWords(question: string, value: unknown): unknown {
  if (typeof value !== "string" || value.length > question.length + 20 || findQuotes(normalize(question), value).length) return value;
  const split = (text: string) => [...text.matchAll(/[\p{L}\p{M}\p{N}']+/gu)].map((found) => ({ word: normalize(found[0]), from: found.index, to: found.index + found[0].length }));
  const [asked, words] = [split(value), split(question)];
  if (asked.length < 2) return value; // one word alone, and changed as well, is no quote
  const isFixed = (word: string) => /\d/.test(word) || isTimeWord(word) || NOT.test(word) || NEGATION.test(word) || !!nameIn(word) || placesIn(word).length > 0;
  const isSame = (one: string, other: string) => one === other || (!isFixed(one) && !isFixed(other) && [...one].length >= 5 && isOneLetterOff(one, other));
  const at = words.findIndex((_, i) => i + asked.length <= words.length && asked.every(({ word }, j) => isSame(word, words[i + j].word)));
  return at < 0 ? value : question.slice(words[at].from, words[at + asked.length - 1].to);
}
function isOneLetterOff(one: string, other: string): boolean {
  const [a, b] = [[...one], [...other]].sort((x, y) => x.length - y.length);
  if (b.length - a.length > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(a.length === b.length ? i + 1 : i).join("") === b.slice(i + 1).join("");
}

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

// What a time comes to, in minutes: "20 hours" is [1200, 1200]. null when Haq cannot read it.
export function minutesIn(quote: string): [number, number] | null {
  const range = readTime(normalize(quote), normalize(quote));
  return range && Number.isFinite(range[0]) && Number.isFinite(range[1]) ? [range[0], range[1]] : null;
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

// The same time, when the model pointed at nothing. Beside a cancellation only, and only one of them.
// "Do ghante pehle" is also "two hours ago", so without a word for the departure it is asked about.
const DEPARTURE = /\b(?:departure|departing|departs?|take-?\s?off|taking off|flying|udne|chhutne|prasthaa?n|ra?wa+na+|rawa+nagi|ravangi|ch?h?ara?r|orar|urar)\b|उड़ने|छूटने|रवान|प्रस्थान|ছাড়ার|ওড়ার|উড়ার/u;
// "2 ghante pehle", "দুই ঘণ্টা আগে", "two hours earlier" also mean "two hours ago". They count as time
// before departure only when the person's words say that it is counted from the flight: "udaan se 2
// ghante pehle", "two hours earlier than departure". Neither the model nor a cancellation beside them says so.
// "Before", "ahead", "in advance" and "notice" never mean "ago".
const MAY_BE_AGO = /^(?:earlier|p[ae]h[ae]?le|a+ge|agey|पहले|আগে)$/u;
const FROM_WORD = new RegExp(`(?:${DEPARTURE.source}|\\b(?:flight|udaa?n)(?: k[ei]| er)? (?:bharne|time|samay|waqt|wakt|shomoy|somoy)\\b|\\b(?:flight|udaa?n) (?:se|ke|er|r)\\b|\\bflighte?r\\b|(?:फ्लाइट|फ़्लाइट|उड़ान)(?: के)? (?:से|के|भरने|समय|टाइम|वक्त|वक़्त)|(?:ফ্লাইট|উড়ান|বিমান)(?:ের|টার|টির)|\\b(?:nikalne|chalne|jaane) (?=se\\b)|(?:निकलने|चलने|जाने) (?=से))[\\p{L}\\p{M}]*`.normalize("NFC"), "gu");
// "Ghar se nikalne se 2 ghante pehle", "mere jaane se": the person leaving, not the flight.
const MY_LEAVING = /(?:\b(?:ghar|hotel|office|airport|mere|hamare|humare|maine|mai|main|hum)\b|घर|होटल|एयरपोर्ट|हवाई अड्डे|मेरे|हमारे|मैं|हम(?![\p{L}\p{M}]))(?:(?!flight|udaa?n|फ्लाइट|उड़ान).){0,25}$/u;
const LINK = /^(?:s[ei]|k[aei]|er|r|theke|time|samay|waqt|wakt|shomoy(?:er)?|somoy(?:er)?|sirf|bas|keval|theek|thik|kareeb|karib|qareeb|lagbhag|takriban|just|only|exactly|about|around|almost|hardly|barely|poore?|shudhu|matro|pray|prai|mota?muti|kuch|koyek|kichh?u|से|के|का|की|समय|टाइम|वक्त|वक़्त|सिर्फ|सिर्फ़|बस|केवल|ठीक|करीब|क़रीब|लगभग|मात्र|महज|महज़|पूरे|कुछ|থেকে|সময়ের|সময়|মাত্র|শুধু|প্রায়|ঠিক|মোটামুটি|কয়েক|কিছু)$/u;
const THAN_FLIGHT = /^\s*(?:than|to|before)?\s*(?:(?:the|my|our|its|scheduled|planned|flight|flight's) )*(?:departure|departing|take-?\s?off|taking off|it (?:departed|left|flew))\b|^\s*(?:udaa?n|departure|udne|उड़ान|उड़ने) (?:se|से)(?![\p{L}\p{M}])/u;
const isTimeWord = (word: string) => isUnit(word) || /^\d/.test(word) || /^an?$/.test(word) || NUMBER_WORDS.has(word) || romanNumber(word) !== undefined || fractionOf(word) !== undefined;
export function isBeforeDeparture(rawQuestion: string, rawQuote: string): boolean {
  const question = normalize(rawQuestion);
  const quote = normalize(rawQuote);
  if (NOT_TOLD.test(quote)) return true;
  for (let at = question.indexOf(quote); quote && at !== -1; at = question.indexOf(quote, at + 1)) {
    const start = Math.max(...[...question.slice(0, at).matchAll(/[.,;!?।\n]/gu)].map(({ index }) => index + 1), 0);
    const end = at + quote.length;
    const text = question.slice(start, end) + question.slice(end).split(/[.,;!?।\n]/u)[0];
    const word = BEFORE.exec(text.slice(at - start));
    if (!word) continue;
    if (!MAY_BE_AGO.test(word[0])) return true;
    const by = at - start + word.index;
    if (THAN_FLIGHT.test(text.slice(by + word[0].length))) return true;
    const from = word[0] === "earlier" ? undefined : [...text.slice(0, by).matchAll(FROM_WORD)].at(-1);
    if (from && !MY_LEAVING.test(text.slice(0, from.index)) && (text.slice(from.index + from[0].length, by).match(/[\p{L}\p{M}\p{N}.]+/gu) ?? []).every((one) => LINK.test(one) || isTimeWord(one))) return true;
  }
  return false;
}
// What an unclear time is counted from, in an answer that has no time of its own: "counted back from the
// departure time", "আজ থেকে". Leaving home is not the flight.
export const saysFromFlight = (text: string) => {
  const at = [...text.matchAll(FROM_WORD)].at(-1) ?? text.match(/\b(?:before|till|until|to) (?:it|the flight|my flight|we) (?:took off|left|flew|departed)\b|\bbefore (?:the|my) flight\b|\btook off\b/u);
  return !!at && !MY_LEAVING.test(text.slice(0, at.index).split(/[.,;!।]/u).at(-1)!);
};
// The whole message says only that: "counted from the departure time", "flight charar somoy theke". A word
// about the flight inside anything else, such as a request for a letter, is not an answer about the time.
const COUNTED = /^(?:it|it's|its|was|is|were|that|that's|this|the|my|they|i|mean|meant|counted|counting|measured|reckoned|calculated|back|before|from|till|until|to|scheduled|flight|flights|plane|took|off|take|left|flew|exactly|only|itself|of|long|much|time|hi|toh?|yeh?|woh?|eta|ota|sheta|gin\S*|dhor\S*|mane|matlab|udaa?n|यह|ये|वह|वो|ही|तो|मतलब|गिन\S*|फ्लाइट|फ़्लाइट|उड़ान|भरने|এটা|ওটা|সেটা|মানে|ধরে|গুনে|ফ্লাইট\S*|হিসেবে)$/u;
export const saysOnlyFromFlight = (text: string) =>
  DEPARTURE.test(text) || /\b(?:flight|udaa?n)(?: k[ei]| er)? (?:time|samay|waqt|shomoy|somoy)\b|\btook off\b|\bbefore (?:the|my) flight\b|(?:फ्लाइट|फ़्लाइट|उड़ान)(?: के)? (?:समय|टाइम|वक्त)|ফ্লাইটের সময়/u.test(text)
    ? saysFromFlight(text) && (text.match(/[\p{L}\p{M}\p{N}']+/gu) ?? []).every((word) => COUNTED.test(word) || LINK.test(word) || SMALL.test(word) || BEFORE_WORD.test(word) || new RegExp(`^(?:${DEPARTURE.source})\\S*$`, "u").test(word) || /^(?:departure|departing|take-?off)$/.test(word))
    : false;
export const saysAgo = (text: string) => /\bago\b|\b(?:from|since|before) (?:now|today|this moment)\b|\b(?:aaj|aj|abhi|ab|ekhon|ekhan|ajke) (?:se|theke)\b|(?:आज|अभी|अब) से(?![\p{L}\p{M}])|(?:আজ|আজকে|এখন) থেকে/u.test(text);
// The time and nothing else, or only that they were told then: "sirf 2 ghante pehle", "unhone 2 ghante pehle bataya".
const SMALL = /^(?:haan?|ji|yes|it was|they|he|she|unhone|unho|ora|mujhe|hame|hume|me|us|amake|amader|the|airline|ne|tha|thi|hai|gaya|diya|diye|kiya|chhilo|chilo|that|was|were|i|हाँ|हां|जी|उन्होंने|मुझे|हमें|एयरलाइन|ने|था|थी|है|गया|दिया|किया|ওরা|আমাকে|আমাদের|এয়ারলাইন|হ্যাঁ|ছিল|হয়েছিল|হয়েছে)$/u;
export function isTimeAlone(rawQuestion: string, rawQuote: string): boolean {
  const text = normalize(rawQuestion).replace(normalize(rawQuote), " ");
  return !CANCEL.test(text) && !I_TOLD.test(text) && !/\bago\b/.test(text) && (text.match(/[\p{L}\p{M}\p{N}']+/gu) ?? []).every((word) => SMALL.test(word) || LINK.test(word) || TOLD.test(word) || BEFORE_WORD.test(word));
}
// Words for being told. Without a cancellation beside it, a time counts only next to one of these.
const TOLD = /\b(?:told|informed|notified|messaged?|sms|text(?:ed)?|e?mail(?:ed)?|bataya|bataye|batayi|bola|khabar|suchna|soochna|janiyech?h?en?|janalo|janano|bolech?h?en?|bollo)\b|बताया|बोला|सूचना|मैसेज|ख़बर|खबर|জানিয়েছে|জানাল|জানানো|বলেছে|বলল|মেসেজ|খবর/u;
// "Maine unhe do ghante pehle bataya": there the person did the telling.
const I_TOLD = /\b(?:i|we)(?:'ve|'d| have| had)? (?:\w+ )?(?:told|informed|notified|messaged|texted|e?mailed|sent|called)\b|\b(?:maine|mene|humne|hamne)\b|मैंने|मैने|हमने|\b(?:janiyech?h?i|janalam|bolech?h?i|bollam)\b|জানিয়েছি|জানালাম|বলেছি|বললাম/u;
const OTHER_TIME = /\b(?:reach\w*|arriv\w*|book\w*|check-?in|complain\w*|shikayat|obhijog|pahu[a-z]*ch\w*|pou?[nc]h\w*|ago|yesterday|days?|din|weeks?)\b|पहुँच|पहुंच|बुक|शिकायत|दिन|हफ्त|পৌঁছ|পৌছ|বুক|অভিযোগ|দিন|সপ্তাহ/u;
const BEFORE_WORD = /^(?:before|beforehand|prior|earlier|ahead|p[ae]h[ae]?le|a+ge|agey|पहले|আগে)$/u;
// `isAnswer`: Haq has just asked how long before departure it was, so the time needs no other words beside it.
// They were told, by someone else, that it was cancelled. Whoever cancels a flight is not told so.
export const wasTold = (rawQuestion: string) => TOLD.test(normalize(rawQuestion)) && !I_TOLD.test(normalize(rawQuestion)) && !OTHER_TIME.test(normalize(rawQuestion)) && !NEGATION.test(normalize(rawQuestion).replace(DEPARTURE, " "));
export function findNotice(rawQuestion: string, isAnswer = false): { quote: string; isSure: boolean } | null {
  const question = normalize(rawQuestion);
  const found = question.split(/[.;!?।\n]+/u).filter((text) => (isAnswer || CANCEL.test(text) || ((TOLD.test(text) || (DEPARTURE.test(text) && text.trim().split(/\s+/u).length <= 6)) && !I_TOLD.test(text))) && !OTHER_TIME.test(text) && !NOT_DURATION.test(text)).flatMap((text) => {
    const words = [...text.matchAll(/[\p{L}\p{M}\p{N}.]+/gu)];
    return words.flatMap(([word], i) => {
      if (!BEFORE_WORD.test(word) || i < 2 || !isUnit(words[i - 1][0])) return [];
      let from = i - 1;
      while (from > 0 && i - from < 6 && (isUnit(words[from - 1][0]) || /^\d/.test(words[from - 1][0]) || NUMBER_WORDS.has(words[from - 1][0]) || romanNumber(words[from - 1][0]) !== undefined || fractionOf(words[from - 1][0]) !== undefined || /^an?$/.test(words[from - 1][0]))) from--;
      const quote = text.slice(words[from].index, words[i].index + word.length);
      return from < i - 1 && readNotice(question, quote) ? [{ quote, isSure: isBeforeDeparture(text, quote) }] : [];
    });
  });
  return found.length === 1 ? found[0] : null;
}

// Whether the message gives another time before departure than `quote`, which the rule would treat another way.
// "Told 3 hours before departure" in one email and "2 days before departure" in the next: neither is settled.
const OTHER_EVENT = /\b(?:book\w*|reach\w*|arriv\w*|check-?in|complain\w*|shikayat|obhijog|pahu\w*|pou?[nc]h\w*)\b|बुक|पहुँच|पहुंच|शिकायत|বুক|পৌঁছ|পৌছ|অভিযোগ/u;
export function givesOtherNotice(rawQuestion: string, rawQuote: string): boolean {
  const own = readNotice(normalize(rawQuestion), normalize(rawQuote));
  // A bare "5 days before", with nothing else said beside it, tells of nothing by itself.
  const isBare = (text: string, quote: string) => text.replace(quote, " ").split(" ").filter(Boolean).length <= 3;
  if (isBare(normalize(rawQuestion).split(/[.;,!?।\n]+/u).find((text) => text.includes(normalize(rawQuote))) ?? "", normalize(rawQuote))) return false;
  return normalize(rawQuestion).replace(normalize(rawQuote), " ").split(/[.;,!?।\n]+/u).filter((text) => !OTHER_EVENT.test(text)).some((text) => {
    const words = [...text.matchAll(/[\p{L}\p{M}\p{N}.]+/gu)];
    return words.some(([word], i) => {
      if (!BEFORE_WORD.test(word) || i < 2 || !isUnit(words[i - 1][0])) return false;
      const quote = text.slice(words[i - 2].index, words[i].index + word.length);
      const other = isBeforeDeparture(text, quote) ? readNotice(text, quote) : null;
      return other !== null && other !== own && !isBare(text, quote);
    });
  });
}

// "2 ghnta 45 minute": a number and a word Haq cannot read stand before the minutes, so they are
// only part of the time.
const isPartRead = (text: string) => {
  const [, number, word] = text.match(/(\S+)\s+([\p{L}\p{M}]+)\s+\d+\s*(?:m|mins?|minutes?|मिनट|মিনিট)/u) ?? [];
  return !!word && !isUnit(word) && (/^\d+$/.test(number) || NUMBER_WORDS.has(number) || romanNumber(number) !== undefined);
};
const SHORTEST_FLIGHT = 20; // minutes. Anything less was read wrongly

function readCap(question: string, value: unknown): Cap | null {
  for (const { quote, before, after } of findQuotes(question, value)) {
    const near = quote + after.slice(0, 10);
    if (BEFORE.test(near) || NOT_DURATION.test(near) || /day|week|month|mahin|दिन|हफ|महीन|দিন|সপ্তাহ|মাস/u.test(quote)) continue;
    if (isClipped(before, after)) continue;
    if (isPartRead(before + quote)) continue;
    const range = readTime(quote, before + quote + after.slice(0, 14));
    if (!range || range[1] < SHORTEST_FLIGHT) continue;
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
  const cause = readCause(question, raw)?.kind;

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
    extraordinary: cause === "beyond",
    ...((cause === "unclear" || cause === "denied") && { causeUnclear: true as const }),
  };
}

// ---------- What happened ----------

// "maybe" is a cancellation that may still come. "other" is something else that was cancelled, such
// as a meal. "unrelated" is not about a flight. "unclear" means the model's label and the person's
// words do not agree, so Haq asks. null: this message does not say.
export type Event = "cancelled" | "maybe" | "delay" | "denied" | "passenger" | "not" | "other" | "unrelated" | "unclear" | null;

const words = (pattern: RegExp) => pattern.source;
const FLIGHT_NOUN = /flights?|plane|प्लेन|প্লেন|फ्लाइट|फ़्लाइट|उड़ान|विमान|ফ্লাইট|বিমান/u;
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

// "I cancelled it", "मुझे कैंसिल करनी है", "ami batil korechi": the person did it, or wants to. Someone
// else named as doing it, or "it got cancelled", is not that.
const CANCELS_EN = /\b(?:i|we)(?:'ve|'d)?(?: (?:have|had|just|then|already|also|only|myself|ourselves|want|wanted|need|needed|to|would|like|decided|will|might|may|am|are|was|were|going|can|could|must|should|did))*(?: not)? cancel|\b(?:do|can|could|should|may) i cancel|\bcancel\S*(?: \S+){0,4}? (?:myself|ourselves)\b/u;
const CANCELS_IN = new RegExp(`(?:\\b(?:maine|mene|maene|humne|hamne|khud)\\b|मैंने|मैने|हमने|खुद|ख़ुद).*(?:${CANCEL.source})\\S* (?:kar|kr|ki|kiya|kara|karwa|कर|की|किया|करा|करवा)|(?:${CANCEL.source})\\S* (?:karn[aie]|karwan[aie]|karan[aie]|करन|करवान|करान|korte chai|kore ?(?:diyech?h?i|dilam)|korech?h?i|korlam|korbo|korate|করতে চাই|করে ?(?:দিয়েছি|দিলাম)|করেছি|করলাম|করব|করাতে|করিয়েছি)`.normalize("NFC"), "u");
const BY_ANOTHER = /(?<!\b(?:mai|main|hum|ham))\s(?:ne|ने)\s(?!.*\b(?:maine|humne)\b)/u;
const clausesIn = (question: string) => question.split(/[.,;!।\n]+|\s(?:so|and|but|because|then|aur|lekin|और|लेकिन|कि|kintu|ar|কিন্তু|আর)\s/u);
const cancelsIt = (text: string) => CANCELS_EN.test(text) || (CANCELS_IN.test(text) && !BY_ANOTHER.test(text));

// Who cancelled, from the words alone.
//   airline    the airline did it, by name or as "they"
//   happened   it was cancelled. Said of a flight, that is the airline's doing: a passenger cancels a ticket
//   passenger  the person did it, or wants to
//   unclear    "cancelled my flight", "cancel kar di", "my agent cancelled it": it may be either, so Haq asks
// null: the words do not settle it either way, such as a bare "flight cancel". Then the model's label has
// to agree with them. The model never decides it against the words.
export type Canceller = "airline" | "happened" | "passenger" | "unclear" | null;
const CARRIER = "indigo|air india(?: express)?|akasa(?: air)?|spice ?jet|star air|fly ?91|vistara|airlines?|airways|company|carrier|इंडिगो|एयर इंडिया(?: एक्सप्रेस)?|[अआ]कासा(?: एयर)?|स्पाइसजेट|स्टार एयर|एयरलाइंस|एयरलाइन|एयरलाइन्स|कंपनी|ইন্ডিগো|এয়ার ইন্ডিয়া(?: এক্সপ্রেস)?|আকাসা(?: এয়ার)?|স্পাইসজেট|স্টার এয়ার|এয়ারলাইন্স|এয়ারলাইন|কোম্পানি";
const STEM = `(?:${CANCEL.source})[\\p{L}\\p{M}]*`;
const IT_HAPPENED = new RegExp([
  `\\b(?:was|were|is|are|been|being|got|gets|getting|stands|stood)(?: \\w+){0,2}? cancell?ed\\b`,
  `\\bflights?\\b(?: [^\\s.,;?!]+){0,7}? cancell?ed\\b(?! (?:my|our|the|it|his|her)\\b)`, `\\bcancell?ed flight\\b`, `\\bcancell?ation of (?:my|our|the) (?:\\S+ ){0,2}?flight`,
  `${STEM} (?:bhi |भी |o |ও )?(?:ho|hui|hua|hue|हो|हुई|हुआ|हुईं|हुए|hoy\\w*|hol[oe]?|holo|hoech\\w*|হয়\\p{M}*[\\p{L}\\p{M}]*|হল|হলো)(?![\\p{L}\\p{M}])`,
  // "रद्द कर दी गई", "cancel kar di gayi", "batil kora hoyeche": it was done, without saying by whom.
  `${STEM} (?:(?:kar|kr|कर) ?(?:di|diya|diye|dee|दी|दिया|दिए)|ki|kiya|kiye|की|किया|किए) (?:ga?yi|ga?ya|ga?ye|gai|jaa? ch?uk\\w*|गई|गयी|गया|गए|गये|जा चुक\\S*)(?![\\p{L}\\p{M}])`,
  `${STEM} ?(?:kore (?:dey?oa|dewa)|kora|করে (?:দেওয়া|দেয়া)|করা) (?:hoy\\w*|hoech\\w*|holo?|হয়\\S*|হল|হলো)(?![\\p{L}\\p{M}])`,
  // Bengali puts who did it in the verb, and this ending is never "I".
  `${STEM} (?:kore ?|করে ?)?(?:diyech?h?en?|dieche|dilo|korlo|korech?h?en?|দিয়েছে|দিয়েছেন|দিল|করল|করেছে|করেছেন)(?![\\p{L}\\p{M}])`,
].join("|").normalize("NFC"), "u");
const WITHOUT_ANYONE = new RegExp(`^(?:(?:so|and|but|just|also|already|now|then|had|have|recently|suddenly|yesterday|today|last (?:night|week|minute)|hi|hello|sorry|please) ){0,4}cancell?ed (?:my|our|the)\\b|${STEM} (?:kar|kr|कर) ?(?:di|diya|dia|diye|दी|दिया)(?![\\p{L}\\p{M}])|${STEM} (?:ki|kiya|की|किया)(?: (?:hai|thi|है|थी))?$`.normalize("NFC"), "u");
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
// "I did not cancel it": that says who it was not.
const I_DID_NOT = /(?:\b(?:not|never)|n't)(?: \w+){0,2}? cancel|\b(?:cancel|radd)\S* nah?in?\b|\bnah?in? (?:cancel|radd)|(?:नहीं|नही) (?:कैंसिल|कैंसल|रद्द)|(?:कैंसिल|कैंसल|रद्द) (?:नहीं|नही)|\bkori ?ni\b|করিনি|করি নি/u;
// Whoever else may cancel a ticket: whoever booked it, whoever the person works for, a relative. The word
// itself, and not "my agent's" or "to my agent".
const OTHERS = idea("(?:travel |tour |booking |ticket )?(?:agents?|agency|agencies|operators?|desk|planner|portal|site|website|app|platform)|makemytrip|mmt|goibibo|cleartrip|yatra|ixigo|easemytrip|booking\\.com|expedia|office|employer|boss|manager|secretary|assistant|admin|hr|colleague|college|school|institute|organi[sz]ers?|client|friend|husband|wife|brother|sister|father|mother|son|daughter|uncle|aunt|cousin|parents|family|dost|bhai|behen|behan|pati|patni|papa|mummy|beta|beti|bondhu|dada|didi|bon|baba|shami|stri|chhele|meye|sasur|saas|shoshur|shashuri|chacha|chachi|mama|mami|kaka|kaki|mashi|pishi|jamai|bou|boudi|malik|sir",
  "एजेंट|एजेंसी|दफ़्तर|दफ्तर|ऑफ़िस|ऑफिस|बॉस|मैनेजर|पोर्टल|दोस्त|भाई|बहन|पति|पत्नी|पिताजी|पापा|बेटे|बेटी|এজেন্ট|এজেন্সি|অফিস|বস|ম্যানেজার|পোর্টাল|বন্ধু|ভাই|বোন|স্বামী|স্ত্রী|দাদা|দিদি|বাবা|ছেলে|মেয়ে|শ্বশুর|শাশুড়ি|কাকা|মামা|মাসি|পিসি|জামাই|বৌদি|মালিক|স্যার");
const MY_COMPANY = /\b(?:my|our|meri|mere|hamari|apni|amar|amader) (?:own )?(?:company|firm)\b|(?:मेरी|हमारी|अपनी) कंपनी|(?:আমার|আমাদের) কোম্পানি/gu;
const OF_AIRLINE = "(?:'s|s'| k[aei]| er| r|র|ের| का| के| की)? ?(?:office|staff|people|team|counter|desk|website|app|agents?|log\\w*|ऑफिस|ऑफ़िस|स्टाफ|लोग\\S*|অফিস|লোক\\S*)(?![\\p{L}\\p{M}])";
const SAYS_SO = /\b(?:said|says|told|tells|informed|called|messaged|bola|bataya|bollo|bolech?h?e|janalo|janiyech?h?e)\b|बोला|बताया|कहा|বলল|বলেছে|জানাল|জানিয়েছে/u;
const PASSIVE = /\b(?:was|were|is|are|been|being|got|get|gets|getting|stands|stood)(?: \w+){0,2} $/u;
// Whether the words name somebody other than the airline as the one who did it, however far from the verb.
function isByOther(text: string, names: string): boolean {
  const plain = ` ${text} `.replace(MY_COMPANY, " office ").replace(new RegExp(`(?<![\\p{L}\\p{M}])(?:${names})${OF_AIRLINE}`.normalize("NFC"), "gu"), " airline ").replace(/\s+/gu, " ").trim();
  const verb = [...plain.matchAll(new RegExp(STEM, "gu"))].at(-1);
  if (!verb) return false;
  const [before, after] = [plain.slice(0, verb.index), plain.slice(verb.index + verb[0].length)];
  const isAirline = (who: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${names}|they|them)(?![\\p{L}\\p{M}])`.normalize("NFC"), "u").test(who);
  // "Cancelled by my agent", "agent ke zariye cancel hui".
  const by = after.match(/^ by ((?:\S+ ?){1,5})/u)?.[1] ?? before.match(/((?:\S+ ){1,3})(?:ke (?:dwara|zariye|through)|er (?:madhyome|maddhome)|के (?:द्वारा|ज़रिए|जरिए)|দ্বারা|এর মাধ্যমে)(?![\p{L}\p{M}])/u)?.[1];
  if (by) return OTHERS.test(by) || (!isAirline(by) && /\b(?:my|our)\b/.test(by));
  // Hindi marks whoever did it: "agent ne". What stands right before "ne" is who.
  const ne = [...before.matchAll(/(?<=^|\s)((?:\S+ ){1,3})(?:ne|ने)(?=\s)/gu)].at(-1);
  // "Bhai, IndiGo ne": the word right before "ne" is who, and a "bhai" before that is only being spoken to.
  // Anybody Haq does not know is somebody else too, and is asked about.
  if (ne && (new RegExp(`(?<![\\p{L}\\p{M}])(?:${names})(?: (?:k[aei]|का|के|की|wal\\S*|वाल\\S*|log\\S*|लोग\\S*|express|airlines?))* ?$`.normalize("NFC"), "u").test(before.slice(0, ne.index + ne[1].length)) || DOER_ME.test(ne[1].trim().split(" ").at(-1)!))) return false;
  if (ne) return !SAYS_SO.test(before.slice(ne.index + ne[0].length));
  // English: "my agent cancelled my flight". Something was done to a thing, and nobody known did it.
  if (/^cancell?ed$/.test(verb[0]) && !PASSIVE.test(before)) {
    if (OTHERS.test(before) && !new RegExp(`(?:${names}|they)(?: \\w+){0,2} $`, "u").test(before) && !(/'s (?:\S+ )*$/.test(before) && !OTHERS.test(before.slice(before.lastIndexOf("'s ") + 3))) && !new RegExp(`(?:${FLIGHT_NOUN.source})\\S* $`, "u").test(before)) return true;
    return /^ (?:my|our|the|it|this|that)\b/.test(after) && /\b(?:my|our|the) [\w']+(?: [\w']+){0,3} $/.test(before) && !isAirline(before) && !FLIGHT.test(before);
  }
  // Bengali: the verb says that it was somebody else, and the word for who has no ending.
  if (!/^ ?(?:kore|korlo|korech?h?|diye|dilo|করে|করল|করেছ|দিয়েছ|দিল)/u.test(after)) return false;
  const words = before.trim().split(" ");
  return words.some((word, i) => OTHERS.test(word.replace(/(?:টা|টি|রা|ই)$/u, "")) && !/(?:ের|র|কে)$/u.test(word) && !/^(?:er|r|ke|der|theke|o)$/.test(words[i + 1] ?? "") && !SAYS_SO.test(words.slice(i + 1).join(" ")));
}
// `isAlone`: nobody else who might have cancelled is spoken of anywhere in the message.
function whoIn(text: string, names: string, isAlone = false): Canceller {
  text = text.replace(new RegExp(`(?<![\\p{L}\\p{M}])(?:${names})${OF_AIRLINE}`.normalize("NFC"), "gu"), "airline");
  if (cancelsIt(text)) return I_DID_NOT.test(text) ? null : "passenger";
  if (isByOther(text, names)) return "unclear";
  const by = [
    `(?<![\\p{L}\\p{M}])(?:${names}|they|he|she)(?:'ve|'d)?(?: (?:has|have|had|just|then|also|again|already|now|even|suddenly|simply|both|all|ne|\\w+ly))* ${STEM}`,
    `cancel\\w* by (?:the |an? |my )?(?:${names}|them)`,
    `(?<![\\p{L}\\p{M}])(?:(?:${names})(?: ?(?:wal\\w+|वाल\\S+))? ?(?:ne|ने)|unh?[ao]?n?ho?n?ne|उन्होंने|उन्होने|इन्होंने)(?![\\p{L}\\p{M}])(?: \\S+)*? ${STEM}`,
    `(?<![\\p{L}\\p{M}])(?:ora|ওরা|তারা)(?![\\p{L}\\p{M}])(?: \\S+)*? ${STEM}`,
    // Bengali: whoever does it has no ending. "Akasa amar flight batil koreche" says that Akasa did. "Akasar flight"
    // and "Akasa flight ta" only say whose flight it is.
    `(?<![\\p{L}\\p{M}])(?:${names})(?:i|ই)?(?! (?:er|r|(?:flight|plane) ?t[ai]|(?:ফ্লাইট|বিমান)(?:টা|টি|টাই|টিই))(?![\\p{L}\\p{M}]))(?: (?:airlines?|express|এয়ারলাইন্?স?))?(?: \\S+)*? ${STEM} (?:kore ?|করে ?)?(?:diyech?h?en?|dieche|dilo|korlo|korech?h?en?|দিয়েছে|দিয়েছেন|দিল|করল|করেছে|করেছেন)(?![\\p{L}\\p{M}])`,
  ];
  const did = "(?:kore ?|করে ?)?(?:diyech?h?en?|dieche|dilo|korlo|korech?h?en?|দিয়েছে|দিয়েছেন|দিল|করল|করেছে|করেছেন)(?![\\p{L}\\p{M}])";
  by.push(
    // "The flight was cancelled on Akasa's part": "ki taraf se", "ke dwara", "er torof theke", "এর পক্ষ থেকে".
    `(?<![\\p{L}\\p{M}])(?:${names})(?:r|র|ের)? ?(?:(?:k[aei]|er|r|का|की|के|এর) )?(?:(?:taraf|or) se|dwara|zariye|torof(?:e| theke)|pokkho theke|(?:तरफ|तरफ़|ओर) से|द्वारा|তরফে|(?:তরফ|পক্ষ) থেকে|দ্বারা)(?: \\S+)*? ${STEM}`,
    // Who did it may stand last: "flight cancel kar di IndiGo ne", "ফ্লাইট বাতিল করে দিয়েছে ইন্ডিগো".
    `${STEM} (?:(?:kar|kr|कर) ?)?(?:di|diya|dee|ki|kiya|दी|दिया|की|किया)(?: (?:hai|thi|है|थी))? (?:${names})(?: (?:airlines?|wal\\w+|वाल\\S+))? ?(?:ne|ने)(?![\\p{L}\\p{M}])`,
    `${STEM} ${did} (?:${names})(?:i|ই)?$`,
  );
  // "SpiceJet flight ta batil koreche": the verb says that somebody did it, and SpiceJet is the only one there is.
  if (isAlone) by.push(`(?<![\\p{L}\\p{M}])(?:${names})(?:i|ই)?(?: (?:airlines?|express|এয়ারলাইন্?স?))? (?:(?:flight|plane) ?t[ai]|(?:ফ্লাইট|বিমান)(?:টা|টি|টাই|টিই))(?: \\S+){0,3}? ${STEM} ${did}`);
  if (new RegExp(by.join("|").normalize("NFC"), "u").test(text)) return "airline";
  if (IT_HAPPENED.test(text)) return "happened";
  return WITHOUT_ANYONE.test(text) ? "unclear" : null;
}
// "Called off", "scrapped", "withdrew": the same act as "cancelled" when it is done to a flight, so the same grammar
// says who did it. The verb is put in its plain form, and nothing else in the sentence is touched. "Band kar di",
// "বন্ধ করে দিয়েছে" (closed, stopped) may be something else, so there Sarvam has to call it a cancelled flight too.
const OFF = /\b(call|called|calling) ((?:(?:it|the|my|our) (?:\w+ ){0,3}?)?)off\b/gu;
const SCRAPS = /\b(scrap|scrub|nix|bin|ax|axe|shelv|annul|withdr)(ped|ping|bed|ned|ed|d|led|awn|ew)\b/gu;
const STOPPED = /\b(?:band|bondho)(?= (?:kar|kr|ki|kor|kore))|बंद(?= (?:कर|की|किया))|বন্ধ(?= কর)|\bhata(?= (?:di|diya))|हटा(?= (?:दी|दिया))/gu;
const FLIES = new RegExp(`${FLIGHT_NOUN.source}`, "u");
export function plainCancel(text: string, raw: Record<string, unknown> = {}): string {
  if (CANCEL.test(text) || !FLIES.test(text) || OTHERWISE.test(text)) return text;
  const plain = text.replace(OFF, (_, verb: string, thing: string) => `${verb === "call" ? "cancel" : verb === "calling" ? "cancelling" : "cancelled"} ${thing}`.trim()).replace(SCRAPS, (word) => (word.endsWith("ing") ? "cancelling" : "cancelled"));
  return plain === text && raw.event === "flight_cancelled" && raw.cancelledBy !== "passenger" ? text.replace(STOPPED, "cancel") : plain;
}
// `question` is the whole message, or a whole part of one: what a cut-out piece seems to say is no evidence.
export function whoCancelled(asked: string, raw: Record<string, unknown> = {}): Canceller {
  const question = plainCancel(asked, raw);
  const airline = findQuotes(question, raw.airlineQuote)[0]?.quote ?? nameIn(question);
  const names = airline ? `${CARRIER}|${escaped(airline)}` : CARRIER;
  const clauses = clausesIn(question).filter((text) => CANCEL.test(text));
  const isAlone = !OTHERS.test(question.replace(new RegExp(`(?<![\\p{L}\\p{M}])(?:${names})${OF_AIRLINE}`.normalize("NFC"), "gu"), " ")) && !DOER_ME.test(question.replace(/\b(?:amar|amader|amra|my|our)\b|আমার|আমাদের|আমরা/gu, " "));
  // "Maybe the airline cancelled it", "did IndiGo cancel it?", and what the airline says of somebody else: named,
  // and not stated. Then who it was is still open, whoever is named.
  let from = 0;
  const said = clauses.map((text) => {
    const start = question.indexOf(text, from);
    from = start + text.length;
    const who = whoIn(text, names, isAlone);
    const [verb] = text.match(new RegExp(STEM, "u")) ?? [];
    const at = start + (verb ? text.indexOf(verb) : 0);
    const isOpen = who === "airline" || who === "passenger" ? doubtAt(question, at, at + (verb ?? text).length) !== null : false;
    return { text, who: isOpen || (who === "passenger" && isTheirWord(question.slice(0, at), names)) ? ("unclear" as const) : who, isOpen };
  });
  if (said.some(({ isOpen }) => isOpen) && !said.some(({ who }) => who === "airline" || who === "passenger")) return "unclear";
  const own = said.filter(({ who }) => who === "passenger");
  const theirs = said.find(({ who }) => who === "airline") ?? said.find(({ who }) => who === "happened");
  // "IndiGo cancelled my flight, so I cancelled the hotel": what they did themselves is another thing.
  if (own.length && theirs) return own.every(({ text }) => !MAY_BE_FLIGHT.test(text)) ? theirs.who : "unclear";
  if (own.length) return "passenger";
  // "My agent cancelled it" beside "so it was cancelled": who did it is still a question.
  const isOther = said.some(({ text, who }) => who === "unclear" && isByOther(text, names) && MAY_BE_FLIGHT.test(text) && !NEGATION.test(text));
  if (theirs?.who === "airline" && isDisputed(question, names)) return "unclear";
  if (theirs?.who === "airline" && isOther) return "unclear"; // "the airline says my agent did, and my agent says they did"
  const found = theirs?.who === "happened" && said.some(({ text, who }) => who === "unclear" && isByOther(text, names)) ? "unclear" : (theirs?.who ?? said.find(({ who }) => who === "unclear")?.who ?? null);
  // The model saw somebody else do it. That is never enough to say who, but it is enough to ask.
  return raw.cancelledBy === "someone_else" && found !== "airline" ? "unclear" : found;
}
// "The airline says I cancelled it": its word, and not the person's.
const isTheirWord = (before: string, names: string) =>
  new RegExp(`(?<![\\p{L}\\p{M}])(?:${names}|they)(?![\\p{L}\\p{M}])(?: \\S+){0,2}? (?:says?|said|saying|claims?|claimed|claiming|insists?|(?:told|tells) me (?=that |i |my )|bol\\w*|keh\\w*|kah\\w*|कह\\S*|बोल\\S*|बता\\S*|বল\\S*|জানা\\S*)(?![\\p{L}\\p{M}])[^.;!?।\\n]*$`.normalize("NFC"), "u").test(before);
// "IndiGo cancelled it, but the airline denies it".
const isDisputed = (question: string, names: string) =>
  new RegExp(`(?<![\\p{L}\\p{M}])(?:cancel|batil|radd|रद्द|বাতিল)[^.;!?।\\n]*(?:but|par|lekin|kintu) (?:the )?(?:${names}|they) (?:deny|denies|denied|disputes?)(?: (?:it|this|that|cancel\\S*))?(?=[.,;!?]|$)`.normalize("NFC"), "u").test(question);
// The person says, in this very message, that they do not know who it was.
export const doubtsCanceller = (rawQuestion: string) => {
  const question = plainCancel(normalize(rawQuestion));
  const [verb] = question.match(new RegExp(STEM, "u")) ?? [];
  const at = verb ? question.indexOf(verb) : -1;
  return at >= 0 && doubtAt(question, at, at + verb!.length) === "strong" && whoCancelled(question) === "unclear";
};
const MAY_BE_FLIGHT = new RegExp(`${FLIGHT.source}|\\b(?:tickets?|bookings?|it|that|this|trip|return|seat|use|isko|usko|eta|ota|seta)\\b|टिकट|बुकिंग|उसे|इसे|वह|টিকিট|বুকিং|সেটা|ওটা|এটা`, "u");
export const cancelsThemselves = (question: string) => whoCancelled(question) === "passenger";
// The answer to "did the airline cancel the flight itself?", in the person's own words: "they did", "it was
// Akasa's doing, not mine", "airline walon ne ki, maine nahi". Each piece counts only when every word in it
// is about who did it, so that "Akasa refused" is no answer to this. `isOnly`: the message says nothing else.
export type Doer = "airline" | "passenger" | "other";
const DOER_ME = idea("i|me|we|us|mine|my|myself|our|ours|maine|mene|humne|hamne|mera|meri|mere|khud|ami|amra|amar|nije|nijei", "मैंने|मैने|हमने|मेर[ाीे]|खुद|ख़ुद|আমি|আমরা|আমার|নিজে");
const DOER_THEM = idea("they|them|their|theirs|unhone|unho|unhonne|unka|unki|unke|ora|orai|oder|tara", "उन्होंने|उन्होने|उनक[ाीे]|ওরা|ওদের|তারা");
const DOING = idea("did|done|do|doing|does|happened|hua|hui|hoyech?h?e|holo|fault|decision|decided|call|move|mistake|side|end|part|cancel[a-z]*|ki|kiya|kari|kari thi|kar di|kaam|galti|faisla|taraf|torof|korech?h?e|korech?h?i|korlo|korlam|korech?h?ilo|korech?h?ilam|diyech?h?e|diyech?h?i|dilo|kaj|dosh|siddhanto|batil|radd", "हुआ|हुई|হয়েছে|किया|की(?=\\s|$)|कर दी|तरफ|काम|गलती|फैसला|कैंसिल|रद्द|করেছ[\\p{L}\\p{M}]*|করল|করলাম|দিয়েছ[\\p{L}\\p{M}]*|তরফ|কাজ|দোষ|সিদ্ধান্ত|বাতিল");
const DOER_FILL = /^(?:it|its|was|were|is|the|that|this|yes|no|by|of|from|on|at|a|an|who|which|one|and|only|just|entirely|totally|all|actually|really|itself|themselves|has|have|had|own|to|toh|so|flight|flights|flighta|ticket|haan|haa|ha|ji|nahi|nahin|na|hi|bhi|ne|ka|ke|ko|se|thi|tha|hai|di|diya|kar|kr|yeh|ye|woh|wo|wal[a-z]*|log[a-z]*|e|r|er|ta|ti|theke|kore|eta|ota|chilo|chhilo|हाँ|हां|जी|नहीं|नही|यह|ये|वह|वो|ही|भी|ने|का|के|को|से|थी|था|है|दी|दिया|कर|तो|वाल\S*|लोग\S*|फ्लाइट|फ़्लाइट|उड़ान|হ্যাঁ|না|নি|নয়|ই|টা|টি|এটা|ওটা|সেটা|থেকে|করে|ছিল|ফ্লাইট|ফ্লাইটটা|ফ্লাইটটি|not|never|didn't|wasn't|n't|noy|nai|ni|korini|নয়|করিনি)$/u;
const DENIES = /\b(?:not|never|nah?in?|noy|nai|ni|na|korini)\b|n't\b|नहीं|नही|(?:^|\s)(?:না|নয়|নি|নয়)(?=\s|$)|করিনি/u;
const DOER_CUT = /[.,;!।\n]+|\s(?:and|but|so|because|aur|lekin|magar|kintu|ar|और|लेकिन|मगर|আর|কিন্তু)\s|\s(?=not (?:me|mine|i|my|by|us|the)\b)|(?<=(?:ki|kiya|thi|hai|की|किया|थी|है)) (?=(?:maine|mene|humne|मैंने|मैने|हमने)(?:\s|$))|(?<=(?:korech?h?e|করেছে)) (?=(?:ami|আমি)(?:\s|$))/u;
export function readDoer(rawQuestion: string): { who: Doer | null; denied: Doer[]; isOnly: boolean } {
  const none = { who: null, denied: [], isOnly: false };
  const text = normalize(rawQuestion);
  if (/\?\s*$/.test(rawQuestion) || text.split(" ").length > 30 || POSSIBLE.test(text)) return none;
  if (isTheirWord(text, CARRIER) && !/^(?:no|nahi|na)\b/.test(text)) return none; // what the airline says is no answer of the person's
  if (isDisputed(text, CARRIER)) return none;
  const said = new Set<Doer>();
  const denied = new Set<Doer>();
  let isOnly = true;
  const named: Doer[] = []; // "the airline, not me": a name alone, which counts when all the rest is about the same thing
  const pieces = text.split(DOER_CUT).map((one) => one.trim()).filter((one) => /[\p{L}\p{N}]/u.test(one));
  if (pieces.length > 30) return none; // more pieces than the 30 words above: "1,1,1,1". No answer, and slow to read
  let from = 0;
  for (const piece of pieces) {
    const start = text.indexOf(piece, from);
    from = start + piece.length;
    // "I think they did", "the airline or my agent, not sure": nobody is named for certain.
    if (doubtAt(text, start + piece.length - 1, start + piece.length) !== null) return none;
    // An ending written onto the name: "Akasa's", "এয়ার ইন্ডিয়াই".
    const plain = ` ${piece} `.replace(MY_COMPANY, " office ").replace(new RegExp(`(?<![\\p{L}\\p{M}])(?:${CARRIER})(?:'s|s'|i|ই|ের|র)?(?![\\p{L}\\p{M}])`.normalize("NFC"), "gu"), " @ ").replace(/'s?(?=\s)/gu, " ").replace(/\s+/gu, " ").trim().replace(new RegExp(OTHERS.source, "gu"), "#");
    const isOther = plain.includes("#");
    const isAirline = plain.includes("@") || DOER_THEM.test(plain);
    const byThemselves = isOther || isAirline ? plain.replace(/(?<![\p{L}\p{M}])(?:khud|nijei?|খুদ|खुद|ख़ुद|নিজেই?)(?![\p{L}\p{M}])/gu, " ") : plain;
    const isMe = DOER_ME.test(isOther ? byThemselves.replace(/\b(?:my|our|mere|meri|mera|amar|amader)\b|मेर[ाीे]|हमार[ाीे]|আমার|আমাদের/gu, " ") : byThemselves);
    const isKnown = plain.split(" ").every((word) => word === "@" || /^[^\p{L}\p{N}]+$/u.test(word) || DOER_FILL.test(word) || DOER_ME.test(word) || DOER_THEM.test(word) || DOING.test(word) || word.startsWith("#"));
    const is: Doer[] = [...(isAirline && !isOther ? ["airline" as const] : []), ...(isMe ? ["passenger" as const] : []), ...(isOther ? ["other" as const] : [])];
    if (isKnown && is.length === 1 && (DOING.test(plain) || pieces.length === 1 || DENIES.test(plain) || said.size > 0)) (DENIES.test(plain.replace(/^(?:no|nahi|nahin|na|नहीं|नही|না) /u, "")) ? denied : said).add(is[0]);
    else if (isKnown && is.length === 1) named.push(is[0]);
    else if (isKnown && !is.length) continue; // "yes", "it was cancelled"
    else {
      const who = CANCEL.test(piece) ? whoCancelled(piece) : null;
      if (who === "airline" || who === "passenger") said.add(who);
      else if (who === "unclear" && isByOther(piece, CARRIER)) said.add("other");
      else isOnly = false;
    }
  }
  if (isOnly && denied.size) for (const one of named) said.add(one);
  // "Not mine, but the airline's" says one thing. Two who did it say nothing Haq can use.
  return { who: said.size === 1 ? [...said][0] : null, denied: [...denied], isOnly: isOnly && said.size < 2 };
}
export const mayStillHappen = (question: string) => POSSIBLE.test(question) || MAY_SCRAP.test(question);
// "They rejected it", "the fare came back": what became of a claim. The model has called both a cancellation.
const isNewsOnly = (question: string) => !CANCEL.test(question) && !ANOTHER_WAY.test(question) && (isRefusal(question) || isRefund(question));

const plainQuote = (quote: string, raw: Record<string, unknown>) => plainCancel(`flight ${quote}`, raw).slice(7);
// Code and model have to agree before anything counts as a cancelled flight.
// "Cancelled my flight meal", "flight ka khana cancel kar diya": something that belongs to the flight. What may follow
// "flight" without naming such a thing is a short, closed list (when, where, how), so a word that is not on it makes
// Haq ask. A needless question is better than an amount that is not owed.
const AFTER_FLIGHT = /^(?:to|from|on|at|in|of|no|number|for|by|with|without|was|is|has|had|got|which|that|and|but|so|or|as|if|when|while|because|due|after|before|since|then|again|also|too|already|just|only|even|today|yesterday|tomorrow|tonight|last|this|next|same|right|now|early|late|back|off|out|only|once|twice|today's|a|an|the|my|our|i|we|they|he|she|it|\w+ly|\d\S*|one|two|three|four|five|six|seven|eight|nine|ten|twelve|half|less|more|about|around|barely|hours?|minutes?|days?|maybe|perhaps|probably|possibly|apparently|morning|evening|night|afternoon|(?:mon|tues|wednes|thurs|fri|satur|sun)day|ai|ix|6e|qp|sg|s5|ne|ko|se|ta|ti|hi|bhi|kal|aaj|aj|kar|kr|kore|cancel\w*|between|via|scheduled|departing|leaving|going|operated|at)$/u;
const TIMED = /\d|\b(?:pehle|pahle|age|aage|din|time|samay|somoy|departure|ghant\w*|ghont\w*|minut\w*|baad|por)\b|पहले|दिन|समय|घंट|मिनट|बाद|আগে|দিন|সময়|ঘণ্টা|ঘন্টা|মিনিট|পর/u;
const OF_FLIGHT = new RegExp(`(?:${words(FLIGHT_NOUN)})(?:'s |(?:র|ের) | (?:ka|ki|ke|er|r|का|की|के|এর|র) )((?:[^\\s.,;।?!]+ ){1,3}?)(?:(?:${CARRIER})(?: (?:ne|ने))? )?(?:${words(CANCEL)})`.normalize("NFC"), "u");
function isPartOfFlight(question: string): boolean {
  const said = clausesIn(question).filter((text) => CANCEL.test(text) && BARE_FLIGHT.test(text));
  return said.length > 0 && said.every((text) => {
    const [, next] = text.match(/\bcancel\w* (?:\S+ ){0,4}?(?:flight|plane)(?:'s)? ([^\s.,;?!]+)/u) ?? [];
    const [, between] = text.match(OF_FLIGHT) ?? [];
    return (!!next && /^[a-z]/.test(next) && !AFTER_FLIGHT.test(next) && !nameIn(next) && !placesIn(next).length) || (!!between && !TIMED.test(between));
  });
}
export function readEvent(rawQuestion: string, given: Record<string, unknown>): Event {
  const event = eventIn(rawQuestion, given);
  return event === "cancelled" && isPartOfFlight(plainCancel(normalize(rawQuestion), given)) ? "unclear" : event;
}
function eventIn(rawQuestion: string, given: Record<string, unknown>): Event {
  const question = plainCancel(normalize(rawQuestion), given);
  // What the model points at has to be found in the same words.
  const raw = question === normalize(rawQuestion) ? given : { ...given, ...Object.fromEntries(["cancelQuote", "cancelledThing"].filter((key) => typeof given[key] === "string").map((key) => [key, plainQuote(normalize(String(given[key])), given)])) };
  const { event } = raw;
  if (event !== undefined && isNewsOnly(question)) return null;
  const who = whoCancelled(question, raw);
  // "It was cancelled" does not say by whom, in any language, and neither does Sarvam's label: then Haq asks.
  const isPlain = who === "airline" && isFlightNamed(question, raw) && !POSSIBLE.test(question) && !NOT_CANCELLED.test(question);
  if (raw.cancelledBy === "passenger" || event === "passenger_cancelled") {
    // Who did it has to be in the words. The label alone never says that the person did it.
    if (who === "passenger" || BY_THEMSELVES.test(question)) return "passenger";
    if (!CANCEL.test(question)) return findQuotes(question, raw.cancelQuote).length ? "unclear" : null;
    return readGround(question, raw) || isSomethingElse(question, raw) ? "other" : isPlain ? "cancelled" : "unclear";
  }
  const isLate = event === "flight_delayed" ? "delay" : event === "boarding_denied" ? "denied" : null;
  if (NOT_CANCELLED.test(question) || NOT_SCRAPPED.test(question)) return isLate ?? "not";
  if (readGround(question, raw) || isSomethingElse(question, raw)) return "other"; // whatever the model calls it

  const possible = POSSIBLE.test(question) || MAY_SCRAP.test(question);
  const said = saysCancelled(question, raw);
  const thing = findQuotes(question, raw.cancelledThing)[0]?.quote;
  // Sometimes the model points at "cancelled" itself. That names no other thing.
  // "IndiGo cancelled mine", with how long before or how long it takes, can only be a flight.
  const isMine = !!thing && MINE.test(thing) && namesFlight(question, raw) && [raw.noticeQuote, raw.durationQuote].some((quote) => findQuotes(question, quote).length > 0);
  const isFlight = !thing || ONLY_CANCELLED.test(thing) || isMine || isOnThem(question, raw, thing) || isRoute(question, raw, thing) || isFlightItself(thing);
  if (event === undefined) return !said ? null : possible ? "maybe" : !isFlight ? "other" : who === "airline" || isSaidOfAirline(question, raw) ? "cancelled" : "unclear"; // an old record
  // "I cancelled my flight" is the person's own word, whatever the model calls it.
  if (who === "passenger" && !raw.noticeQuote && (event === "flight_cancelled" || (said && !event))) return "passenger";
  if (event === "flight_cancelled") return said && isFlight && !possible && (who === "airline" || (who === null && isSaidOfAirline(question, raw))) ? "cancelled" : "unclear";
  if (event === "flight_may_be_cancelled") return "maybe";
  if (event === "something_else_cancelled") return "other";
  // The words say it plainly and the model missed it. A question about flights in general is not that.
  // "It was cancelled" alone, with a model that noticed nothing, is asked about once.
  if (!event && isPlain && who === "airline" && !possible && !/\?\s*$/.test(rawQuestion) && !GENERAL.test(question)) return "cancelled";
  if (said && !possible && isFlight && (isFlightNamed(question, raw) || (saysNobody(question, raw) && !/\?\s*$/.test(rawQuestion) && !GENERAL.test(question)))) return "unclear";
  if (!event && !possible && FLIGHT_SCRAPPED.test(question)) return "unclear"; // the words say so and the model does not
  return isLate ?? (event === "other_problem" ? "unrelated" : null);
}

// "Akasa scrapped my flight": the same grammar as "Akasa cancelled my flight", in a word Haq has no list for.
function isSaidOfAirline(question: string, raw: Record<string, unknown>) {
  const done = findQuotes(question, raw.cancelQuote)[0]?.quote;
  const verb = question.match(ANOTHER_WAY)?.[0];
  if (!done || !verb || CANCEL.test(question)) return false;
  return ["cancelled", "cancel"].some((plain) => whoCancelled(question.replace(verb, plain), raw) === "airline");
}
// "My flight was cancelled": so far nobody has said who did it.
export const saysNobody = (rawQuestion: string, raw: Record<string, unknown> = {}) => {
  const question = plainCancel(normalize(rawQuestion), raw);
  return whoCancelled(question, raw.cancelledBy === "someone_else" ? {} : raw) === "happened" && (isFlightNamed(question, raw) || (BARE_FLIGHT.test(question) && !ON_BOARD.test(question) && !FLIGHT_HAS.test(question)));
};
// "Flight ka khana", "the flight's meal": something that belongs to it.
const FLIGHT_HAS = new RegExp(`(?:${words(FLIGHT_NOUN)})(?:'s|র|ের)?(?: (?:ka|ki|ke|er|का|की|के|এর)) |(?:${words(FLIGHT_NOUN)})(?:'s|ের)`, "u");

const GENERAL = /^(?:when|if|what|how|why|do|does|can|jab|agar|kya|जब|अगर|क्या|যদি|যখন|কি)\s|\b(?:a|any) flight (?:is|gets|was)\b/u;
// The flight is what was cancelled: "flight cancel hui", or "train cancel hui aur flight bhi", where the verb is said once.
const AND_FLIGHT = new RegExp(`(?:${words(CANCEL)})[^.;?!।]*?(?:\\s|,)(?:and|aur|ar|along with|और|আর|এবং)\\s(?:[^\\s.,;।?!]+ ){0,4}?(?:${words(FLIGHT_NOUN)})(?:টা|টি|টাও|টিও|ও)?(?: (?:bhi|too|also|as well|o|भी|ও)|(?=[^\\p{L}\\p{M}]*$)|(?<=ও))`.normalize("NFC"), "u");
// Only when, how and "the" may stand between the two: "flight kal cancel hui", "ফ্লাইটটা হঠাৎ বাতিল".
const FLIGHT_WHEN_CANCEL = new RegExp(`(?:${words(FLIGHT_NOUN)})(?:টা|টি|টাই|ও)?(?: (?:ta|ti|hi|bhi|toh?|o|kal|aaj|aj|parso|parson|raat|subah|shaam|achanak|ekdum|hotha*t|gotokal|ajke|abar|phir|se|ही|भी|तो|कल|आज|परसों|रात|सुबह|शाम|अचानक|फिर|ও|গতকাল|আজ|কাল|আজকে|হঠাৎ|আবার|রাতে|সকালে)){0,4} (?:${words(CANCEL)})|\\bflights?(?: (?:were|was|are|is|have|has|had|been|both|all|also|too|got|then|just|suddenly|dono|duto)){1,5} cancell?ed\\b`.normalize("NFC"), "u");
const BARE_FLIGHT = new RegExp(`(?:${words(FLIGHT_NOUN)})`, "u");
const isFlightNamed = (question: string, raw: Record<string, unknown>) => {
  const thing = findQuotes(question, raw.cancelledThing)[0]?.quote;
  if (thing && !ONLY_CANCELLED.test(thing) && BARE_FLIGHT.test(thing) && !isFlightItself(thing)) return false; // "the flight ticket"
  // "Meri flight SpiceJet ne cancel kar di": who did it stands between the two, and changes nothing about what it was.
  const near = question.replace(new RegExp(`(?<=(?:${words(FLIGHT_NOUN)})) (?:${CARRIER})(?: (?:ne|ने))?(?= (?:\\S+ ){0,2}?(?:${words(CANCEL)}))`.normalize("NFC"), "u"), "").match(FLIGHT_THEN_CANCEL)?.[0];
  if (near && (isFlightItself(near) || /^cancel/.test(near))) return true;
  return FLIGHT_WHEN_CANCEL.test(question) || AND_FLIGHT.test(question);
};
const ONLY_CANCELLED = new RegExp(`^(?:${CANCEL.source})\\p{L}*\\p{M}*(?: (?:ho|gay[iae]|gai|kar|di|diya|ki|kiya|hui|hua|kore|korlo|koreche|diyeche|hoyeche|हो|गई|गयी|गया|कर|दी|दिया|की|किया|हुई|हुआ|करे|করে|করেছে|করল|দিয়েছে|দিল|হয়েছে|হয়ে|গেছে|হল|হলো))*$`, "u");
// "Emirates cancelled Mumbai-Dubai", "my Hyderabad to Jaipur service": the thing is the route itself,
// with nothing else named.
function isRoute(question: string, raw: Record<string, unknown>, thing: string) {
  const [from, to, airline] = [raw.fromQuote, raw.toQuote, raw.airlineQuote].map((quote) => findQuotes(question, quote)[0]?.quote);
  if (!from || !to || !airline || raw.cancelledBy !== "airline" || !thing.includes(from) || !thing.includes(to)) return false;
  return /^(?:[\s,–→-]|\b(?:my|our|the|to|from|se|theke|service|sector|departure|trip|morning|evening|night|afternoon)\b|मेरी|से|থেকে|আমার)*$/u.test([from, to, airline].reduce((rest, name) => rest.replace(name, " "), thing));
}
// "Air India cancelled on me too, Kochi to Pune": the words name no other thing, and an airline and a route do.
const ON_THEM = /^(?:(?:on|me|us|mine|ours|my|our|too|also|again|as|well|mujhe|mera|meri|bhi|amar|o)(?:\s+|$))+$/u;
const isOnThem = (question: string, raw: Record<string, unknown>, thing: string) =>
  ON_THEM.test(thing) && raw.cancelledBy === "airline" && [raw.airlineQuote, raw.fromQuote, raw.toQuote].every((quote) => findQuotes(question, quote).length > 0);
const MINE = /^(mine|ours|his|hers|theirs|meri|mera|meri wali|hamari|amar ta|amarta|मेरी|मेरा|मेरी वाली|हमारी|আমারটা|আমাদেরটা)$/u;
const namesFlight = (question: string, raw: Record<string, unknown>) => raw.cancelledBy === "airline" && (FLIGHT.test(question) || findQuotes(question, raw.airlineQuote).length > 0);

// "Called off", "scrapped", "dropped". The model's label, its two quotes and the words themselves all
// have to agree: what was done is a listed way of saying it, the airline did it, and it was done to a
// flight, by name or by its route. Anything else, or a word for a delay or "not", and Haq asks.
const NOT_SCRAPPED = new RegExp(`(?:\\bnot|n't|\\bnever)(?: (?:been|yet|actually|being))* (?:${SCRAPPED.source})`, "u");
const MAY_SCRAP = new RegExp(`\\b(?:will|might|may|could|would|going to|likely to|about to|if)\\b(?: [^\\s.,;?!]+){0,4}? (?:call(?:ed)? (?:\\S+ ){0,3}?off|scrap|axe|drop|pull|${SCRAPPED.source})`, "u");
const BY_THEMSELVES = new RegExp(`\\b(?:i|we)(?:'ve| have| had| just| already)* (?:${ANOTHER_WAY.source})`, "u");
const FLIGHT_SCRAPPED = new RegExp(`(?:${SCRAPPED.source}) (?:\\S+ ){0,3}?flight\\b|\\bflight(?: [^\\s.,;?!]+){0,4}? (?:${SCRAPPED.source})`, "u");
const OTHERWISE = /\b(delay\w*|late|resched\w*|postpone\w*|move[ds]?|shift\w*|change[ds]?|divert\w*|missed|board\w*|overbook\w*|refus\w*|offload\w*|deni\w*|if|might|may|could)\b/u;
function saysItAnotherWay(question: string, raw: Record<string, unknown>) {
  const done = findQuotes(question, raw.cancelQuote)[0]?.quote;
  const thing = findQuotes(question, raw.cancelledThing)[0]?.quote;
  return raw.event === "flight_cancelled" && raw.cancelledBy === "airline" && !!done && !!thing && ANOTHER_WAY.test(done) && !BY_THEMSELVES.test(question) &&
    ((FLIGHT_NOUN.test(thing) && isFlightItself(thing)) || isRoute(question, raw, thing)) &&
    ![done, thing].some((quote) => OTHERWISE.test(quote) || NEGATION.test(quote) || NOT_DURATION.test(quote));
}

// The model's quote is only needed for languages the word lists do not cover.
function saysCancelled(question: string, raw: Record<string, unknown>) {
  if (CANCEL.test(question)) return FLIGHT.test(question) || !TRAIN.test(question) && findQuotes(question, raw.cancelQuote).length > 0;
  const quote = findQuotes(question, raw.cancelQuote)[0]?.quote;
  return !!quote && (!LISTED_SCRIPT.test(quote) || saysItAnotherWay(question, raw));
}

const OWN = /\b(own|myself|bought|new ticket)\b|खुद|ख़ुद|अपने पैसे|\bkhud\b|নিজে/u;
// true only when they say they took the flight the airline gave. An offer is not that.
export function readAccepted(rawQuestion: string, raw: Record<string, unknown>): boolean | null {
  const quote = findQuotes(normalize(rawQuestion), raw.acceptedQuote)[0]?.quote;
  if (!quote || OWN.test(quote)) return null;
  return !NEGATION.test(quote);
}
