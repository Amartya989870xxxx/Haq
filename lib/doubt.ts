// Whether the person is sure of what they wrote. "Maybe the airline cancelled it", "I don't know if it was 3 hours",
// "did they tell me?" and "suppose they did" name a fact without stating it. One reading for every fact, in English,
// Hindi, Bengali and both in Latin letters, so that none of them reaches an answer or a complaint by another way.
//
// All texts here are already normalized, see normalize() in facts.ts. This file imports nothing, because facts.ts uses it.

const whole = (latin: string, indic: string) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${latin}|${indic})(?![\\p{L}\\p{M}\\p{N}])`.normalize("NFC"), "gu");

// strong: they say that they do not know. weak: they think so, or suppose it.
const UNKNOWN = whole(
  "(?:not|isn't|ain't|wasn't) (?:\\w+ly |so |too |yet |at all |100% |very |that )?(?:sure|certain|clear|confirmed)|unsure|uncertain|unclear|(?:don't|dont|do not|didn't yet|can't|cant|cannot|couldn't) (?:\\w+ly )?(?:know|say|tell|remember|recall|confirm)|no idea|haven't (?:\\w+ )?confirmed|have not (?:\\w+ )?confirmed|nobody (?:told|has told) me|whether|(?:mujhe |hame |hume )?(?:pata nah?in?|nah?in? pata|pta nah?in?|nah?in? pta|ma+lu?o?m nah?in?|nah?in? ma+lu?o?m)(?! (?:tha|thi|chala))|(?:pakka|sure|yaad|yakeen) (?:se )?nah?in?(?: pata| hai| hoon| hu)?|samajh nah?in? a+ rah[ai]|bujhte parchh?i na|(?:ami )?(?:thik )?jani ?na|(?:ami )?(?:sure|nishchit) (?:na|noi|nai)|mone nei|naki|kina",
  "(?:पता|मालूम|पक्का|यकीन|याद|निश्चित)(?: से)? (?:नहीं|नही)(?: पता| है| हूँ| हूं)?(?! (?:था|थी|चला))|(?:नहीं|नही) (?:पता|मालूम|याद)(?! (?:था|थी|चला))|(?:ঠিক )?জানি ?না|নিশ্চিত (?:নই|না)|শিওর না|মনে নেই|নাকি|কিনা|কি না",
);
const THOUGHT = whole(
  "maybe|may be|perhaps|possibly|probably|likely|as far as i know|afaik|i (?:have )?hear[d]?|rumou?r(?:s|ed)?|i have a feeling|(?:it's|it is|is it) possible|say(?= (?:the|that|indigo|akasa|air|my))|ho sakta he|(?:ki|kar di|kiya|kar diya) hog[iae]|kore thakte pare|presumably|supposedly|apparently|(?:might|may|could|must) have|might be|(?:i|we) (?:just |only )?(?:think|believe|guess|suppose|assume|suspect|doubt|don't think)|(?:it )?(?:seems|appears)|looks like|assum(?:e|ing)|suppos(?:e|ing)|let's say|imagine|shaya+d|sh?ayad|ho sakta hai|(?:mujhe|hame|aisa) lagta hai|ma+n lo|ma+n lijiye|h[oa]yto|hoito|hoyt[oa]|mone (?:hoy|hocch?h?e|hochche|hoi)|sombhoboto|dhore (?:nin|nao|ni)",
  "शायद|(?:की|कर दी|किया|कर दिया) होग[ीाे]|করে থাকতে পারে|বুঝতে পারছি না|समझ नहीं आ रहा|हो सकता है|संभवतः|(?:मुझे|हमें|ऐसा) लगता है|मान (?:लो|लीजिए)|হয়তো|হয়ত|মনে হয়|মনে হচ্ছে|সম্ভবত|ধরে (?:নিন|নাও)|ধরুন",
);
const IF = whole("if|in case|agar|yadi|jodi", "अगर|यदि|যদি");
// "I don't know why they cancelled it": then what they do not know is something else.
const ELSE = "why|what|how|when|where|which|about|if (?:i|we) (?:can|should|will|get)|kyu?o?n?|kab|kaise|kitn\\w*|kaha\\w*|kya (?=kar|ho|mil|likh|chah)|keno|kokhon|kivabe|kibhabe|koto|kothay|ki (?=kor|ho|pa|likh)|क्यों|कब|कैसे|कितन\\p{M}*|कहाँ|कहां|क्या (?=कर|हो|मिल|लिख|चाह)|কেন|কখন|কীভাবে|কিভাবে|কত|কোথায়|কী";
const ELSE_NEXT = new RegExp(`^ (?:exactly |even |really |yet |that |ki |कि )?(?:${ELSE})(?![\\p{L}\\p{M}])`.normalize("NFC"), "u");
const ELSE_BEFORE = new RegExp(`(?<![\\p{L}\\p{M}])(?:why|how|when|where|kyu?o?n|kab|kaise|kitn\\w*|keno|kokhon|koto|क्यों|कब|कैसे|कितन\\p{M}*|কেন|কখন|কত)(?![\\p{L}\\p{M}])`.normalize("NFC"), "u");
// A new statement begins, or what they doubt is what they will get.
const TURN = /(?<![\p{L}\p{M}])(?:since|because|when|after|as|although|even though|refund|compensation|money|owed|entitled|claim|paisa|paise|taka|kyunki|kyonki|karon|क्योंकि|रिफंड|मुआवज\S*|पैस\S*|কারণ|রিফান্ড|টাকা|ক্ষতিপূরণ)(?![\p{L}\p{M}])/u;
const NUMBER = "\\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|half|ek|do|teen|tin|char|chaar|paanch|panch|dui|दो|एक|तीन|चार|पाँच|पांच|এক|দুই|তিন|চার|পাঁচ)(?![\\p{L}\\p{M}])";
const HITS_NUMBER = new RegExp(`^ (?:it was |that |about |around |only |just |almost |nearly |kareeb |karib |lagbhag |pray |करीब |लगभग |প্রায় )*(?:${NUMBER})`.normalize("NFC"), "u");
const TIMED = new RegExp(NUMBER, "u");
const OR = "or|or else|ya|ya phir|ba|othoba|या|বা|অথবা|নাকি";
const OR_NUMBER = new RegExp(`^ (?:\\S+ ){0,3}?(?:${OR}) (?:maybe |perhaps |about )?(?:${NUMBER}|[a-z]*\\d)`.normalize("NFC"), "u");
const NUMBER_OR = new RegExp(`(?:\\d\\S*)(?: \\S+){0,5} (?:${OR}) $`.normalize("NFC"), "u");
// Nothing but the doubt, and small words beside it: ", but I'm not sure", "not sure though", "I think so".
const SMALL = /^(?:flight|फ्लाइट|ফ্লাইট|yes|yeah|no|haan|haa|ha|hya|hyan|ji|हाँ|हां|जी|হ্যাঁ|i|i'm|im|am|we|it|that|this|but|and|or|though|so|exactly|really|honestly|completely|very|actually|yet|about|100%|for|to|be|is|was|who|did|either|now|he|she|mujhe|main|mai|hoon|hu|hai|par|lekin|magar|ya|nahi|nahin|ami|amar|kintu|tobe|ta|eta|thik|मुझे|मैं|है|हूँ|हूं|पर|लेकिन|या|नहीं|यह|ये|আমি|আমার|কিন্তু|তবে|ঠিক|এটা)$/u;

type Hedge = { start: number; end: number; isStrong: boolean };
function hedgesIn(text: string): Hedge[] {
  const found = (pattern: RegExp, isStrong: boolean) => [...text.matchAll(pattern)].map(({ index, 0: words }) => ({ start: index, end: index + words.length, isStrong }));
  return [...found(UNKNOWN, true).filter(({ start, end }) => !ELSE_NEXT.test(text.slice(end)) && !ELSE_BEFORE.test(text.slice(0, start))), ...found(THOUGHT, false).filter(({ start }) => !/\bno $/.test(text.slice(0, start)))];
}
export const isOnlyDoubt = (text: string) => {
  const hedges = hedgesIn(text);
  const rest = hedges.toSorted((a, b) => b.start - a.start).reduce((left, { start, end }) => `${left.slice(0, start)} ${left.slice(end)}`, text);
  return hedges.length > 0 && (rest.match(/[\p{L}\p{M}\p{N}'%]+/gu) ?? []).every((word) => SMALL.test(word));
};

type Piece = { text: string; start: number; isAsked: boolean };
const CUT = /(?:[.,](?!\d)|[;!।\n]|(?<=\?))|\s(?=(?:so|and|but|because|then|aur|lekin|magar|kintu|ar|और|लेकिन|मगर|কিন্তু|আর)\s)/gu;
function piecesOf(text: string): Piece[] {
  const ends = [...text.matchAll(CUT)].map(({ index, 0: mark }) => [index, index + mark.length]);
  let from = 0;
  return [...ends, [text.length, text.length]].flatMap(([end, next]) => {
    const start = from;
    from = next;
    const piece = text.slice(start, end);
    return piece.trim() ? [{ text: piece, start, isAsked: /\?\s*$/.test(piece) }] : [];
  });
}

// "Did they tell me", "was it 3 hours", "kya airline ne", "airline ki batil koreche": the fact itself is asked about.
const INVERTED = /^\s*(?:(?:so|and|but|wait|ok|also|then) )*(?:(?:did|was|were|has|have|had|is|are|could|might|would) (?:i|we|they|it|he|she|my|our|the|this|that|someone|anyone|air|indigo|akasa|spicejet|star|fly ?91)(?![\p{L}])|(?:kya|क्या) (?!(?:mujhe|mai|main|hum|hume|hame|kar|मुझे|मैं|हम|हमें|कर)))/u;
const TAG = /(?:^|\s)(?:kya|right|na|correct|ki|naki|क्या|ना|কি|তাই না|নাকি)\s*\?\s*$/u;
const BENGALI = /(?<![\p{L}\p{M}])(?:airlines?|indigo|akasa|spicejet|ora|air india|এয়ারলাইন|ইন্ডিগো|আকাসা|ওরা|এয়ার ইন্ডিয়া) ?(?:ki|কি) (?=(?:\S+ ){0,3}?(?:batil|cancel|বাতিল|ক্যানসেল|ক্যান্সেল)\S* (?:k[oa]r|kore|di[ey]|কর|দি))(?!.*(?:taraf|kar di|kar de))(?!.*(?:ho[iy]|hui|হয়))/u;
const ASKS = /(?<![\p{L}\p{M}])(?:what|how|why|when|where|which|who|can|could|should|will|would|do|does|am|kya|kaise|kab|kyun|kitn\w*|kaha\w*|milega|chahiye|korbo|pabo|koto|kothay|क्या|कैसे|कब|क्यों|कितन\S*|मिलेगा|चाहिए|কী|কত|করব|পাব|কোথায়)(?![\p{L}\p{M}])/u;

// How far the words from `start` to `end` are in doubt. null: they are stated.
export function doubtAt(text: string, start: number, end: number): "strong" | "weak" | null {
  const pieces = piecesOf(text);
  const at = pieces.findLastIndex((piece) => piece.start <= start);
  if (at < 0) return null;
  const { text: piece, start: from, isAsked } = pieces[at];
  const [s, e] = [start - from, Math.min(end - from, piece.length)];
  let found: "strong" | "weak" | null = null;
  const doubt = (isStrong: boolean) => (found = isStrong || found === "strong" ? "strong" : "weak");
  for (const { start: h, end: he, isStrong } of hedgesIn(piece)) {
    if (he <= s) {
      const between = piece.slice(he, s);
      // "Cancelled my flight maybe 3 hours before": the doubt is about the number and nothing after it.
      const isNumber = HITS_NUMBER.test(piece.slice(he));
      if (!TURN.test(between) && (!isNumber || !TIMED.test(between))) doubt(isStrong);
    } else if (h < e) doubt(isStrong);
    else if (!piece.slice(he).replace(/[?\s]/g, "").length || (piece.slice(he).match(/[\p{L}\p{M}\p{N}']+/gu) ?? []).every((word) => SMALL.test(word)) || (isStrong && /^(?:naki|kina|নাকি|কিনা|কি না)$/u.test(piece.slice(h, he)))) {
      const between = piece.slice(e, h);
      if (!TIMED.test(between) && between.trim().split(/\s+/).length <= 6 && !TURN.test(between)) doubt(isStrong);
    }
  }
  for (const { index, 0: word } of piece.matchAll(IF)) if (index + word.length <= s && !TURN.test(piece.slice(index + word.length, s)) && !ASKS.test(piece.slice(index + word.length, s))) doubt(false);
  // Two of the same kind, and not which: "3 hours or 2 days".
  if (OR_NUMBER.test(piece.slice(e)) && /\d|hour|day|ghant|ghont|घंट|दिन|ঘণ্ট|দিন/u.test(piece.slice(s, e))) doubt(true);
  if (/\d/.test(piece.slice(s, e)) && NUMBER_OR.test(piece.slice(0, s))) doubt(true);
  // "They cancelled it, or maybe my agent did": the other one is as likely.
  if (/(?:^|\s)(?:or|ya|ba|या|বা) (?:maybe|perhaps|possibly|shaya+d|h[oa]yto|शायद|হয়তো)(?=\s)/u.test(text.slice(end, from + piece.length + 40))) doubt(true);
  // Said beside it, as a sentence of its own.
  if (at > 0 && isOnlyDoubt(pieces[at - 1].text)) doubt(true);
  if (at + 1 < pieces.length && isOnlyDoubt(pieces[at + 1].text)) doubt(true);
  if (found) return found;
  if (INVERTED.test(piece) && (isAsked || /^\s*(?:did|kya|क्या|could) /u.test(piece)) && !TURN.test(piece.slice(0, s))) return "weak";
  if (BENGALI.test(piece)) return "weak";
  const isRest = at > 0 && ASKS.test(pieces[at - 1].text) && !/[.;!?।\n]/.test(text.slice(pieces[at - 1].start + pieces[at - 1].text.length, from)); // "can I get it back, since they cancelled?"
  if (isAsked && !isRest && (TAG.test(piece) || (!ASKS.test(piece) && piece.slice(e).replace(/[?\s]/g, "").length <= 20))) return "weak";
  return null;
}
export function doubtOf(text: string, quote: string | null | undefined): "strong" | "weak" | null {
  if (!quote) return null;
  const at = text.indexOf(quote);
  return at < 0 ? null : doubtAt(text, at, at + quote.length);
}
// "I think so", "haan shayad": a doubt at the head of an answer, whatever it answers.
export function soundsUnsure(text: string): boolean {
  const [first] = piecesOf(text);
  return !!first && hedgesIn(first.text).length > 0;
}
// Somewhere in it they say that they do not know, or only think so.
export const saysUnsure = (text: string) => piecesOf(text).some((piece) => hedgesIn(piece.text).length > 0);
