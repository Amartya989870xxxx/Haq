// What a message says has happened to a complaint, read by code from the person's own words, clause
// by clause. A clause counts only when who did it, what was done, and whether it is denied, still to
// come, only offered or only asked about all fit together. So no single word decides anything, and
// what the model labels is compared with this instead of being believed.
// Every text here has been through normalize() in facts.ts. This file imports nothing, because facts.ts needs it.

// contacted     they called or spoke to the airline. That is not a complaint
// complained    they sent one
// acknowledged  the airline says that it has it
// refunded      money has reached them: all of it, a part, or they do not say. Not the same as a problem that is over
import type { MoneyState } from "./states.ts";

export type Said = "contacted" | "complained" | "acknowledged" | "refused" | "no_reply" | "refunded";
export type Claim = { is: Said; quote: string };

// Words of one idea, in all five ways people write. Latin words end where they end, unless "*".
export const idea = (latin: string, indic: string) =>
  new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:(?:${latin.replace(/(?<=[a-z])\*/g, "[a-z]*")})(?![\\p{L}\\p{M}])|(?:${indic}))`.normalize("NFC"), "u");
const has = (text: string, ...ideas: RegExp[]) => ideas.every((one) => one.test(text));
const any = (text: string, ...ideas: RegExp[]) => ideas.some((one) => one.test(text));

// "and", "but" and the like. parts.ts cuts at the same words.
export const JOINS = "and|but|nor|while|whereas|although|though|however|then|so|because|&|aur|lekin|magar|jabki|phir|isliye|kyunki|kyonki|ar|kintu|tobe|ebong|tai|karon|और|लेकिन|मगर|जबकि|फिर|इसलिए|क्योंकि|আর|কিন্তু|তবে|এবং|তাই|কারণ";
// "पर" is "but" after a verb, and "on" after a noun.
export const PAR = "(?<=(?:है|हैं|था|थी|थे|दिया|दी|दिए|दिये|लिया|गया|गई|गयी|गए|हुई|हुआ|हूँ|हूं|किया|की|कर|रहे|रहा|रही),?)\\s+पर(?=\\s)";
const CUT = new RegExp(`(?<=[.,;!?।\\n])\\s*|${PAR}\\s+|\\s+(?:(?:${JOINS})\\s+)+`.normalize("NFC"), "u");

// ---------- Whether it is said to have happened ----------

export const NOT = idea("yet to|not|no|never|none|nobody|neither|nothing|without|cannot|[a-z]+n't|nah?in?|nai|na|ni|nei|(?:pa[iy]|ho[iy]|kore|de[iy]|ashe|ase|jana[iy]|bole|mele|mane)ni", "नहीं|नही|ना(?=\\s|$)|न(?=\\s)|बिना|না(?![\\p{L}\\p{M}])|(?<![\\p{L}\\p{M}])(?!(?:কোম্পানি|আপনি|তিনি|যিনি|উনি|ইনি|এমনি|অমনি|জানি|পানি|রানি|হয়রানি|শুনানি|রাজধানি)(?![\\p{L}\\p{M}]))[\\p{L}\\p{M}]*নি(?![\\p{L}\\p{M}])|নেই");
const LATER = idea("will|would|shall|may|might|could|promis*|soon|expect*|going to|about to|planning|plan to|want to|milega|milegi|milenge|aa?yeg[aei]|deg[aei]|denge|kareng[ae]|karung[ai]|bhejung[ai]|jaldi|pabo|debe|asbe|korbo|pathabo|korben?", "मिलेग|मिलेंग|आएग|आयेग|देंगे|देगा|देगी|करूँगा|करूंगा|करूँगी|करूंगी|भेजूँ|भेजूं|जल्द|পাব|দেবে|আসবে|করব|পাঠাব");
export const IF = idea("if|unless|whether|in case|agar|yadi|jodi", "अगर|यदि|যদি");
const ASKS = /\?\s*$|^(?:(?:so|and|but|ok|okay|to|toh|तो|और|তো|আর|তাহলে) )*(?:did|do|does|has|have|had|is|are|was|were|will|would|can|could|should|shall|what|how|when|where|who|which|why|kya|क्या)(?![\p{L}\p{M}'])|(?:^|\s)(?:kya|क्या|কি|ki)$/u;
const happened = (text: string) => !any(text, IF, ASKS) && !has(text, LATER);

// ---------- Who ----------

const ME = idea("i|i've|i'd|we|we've|we'd|maine|mene|maene|mai|main|humne|hamne|hum|khud|ami|amra|nije", "मैंने|मैने|मैं|हमने|हम|खुद|ख़ुद|আমি|আমরা|নিজে");
const YOU = idea("you|haq|aap|aapne|apne|tum|tumne|apni|tumi", "आप|आपने|तुम|तुमने|हक़?(?=\\s|$)|আপনি|তুমি|হক(?![\\p{L}\\p{M}])");
// Hindi marks whoever did it with "ne". Bengali puts the person in the end of the verb.
const SOMEONE_ELSE = /(?<!\b(?:mai|main|hum|ham|mei))\s(?:ne|ने)(?=\s)|\bunh?[ao]?n?ho?ne\b|उन्होंने|उन्होने|(?<![\p{L}\p{M}])(?:उसने|इसने|इन्होंने)/u;
// "They", or a word for the airline, before what was done.
const THEM = idea("they|them|he|she|airlines?|company|customer care|support|helpline|unhone|unse|unko|unhe|unhein|ora|ore|oder|tara", "उन्होंने|उनसे|उनको|उन्हें|एयरलाइन|कंपनी|ওরা|ওদের|তারা|তাদের|এয়ারলাইন|কোম্পানি|কাস্টমার");

// ---------- What ----------

const MONEY = idea("money|refunds?|fare|fares|paisa|paise|paisey|paiso|rupees?|rupay*|taka|kiraya|kiraye|amount|payment|compensation|bh[ao]a?[dr]ar|bh[ao]a?[dr]a(?= (?:ferot|ferat|wapas|vapas|lauta|mil|peye))|mu?aa?[vw]a?za|khotipuron", "पैस|रिफंड|रिफ़ंड|रुपय|रुपए|रकम|रक़म|किराय|मुआवज|राशि|টাকা|রিফান্ড|ভাড়া|ক্ষতিপূরণ|পয়সা");
// What a ticket costs is money that came only beside a word for "back": "puro dam ferot diyeche".
const FARE = idea("price|cost|dam|daam|dham|mulya|mullo|keemat|kimat|khorcha|ticket money", "दाम|कीमत|क़ीमत|मूल्य|দাম|মূল্য|খরচ");
const BACK = idea("back|return(?:ed|s)?|refunded|reimbursed|repaid|ferot*|ferat*|pherot|firiye|fire|wapas|wapis|vapas|vaa?pas|waapas|laut[a-z]*", "वापस|वापिस|लौट|ফেরত|ফিরিয়ে|ফিরে");
// "Half of it is back in my account": nothing but money comes back there.
const IN_ACCOUNT = /\bback (?:in|on|into|to) (?:my|our) (?:[a-z]+ ){0,2}(?:account|card|wallet|bank)\b/u;
const namesMoney = (text: string) => MONEY.test(text) || has(text, FARE, BACK) || IN_ACCOUNT.test(text) || (/\b\d[\d,]{2,} (?:out )?of (?:the |my )?\d/.test(text) && BACK.test(text));
const CAME = idea([
  "(?:put|sent|given|gave|transferred|paid) (?:[^\\s]+ ){0,7}?back|(?:is|are|was|were|came|gone|went|now) back|back (?:in|on|into|to) (?:my|our)(?= )|reversed",
  "refunded|repaid|reimbursed|paid|credited|returned|gave|given|sent back|came|come back|(?:has|have|had)(?: (?:all|both|now|finally|just|also))? come|arrived|landed|received|got|recd",
  "(?:lauta|laut|wapas|wapis|vapas|vaa?pas|waapas|refund|transfer|credit|de|chuka|mil|aa?|ab) (?:kar |kr )?(?:di|diya|diye|dia|dee|ga?ya|ga?ye|ga?yi|gai|chuk[aei]|aaya|aaye)|lauta(?:ya|ye|yi)|(?:wapas|wapis|vapas|vaa?pas|waapas) ki(?:ya|ye|a)|mila|mile|aaya",
  "(?:ferot|ferat|pherot|mitiye|diye|peye|fire|phire|e?she|ese|dhuke|refund|joma|transfer|credit|shodh) (?:kore |diye |peye )?(?:diyech?h?en?|dieche|diyese|dilo|gech?h?[ei]|gelam|gelo|e?sh?ech?h?e|peyech?h?i|pelam|pore)|peyech?h?i|pelam|pelum|esh?ech?h?e|(?<!kore )(?:diyech?h?en?|dieche|dilo)",
].join("|"), [
  "(?:लौटा|वापस|वापिस|दे|चुका|मिल|आ|रिफंड|रिफ़ंड|ट्रांसफर|क्रेडिट) (?:कर )?(?:दी|दिया|दिए|दिये|गया|गए|गये|गई|चुक|आया|आए)|(?:वापस|वापिस) (?:किया|किए|की)|लौटाया|लौटाए|मिला|मिले|आया",
  "(?:ফেরত|মিটিয়ে|দিয়ে|পেয়ে|ফিরে|এসে|ঢুকে|রিফান্ড|জমা|ট্রান্সফার|ক্রেডিট|শোধ|পরিশোধ) ?(?:করে |দিয়ে )?(?:দিয়েছে|দিল|গেছি|গেছে|গিয়েছি|গিয়েছে|এসেছে|পেয়েছি|পেলাম|গেলাম|গেল|পড়েছে)|পেয়েছি|পেলাম|(?<!করে )(?:দিয়েছে|দিল)(?![\\p{L}\\p{M}])|এসেছে",
].join("|"));
// "Akasa ne paisa diya": only with a word for who gave it. "Paisa diya tha" may be the person's own payment.
// The giving has to be of the money: "muavza dene se mana kar diya" and "refund ka case band kar diya" end in the same verb.
const GAVE_WORDS = "(?: (?:wapas|bhi|hi|mujhe|hame|hume|hamein|humein|poora|pura|aadha|to|वापस|भी|ही|मुझे|हमें|हमे|पूरा|आधा|तो)){0,3} (?:(?:de|दे) )?(?:diya|diye|dia|दिया|दिए|दिये)(?![\\p{L}\\p{M}])";
const GAVE = new RegExp(`(?:\\b(?:paisa|paise|paisey|refund|rupees?|rupay\\w*|kiraya|amount|mu?aa?[vw]a?[zj]a|harjana)|पैसा|पैसे|रिफंड|रिफ़ंड|रुपये|रुपए|रुपया|किराया|रकम|रक़म|राशि|मुआवज़ा|मुआवजा|हर्जाना)${GAVE_WORDS}`.normalize("NFC"), "u");
const PAID_ME = /\b(?:paid|refunded|reimbursed|repaid) (?:me|us|up|back|in full|in part|everything|half|part|some|only|the rest|the balance|(?:my|our|the) (?:[a-z]+ ){0,2}(?:tickets?|fares?|money|amount))\b/u;
// What ought to have happened, what is hoped or guessed, and what the airline says it did: none of it
// is money that arrived. Nor is somebody else's money, when nothing says that it was for this ticket.
const NOT_A_FACT = idea("should|ought|must|supposed|meant to|could|might|may|would|hop(?:e|ed|ing)|wish*|want*|wait*|expect*|claim(?:s|ed|ing)?|says?|said|saying|told|promis*|allegedly|apparently|chaa?hiye*|chaiye|hoga|hogi|honge|kehte|kehta|bolte|bolta|bola tha|kaha tha|uchit|dorkar|hoyto|bolche|boleche|bolechhe|dabi", "चाहिए|होगा|होगी|होंगे|शायद|कहते|कहा था|बोलते|बोला था|दावा|উচিত|দরকার|কথা ছিল|হয়তো|নিশ্চয়|বলছে|বলেছে|দাবি");
const SOMEBODY = idea("friend*|brother*|sister*|cousin*|colleague*|neighbou?r*|uncle*|aunt*|dost|bhai|behen|behan|padosi|bondhu|bon|dada|didi", "दोस्त|भाई|बहन|पड़ोसी|বন্ধু|ভাই|বোন|দাদা|দিদি");
const NOT_MONEY = idea("voucher*|coupon*|points|credit note|credit shell", "वाउचर|কুপন|ভাউচার");
const OFFERS = idea("offer*|propos*|willing|agreed|ready|instead|pesh*|raa?[jz]i", "ऑफर|पेशकश|राज़ी|राजी|तैयार|অফার|প্রস্তাব|রাজি");
// "I paid the fare", "मैंने पैसे दिए": the person's money going out.
const I_PAY = /\b(?:i|we)(?:'ve|'d| have| had)?(?: \w+)? (?:paid|gave|given|returned|sent)\b|\b(?:maine|mene|humne|hamne)\b|मैंने|मैने|हमने|\b(?:charged|overcharged|deducted)\b/u;

// Turning a claim down. "They are not paying" is not in it: that says only that nothing has come.
// The act and its "no" belong together: "na bole" alone is "without telling".
const REFUSAL = idea([
  "refus*|reject*|declin*|denied|denies|deny|turned (?:me |us |it |them |this |that |(?:my|our|the) [a-z]+ )?down|turned (?:me|us) away|(?:said|says|saying|told (?:me|us)) no",
  "(?:won't|will not|wouldn't|would not|not going to|unwilling to|not willing to|not ready to|refusing to) (?:[a-z]+ )?(?:pay|refund|give|return|compensate|help|accept|consider|be (?:paid|refunded|given|returned|compensated|reimbursed))|(?:not|n't|never) (?:agree*|accept*)",
  "mana (?:kar|kr|kiy|bol)[a-z]*|manaa|inkaa?r|enkaa?r|thukra*|kharij|na (?:kar|bol|keh|kah) (?:di|diya|rahe|raha)|nah?in? (?:maa?n[a-z]*|deng[aei]|deg[aei]|dena|manzoo?r)|(?:raa?[jz]i|taiyaa?r|tayyaa?r) nah?in?",
  "na (?:kore|bole) (?:di[a-z]*|dey[a-z]*)|na (?:korech?h?e|bolech?h?e|korlo|bollo)|raa?[jz]i (?:hoy ?ni|hoi ?ni|hoini|hoche na|hoch?h?e na|holo na|hol na|noy|na|nei)|os?sh?ikar|as?sh?ikar|prott?akh*|nakoch|(?:debe|debena|dite chay|dite chaiche|dite raa?[jz]i) ?na",
].join("|"), [
  "मना (?:कर|कि)|इनकार|इंकार|ठुकरा|खारिज|ख़ारिज|अस्वीकार|रिजेक्ट|(?:नहीं|नही) (?:मान|देंगे|देगा|देगी|देना|मंज)|(?:राज़ी|राजी|तैयार) (?:नहीं|नही)|ना (?:कर|बोल|कह) दि",
  "না (?:করে|বলে) (?:দি|দে)|না (?:করেছ|বলেছ|করল|বলল)|রাজি (?:হয়নি|হয় নি|নয়|না|হল না|হলো না|হচ্ছে না|হননি)|অস্বীকার|প্রত্যাখ্যান|খারিজ|নাকচ|রিজেক্ট|(?:দেবে|দিতে চায়|দিতে চাইছে|দিতে রাজি) না|মানেনি|মানল না",
].join("|"));
const NOT_REFUSED = /\b(?:not|never|n't)(?: \w+)? (?:refus|reject|declin|den(?:y|ied))|\b(?:mana|reject|kharij|inkaa?r) nah?in?\b|मना नहीं|खारिज नहीं|इनकार नहीं|খারিজ করেনি|না করেনি/u;
const I_REFUSE = /\b(?:i|we)(?:'ve|'d| have| had)?(?: \w+)? (?:refus|reject|declin|turned|said no|denied)|\b(?:maine|mene|humne|hamne)\b|मैंने|मैने|हमने|\b(?:ami|amra)\b.*(?:ch?h?i|lam)$|(?:আমি|আমরা).*(?:ছি|লাম)$/u;
const AT_THE_GATE = idea("board*|gate|entry|check-?in|seat", "बोर्डिंग|गेट|সিট|বোর্ডিং|গেট");

const REPLY = idea("repl*|respon*|answer*|wrote back|written back|write back|got back|get back|heard|revert*|word|jawaa?b|javaa?b|uttar|uttor|jobab|shara|silen*|ignor*", "जवाब|उत्तर|रिप्लाई|रिप्लाइ|উত্তর|জবাব|সাড়া|রিপ্লাই");
const SILENCE = idea("silen*|ignor*", "चुप|চুপ");
const NOT_CONTENT = idea("satisf*|happy|solv*|help*|useful|question|decision|santush?t|khush|faisla|siddhanto", "संतुष्ट|खुश|हल|फैसला|फ़ैसला|সন্তুষ্ট|খুশি|সিদ্ধান্ত|সমাধান");
const I_ANSWER = /\b(?:i|we)(?:'ve| have| had| did)?(?: not|n't| never)(?: \w+)? (?:repl|respond|answer|written|wrote|got back)|\b(?:maine|humne)\b.*\b(?:nah?in?)\b|(?:मैंने|हमने).*जवाब/u;

// A complaint itself, not a draft or a form.
export const COMPLAINT = idea("complaints?|complain|complains|letters?|e-?mails?|mails?|appeals?|applications?|grievances?|shikaa?yat*|obhijog*|ovijog*|chitth?i|chitth?iy*|chithi[a-z]*", "शिकायत|कंप्लेंट|कम्प्लेंट|पत्र|चिट्ठी|चिट्ठि|ईमेल|मेल(?=\\s|$)|अर्ज़ी|अर्जी|অভিযোগ|চিঠি|ইমেল|ইমেইল|মেল(?![\\p{L}\\p{M}])|মেইল");
const SENT_EN = /\b(?:i|i've|i'd|we|we've|we'd)(?: [\w']+){0,3}? (?:e?mailed|sent|submitted|filed|lodged|registered|raised|made|posted|forwarded|put in|wrote|written|dropped)\b/u;
const I_COMPLAINED = /\b(?:i|i've|i'd|we|we've|we'd)(?: (?:have|had|already|also|just|then|both|formally|officially))* complained\b/u;
const WAS_SENT_EN = /\b(?:complaints?|letters?|e-?mails?|appeals?|applications?|grievances?)(?: (?:has|have|had|was|were|been|is|are|already|now|all|both|just|also|got|then|finally|i|we|i've|we've))* (?:sent|submitted|filed|lodged|e?mailed|registered|raised|(?:went|gone) (?:to|out|in|off|through|by|from|today|yesterday|this|last))\b/u;
const WROTE_TO_EN = /\b(?:i|i've|i'd|we|we've|we'd)(?: [\w']+){0,2}? (?:e?mailed|wrote|written|complained)(?: (?:it|this|that|about it|already))? ?(?:to )?(?:(?:the|their|its|both|all) )?(?:(?:of|three|two) )*(?:airlines?|company|companies|them|customer|support|nodal|appellate|indigo|air india|akasa|spicejet|star air|fly ?91|airsewa)\b/u;
const SENT_IN = idea([
  "(?:bhej|daal|dal|jama|submit|file|darj|register|mail|email|kar|kr|karwa|karva|kara|de) ?(?:kar |kr |kara |karwa )?(?:di|diya|diye|dia|dee|chuk[aei]|rakh[aei])(?: hai| hain| thi| tha| hoon| hun| hu)?|bhej[aei]|(?:complaints?|complain|shikaa?yat|e?mail)(?: bhi)? (?:ki|kiya|kiye)(?: hai| thi| tha)?$",
  "(?:pathiye|kore|korey|joma|janiye|diye) ?(?:diyech?h?i|dilam|dich?h?i|felech?h?i|rekhech?h?i)|pathiyech?h?i|pathalam|korech?h?i|korlam|janiyech?h?i|janalam",
].join("|"), [
  "(?:भेज|डाल|जमा कर|जमा करा|दर्ज कर|दर्ज करा|सबमिट कर|फाइल कर|फ़ाइल कर|मेल कर|ईमेल कर|कर|करा|दे) ?(?:दी|दिया|दिए|चुक|रखी)|भेजी|भेजा|(?:शिकायत|कंप्लेंट|मेल|ईमेल)(?: भी)? (?:की|किया)(?: है| थी| था)?$",
  "(?:পাঠিয়ে|করে|জমা|জানিয়ে|দিয়ে) ?(?:দিয়েছি|দিলাম|ফেলেছি|রেখেছি)|পাঠিয়েছি|করেছি|করলাম|জানিয়েছি|জানালাম|পাঠালাম",
].join("|"));
export const saysSent = (normalized: string) => SENT_EN.test(normalized) || SENT_IN.test(normalized);
// Something else was done with it.
const OTHERWISE_DONE = idea("band|bondho|close[ds]?|closing|reject*|cancel*|batil|khatam|resolve[ds]?|solve[ds]?|drafts?|taiyaa?r|tayyaa?r|toiri|ready|typed?|fill*|bhar|bhore|bana|baniye|khosra|save[ds]?|copy|copied|(?:their|his|her) (?:complaints?|letters?|e-?mails?|mails?)", "बंद|रद्द|खारिज|तैयार|भर|बना|ड्राफ्ट|ड्राफ़्ट|বন্ধ|বাতিল|খারিজ|তৈরি|ভরে|পূরণ|বানিয়ে|খসড়া|ড্রাফ্ট|ড্রাফট|লিখে ফেলেছি");
const ELSEWHERE = idea("landlord|bank|shop|shopkeeper|seller|police|court|makan ?malik|dukandar|dukaa?n|bariwall?a|dokan|friend|insurance|hotel", "मकान ?मालिक|दुकान|बैंक|पुलिस|दोस्त|বাড়িওয়ালা|দোকান|ব্যাঙ্ক|ব্যাংক|পুলিশ|বন্ধু");

const GOT_IT = idea("received|got|has|have|mil (?:ga?yi|ga?ya|gai|chuk[aei])|peyech?h?en?|peye gech?h?e|grohon korech?h?e|receive korech?h?e", "मिल गई|मिल गया|मिल चुक|प्राप्त|পেয়েছে|পেয়ে গে|গ্রহণ");
const TELLS_ME = idea("say|says|said|told|confirm*|wrote|replied|acknowledg*|janiyech?h?e|janalo|bolech?h?e|bollo|bataya|bola|kaha|likha", "बताया|कहा|बोला|लिखा|জানিয়েছে|জানাল|বলেছে|বলল|লিখেছে");
const SPOKE = idea("called|phoned|rang|telephoned|spoke|spoken|talked|contacted|visited|went to|asked|(?:call|phone|fone|fon|contact|sampark) (?:kiya|kiye|kar|kr|korech?h?i|korlam|kore)[a-z]*|baat (?:ki|kar|hui)|kotha (?:bolech?h?i|bollam|hoyech?h?e)|jogajog korech?h?i", "(?:फोन|फ़ोन|कॉल|संपर्क) (?:किया|कर)|बात (?:की|हुई)|(?:ফোন|কল|যোগাযোগ) কর(?:েছি|লাম)|কথা (?:বলেছি|বললাম|হয়েছে)");

// ---------- One clause ----------

export const isRefund = (text: string) =>
  happened(text) && !any(text, NOT, NOT_A_FACT, SOMEBODY, NOT_MONEY, OFFERS, I_PAY) && !ELSEWHERE.test(text.replace(OWN_BANK, " ")) &&
  // A refusal is never money that came, whatever verb it ends in.
  (PAID_ME.test(text) || !REFUSAL.test(text) || NOT_REFUSED.test(text)) && (PAID_ME.test(text) || (namesMoney(text) && CAME.test(text)) || (GAVE.test(text) && SOMEONE_ELSE.test(text)));
export const isRefusal = (text: string) =>
  !any(text, IF, ASKS, NOT_REFUSED, I_REFUSE, AT_THE_GATE, ELSEWHERE) &&
  // "Will not pay" is a refusal in the same words that make it one for the money, so that the two never disagree.
  ((REFUSAL.test(text) && !(isPutOff(text) && notGiven(text))) || (!any(text, SOMEBODY, I_PAY, YOU) && saysWillNotGive(text) && isTheirWord(text)));
const isSilence = (text: string) =>
  !any(text, IF, ASKS, I_ANSWER, ELSEWHERE, NOT_CONTENT) && has(text, REPLY) && any(text, NOT, SILENCE) && !isRefusal(text);
export const isSending = (text: string) => {
  if (!happened(text) || any(text, NOT, YOU, ELSEWHERE, OTHERWISE_DONE, REFUSAL)) return false;
  if (WROTE_TO_EN.test(text) || I_COMPLAINED.test(text)) return true;
  if (!COMPLAINT.test(text)) return false;
  return SENT_EN.test(text) || WAS_SENT_EN.test(text) || (SENT_IN.test(text) && !SOMEONE_ELSE.test(text));
};
const isContact = (text: string) => happened(text) && !any(text, NOT, YOU, ELSEWHERE) && has(text, SPOKE) && (ME.test(text) || /(?:ch?h?i|lam|ছি|লাম)$/u.test(text)) && !/\bto (?:book|buy)\b/.test(text);

const clauses = (text: string) => text.split(CUT).map((part) => ({ text: part.replace(/[\s.,;!।]+$/u, "").trim() })).filter(({ text: one }) => /[\p{L}\p{N}]/u.test(one));

// Everything the message says, in its order. `normalized` is the whole message.
export function claimsIn(normalized: string): Claim[] {
  let isTheirs = false; // the complaint is what the clause before was about, so "it" is the complaint
  return clauses(normalized).flatMap(({ text }): Claim[] => {
    const found: Claim[] = [];
    if (isRefusal(text)) found.push({ is: "refused", quote: text });
    else if (isSilence(text)) found.push({ is: "no_reply", quote: text });
    else if (isRefund(text)) found.push({ is: "refunded", quote: text });
    if (isSending(text)) found.push({ is: "complained", quote: text });
    // "I complained and they told me that they got it": what they got is the complaint.
    else if (!found.length && isTheirs && happened(text) && !any(text, NOT, MONEY, I_PAY) && has(text, GOT_IT) && (any(text, THEM, SOMEONE_ELSE) || TELLS_ME.test(text))) found.push({ is: "acknowledged", quote: text });
    else if (!found.length && isContact(text)) found.push({ is: "contacted", quote: text });
    isTheirs = COMPLAINT.test(text) || isSending(text) || (isTheirs && !MONEY.test(text));
    return found;
  });
}

// The one that counts when a text is about one problem. Money back beside a refusal does not close
// it. An answer counts for more than the sending before it.
export function mainClaim(claims: Claim[]): Claim | null {
  const last = (...kinds: Said[]) => claims.findLast(({ is }) => kinds.includes(is));
  return last("refused", "no_reply") ?? last("refunded") ?? last("acknowledged") ?? last("complained") ?? last("contacted") ?? null;
}
// "They rejected my complaint", "no reply to my email": it had been sent. A plain "they said no" does
// not say so. "They refused to take my complaint" says the opposite.
const NOT_TAKEN = /\b(?:refus\w*|declin\w*|won't|will not|not) (?:to )?(?:take|accept|register|receive|record)|\b(?:lene|likhne|darj karne) se\b|लेने से|दर्ज करने से|\b(?:nite|nitey)\b|নিতে/u;
export const impliesSent = (text: string) =>
  claimsIn(text).some(({ is, quote }) => is === "complained" || ((is === "refused" || is === "no_reply") && COMPLAINT.test(quote) && !NOT_TAKEN.test(quote) && !/\b(?:by|via|on|through) (?:e-?mail|mail|letter)\b/.test(quote)));

// ---------- Whether they want something ----------

const REQUEST = idea("what|whats|what's|how|when|where|who|whom|which|why|tell|give|show|send|write|draft|make|explain|help|need|want|please|pls|should|can|could|next|kya|kaise|kahan|kaha|kab|kaun|kis|kisko|kise|kitn[aei]|kyu?o?n|chahiye|chaiye|batao|bata|bataiye|bataye|banao|bana|likho|likh do|dijiye|do|agla|aage|ki kor*|kothay|kokhon|kake|keno|koto|kivabe|kibhabe|chai|bolun|bolo|baniye|likhe din|din|dao|erpor|porer|ebar", "क्या|कैसे|कहाँ|कहां|कब|कौन|किस|कितन|क्यों|चाहिए|बता|बना|लिख(?!ित)|दीजिए|दीजिये|दो(?=\\s|$)|अगल|आगे|কী|কি(?![\\p{L}\\p{M}])|কীভাবে|কিভাবে|কোথায়|কখন|কাকে|কেন|কত|চাই|বলুন|বলো|বানিয়ে|লিখে|দিন(?![\\p{L}\\p{M}])|দাও|এরপর|পরের|এবার");
// "The officer, who turned me down": that asks nothing.
const WHO_DID = /, (?:who|which|when|where)(?= )/gu;
export const asksForSomething = (text: string) => /\?/.test(text) || REQUEST.test(text.replace(WHO_DID, " "));

// ---------- Money, and whether the matter is over ----------

// What reached them is told apart from what did not: a refund, all of it or a part, and compensation.
// None of these says that the problem is over.
//   received     money came, and they do not say how much of it
//   outstanding  they say that it has not come
// `isRest`: read from a word about what is missing. By itself it does not say that anything came.
export type Money = { of: "refund" | "compensation"; state: MoneyState; quote: string; isRest?: true };

const COMPENSATION = idea("compensation|compo|mu?aa?[vw]a?[zj]a|mu?aa?[vw]a?[zj]e|harja*|khotipuron*|kshotipuron*", "मुआवज|मुआवज़|हर्जान|ক্ষতিপূরণ");
const PARTLY = idea("ordhek*|adhek*|odhek*|quarter|fraction|chunk|hissa|chauthai|a third|two thirds|half|partial*|part|partly|some|less|short|aa?dha|aa?dhe|aa?dhi|kuch|thoda|thode|ardhek*|kich?hu*|kichuta", "आध|कुछ|थोड़|अधूर|हिस्स|चौथाई|অর্ধেক|আধা|কিছু|আংশিক");
const ONLY = idea("only|just|sirf|bas|shudhu|sudhu|kebol", "सिर्फ|सिर्फ़|केवल|बस(?=\\s)|শুধু|কেবল");
const WHOLE = idea("every rupee|every paisa|entirety|sampurn*|full|fully|whole|entire|all|everything|complete|completely|total|poo?ra|pura|pure|puri|poo?re|poo?ri|sa+ra|sa+re|puro*|purota|shob|sob|shompurno", "पूर[ाेी]|सार[ाेी]|संपूर्ण|सम्पूर्ण|समूच|সমস্ত|পুরো|সব(?:টা|টাই|ই)?(?![\\p{L}\\p{M}])|সম্পূর্ণ|গোটা");
const REST = idea("rest|remaining|remainder|balance|baa?ki|baqi|bakaya|bakeya|bachaa?|shesh", "बाकी|बाक़ी|बकाया|बचा|বাকি|বকেয়া");
const STILL_DUE = idea("pending|outstanding|missing|owe|owes|owing|awaited|overdue|left|remains?|remaining|unpaid|baa?ki|baqi|bakaya|bakeya|still waiting|waiting for", "बाकी|बाक़ी|बकाया|लंबित|इंतज़ार|इंतजार|বাকি|বকেয়া|অপেক্ষা");
// Whether it is due at all, or wanted, says nothing about what came.
const NOT_NEWS = idea("due any|entitled|eligible|applicable|owed|deserve|want*|need*|chaa?hiye*|chahta|chahti|chai|chaina|dorkar", "चाहिए|चाहता|चाहती|हक़?दार|চাই|দরকার|প্রাপ্য");
const PART_OF = /\b\d[\d,.]* (?:rupees |rs |taka )?(?:out )?of\b|(?<!\d)\d{1,2} ?(?:%|percent|per cent|pratishat|shotangsho|प्रतिशत|শতাংশ)/u;
const MONEY_CUT = /\s+(?:par|pr|yet(?! to )|except|except for|minus)\s+|\s+(?=(?:without|bina|বাদে|ছাড়া)\s)/u;
const SAID = idea("said|say|says|saying|told|promis*|assured|confirmed|wrote|bola|bole|bol (?:diya|rahe|raha|rahi|diyeche)|bolte|bataya|kaha|kehte|kehta|keh (?:diya|rahe|raha|rahi)|bolech?h?e|bolche|bollo|janiyech?h?e|janalo", "बोला|बोलते|बोल दिया|बोल रह|कहा(?![\\p{L}\\p{M}])|कहते|कहती|कह दिया|कह रह|बताया|वादा|বলেছে|বলছে|বলে দিয়েছে|বলল|জানিয়েছে|জানাল");
const LITTLE = /^(?:the|my|our|a|an|and|both|also|too|full|whole|of|it|mera|mere|amar|bhi|dono|duto|o|i|দুটোই|দুটো|ও|भी|दोनों|मेरा|আমার)$/u;

// "They will not return it", said of somebody else: a verb of giving or giving back, in the future, with a "no". Read
// from the endings of the verb, so "wapas nahi karenge", "लौटाएंगे नहीं" and "ফেরাবে না" need no list of their own.
// "It will not come" is none of these: that is a guess, and nobody has refused.
const WILL_GIVE = idea("(?:kar|kr|lauta|lota|chuka|bhar)(?:y|v)?(?:enge|engey|ega|egi)|(?:kor|fera|phera|phira|fira|mita|meta|shodh kor)be?n?", "(?:कर|लौटा|चुका|भर)(?:ेंगे|एंगे|येंगे|ेगा|एगा|ेगी|एगी)|(?:কর|ফেরা|ফিরিয়ে দে|মেটা|মিটিয়ে দে)বে(?:ন|)(?![\\p{L}\\p{M}])");
// "They will not take long to refund", "not only", "not before Monday", "I think they will not": late, or a guess. Nobody
// has refused. Where Sarvam calls it a refusal, Haq asks.
const NOT_FINAL = idea("able|until|till|before|yet|tomorrow|i think|i guess|i fear|i feel|afraid|worried|probably|maybe|perhaps|seems?|looks like|shaa?yad|lagta|lag raha|mone ho[yi]|mone hocche|ho[iy]to|bodhh?o[iy]|kal|tak|porjonto", "शायद|लगता|लग रहा|कल|तक(?![\\p{L}\\p{M}])|মনে হয়|মনে হচ্ছে|হয়তো|বোধহয়|কাল|পর্যন্ত");
// "They now say that they will not pay" is a refusal. "They say that they will not pay now" is not: what counts is
// whether the "now" belongs to the saying or to the paying.
const NOW = idea("now|today|this week|abhi|ekhon|ekhoni|aaj|aj", "अभी|आज|এখন|আজ");
const NO_REFUSAL = /\b(?:not|n't|never) (?:only|take long|be long|take (?:much|more) time)\b/u;
const isPutOff = (text: string) => NO_REFUSAL.test(text) || NOT_FINAL.test(text) || NOW.test(text.slice(Math.max(0, ...[...text.matchAll(new RegExp(SAID.source, "gu"))].map(({ index }) => index))));
const saysWillNotGive = (text: string) => !isPutOff(text) && notGiven(text);
const notGiven = (text: string) => NOT.test(text) && ((WILL_GIVE.test(text) && any(text, BACK, GIVING, MONEY, COMPENSATION)) || has(text, WILL_BE, GIVING) || (has(text, WILL_BE, BACK) && !CAME_BACK.test(text)));
const CAME_BACK = idea("come|aa?yeg[aei]|milega|milegi|milenge|asbe|pabo", "आएग|आयेग|मिलेग|मिलेंग|আসবে|পাব");
// "Akasa will not pay": whoever stands before "will not" is the one who will not. Money itself, or "I", is nobody.
const NAMED_WILL_NOT = /(?:^|\s)(?!(?:i|we|you|it|that|this|there|which|refund|money|fare|amount|compensation|rest|half|probably|still|also)\s)[\p{L}\p{M}\d]+ (?:will not|won't|will never)(?=\s)/u;
const isTheirWord = (text: string) => any(text, SAID, THEM, SOMEONE_ELSE) || NAMED_WILL_NOT.test(text);
// Money from somebody who has nothing to do with the ticket: "the bank refunded my card fee", "my friend sent it".
export const isFromElsewhere = (text: string) => SOMEBODY.test(text) || ELSEWHERE.test(text.replace(OWN_BANK, " "));
// Something was paid in, whatever it was for: "₹4,000 was credited". Never by itself a refund.
export const isCredit = (text: string) =>
  clauses(text).some(({ text: one }) => happened(one) && !any(one, NOT, NOT_A_FACT, OFFERS, NOT_MONEY, I_PAY, REFUSAL) && (speaksOfMoney(one) || /(?:₹|\brs\.? ?|\binr ?)\d|\d ?(?:rupees|rupay\w*|taka|रुप|টাকা)/u.test(one)) && any(one, CAME, PAID_ME));
// Words that ask, or that suppose: nothing in them is news.
// They may have refused, or only put it off, or the person fears it. Code cannot tell, so it is a question.
export const mayRefuse = (text: string) => clauses(text).some(({ text: one }) => notGiven(one) && isPutOff(one) && !NO_REFUSAL.test(one) && !any(one, IF, ASKS, SOMEBODY, ELSEWHERE, I_PAY, YOU, NOT_REFUSED));
export const isSupposed = (text: string) => any(text, IF, ASKS) || NOT_NEWS.test(text) || OFFERS.test(text);
export const namesCompensation = (text: string) => COMPENSATION.test(text);
export const namesRefund = (text: string) => !COMPENSATION.test(text) && (namesMoney(text) || FARE.test(text));

const isPromise = (text: string) => !any(text, IF, ASKS, SOMEBODY, ELSEWHERE, I_PAY, NOT, OFFERS, YOU) && has(text, LATER) && has(text, SAID);

const isOnlyPart = (text: string) => (PARTLY.test(text) || PART_OF.test(text)) && text.replace(PART_OF, " ").split(" ").filter(Boolean).every((word) => PARTLY.test(word) || ONLY.test(word) || LITTLE.test(word) || MONEY.test(word) || /^\d|^(?:about|around|was|is|hi|he|ta|matro|से|ही|था|है|মাত্র)$/u.test(word));
// Whether the words themselves say what the money was for or who gave it. "Money came into my account" does not.
export const saysWhoseMoney = (text: string) => /refund|रिफंड|रिफ़ंड|রিফান্ড/u.test(text) || any(text, COMPENSATION, FARE, BACK, THEM) || /\b(?:tickets?|flights?|trains?|bus|fares?|kiraya|bhada|bhara|claim|complaint)\b|टिकट|फ्लाइट|ट्रेन|किराय|শিকায়ত|টিকিট|ফ্লাইট|ট্রেন|ভাড়া/u.test(text);
export function moneyIn(normalized: string): Money[] {
  const parts = clauses(normalized).flatMap(({ text }) => text.split(MONEY_CUT)).map((text) => text.trim()).filter(Boolean);
  const read = parts.map((text): Money | "bare" | null => {
    const of = COMPENSATION.test(text) ? ("compensation" as const) : ("refund" as const);
    if (isRefund(text)) {
      const isPart = PARTLY.test(text) || PART_OF.test(text) || (ONLY.test(text) && (/\d/.test(text) || (of === "refund" && !/refund|रिफंड|रिफ़ंड|রিফান্ড/u.test(text))));
      return { of, state: isPart ? "partial" : WHOLE.test(text) || REST.test(text) || /\bin full\b/.test(text) ? "full" : "received", quote: text };
    }
    const isNamed = of === "compensation" || namesMoney(text);
    // "They said the refund will come": said, and not paid.
    if (isNamed && isPromise(text)) return { of, state: "promised", quote: text };
    // "They told me nothing will be given back": they have said that they will not pay it.
    if (isNamed && !any(text, IF, ASKS, SOMEBODY, ELSEWHERE, I_PAY, YOU, NOT_REFUSED) && saysWillNotGive(text) && isTheirWord(text)) return { of, state: "refused", quote: text };
    if (any(text, IF, ASKS, SOMEBODY, ELSEWHERE, I_PAY) || has(text, LATER) || NOT_NEWS.test(text)) return null;
    if (isNamed && REFUSAL.test(text) && !NOT_REFUSED.test(text)) return I_REFUSE.test(text) || AT_THE_GATE.test(text) ? null : { of, state: "refused", quote: text };
    // "The rest has not come", "but not in full": a part came. "Compensation pending": it did not.
    if (NOT.test(text) && (WHOLE.test(text) || (REST.test(text) && isNamed))) return { of, state: "partial", quote: text, isRest: true };
    if (isNamed && !NOT_A_FACT.test(text) && (NOT.test(text) || STILL_DUE.test(text))) return REST.test(text) && of === "refund" ? { of, state: "partial", quote: text, isRest: true } : { of, state: "outstanding", quote: text };
    return isNamed && text.split(" ").every((word) => LITTLE.test(word) || MONEY.test(word) || COMPENSATION.test(word)) ? "bare" : null;
  });
  // "The refund came but only half", "it came, all of it": how much it was stands in a piece of its own.
  read.forEach((one, i) => {
    const before = read[i - 1];
    if (one === null && before && before !== "bare" && (before.state === "received" || before.state === "full") && !before.isRest && isOnlyPart(parts[i])) before.state = "partial";
    if (one === null && before && before !== "bare" && before.state === "received" && before.of === "refund" && WHOLE.test(parts[i]) && !NOT.test(parts[i]) && parts[i].split(" ").every((word) => WHOLE.test(word) || LITTLE.test(word) || ONLY.test(word) || /^(?:hi|ही|of|it)$/u.test(word))) before.state = "full";
  });
  // "They did not give the whole fare, only half came back": the piece before says what came back.
  read.forEach((one, i) => {
    if (one !== null || i === 0 || !happened(parts[i]) || any(parts[i], NOT, NOT_A_FACT, SOMEBODY, NOT_MONEY, OFFERS, I_PAY, REFUSAL) || isFromElsewhere(parts[i]) || !has(parts[i], BACK, CAME)) return;
    const topic = parts[i - 1];
    if (!namesMoney(topic) && !COMPENSATION.test(topic)) return;
    read[i] = { of: COMPENSATION.test(topic) ? "compensation" : "refund", state: PARTLY.test(parts[i]) || PART_OF.test(parts[i]) ? "partial" : WHOLE.test(parts[i]) ? "full" : "received", quote: parts[i] };
  });
  // "Refund and compensation both came": what happened is said once, for the two.
  const all = read.flatMap((one, i): Money[] => {
    if (one !== "bare") return one ? [one] : [];
    const beside = [...read.slice(0, i).reverse(), ...read.slice(i + 1)].find((other) => other && other !== "bare") as Money | undefined;
    const of = COMPENSATION.test(parts[i]) ? ("compensation" as const) : ("refund" as const);
    return beside && beside.of !== of ? [{ of, state: beside.state === "partial" ? "received" : beside.state, quote: parts[i] }] : [];
  });
  // "Not all of them" is about money only beside money that came, or in a clause that names it.
  return all.filter(({ isRest, quote }) => !isRest || MONEY.test(quote) || COMPENSATION.test(quote) || cameIn(all));
}
// What the model says about money, when code finds none in those words. The label only stands in for a verb
// that code does not know. That it is about money, how much of it, and that it came or did not, has to be in
// the person's own words. A refusal is never taken from a label.
// Coming, in any tense: "ashe ni", "nahi aaya", "not reached".
const CAME_AT_ALL = idea("come|came|arrived|reached|received|got|paid|given|credited|aa?ya|aa?ye|aa?yi|mila|mile|mili|diya|diye|as?sh?e|eseche|esh?eche|payni|pai|paini|dey|dhoke|dhukeche", "आया|आए|आयी|आई|मिला|मिले|दिया|आसा|আসে|এসেছে|আসেনি|পাইনি|পেয়েছি|দেয়নি|দেয়|ঢোকে|ঢোকেনি");
// The bank the money came into, and not a bank they have a problem with.
// Where the money went. "My bank refunded the charge", "it came from my bank": there the bank is who paid.
const OWN_BANK = /(?<!\bfrom )\b(?:my|our|mere|amar) bank\b(?! (?:(?:has|have|had|just|already|finally|also) )*(?:[a-z]+ed|gave|sent|paid|ne)\b)(?! (?!e\b).*\b(?:diyech?h?e|dilo|diya)\b)|\bbank (?:account |khate |khata )?(?:me|mein|mai|e)\b|(?:मेरे )?बैंक (?:खाते |अकाउंट )?में|(?:আমার )?ব্যা(?:ঙ্ক|ংক)(?:ে|ের খাতায়| অ্যাকাউন্টে)/u;
export type MoneyLabel = { of: "refund" | "compensation"; state: "full" | "partial" | "received" | "not_received" | "promised" | "refused"; quote: string };
const clausesWith = (normalized: string, quote: string) => clauses(normalized).map(({ text }) => text).filter((text) => text.includes(quote) || quote.includes(text));
export function labelledMoney(labels: MoneyLabel[], normalized: string): Money[] {
  // "Star Air promised a refund, it has not come": what "it" is stands beside it.
  const isAboutMoney = moneyIn(normalized).length > 0 || namesMoney(normalized) || COMPENSATION.test(normalized);
  return labels.flatMap(({ of: said, state, quote }): Money[] => clausesWith(normalized, quote).flatMap((text): Money[] => {
    // The words are a refusal by code's own reading, and name the money that it was about.
    if (state === "refused" && isRefusal(text) && !moneyIn(text).length && (COMPENSATION.test(text) || namesRefund(text)) && !any(text, IF, ASKS, SOMEBODY, I_PAY) && !isFromElsewhere(text)) return [{ of: COMPENSATION.test(text) ? "compensation" : "refund", state: "refused", quote: text }];
    if (state === "not_received" && isAboutMoney && NOT.test(text) && has(text, CAME_AT_ALL) && !any(text, IF, ASKS, SOMEBODY, ELSEWHERE, REFUSAL) && !moneyIn(text).length) return [{ of: said, state: "outstanding", quote: text }];
    if (moneyIn(text).length || !(namesMoney(text) || FARE.test(text) || COMPENSATION.test(text))) return [];
    if (ELSEWHERE.test(text.replace(OWN_BANK, " ")) || any(text, IF, ASKS, SOMEBODY, I_PAY, NOT_A_FACT, NOT_MONEY, OFFERS, NOT_NEWS, REFUSAL) || has(text, LATER)) return [];
    const of = COMPENSATION.test(text) ? ("compensation" as const) : ("refund" as const);
    const isMissing = NOT.test(text) || STILL_DUE.test(text);
    if (state === "promised" || state === "refused") return []; // never from a label alone
    if (state === "not_received") return isMissing ? [{ of, state: "outstanding", quote: text }] : [];
    return isMissing ? [] : [{ of, state: PARTLY.test(text) || PART_OF.test(text) ? "partial" : WHOLE.test(text) ? "full" : "received", quote: text }];
  }));
}
// Words that only tell of money: it came, a part of it came, or it has not come. That is no answer to a
// complaint. A refusal, or an answer they are not content with, is.
const VERDICT = idea("decision|decided|verdict|faisla|siddhanto", "फैसला|फ़ैसला|निर्णय|সিদ্ধান্ত");
export function tellsOnlyMoney(normalized: string, quote: string): boolean {
  const texts = clausesWith(normalized, quote);
  const text = texts.length ? texts.join(", ") : quote;
  return (moneyIn(text).some(({ state }) => state !== "refused") || (namesMoney(text) && any(text, NOT, PARTLY, STILL_DUE, CAME))) && !texts.some((one) => isRefusal(one) || isSilence(one)) && !VERDICT.test(text) && !has(text, NOT, NOT_CONTENT);
}
export const cameIn = (money: Money[]) => money.some(({ state, isRest }) => !isRest && (state === "full" || state === "partial" || state === "received"));
export const isDue = ({ state }: Money) => state === "outstanding" || state === "partial" || state === "refused";
// Words for money at all, for a label that says that everything has ended well.
// Enough to believe a label that says money came. "They closed the refund case" names money, but none moved.
export const mayHavePaid = (text: string) =>
  (/\b(?:paid|refunded|reimbursed|repaid|credited|settled|in (?:my|our) (?:bank )?account)\b/.test(text) || CAME.test(text) || GAVE.test(text)) && speaksOfMoney(text) && (!REFUSAL.test(text) || NOT_REFUSED.test(text));
export const speaksOfMoney = (text: string) => namesMoney(text) || COMPENSATION.test(text) || /\b(?:paid|refunded|reimbursed|repaid|credited)\b/.test(text);

// The person's own word that nothing is open any more. A company that calls it closed is not that.
const OVER = idea([
  "settled|resolved|sorted|sorted out|solved|all good|all clear|(?:matter|problem|issue|dispute)(?: [a-z]+){0,3}? (?:is |has )(?:all |now )?(?:over|ended|finished)|(?:it is|it's|this is) (?:all |now )*(?:over|finished) now",
  "suljh (?:ga?ya|ga?yi|chuk[aei])|sulajh (?:ga?ya|ga?yi|chuk[aei])|hal ho (?:ga?ya|ga?yi|chuk[aei])|nipa?t (?:ga?ya|ga?yi|chuk[aei])|(?:mamla|maamla|problem|baat|case) (?:khatam|khatm)(?: ho (?:ga?ya|ga?yi))?|(?:solve|resolve|settle|clear) ho (?:ga?ya|ga?yi|chuk[aei])|sab (?:theek|thik) ho ga?ya",
  "mite (?:gech?h?e|gelo|giyech?h?e)|mitech?h?e|sh?omadhan ho(?:yech?h?e|ye gech?h?e|lo)|mimangsh?a ho(?:yech?h?e|ye gech?h?e|lo)|(?:byapar|bepar|jhamela|somosya|shomosha)(?: ?ta)? sh?esh|(?:solve|resolve|settle) ho(?:ye|lo)[a-z]*(?: gech?h?e)?",
].join("|"), "सुलझ (?:गय|गई|गया|चुक)|हल हो (?:गय|गई|गया|चुक)|निपट (?:गय|गई|गया|चुक)|(?:मामला|समस्या|बात) (?:ख़त्म|खत्म)|(?:सॉल्व|सेटल) हो (?:गय|गई|गया)|सब ठीक हो गया|মিটে (?:গেছে|গিয়েছে|গেল)|মিটেছে|(?:সমাধান|মীমাংসা) (?:হয়েছে|হয়ে গেছে|হল|হলো)(?![\\p{L}\\p{M}])|(?:ঝামেলা|ব্যাপারটা|বিষয়টা|সমস্যা) শেষ");
const NOTHING_LEFT = new RegExp([
  "\\bnothing (?:else |more )?(?:is )?(?:remains?|left|pending|outstanding|missing|due)\\b", "\\beverything (?:has |is |was |i asked for |i wanted )*(?:come|came|arrived|received|settled|paid|done|here)", "\\b(?:got|received) everything\\b",
  "\\bkuch (?:bhi |aur )?(?:baa?ki nah?in?|nah?in? (?:baa?ki|bacha))\\b", "\\bkoi (?:baa?ki|cheez) nah?in?\\b", "\\bsab ?(?:kuch )?(?:mil|aa) ga?ya\\b",
  "कुछ (?:भी |और )?(?:(?:बाकी|बाक़ी) (?:नहीं|नही)|(?:नहीं|नही) (?:बाकी|बाक़ी|बचा))", "सब ?(?:कुछ )?(?:मिल|आ) गया",
  "\\bkich?hui? (?:ar )?baki (?:ne?i|nai)\\b", "\\b(?:shob|sob)(?: ?kichh?u| ?i)? (?:peye g[ei]|peyech?h?i)", "কিছুই? (?:আর )?বাকি (?:নেই|নাই)", "সব(?:ই| কিছু)? (?:পেয়ে (?:গে|গি)|পেয়েছি)",
].join("|").normalize("NFC"), "u");
// The whole answer to "is anything still outstanding?". Anywhere else "nothing" says something else.
const NOTHING = /^(?:(?:no|that's all|that is all|nahi|nahin|na|नहीं|नही|না)[\s,]+)?(?:nothing(?: else| more| at all)?|that's all|that is all|(?:aur |ab )?kuch (?:bhi |aur )?nah?in?|(?:और |अब )?कुछ (?:भी |और )?(?:नहीं|नही)|(?:ar |aar )?kich?hui? (?:na|ne?i|nai)|(?:আর )?কিছুই? (?:না|নেই|নাই))[.!।\s]*$/u;
// "I have no further claim", "amar ar kono dabi nei": of their own claim, and not its number.
const CLAIM = idea("claims?|demands?|da[vw]a|daa[vw]a|dabi|daabi", "दावा|दावे|দাবি");
const NO_MORE = idea("any ?more|further|other|left|more|ab|aur|ar|aar", "अब|और|আর");
const saysNoClaim = (text: string) => has(text, CLAIM, NOT, NO_MORE) && ME_OR_MINE.test(text) && text.split(" ").length <= 12 && !/\b(?:number|no\.|id|reply|form)\b|नंबर|নম্বর/u.test(text);
const ME_OR_MINE = idea("i|i've|we|my|our|mera|meri|mere|hamara|mujhe|amar|amader", "मेर|हमार|मुझे|আমার|আমাদের");
export const saysNothing = (normalized: string) => NOTHING.test(normalized.trim());
// "Please get this settled", "I settled for a train".
const WISHED = /\b(?:get|getting|please|kindly|settled? (?:for|in)|suljha\w*)\b/u;
const BY_THEM = idea("marked|closed|closing|says?|said|claim*|according|calls?|status|band|bondho|bolch?h?e|bolech?h?e|kehte|bol rahe", "बंद|कहते|बोल|कह रह|বন্ধ|বলছে|বলেছে");
export const saysOver = (normalized: string) => {
  const texts = clauses(normalized).map(({ text }) => text);
  if (moneyIn(normalized).some(isDue)) return false;
  // Read by the sentence: "ar" is "any more" here, and "and" elsewhere.
  if (!/\?\s*$/u.test(normalized) && normalized.split(/[.,;!।\n]+/u).some((text) => saysNoClaim(text) && !WISHED.test(text) && !any(text, SOMEBODY, ELSEWHERE, YOU, IF, ASKS) && !isTheirWord(text) && !BY_THEM.test(text.replace(new RegExp(CLAIM.source, "gu"), " ")))) return true;
  return texts.some((text) => {
    if (/^(?:the )?(?:case|matter) closed$/.test(text)) return true;
    if (!happened(text) || WISHED.test(text) || any(text, SOMEBODY, ELSEWHERE, BY_THEM, YOU)) return false;
    if (NOTHING_LEFT.test(text)) return true;
    // "The refund is settled" is about the refund.
    return OVER.test(text) && !any(text, NOT, NOT_A_FACT) && !speaksOfMoney(text);
  }) && !texts.some((text) => OVER.test(text) && NOT.test(text));
};
// Something is still open, without a word for what.
export const saysLeft = (normalized: string) =>
  moneyIn(normalized).some(isDue) || (!saysOver(normalized) && clauses(normalized).some(({ text }) => !any(text, IF, ASKS, NOT) && STILL_DUE.test(text) && !isRefund(text)));

// ---------- Whether the words bear out what Sarvam made of them ----------

// Grammar rather than phrases: a refusal is a "no" about what will be done, silence is a "no" beside a word
// for an answer, and a complaint sent is a finished act beside a word for the complaint or where it goes.
const WILL_BE = idea("will|would|shall|won't|hoga|hogi|honge|jaega|jaegi|jayega|jayegi|denge|dega|degi|hobe|debe|deben", "होगा|होगी|होंगे|जाएगा|जाएगी|देंगे|देगा|देगी|হবে|দেবে|দেবেন");
const USELESS = idea("useless|worthless|pointless|unsatisf*|dissatisf*|inadequate|beka+r*|faltu", "बेकार|बेकाम|फ़?ालतू|বেকার|অকেজো|ফালতু");
const CHANNEL = idea("customer care|customer support|support team|helpline|website|portal|online form|nodal|appellate|air ?sewa", "कस्टमर केयर|वेबसाइट|पोर्टल|नोडल|अपीलेट|एयर ?सेवा|কাস্টমার কেয়ার|ওয়েবসাইট|পোর্টাল|নোডাল|এয়ার ?সেবা");
const GIVING = idea("pay|paid|give|given|refund|money|compensation|de|dena|diya|denge|dega|dewa|deowa|debe|paisa|paise|taka|rupay*|khotipuron|mu?aa?[vw]a?za", "दे|देना|दिया|देंगे|देगा|पैस|रुपय|मुआवज|रिफंड|দেওয়া|দেবে|দেবেন|টাকা|ক্ষতিপূরণ|রিফান্ড");
export function bearsOut(status: "refused" | "no_reply" | "unsolved" | "complained" | "refunded" | "not_sent", normalized: string, quote: string | null): boolean {
  if (/\?\s*$/.test(normalized) || IF.test(normalized)) return false;
  const beside = quote ? clausesWith(normalized, quote) : [];
  const text = beside.length ? beside.join(", ") : normalized;
  switch (status) {
    case "refused":
      return !any(text, NOT_REFUSED, I_REFUSE, AT_THE_GATE) && ((REFUSAL.test(text) && !(isPutOff(text) && notGiven(text))) || saysWillNotGive(text));
    case "no_reply":
      return !any(text, I_ANSWER, ELSEWHERE, NOT_CONTENT) && has(text, REPLY) && any(text, NOT, SILENCE);
    case "unsolved":
      return USELESS.test(text) || has(text, NOT, NOT_CONTENT) || (NOT_CONTENT.test(text) && /\b(?:dis|un)satisf/u.test(text)) || STILL_DUE.test(text);
    case "complained":
      return !any(normalized, NOT, YOU, ELSEWHERE, OTHERWISE_DONE, ASKS) && !has(text, LATER) && any(text, COMPLAINT, CHANNEL) && !asksForSomething(text);
    case "refunded":
      return mayHavePaid(text) && !NOT.test(text);
    case "not_sent":
      return NOT.test(text) && !THEM.test(text) && !MONEY.test(text) && !REPLY.test(text);
  }
}
