// Where a complaint stands, and what Haq itself does with it. Read by code from the person's own
// words, in English, Hindi, Bengali and both in Latin letters. The model may point at words that
// say it another way, but its label alone never moves a complaint forward.
import type { Understanding } from "./case-record.ts";
import { bearsOut, asksForSomething, claimsIn, impliesSent, mainClaim, mayHavePaid, NOT, saysLeft, saysNothing, saysOver, tellsOnlyMoney, saysSent as sentInWords } from "./claims.ts";
import { readDetails } from "./details.ts";
import { CANCEL, findQuotes, groundIn, NEGATION, normalize } from "./facts.ts";

export type Status = Understanding["status"];
// The states a complaint can be in. null: nothing has been prepared or said yet.
//   contacted     they called or spoke to the airline, and have not said that they complained
//   drafted       a letter was asked for, a form was filled in, or they say they have not sent it yet
//   submitted     they say they sent it
//   acknowledged  the airline has it: a receipt, a reference number, or "we are looking into it"
//   decision      it answered with an offer, or they say a decision came
//   unresolved    it refused, did not answer, or its answer did not solve the problem
//   refunded      money has reached them. Whether anything is still open is another question, so Haq asks
//   resolved      they say themselves that it is settled, or that nothing is left
export type Progress = "contacted" | "drafted" | "submitted" | "acknowledged" | "decision" | "unresolved" | "refunded" | "resolved";
export const PROGRESS_OF: Partial<Record<Status, Progress>> = {
  contacted: "contacted", not_sent: "drafted", filled: "drafted", complained: "submitted", acknowledged: "acknowledged", decided: "decision", offered_flight: "decision", offered_refund: "decision",
  refused: "unresolved", no_reply: "unresolved", unsolved: "unresolved", refunded: "refunded", resolved: "resolved",
};

// ---------- Clauses ----------

const QUESTION_START = /^(?:(?:so|and|but|ok|okay|to|toh|तो|और|তো|আর|তাহলে|tahole) )*(?:did|do|does|has|have|had|is|are|was|were|will|would|can|could|should|shall|may|what|whats|what's|how|when|where|who|whom|which|why|kya|kyaa|क्या)(?![\p{L}\p{M}'])/u;
const ASKING = /(?:^|\s)(?:kya|क्या|কি|ki)(?=\s|$)/u;
type Clause = { text: string; isQuestion: boolean };
const split = (question: string, at: RegExp): Clause[] =>
  [...normalize(question).matchAll(at)].map(([part]) => ({ text: part.replace(/[\s.,;!?।]+$/u, "").trim(), isQuestion: /\?\s*$/.test(part) || QUESTION_START.test(part.trim()) })).filter(({ text }) => text);
const SENTENCES = /[^.;!?।\n]+[.;!?।]*/gu;
const CLAUSES = /[^.,;!?।\n]+[.,;!?।]*/gu;

// ---------- Did Haq send it? ----------

const no = (text: string, pattern: RegExp) => !pattern.test(text);
const DOC = "complaint|letter|draft|e-?mail|mail|appeal|application|shikayat|shikaayat|obhijog|chithi|khosra|शिकायत|पत्र|चिट्ठी|ड्राफ्ट|ड्राफ़्ट|ईमेल|मेल|अर्ज़ी|अर्जी|অভিযোগ|চিঠি|খসড়া|ড্রাফট|ড্রাফ্ট|ইমেল|ইমেইল|মেল";
const HAS_DOC = new RegExp(`(?:^|[^\\p{L}\\p{M}])(?:${DOC}|it|this|that|ye|yeh|wo|woh|eta|ota|sheta|यह|ये|वह|वो|इसे|এটা|এটি|ওটা|সেটা)`.normalize("NFC"), "u");
const ABOUT_MONEY = /refund|money|paisa|paise|\btaka\b|compensation|ticket|रिफंड|पैसा|पैसे|मुआवज|টাকা|রিফান্ড|ক্ষতিপূরণ/u;
// Asking how, where or whether to do it themselves is another question.
const HOW = /\b(how|where|when|whom|who|which|what|why|should i|shall i|can i|do i|must i|kaise|kahan|kaha|kisko|kise|kab|kaun|kivabe|kibhabe|kothay|kake|kokhon|bhejun|bheju|pathabo)\b|कैसे|कहाँ|कहां|किसे|किसको|कब|कौन|भेजूँ|भेजूं|কীভাবে|কিভাবে|কোথায়|কাকে|কখন|পাঠাব(?:ো)?(?![\p{L}\p{M}])/u;
// "Send me the letter", "tell me": for the person, not for the airline.
const TO_ME = /\b(me|mujhe|mujhko|hume|hamein|amake|amader|bata|batao|bataiye|bataye|bolun|bolo|bolben|bolte)\b|मुझे|मुझको|हमें|बता|আমাকে|আমাদের|বলুন|বলবেন|বলতে|বলো/u;
const BY_ME = /\b(i|i've|we|we've|maine|mene|main|humne|hamne|ami|amra)\b|मैंने|मैने|हमने|मैं(?=\s)|আমি|আমরা/u;

const YOU = "(?:you|u|ya|haq|(?:the|this|your) (?:app|assistant|bot|team|service|website))(?: (?:guys|people|all|folks))?";
const ADVERBS = "(?: (?:already|just|also|now|ever|actually|really|even|please|be|been|going to|gonna|able to|automatically|directly|yourself|yourselves|then|go ahead and|not|kindly))*";
const DO_IT = "(?:send|sent|sending|submit|submitted|submitting|file|filed|filing|lodge|lodged|lodging|forward|forwarded|deliver|delivered|mail|mailed|mailing|email|emailed|emailing|contact|contacted|contacting|escalate|escalated|escalating|complain|complained|complaining|register|registered|raise|raised|notify|notified|inform|informed|report|reported|post|posted|reach out|reached out|(?:pass|passed) (?:it|this|that)|pass(?:ed)? (?:[a-z]+ ){1,4}(?:on|along)|(?:talk|talked|talking|speak|spoke|spoken|speaking|write|wrote|written|get in touch|follow up|negotiate|negotiated|deal|argue) (?:to|with) (?:the |my |an? )?(?:airline|company|them|customer|indigo|air india|akasa|spicejet|star air|nodal|railway)|call(?:ed)? (?:the |my )?(?:airline|company|them|indigo|air india|akasa|spicejet))";
// Settling it: Haq cannot do that either.
const SETTLE_IT = `(?:resolve|resolved|resolving|settle|settled|settling|solve|solved|solving|fix|fixed|close|closed|sort out|sorted out) (?:it|this|that|(?:the|my|our) (?:\\w+ )?(?:${DOC}|case|matter|grievance|dispute))`;
const EN_AGENT = new RegExp(`\\b(?:did|have|has|had|will|would|can|could|do|does|are|is)(?:n't)? ${YOU}${ADVERBS} ${DO_IT}\\b`, "u");
const EN_SETTLES = new RegExp(`\\b(?:did|have|has|had|will|would|can|could|do|does|are|is)(?:n't)? ${YOU}${ADVERBS} ${SETTLE_IT}(?![\\p{L}\\p{M}])`, "u");
const EN_SAID = new RegExp(`\\b(?:${YOU}|haq)(?:'ve| have| has| did| will|'ll)?${ADVERBS} (?:sent|submitted|filed|lodged|forwarded|emailed|mailed|contacted|send|submit|file|lodge)\\b`, "u");
const EN_STATE = /\b(?:sent|emailed|mailed|escalated|submitted|filed|lodged|registered|delivered|forwarded|gone|go through|gone through|went through|reached|reach|received|receive|on its way|with (?:the )?(?:airline|company|them|indigo|air india|akasa|spicejet|star air|fly91))\b/u;
const EN_THEY_HAVE = new RegExp(`\\b(?:airline|company|they|indigo|air india|air india express|akasa|spicejet|star air|fly91)\\b(?: (?:now|already))? (?:has|have|got|get|gets|received|receive) (?:it|this|that|(?:my|the|our) (?:${DOC}))`, "u");
const THEY_SENT = /\b(?:they|airline|company|indigo|air india|akasa|spicejet)\b (?:already )?(?:sent|send|filed)\b/u;
const EN_ORDER = /^(?:(?:please|now|ok|okay|just|then|so|go ahead and|kindly|can you|you) )*(?:send|submit|file|lodge|forward|escalate|email|mail) (?:it|this|that|(?:the|my) (?:complaint|letter|draft|email|appeal))(?: (?:to (?!me\b)|for me|on my behalf|with (?:them|the airline)|now$|right away|straight away)|$)/u;
const ONLY_SHOW = /\b(?:send|forward|email|mail|post) (?:the |a |an |their |its |his )?(?:letter|draft|number|contact|contacts|link|details|address|email address|copy|format|template|info)\b(?!.*\bto (?:them|the airline|airline|indigo|air|akasa|spicejet|nodal|the nodal|customer|the company))/u;

// Hindi and Bengali: who does it stands apart from the verb.
const YOU_INDIC = /(?:^|\s)(?:आपने|आप|तुमने|तुम|हक़?|ऐप|एप|আপনি|আপনারা|তুমি|হক|অ্যাপ|aapne|apne|aap|tumne|tum|haq|app|apni|apnara|tumi)(?=\s|$)/u;
const DO_INDIC = /भेज|(?:दर्ज|जमा|फाइल|फ़ाइल|सबमिट|संपर्क|शिकायत|कंप्लेंट|ईमेल|मेल) (?:कर|किया|की(?=\s|$))|पहुँचा द|पहुंचा द|পাঠি|পাঠা|জমা দি|জমা দে|জমা কর|দাখিল কর|অভিযোগ কর|অভিযোগ জানা|যোগাযোগ কর|জানিয়ে দি|\bbhej|\b(?:darj|jama|file|submit|send|forward|contact|sampark|complaint|complain|shikayat|mail|email|register) (?:kar|ki\b|kiya|kor|di)|\bpahuncha d|\bpath[ai]|\bjoma d|\bdakhil|\bobhijog (?:kor|jana)|\bjogajog kor|\bjaniye d/u;
const TALKS_INDIC = /(?:एयरलाइन|कंपनी|उनसे|इंडिगो|रेलवे)\S*(?: \S+){0,2}? बात क|(?:এয়ারলাইন|কোম্পানি|ওদের|ইন্ডিগো|রেল)\S*(?: \S+){0,2}? (?:কথা বল|কথা ক)|\b(?:airline|company|unse|indigo|railway)\S*(?: \S+){0,2}? (?:baat|bat) k|\b(?:airline|company|oder|indigo|rail)\S*(?: \S+){0,2}? kotha (?:bol|ko)/u;
const SETTLES_INDIC = /(?:सुलझा|निपटा|हल कर|समाधान कर|ठीक कर)|মিটিয়ে|মেটা|সমাধান কর|নিষ্পত্তি|\b(?:suljha|nipta|hal kar|samadhan kar|solve kar|resolve kar|settle kar|mitiye|meta[bt]|somadhan kor|solve kor|resolve kor|nishpotti)/u;
// "मेरा हक़" is "my right", not this app.
const MY_RIGHT = /(?:मेरा|मेरे|अपना|हमारा|আমার|আমাদের) (?:हक|हक़|হক)|\b(?:mera|mere|apna|hamara|amar|amader) haq\b(?! ki amar)/u;
const STATE_INDIC = /दर्ज हो|दर्ज है|भेज दी गई|भेजी गई|भेजा गया|भेज दिया गया|चली गई|चला गया|(?:^|\s)गई$|(?:^|\s)गई है$|पहुँच|पहुंच|जमा हो|सबमिट हो|मिल गई|मिल गया|के पास|হাতে|পৌঁছ|পৌছ|চলে গে|গেছে|গিয়েছে|জমা হয়ে|জমা পড়ে|পাঠানো হয়ে|দাখিল হয়ে|পেয়ে গে|পেয়েছে|কাছে আছে|\b(?:darj|jama|submit|file|send|register) (?:ho|hui|hua)|\bchal[ai] ga|\b(?:gayi|gyi|gai|gaya)(?: hai| kya)?$|\bpah?[uo]+n?ch|\bpohoch|\bmil ga|\bpouch|\bgech?h?e|\bgiyeche|\bjoma ho|\bpathano ho|\bpeyech?h?e|\bpeye g|\bkache ache|\bke paas/u;
const ORDER_INDIC = /(?:एयरलाइन|कंपनी|उन्हें|उनको|इंडिगो|एयर इंडिया|अकासा|स्पाइसजेट) ?(?:को)? (?:\S+ )?भेज (?:दो|दीजिए|दीजिये|दें)|(?:এয়ারলাইনকে|কোম্পানিকে|ওদের|ইন্ডিগোকে|আকাসাকে|স্পাইসজেটকে) (?:\S+ )?পাঠিয়ে (?:দিন|দাও)|\b(?:airline|company|unhe|unko|unhein|indigo|air india|akasa|spicejet)(?: ko)? (?:\S+ )?bhej (?:do|dijiye|dijie|de|dein)|\b(?:airline ke|oder|oder ke|indigo ke|company ke) (?:\S+ )?pathiye (?:din|dao)/u;
const OUR_SIDE = /haq ki taraf|हक़? की तरफ|(?:आपकी|aapki|apki) (?:तरफ|taraf)|হকের তরফ|আপনাদের তরফ|(?:haq er|apnader) (?:torof|pokkho)/u;

// Whether a clause asks if Haq itself settles complaints.
function clauseAsksIfSettled({ text, isQuestion }: Clause) {
  if (EN_SETTLES.test(text) && no(text, HOW)) return true;
  return !HOW.test(text) && !TO_ME.test(text) && !BY_ME.test(text) && (isQuestion || ASKING.test(text)) && YOU_INDIC.test(text) && !MY_RIGHT.test(text) && SETTLES_INDIC.test(text);
}

function clauseAsksIfSent({ text, isQuestion }: Clause) {
  const asks = isQuestion || ASKING.test(text);
  if (/[a-z]/.test(text) && no(text, HOW)) {
    if (EN_ORDER.test(text) && no(text, /\bme (?:the|a)\b/)) return true;
    if (no(text, /\b(?:send|sent|forward|email|mail|tell|show|give) me\b/) && no(text, ONLY_SHOW)) {
      if (EN_AGENT.test(text) || (isQuestion && EN_SAID.test(text))) return true;
      if (isQuestion && no(text, ABOUT_MONEY) && no(text, THEY_SENT) && no(text, BY_ME)) {
        if (EN_THEY_HAVE.test(text) || (HAS_DOC.test(text) && EN_STATE.test(text))) return true;
      }
    }
  }
  if (HOW.test(text) || TO_ME.test(text) || BY_ME.test(text)) return false;
  if (ORDER_INDIC.test(text)) return true;
  if (MY_RIGHT.test(text)) return false;
  if (YOU_INDIC.test(text) && (DO_INDIC.test(text) || TALKS_INDIC.test(text)) && (asks || /(?:दो|दीजिए|दीजिये|देंगे|দিন|দাও|দেবেন|\b(?:do|dijiye|dijie|denge|din|dao|deben))$/u.test(text))) return true;
  return asks && no(text, ABOUT_MONEY) && (HAS_DOC.test(text) || OUR_SIDE.test(text)) && STATE_INDIC.test(text);
}

// Whether the message asks if Haq sends complaints, talks to the airline or settles anything itself.
// `only` when it asks nothing else.
export const asksIfSettled = (question: string) => split(question, SENTENCES).some(clauseAsksIfSettled);
// "IndiGo refused", "both paid": news of its own beside the question, which must not be lost.
const namesNews = (text: string) => !!readDetails(text).airline || groundIn(text) !== null || saysAll(text) !== null || /\b(?:refus\w*|reject\w*|denied|paid|refunded|replied|answered|mana kar\w*|na kore\w*|jawab|uttor)\b|मना कर|जवाब|না করে|উত্তর/u.test(text);
export function asksIfSent(question: string): { only: boolean } | null {
  const sentences = split(question, SENTENCES);
  const rest = sentences.filter((one) => !clauseAsksIfSent(one) && !clauseAsksIfSettled(one));
  if (rest.length === sentences.length) return null;
  const words = rest.flatMap(({ text }) => text.split(" "));
  const more = rest.some(({ text, isQuestion }) => isQuestion || /\d/.test(text) || CANCEL.test(text) || readStatement(text));
  const asked = sentences.filter((one) => !rest.includes(one));
  return { only: !more && words.length <= 6 && !namesNews(rest.map(({ text }) => text).join(" ")) && asked.every(({ text }) => text.split(" ").length <= 16) };
}

// ---------- What the person says has happened ----------

// Someone other than the airline. What a landlord or a bank answered says nothing about a flight.
export const OTHER_PARTY = /\b(landlord|bank|shop|shopkeeper|seller|police|court|makan ?malik|dukandar|dukaan|dukan|bariwala|bariwalla|dokan|friend|insurance|hotel)\b|मकान ?मालिक|दुकान|बैंक|पुलिस|दोस्त|বাড়িওয়ালা|দোকান|ব্যাঙ্ক|ব্যাংক|পুলিশ|বন্ধু/u;

// "They received it", "case number given", "looking into it", "no decision yet".
const PENDING =
  /\b(?:look(?:ing)? into|investigat\w*|under (?:process|review|investigation|consideration)|(?:being|is|are) (?:reviewed|processed|checked|examined)|reviewing|processing (?:it|my|the)|working on it|will (?:get back|reply|revert|respond)|get back to me|no decision|not (?:yet )?decided|(?:haven't|hasn't|have not|has not) (?:yet )?decided|decision (?:is )?(?:pending|awaited)|awaiting (?:a |their )?decision|ja+nch|jaanch|dekh rah[ei]|process (?:me|mein|main)|faisla nah?in?|todonto|tadanta|khotiye|dekh?ch?h?en?\b|bibechona|siddhanto (?:janay|hoy|ney|dey) ?ni|process ?e ache)\b|जाँच|जांच|देख रहे|प्रक्रिया में|प्रोसेस में|विचार कर रहे|कार्रवाई चल|फैसला नहीं|फ़ैसला नहीं|निर्णय नहीं|তদন্ত|খতিয়ে|দেখছে|দেখছেন|প্রক্রিয়া|বিবেচন|সিদ্ধান্ত (?:জানায়|হয়|নেয়|দেয়|জানানো হয়) ?নি/u;
const RECEIVED = new RegExp([
  "\\backnowledg\\w*",
  `\\b(?:received|got|logged|registered|noted) (?:my|our|your|the) (?:complaint|appeal|request|letter)\\b`, "\\b(?:received|got) (?:my|our|your) e?-?mail\\b",
  "\\b(?:they|airline|indigo|company) (?:have|has|got) (?:it|my complaint)\\b(?! (?:wrong|back))", "\\b(?:ticket|case) (?:is |has been |was )?(?:now )?(?:open|opened|raised|logged|generated)\\b", "\\b(?:complaint|appeal|request|letter) (?:has been |have been |is |was |got )?(?:received|acknowledged|logged)\\b", "\\bconfirmed (?:receipt|receiving|they (?:got|received|have))",
  "\\b(?:complaint|shikayat|shikaayat|mail|email|letter) (?:unhe |unko )?(?:mil gay[ai]|mil gyi|mil gai|receive|prapt)", "\\b(?:obhijog|complaint|chithi|mail|email)(?: ta| ti)? (?:ora )?(?:peyech?h?e|peye g|grohon|receive)", "\\bprapti ?(?:shi|swi|si)kar",
  "(?:शिकायत|पत्र|ईमेल|मेल|अर्ज़ी|कंप्लेंट) (?:उन्हें |उनको )?(?:मिल गई|मिल गया|मिल चुक|मिली है|प्राप्त)", "शिकायत दर्ज कर ली", "पावती", "प्राप्ति",
  "(?:অভিযোগ|চিঠি|ইমেল|ইমেইল|মেল)(?:টি|টা)? (?:ওরা )?(?:পেয়েছে|পেয়ে গে|গ্রহণ|নথিভুক্ত)", "প্রাপ্তি ?স্বীকার",
].join("|").normalize("NFC"), "u");
const REFERENCE = "(?:case|reference|ref|complaint|docket|service request|tracking|grievance|केस|रेफरेंस|रेफ़रेंस|शिकायत|संदर्भ|কেস|রেফারেন্স|অভিযোগ|obhijog|shikayat) ?(?:number|no|id|नंबर|संख्या|নম্বর|নাম্বার|nombor|nambar)";
const NUMBER = new RegExp(`(?:${REFERENCE})(?:ও|টি|টা)?(?: (?:\\S+ ){0,2}?(?:mila|mil|diya|di|diye\\w*|peyechi|peyech?h?e|dilo|given|issued|received|मिल\\p{M}*|दिया|दी|দিয়েছে|দিয়েছেন|পেয়েছি|দিল)(?![\\p{L}\\p{M}])| (?:is|hai|है|হল|holo)? ?[a-z]{0,4}-?\\d)|\\b(?:gave|given|got|received|issued|assigned|sent|with|have) (?:me |us )?(?:a |an |the |my )?(?:${REFERENCE})\\b`.normalize("NFC"), "u");
const GIVE_ME = /^(?:please )?(?:give|tell|share|send|show)\b|\b(?:batao|bata do|dijiye|chahiye|need|want)\b|बताओ|बताइए|चाहिए|দিন$|বলুন|চাই/u;
const isReceipt = (text: string) => PENDING.test(text) || (no(text, GIVE_ME) && (RECEIVED.test(text) || NUMBER.test(text)) && no(text, /\b(?:not|never|nahi|nahin|haven't|hasn't|didn't)\b|नहीं|পায়নি|পাইনি|payni|paini/u));

// "I haven't sent it", "I'll send it tomorrow", "it is still a draft".
const NOT_SENT = new RegExp([
  "\\b(?:haven't|have not|not|didn't|did not|yet to|never)(?: yet| actually| even)? (?:sent|send|hit send|pressed send|submit\\w*|file[d]?|lodge[d]?|e?mail(?:ed)?|post(?:ed)?|complained)\\b",
  "\\b(?:i'll|i will|i'm going to|i am going to|about to|planning to|going to|i plan to)(?: \\w+)? (?:send|submit|file|e?mail|lodge|complain)\\b", "\\b(?:still|only|just) (?:a |in (?:my )?)?drafts?\\b", "\\bnot (?:yet )?sent\\b", "\\bunsent\\b",
  "\\b(?:nah?in?|abhi tak nah?in?) (?:bheja|bheji|bhej[aeiy]*|kiya|ki)\\b", "\\bbhej[aei]? nah?in?\\b", "\\bbhej(?:unga|ungi|enge|na hai|ni hai|ne wal[aie])\\b", "\\bpatha(?:i ?ni|bo|te baki)\\b", "\\bpathano ho[iy]+ ?ni\\b",
  "(?:नहीं|नही) भेज", "भेज\\p{M}* (?:नहीं|नही)", "भेजूँगा|भेजूंगा|भेजूँगी|भेजूंगी|भेजेंगे|भेजनी है|भेजना है|भेजने वाल", "পাঠাইনি|পাঠাই নি|পাঠাব|পাঠাবো|পাঠানো হয়নি|পাঠানো বাকি",
].join("|").normalize("NFC"), "u");
const THEIRS = /\b(?:they|he|she|airline|company|unhone|unhonne|indigo|air india|akasa|spicejet|ora|refund|reply|money|paisa|taka)\b|उन्होंने|एयरलाइन ने|कंपनी ने|इंडिगो ने|रिफंड|पैसा|पैसे|जवाब|ওরা|এয়ারলাইন(?!ে|কে)|রিফান্ড|টাকা|উত্তর/u;
// "I sent it", "sent it this morning", "maine complaint daal di", "ইমেলে পাঠিয়ে দিলাম". In Bengali
// the ending of the verb says that it was the person.
const SENT = new RegExp([
  "\\b(?:i|i've|i have|we|we've|we have)(?: \\w+){0,2}? (?:sent|submitted|filed|lodged|raised) (?:it|this|that|them|(?:the|my|a|an|our) (?:\\w+ )?(?:complaint|letter|mail|email|draft|appeal|form)|complaint)\\b",
  "\\b(?:i|i've|i have|we|we've|we have)(?: (?:already|just|have|also|then))* (?:e?mailed|complained|wrote|written)(?: (?:it|this))? ?(?:to )?(?:(?:the|their|its) )?(?:airline|company|them|customer|support|nodal|appellate|indigo|air india|akasa|spicejet|star air|fly ?91|airsewa|by|on|through|today|yesterday|$)",
  "^(?:(?:ok|okay|yes|done|and|so|just|already) )*(?:sent|submitted|filed|lodged|emailed|mailed) (?:it|this|the (?:complaint|letter|email|mail)|my (?:complaint|letter)|them)\\b",
  "(?:मैंने|मैने|हमने|खुद|आज|कल|अभी)(?: \\S+){0,6}? (?:भेज दी|भेज दिया|भेज दिए|भेजी|भेजा|भेज चुक|(?:शिकायत|कंप्लेंट|ईमेल|मेल|सबमिट) (?:कर दी|कर दिया|की|किया)(?![\\p{L}\\p{M}])|दर्ज कर दी|दर्ज करा दी|डाल दी|जमा कर दी)",
  "(?:অভিযোগ|চিঠি|ইমেল|ইমেইল|মেল|খসড়া|এটা|ওটা|ওদের)\\S*(?: \\S+){0,4}? (?:পাঠিয়ে (?:দিয়েছি|দিলাম|দিছি)|পাঠিয়েছি|পাঠালাম|করেছি|করে দিয়েছি|করলাম|জমা দিয়েছি|জমা দিলাম|জানিয়েছি|জানিয়ে দিয়েছি)",
  "\\b(?:maine|mene|maene|humne|hamne|khud)(?: \\S+){0,7}? (?:bhej (?:di|diya|diye|chuk\\w*)|bheji|bheja|(?:complaint|complain|shikayat|mail|email|darj|submit|file|jama)(?: \\S+){0,1}? (?:kar di|kar diya|ki|kiya|kardi|kardiya|kar chuk\\w*)|daal di|dal di|daal diya|likh diya)\\b",
  "\\b(?:obhijog|complaint|complain|chithi|mail|email|eta|ota|oder|form)(?: \\S+){0,4}? ?(?:pathiye (?:diyech?h?i|dilam|dichi)|pathiyech?h?i|pathalam|kore (?:diyech?h?i|dilam|felech?h?i)|korech?h?i|korlam|joma (?:diyech?h?i|dilam)|janiyech?h?i)\\b",
].join("|").normalize("NFC"), "u");

// "I filled in the form": that is not yet "I sent it", so Haq asks. Only about a complaint, and only
// when nothing in the message says that it went out.
const FORM = `(?:${DOC}|form|portal|फ़ॉर्म|फॉर्म|फ़ार्म|फार्म|পোর্টাল|ফর্ম|ফরম)`;
const FILLED = new RegExp(`\\b(?:filled|completed|typed|entered)\\b(?: \\S+){0,5}? ${FORM}|\\b${FORM}\\b(?: \\S+){0,4}? (?:filled|bhar(?:a|i|e|kar|ke)?\\b|bhor(?:e|echi|lam)|puron)|${FORM}\\S*(?: \\S+){0,5}? (?:भर ?कर|भर के|भर (?:दी|दिया|दिए|ली|लिया|चुक)|भरा|भरी|পূরণ|ভরে|ভরেছি|ভরলাম|লিখে ফেলেছি)`.normalize("NFC"), "u");
const WENT_OUT = /\b(?:submit\w*|sent|send|jama|joma|bhej\w*|path[ai]\w*|confirmation|receipt)\b|भेज|जमा|सबमिट|पुष्टि|পাঠি|পাঠা|জমা|সাবমিট/u;
const OTHER_FORM = /\b(?:booking|refund|passport|visa|web ?check-?in|bank)\b|बुकिंग|রিফান্ড|বুকিং/u;

type Said = { status: "not_sent" | "acknowledged" | "complained" | "filled" | "contacted"; quote: string };
function readStatement(text: string): Said["status"] | null {
  if (NOT_SENT.test(text) && no(text, THEIRS)) return "not_sent";
  if (isReceipt(text)) return "acknowledged";
  if (FILLED.test(text) && no(text, OTHER_FORM) && no(text, NEGATION)) return "filled";
  return SENT.test(text) && !NEGATION.test(text) ? "complained" : null;
}

// What the person's own words say by themselves. The furthest thing said counts.
export function statedStatus(question: string): Said | null {
  if (OTHER_PARTY.test(normalize(question))) return null;
  const said = split(question, CLAUSES).filter(({ isQuestion }) => !isQuestion).flatMap(({ text }) => {
    const status = readStatement(text);
    return status ? [{ status, quote: text }] : [];
  });
  if (WENT_OUT.test(normalize(question)) && said.some(({ status }) => status === "filled") && !said.some(({ status }) => status !== "filled")) {
    const { quote } = said[0]; // "filled in the form and submitted it"
    return { status: "complained", quote };
  }
  const claims = claimsIn(normalize(question));
  const claimed = (is: "acknowledged" | "complained" | "contacted"): Said | undefined => claims.filter((one) => one.is === is).map(({ quote }) => ({ status: is, quote }))[0];
  const of = (status: Said["status"]) => said.find((one) => one.status === status);
  // "I've pasted it into an email but haven't sent it": what they have not done is the last word.
  return of("not_sent") ?? of("acknowledged") ?? claimed("acknowledged") ?? of("complained") ?? claimed("complained") ?? said[0] ?? claimed("contacted") ?? null;
}
// Whether code finds any of this in the words by itself, without the model.
export const statedReading = (question: string) => statedOutcome(question) ?? statedStatus(question);
// What the airline, or the company, did about it.
export function statedOutcome(question: string) {
  const claim = mainClaim(claimsIn(normalize(question)).filter(({ is }) => is === "refused" || is === "no_reply" || is === "refunded"));
  // "It is all settled now": their own word, and nothing beside it that is still open.
  if ((!claim || claim.is === "refunded") && !OTHER_PARTY.test(normalize(question)) && !asksIfSettled(question) && saysOver(normalize(question))) return { status: "resolved" as const, quote: normalize(question).trim() };
  return claim && { status: claim.is as "refused" | "no_reply" | "refunded", quote: claim.quote };
}
// The answer to "is anything still outstanding?". A plain yes or no is read in case.ts.
export function readRest(question: string): "none" | "some" | null {
  const text = normalize(question);
  if (text.split(" ").length > 16 || /\?\s*$/.test(text) || asksForSomething(text)) return null;
  return saysOver(text) || saysNothing(text) ? "none" : saysLeft(text) || /^(?:yes|yeah|haan|haa|ha|hyan|हाँ|हां|হ্যাঁ|হ্যা)[\s,.!।]/u.test(text) ? "some" : null;
}
// "Three weeks since I wrote to them and total silence": besides the silence, that they wrote.
export const saysSent = (question: string) =>
  !OTHER_PARTY.test(normalize(question)) && ((impliesSent(normalize(question)) && !NOT_SENT.test(normalize(question))) || split(question, CLAUSES).some(({ text, isQuestion }) => !isQuestion && SENT.test(text) && !NEGATION.test(text) && no(text, NOT_SENT)));
// "I called them": they were in touch, and nothing says that a complaint was made.
export const saysOnlyContacted = (question: string) => !saysSent(question) && claimsIn(normalize(question)).some(({ is }) => is === "contacted");

// ---------- Both complaints at once ----------

// "Both", "dono", "দুটোই". Not when the message then tells the two apart.
const BOTH = /\b(?:both|neither|either of (?:them|the)|dono|donon|donu|duto\w*|duti\w*|dui ?ta\w*|ubhoy)\b|दोनों|दोनो|দুটো|দুটি|দুইটি|দুটোই|উভয়/u;
const APART = /\b(?:one|first|second|other|only|except|pehl[iae]|dusr[iae]|doosr[iae]|ek|sirf|ekta|prothom|onno)\b|पहल|दूसर|(?:^|\s)एक(?=\s)|सिर्फ|একটা|একটি|প্রথম|দ্বিতীয়|অন্য|শুধু/u;
// "All three", "all of them", "none of them", "तीनों", "সবাই". Not "at all", or "all my money".
const ALL: [RegExp, number | null][] = [
  [new RegExp(BOTH.source, "u"), 2],
  [/\ball (?:the |my |of the |of my )?(?:three|3)\b|\b(?:teeno|teenon|tino|tinon|tinte\w*|tinti\w*|tinta\w*|tin jon\w*|the three)\b|\bnone of the three\b|तीनों|तीनो|তিনটে|তিনটি|তিনটা|তিনজন/u, 3],
  [/\ball (?:the |my |of the |of my )?(?:four|4)\b|\b(?:charo|chaaro|charon|charte\w*|charti\w*)\b|चारों|चारो|চারটে|চারটি|চারটা/u, 4],
  [/\ball (?:the |my |of the |of my )?(?:five|5)\b|\b(?:paancho|pancho|panchta\w*)\b|पाँचों|पांचों|পাঁচটা|পাঁচটি/u, 5],
  [/\b(?:all|each|every ?one|none|any) of (?:them|these|those|the (?:airlines?|companies|complaints|cases)|my (?:complaints|cases))\b|\b(?:they|them) (?:have |are |were )?all\b|\ball (?:the |my |these |those )*(?:airlines|companies|complaints|cases|letters|problems|flights)\b|\bevery (?:one|single one|airline|company|complaint)\b|\beveryone\b|\b(?:sabhi|sabne|sab ne|sabko|sab ko|sab ke sab|saari (?:shikayat\w*|complaints?)|sab (?:shikayat\w*|complaints?|airlines?)|kisi (?:airline )?ne bhi|shob ?gulo\w*|sob ?gulo\w*|shobai|sobai|shob (?:obhijog|airline)\w*|sob (?:obhijog|airline)\w*|keui)\b|सभी|सबने|सब ने|सबको|सब को|सब (?:शिकायत|एयरलाइ)|सारी शिकायत|किसी (?:एयरलाइन )?ने भी|সবগুলো|সবগুলি|সবকটা|সবাই|সব (?:অভিযোগ|এয়ারলাইন)|কেউই/u, null],
];
// The same, put together: a word for "all" or "none" and, close by, what there are several of.
const THINGS = "(?:airlines?|company|companies|complaints?|cases|letters|shikaa?yat|obhijog|case|flights?)[a-z]*|(?:एयरलाइ|कंपनि|कंपनी|शिकायत|फ्लाइट|फ़्लाइट|उड़ान|केस|এয়ারলাইন|কোম্পানি|অভিযোগ|ফ্লাইট|কেস)[\\p{L}\\p{M}]*";
const EVERY = new RegExp(`(?<![\\p{L}\\p{M}])(?:all|every|each|sab|sabhi|saa?ri|saa?re|har|sh?ob|sh?ob ?kot[ai]|sh?ob ?gulo|protyek|protita|सब|सभी|सारी|सारे|हर|সব|সবকটা|সবকটি|সবগুলো|সমস্ত|প্রতিটি|প্রতিটা|প্রত্যেকটা|প্রত্যেক)(?![\\p{L}\\p{M}]) (?:[\\p{L}\\p{M}]+ ){0,2}?(?:${THINGS})`.normalize("NFC"), "u");
const NOT_ONE = new RegExp(`(?<![\\p{L}\\p{M}])(?:no|not one|not a single|not any|any|koi|koi bhi|kisi|kisi bhi|kono|कोई|कोई भी|किसी|किसी भी|কোনো|কোনও|কোন)(?![\\p{L}\\p{M}]) (?:(?:airline|company)[a-z]*|(?:एयरलाइ|कंपनी|এয়ারলাইন|কোম্পানি)[\\p{L}\\p{M}]*)`.normalize("NFC"), "u");
const NOT_ALL = /\b(?:not|n't|nearly|almost|except|but|besides|some|most|chhod\w*|chod kar|siwa|chhara|chara|bade)\b|छोड़|सिवा|अलावा|ছাড়া|বাদে/u;
// How many problems the message says it is about. `count` null: all there are. `isApart`: it then
// makes a difference between them, so it is not the same news for each.
export function saysAll(question: string): { count: number | null; isApart: boolean } | null {
  const text = normalize(question);
  const [pattern, count] = ALL.find(([words]) => words.test(text)) ?? (EVERY.test(text) ? [EVERY, null] : NOT_ONE.test(text) && NOT.test(text) ? [NOT_ONE, null] : []);
  if (!pattern) return null;
  const rest = text.replace(new RegExp(pattern.source, "gu"), " ");
  return { count: count ?? null, isApart: APART.test(rest) || (count !== 2 && NOT_ALL.test(rest)) };
}
export const saysBoth = (question: string) => (BOTH.test(normalize(question)) ? (APART.test(normalize(question)) ? "apart" : "both") : null);

const NOT_YET = /\b(?:will|promised?|soon|expect\w*|within|going to|milega|milegi|aayega|aayegi|dega|degi|denge|jaldi|pabo|debe|asbe|if|when)\b|मिलेगा|मिलेगी|आएगा|देंगे|जल्द|পাব|দেবে|আসবে/u;
// The label and the words together. `isModelOnly`: only whether the model's own reading holds. A label counts only with words that are really in the message
// and do not say the opposite; a reading by code needs no label. The same message always gives
// the same answer, so a saved record can be read again.
export const readChecked = (question: string, label: Status, quote: string | null) => {
  const { status, quote: words } = readStatus(question, label, quote);
  // What opens a step or says that money came needs the person's words to say it, and not only Sarvam.
  const needs = status === "complained" || status === "refused" || status === "no_reply" || status === "unsolved" || status === "refunded";
  // "I sent all three": what there are three of is what Haq has listed.
  const isAll = status === "complained" && saysAll(question) !== null && sentInWords(normalize(question)) && !/\?\s*$/u.test(question) && !NOT.test(normalize(question));
  const isModelOnly = needs && !isAll && statedStatus(question)?.status !== status && statedOutcome(question)?.status !== status && !bearsOut(status, normalize(question), normalize(words ?? "") || null);
  return { status, quote: words, isModelOnly };
};
// "I got an SMS that it was cancelled", "I did not request the cancellation": news of the flight, and not of a complaint.
// Only words of a few plain shapes count. For anything else Haq still asks what became of the complaint.
const ABOUT_COMPLAINT = /complain|grievance|appeal|\b(?:my|our) (?:e-?mail|mail|letter|request|message|claim)\b|\b(?:shikaa?yat|obhijog|ovijog)|refund|compensat|शिकायत|रिफंड|मुआवज|অভিযোগ|রিফান্ড|ক্ষতিপূরণ/u;
const TOLD_OF_IT = /\b(?:received|got|get) (?:an? |the |their |another )?(?:\S+ ){0,2}?(?:sms|text|messages?|e-?mail|mail|notification|notice|alert|whatsapp)\b/u;
const NOT_ASKED_FOR = /\b(?:did not|didn't|didnt|never|have not|haven't) (?:\w+ly )?(?:request(?:ed)?|ask(?:ed)?(?: for)?|want(?:ed)?|cancel(?:led|ed)?|approved?|agreed? to|authori[sz]ed?) (?:(?:it|this|that)(?: to be)?(?= cancel|[.,;!]|$)|(?:for )?(?:the |this |that |any |my |a )*(?:flight )?(?:to be )?cancel)|\b(?:cancel|radd)\S* (?:karne|karwane) (?:ko|ke liye) (?:nah?in?|kabhi nah?in?) (?:kaha|bola)|\b(?:batil|cancel) kor(?:te|ar kotha) (?:bolini|boli ni|chaini|chai ni)|(?:रद्द|कैंसिल|कैंसल) (?:करने|करवाने) (?:को|के लिए) (?:नहीं|नही) (?:कहा|बोला)|(?:বাতিল|ক্যানসেল) কর(?:তে|ার কথা) (?:বলিনি|চাইনি)/u;
const CANCELLED_IT = /\b(?:airlines?|company|they|it|flight(?: from \S+ to \S+)?|indigo|air india(?: express)?|akasa(?: air)?|spice ?jet|star air|fly ?91) (?:has |have |had |was |is |got |been |just |also )*cancel+ed\b|(?:\bcancel|\bbatil|\bradd|रद्द|कैंसिल|कैंसल|বাতিল|ক্যানসেল)\S* (?:kar|kr|ki|ho|kor|हो|कर|की|হ|কর)/u;
const MY_OWN = /\b(?:i|i've|we|we've|maine|humne|ami|amra)\b|(?<![\p{L}\p{M}])(?:मैंने|हमने|আমি|আমরা)(?![\p{L}\p{M}])/u;
export function isOnlyCancellation(question: string, quote: string | null | undefined): boolean {
  const text = normalize(question);
  if (/\?\s*$/u.test(question) || ABOUT_COMPLAINT.test(text) || statedReading(question)) return false;
  const clauses = split(question, CLAUSES).map((one) => one.text);
  const words = normalize(quote ?? "").replace(/[.,;!?।]+$/u, "");
  const beside = words ? clauses.filter((one) => one.includes(words) || words.includes(one.replace(/[.,;!?।]+$/u, ""))) : clauses;
  return beside.length > 0 && beside.every((one) => NOT_ASKED_FOR.test(one) || (TOLD_OF_IT.test(one) && /cancel/u.test(one)) || (CANCELLED_IT.test(one) && !MY_OWN.test(one)));
}
export function readStatus(question: string, label: Status, quote: string | null, isModelOnly = false): { status: Status; quote: string | null } {
  const none = { status: "not_said" as const, quote: null };
  const text = normalize(question);
  const said = statedStatus(question);
  const words = normalize(quote ?? "");
  const isSaid = label !== "not_said" && findQuotes(text, quote).length > 0;
  // What the words say by themselves does not wait for the model to notice it. It gives way only to
  // a label that closes less, or that rests on other words.
  const outcome = isModelOnly || PENDING.test(text) ? null : statedOutcome(question);
  if (outcome) {
    const isElsewhere = isSaid && !words.includes(outcome.quote) && !outcome.quote.includes(words);
    const keeps = label === "refused" || (label === "unsolved" && outcome.status !== "refused") || label === "no_reply" || label === "offered_flight" || label === "offered_refund" || (label === "resolved" && isElsewhere && outcome.status !== "refunded");
    if (!isSaid || !keeps) return outcome;
  }
  if (!isSaid) return said ?? none;
  if (isOnlyCancellation(question, quote)) return none; // whatever the label
  const labelled = { status: label, quote };
  // The words the label rests on are inside a question: "did they receive my complaint?"
  const asked = split(question, CLAUSES).some((one) => one.isQuestion && one.text.includes(words) && QUESTION_START.test(one.text)) || (asksIfSent(question)?.only ?? false);
  const isWaiting = said?.status === "acknowledged";
  // "Only half came", "the compensation has not been paid": money, whatever the label. Nobody answered the
  // complaint with that, so it never opens the next step. What it says of the money is kept in case.ts.
  if ((label === "refused" || label === "unsolved" || label === "no_reply" || label === "decided") && tellsOnlyMoney(text, words)) return mayHavePaid(words) && !NEGATION.test(words) && !NOT_YET.test(words) && !asked ? { status: "refunded", quote } : (said ?? none);
  switch (label) {
    case "resolved":
      if (NEGATION.test(words.replace(/\bno (?:problem|issue)s?\b/, "")) || NOT_YET.test(words) || asked) return said ?? none;
      if (isWaiting && PENDING.test(text)) return said!;
      // The label alone never ends a case. Words about money say that money came. For anything else Haq asks.
      if (saysOver(text)) return labelled;
      return mayHavePaid(words) && !saysLeft(text) ? { status: "refunded", quote } : (said ?? none);
    case "refunded":
      return NEGATION.test(words) || NOT_YET.test(words) || asked || !mayHavePaid(words) ? (said ?? none) : labelled;
    // "They have not told me the decision" is waiting, not a refusal or silence.
    case "no_reply":
      return isWaiting ? said! : labelled;
    case "refused": case "unsolved": case "decided":
      return PENDING.test(words) ? { status: "acknowledged", quote } : labelled;
    case "complained": case "acknowledged":
      if (said) return said;
      return asked || NEGATION.test(words) || NOT_SENT.test(words) ? none : labelled;
    case "not_sent":
      return said ?? (NEGATION.test(words) || NOT_YET.test(words) || NOT_SENT.test(words) ? labelled : none);
    default:
      return labelled;
  }
}
// The model says that it is over, and the words neither say so nor say the opposite.
export const maySettle = (question: string, quote: string) =>
  !NEGATION.test(normalize(quote)) && !NOT_YET.test(normalize(quote)) && !/\?\s*$/.test(question) && !saysLeft(normalize(question));
