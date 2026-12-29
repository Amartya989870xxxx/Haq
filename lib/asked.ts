// Two kinds of question that Haq reads for itself: "what did I tell you?", which is answered from the case and from
// nothing else, and "guarantee it", which nobody can. No model is needed to know either.
import { readDetails, type DetailKey } from "./details.ts";
import { normalize } from "./facts.ts";

export type AskedKey = DetailKey | "flightDate";
const W = "[\\p{L}\\p{M}]";
const word = (source: string) => new RegExp(`(?<!${W})(?:${source})(?!${W})`.normalize("NFC"), "u");
const KEYS: [AskedKey, RegExp][] = [
  ["pnr", word("pnr(?: (?:number|no))?|(?:booking|reservation) (?:ref|reference|code|number|id)|record locator|पीएनआर|पी एन आर|बुकिंग (?:नंबर|रेफरेंस|कोड)|পিএনআর|পি এন আর|বুকিং (?:নম্বর|রেফারেন্স|কোড)")],
  ["ticketCost", word("(?:air ?)?fare|tickets?(?: (?:ka|ki|er|r))? (?:cost|price|amount|daa?m|keemat|kimat|kimot)|(?:cost|price) of (?:my|the) tickets?|how much (?:did|was|were) (?:my|the|our) tickets?(?: cost)?|(?:ticket )?(?:kiraya|bhara|bhada)|टिकट (?:की कीमत|का दाम|का किराया|कितने)|किराया|টিকিটের (?:দাম|মূল্য|ভাড়া)|টিকিট কত|ভাড়া")],
  ["flightNumber", word("flight (?:number|no)|(?:फ्लाइट|फ़्लाइट|उड़ान) (?:नंबर|संख्या)|ফ্লাইট(?:ের)? (?:নম্বর|নাম্বার)")],
  ["flightDate", word("(?:flight |travel )?date|(?:flight|travel) ki (?:date|tareekh|tarikh)|तारीख|তারিখ")],
  ["airline", word("(?:which|what) airline|airline(?:'s)? name|(?:kaun ?si|kaunsi|kon|kontha) airline|airline ka naam|airline er nam|कौन सी एयरलाइन|एयरलाइन का नाम|কোন এয়ারলাইন|এয়ারলাইনের নাম")],
];
// "Did I give you", "do you have": about what was said. By itself it is enough.
const TOLD = word("(?:did|have) i (?:already |ever )?(?:tell|told|give|given|say|said|mention|mentioned|share|shared|write|written)|i (?:told|gave|said|mentioned|shared|wrote)|(?:do|did) you (?:still )?(?:have|know|remember|note|save)|remind me|(?:maine|mene|main ne)(?: \\S+){0,5} (?:bataya|batai|batayi|diya|di|bola|boli|likha|likhi)|(?:bolechilam|bolechhilam|diyechilam|diyechhilam|janiyechilam|likhechilam)|मैंने(?: \\S+){0,5} (?:बताया|बताई|बताए|दिया|दी|लिखा|लिखी|बोला)|(?:বলেছিলাম|দিয়েছিলাম|জানিয়েছিলাম|লিখেছিলাম|বলেছি|দিয়েছি)");
// "What is my PNR": theirs, and not PNRs in general.
const MINE = word("(?:what's|whats|what is|what was|what were|tell me|give me|show me) (?:my|our)|how much (?:did|was|were) (?:my|our)|(?:mer[aie]|ham[ae]r[aie])(?: \\S+){0,6} (?:kya|kitn\\w*|kab|batao|bataiye)|(?:amar)(?: \\S+){0,6} (?:ki|koto|kobe|bolun|bolo)|(?:मेरा|मेरी|मेरे|हमारा|हमारी)(?: \\S+){0,6} (?:क्या|कितन\\p{M}*|कब|बताओ|बताइए)|আমার(?: \\S+){0,6} (?:কী|কি|কত|কবে|বলুন|বলো)");
const ASKING = word("what|what's|whats|which|how much|did|do|have|remind|tell|show|give|kya|kitn\\w*|kaun\\w*|kab|ki|koto|kon|kobe|bataiye|batao|क्या|कितन\\p{M}*|कौन|कब|बताओ|बताइए|কী|কি|কত|কোন|কবে|বলুন|বলো");
// Where it is found, what it is for, whether it can be changed, and money back: other questions.
const ELSE = word("where|how (?:do|can|to|will|should)|need|needs|change|changed|wrong|find|complain|complaint|refund\\w*|compensation|back|will|can|could|should|if|mean|means|why|kaha\\w*|kaise|kyu?o?n|chahiye|milega|milegi|milta|hota|hoti|matlab|badal\\w*|wapas|kothay|kivabe|kibhabe|lagbe|pabo|dorkar|bodl\\w*|mane|ferot|कहाँ|कहां|कैसे|क्यों|चाहिए|मिलेगा|मिलेगी|मिलता|होता|होती|मतलब|बदल\\p{M}*|वापस|रिफंड|मुआवज़ा|কোথায়|কীভাবে|কিভাবে|কেন|লাগবে|পাব|দরকার|বদল\\p{M}*|মানে|ফেরত|রিফান্ড|ক্ষতিপূরণ");

const isAbout = (piece: string) => {
  return Object.keys(readDetails(piece)).every((key) => key === "airline") && !ELSE.test(piece) && ASKING.test(piece) && (TOLD.test(piece) || MINE.test(piece)) && KEYS.some(([, pattern]) => pattern.test(piece));
};
const piecesOf = (question: string) => normalize(question).replace(/’/g, "'").split(/[?;!।\n]+|\.(?!\d)|,(?!\d)/u).map((piece) => piece.trim()).filter(Boolean);

// Which details a message asks Haq to repeat. null: it asks for none.
export function asksDetails(question: string): AskedKey[] | null {
  const keys = piecesOf(question).filter(isAbout).flatMap((piece) => KEYS.filter(([, pattern]) => pattern.test(piece)).map(([key]) => key));
  return keys.length ? [...new Set(keys)] : null;
}
// Nothing else is in the message but a greeting or a "please".
export const asksOnlyDetails = (question: string) => asksDetails(question) !== null && piecesOf(question).every((piece) => isAbout(piece) || piece.split(" ").length <= 2);

// ---------- A guarantee, or proof that they will win ----------

const OUTCOME = "get|receive|win|paid|pay|pays|owe|owed|entitled|entitlement|due|refund|compensat\\w*|right|rights|claim|money|law|legal\\w*|\\d+";
const DEMANDS = word([
  `(?<=^|[.,;!?] ?|\\b(?:please|pls|you|to|and|then|so|just) )(?:guarantee|promise|assure|prove)(?= (?:me|that|it|this|i|we|my|the|us|to|₹|rs|inr|\\d)|$)`,
  `(?:demand|insist on)(?: a| the)?(?: legal| written)* (?:proof|guarantee)|(?:is|are) there (?:any |a )?guarantee|(?:will|do) i (?:definitely|surely|certainly|100%) (?:get|win|receive)|show me (?:the )?(?:law|rule) (?:that|which) says|(?:promise|vaa?da) (?:karo|kariye|koro|korun)|(?:is|am|are) (?:it|this|that|i|we|my \\w+|the \\w+) guaranteed`,
  `(?:give|show|send|need|want|provide|get)(?: me| us)?(?: a| an| any| the| some)?(?: legal| official| written| solid| firm| real)* (?:guarantee|assurance|(?:proof|evidence)(?= (?:that|i|they)(?: \\S+){0,8} (?:${OUTCOME})|$))`,
  `(?:are you|can you be)(?: \\S+){0,2} (?:sure|certain|positive)(?=(?: \\S+){0,6} (?:${OUTCOME}))`,
  `(?:guarantee|guaranty|gaurantee|garanti|garantee) (?:do(?! (?:i|you|we|they))|dijiye|dijiyega|de do|dedo|de sakte|doge|hai (?:kya|ki)|chahiye|din|dao|den|diye din|deben|chai|dite paren)`,
  `(?:saboo?t|proof|pramaa?n|proman) (?:do(?! (?:i|you|we|they))|dijiye|de do|dikhao|dikhaiye|din|dao|den|dekhan|dekhao)|sabit (?:karo|kariye|kijiye|kar do)|proman (?:korun|koro)`,
  `(?:गारंटी|गारण्टी) (?:दो|दीजिए|दीजिये|दे दो|दे सकते|दोगे|चाहिए)|(?:सबूत|प्रमाण) (?:दो|दीजिए|दीजिये|दे दो|दिखाओ|दिखाइए)|साबित (?:करो|कीजिए|करिए|कर दो)`,
  `(?:গ্যারান্টি|গ্যারান্টী) (?:দিন|দাও|দেবেন|চাই|দিতে পারেন)|প্রমাণ (?:দিন|দাও|দেখান|দেখাও|করুন|করো)`,
].join("|"));
const BY_OTHERS = word("(?:they|he|she|airlines?|indigo|air india|akasa|spicejet) (?:must |should |did |had |have |has )?(?:to )?(?:guarantee|promise|assure|prove)|unhone|unhonne");
export const demandsCertainty = (question: string) => {
  const text = normalize(question).replace(/’/g, "'");
  return DEMANDS.test(text) && !BY_OTHERS.test(text);
};
