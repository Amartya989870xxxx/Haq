// One message about several problems: "My train and my IndiGo flight were cancelled", "IndiGo
// refused but Akasa paid me". It is cut into parts, and each part is read and placed as if it had
// been sent alone, so nothing said about one problem can reach another. Decided by code from the
// person's words, before any model is asked. When it is not clear where to cut, Haq asks.
//
// A part is a list of places in the message, never new text: `text` is what stands there, letter for
// letter. A cut that would leave out a "not" or an "if", or change who cancelled, is refused.
import { claimsIn, IF, JOINS, mainClaim, moneyIn, NOT, PAR } from "./claims.ts";
import { compares, corrects, instead, type Case } from "./case.ts";
import { saysAll } from "./complaint.ts";
import { airlinesIn, readDetails } from "./details.ts";
import { CANCEL, FLIGHT, groundIn, isFlying, isReported, normalize, NOT_CANCELLED, whoCancelled, type Ground } from "./facts.ts";
import { placesIn } from "./places.ts";
import { textAt, type Span } from "./words.ts";

export type Part = {
  at: Span[]; // where its words stand in the message
  text: string; // those words
  kind: "ground" | "report" | "update"; // a train or bus, a flight that was cancelled or late, or news of a complaint
  ids: number[]; // the earlier problems it names. Empty when it names none
  isUnclear: boolean; // it names something that fits two problems, or none
};
export const MAX_PARTS = 3; // each one is read by itself

const WORD = `${JOINS}|पर`;
// "o" and "ও" are "and" only before a name. After one they mean "also". "Par" is "but", or "on".
const NEXT_NAME = "indigo|akasa|air|spice\\S*|star|fly\\S*|vistara|train|bus|amar|আমার|ইন্ডিগো|আকাসা|এয়ার|স্পাইস\\S*|স্টার|ট্রেন|বাস";
const AND = new RegExp(`(?:[,;!?।\\n]+\\s+|[;!?।\\n]+|\\.\\s+)(?:(?:${WORD})(?=\\s)\\s+)*|${PAR}|(?:\\s+(?:${JOINS})(?=\\s))+|\\s+(?:o|ও|par)(?=\\s+(?:${NEXT_NAME})(?![\\p{L}\\p{M}]))`, "giu");
const ONLY_AND = new RegExp(`^(?:[\\s.,;!?।&]|(?<![\\p{L}\\p{M}])(?:${WORD})(?![\\p{L}\\p{M}]))*$`, "iu");
// Words that say nothing by themselves, so that "My train", "IndiGo ne" or "both IndiGo" is a name alone.
const FILLER = /^(?:the|a|an|my|our|this|that|also|too|both|all|to|from|of|on|in|at|for|it|was|were|is|are|flight|flights|plane|train|trains|bus|air|india|star|express|airline|airlines|railway|railways|complaint|one|well|as|so|neither|either|has|have|did|do|does|ne|ki|ka|ke|ko|bhi|se|dono|donon|meri|mera|mere|hamari|wali|wala|er|ta|ti|amar|amader|theke|duto|duita|ei|ye|woh|o|मेरी|मेरा|मेरे|हमारी|ने|की|का|के|को|से|भी|दोनों|वाली|वाला|एयर|इंडिया|स्टार|एक्सप्रेस|फ्लाइट|फ़्लाइट|उड़ान|ट्रेन|बस|আমার|আমাদের|থেকে|দুটো|দুটোই|এয়ার|ইন্ডিয়া|স্টার|এক্সপ্রেস|(?:ফ্লাইট|ট্রেন|বাস)(?:টা|টি)?ও?|ও)$/u;
// "Offered me an Akasa flight", "Akasa me bitha diya": there the airline is where they were sent, not who answered.
const SENT_TO = /\b(?:offer\w*|put|moved|shifted|rebooked|booked|transferred|accommodated|seat|bitha\w*|bheja|shift|tule|bosi\w*|boshi\w*)\b|शिफ्ट|बिठा|बैठा|बुक|दूसरी फ्लाइट|তুলে|বসি|শিফট|বুক/u;
const BY_THEMSELVES = /\b(?:i|we)(?: have| had|'ve)? (?:then |also |just )?(?:booked|moved|shifted)\b|\b(?:maine|humne|ami|amra)\b|मैंने|हमने|আমি|আমরা/u;
const OPERATED = /operat(?!or)|codeshare|code share|flown by|run by|(?<!पता )चला(?! (?:गया|गई|कि))|চালা/u;

type Piece = Span;
type Outcome = "over" | "open" | null; // money came back, or the claim was turned down or left without an answer
type Clause = { at: Piece; ground: Ground | null; airline: string | null; ids: number[]; isBare: boolean; isReport: boolean; isNamed: boolean; isWeak: boolean; outcome: Outcome };
// "That was cancelled too": what happened to the last thing named.
const TOO = /\b(?:too|also|as well|bhi|abar|again)\b|(?:^|\s)(?:भी|ও|আবার)(?=\s|$)|\bo\b|(?:টা|টি|সেটা|ওটা)ও/u;
type Segment = { pieces: Piece[]; of: Clause[]; shares: Clause[] };

function clausesOf(question: string): Piece[] {
  const pieces: Piece[] = [];
  let from = 0;
  for (const found of question.matchAll(AND)) {
    pieces.push([from, found.index]);
    from = found.index + found[0].length;
  }
  return [...pieces, [from, question.length] as Piece].flatMap((piece) => twoInOne(question, piece)).flatMap((piece) => twoAnswers(question, piece)).filter(([start, end]) => /[\p{L}\p{N}]/u.test(question.slice(start, end)));
}
// "My train cancelled IndiGo flight cancelled too", without a word between: two of each, so it is cut at the second.
function twoInOne(question: string, [start, end]: Piece): Piece[] {
  const text = question.slice(start, end);
  if (!groundIn(text) || !isFlying(text) || [...normalize(text).matchAll(new RegExp(CANCEL.source, "gu"))].length < 2) return [[start, end]];
  const words = [...text.matchAll(/\S+/gu)];
  const kinds = words.map(([word]) => (groundIn(word) ? "ground" : isFlying(word) ? "flight" : null));
  const second = kinds.findIndex((kind) => kind !== null && kind !== kinds.find(Boolean));
  if (second < 1) return [[start, end]];
  let cut = second;
  while (cut > 1 && FILLER.test(normalize(words[cut - 1][0]))) cut--;
  return [[start, start + words[cut].index], [start + words[cut].index, end]];
}

const outcomeOf = (text: string): Outcome => {
  const is = mainClaim(claimsIn(normalize(text)))?.is;
  return is === "refunded" ? "over" : is === "refused" || is === "no_reply" || moneyIn(normalize(text)).some(({ state }) => state === "outstanding") ? "open" : null;
};
// "IndiGo refused Akasa paid me", "bus fare came back Akasa refused": an answer on each side of a name.
function twoAnswers(question: string, [start, end]: Piece): Piece[] {
  const words = [...question.slice(start, end).matchAll(/\S+/gu)];
  const nameAt = (i: number) => {
    const from = (at: number, n: number) => words.slice(at, i + n).map(([word]) => word).join(" ");
    // The name has to begin with this word: "Air India Express", but not "diya Air India".
    return groundIn(from(i, 1)) ?? [3, 2, 1].map((n) => airlinesIn(from(i, n)).find((id) => !airlinesIn(from(i + 1, n)).includes(id) || readDetails(from(i, 1)).airline)).find(Boolean) ?? null;
  };
  const names = words.map((_, i) => nameAt(i));
  for (let i = 1; i < words.length; i++) {
    if (!names[i]) continue;
    const before = names.slice(0, i).findLast(Boolean);
    if (before === names[i]) continue;
    let from = i;
    while (from > 1 && /^(?:the|my|our|meri|mera|mere|amar|मेरी|मेरा|मेरे|আমার)$/u.test(normalize(words[from - 1][0]))) from--;
    const cut = start + words[from].index;
    const [left, right] = [outcomeOf(question.slice(start, cut)), outcomeOf(question.slice(cut, end))];
    if (left && right && (before || left !== right)) return [[start, cut], ...twoAnswers(question, [cut, end])];
  }
  return [[start, end]];
}

// "Paisa mil gaya": there "gaya" is a verb, and not the town.
const WENT = /\b(?:ho|kar|kiya|diya|bheja|mil|chala|aa?|rah|reh|de|le|ban|lag) gaya\b|\bgaya (?:hai|tha)\b/gu;
export function casesNamed(words: string, cases: Case[]): number[] {
  const text = normalize(words).replace(WENT, " ");
  const { airline, flightNumber } = readDetails(text);
  const places = placesIn(text);
  const ground = isFlying(text) ? null : groundIn(text);
  if (ground) return cases.filter((it) => it.subject === ground).map(({ id }) => id);
  const flights = cases.filter((it) => it.subject === "flight");
  const fits = flights.filter((it) =>
    (!airline || it.details.airline?.value === airline.value) && (!flightNumber || it.details.flightNumber?.value === flightNumber.value) &&
    (!places.length || places.some((place) => [it.places.from, it.places.to].some((own) => own && placesIn(own).includes(place)))));
  return airline || flightNumber || places.length || isFlying(text) ? fits.map(({ id }) => id) : [];
}

function readClause(question: string, at: Piece, cases: Case[]): Clause {
  const text = normalize(question.slice(...at));
  const { airline, flightNumber } = readDetails(text);
  const isReport = isReported(text);
  const words = text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const isBare = words.every((word) => FILLER.test(word) || !!readDetails(word).airline || !!groundIn(word) || placesIn(word).length > 0);
  let ground = isFlying(text) ? null : groundIn(text);
  const isKnown = cases.some((it) => it.subject === ground);
  if (ground && !isBare && instead(text) && isKnown && !isReport) ground = null; // "I took a train instead" is not about the cancelled one
  const isObject = !!airline && SENT_TO.test(text) && !BY_THEMSELVES.test(text) && !isReport;
  const ids = isObject ? [] : casesNamed(text, cases);
  const isFlight = !isObject && (!!airline || !!flightNumber || isFlying(text) || (!ground && placesIn(text).length > 0 && ids.length > 0));
  return { at, ground, airline: isObject ? null : (airline?.value ?? null), ids: ground || isFlight ? ids : [], isBare, isReport, isNamed: !!ground || isFlight, outcome: outcomeOf(text), isWeak: !isReport && (ground ? !isKnown && !(cases.length && outcomeOf(text)) : !(cases.length && (ids.length || airline))) };
}

// Whether two clauses are about two problems. A plain "the flight" is never a second one.
function areTwo(one: Clause, other: Clause) {
  if (one.ground || other.ground) return one.ground !== other.ground;
  if (one.airline && other.airline && one.airline !== other.airline) return true;
  return one.ids.length === 1 && other.ids.length === 1 && one.ids[0] !== other.ids[0];
}

// The places the pieces cover, in order. Nothing of another problem in between: the words stay as they
// were written, "because" and all.
function placesOf(question: string, pieces: Piece[]): Span[] {
  const spans = pieces.map(([from, to]): Span => {
    const text = question.slice(from, to);
    return [from + text.length - text.trimStart().length, from + text.trimEnd().length];
  }).filter(([from, to]) => to > from).sort((a, b) => a[0] - b[0]);
  return spans.reduce<Span[]>((all, span) => {
    const last = all.at(-1);
    if (last && (span[0] <= last[1] || ONLY_AND.test(question.slice(last[1], span[0])))) all[all.length - 1] = [last[0], Math.max(last[1], span[1])];
    else all.push(span);
    return all;
  }, []);
}
// Words that belong to a verb. "Cancel" alone is an order; "cancel hui" says what happened.
const HELPS = /^(?:was|were|has|have|had|been|got|get|gets|being|is|are|not|never|also|both|too|bhi|dono|duto|duto[io]|kar|kr|di|diya|ho|ga?yi|ga?ya|ga?ye|gai|hui|hua|hue|ki|kiya|hai|hain|thi|tha|nah?in?|kore|korlo|korech?h?e|holo|hoyech?h?e|hoye|gech?h?e|gelo|diyech?h?e|dilo|na|ni|हो|गई|गयी|गया|गए|गईं|हुई|हुआ|हुईं|कर|दी|दिया|की|किया|है|हैं|थी|था|भी|दोनों|नहीं|करवा|करा|करनी|करना|करने|पड़ी|पड़ा|चाहता|चाहती|করে|করেছে|করল|হল|হলো|হয়েছে|হয়ে|গেছে|গেল|দিয়েছে|দিল|নি|না|দুটোই|ও|করেছি|করলাম|দিয়েছি|দিলাম|করতে|চাই|হয়েছিল|korech?h?i|korlam|diyech?h?i|dilam|korte|chai|karwa|kara|karni|karna|karne|padi|pada|chaht[ai]|hoyech?h?ilo)[.,!।]*$/u;
// Who did it, where the sentence says so: "I", "maine", "IndiGo ne". It goes with the verb.
const DOER = /^(?:i|i've|we|we've|they|maine|mene|humne|hamne|mujhe|hume|khud|unhone|unhonne|ami|amra|ora|nije|मैंने|मैने|हमने|मुझे|हमें|खुद|उन्होंने|আমি|আমরা|ওরা|নিজে)$/u;
// The verb that says what happened, with all that belongs to it.
function verbIn(question: string, [start, end]: Piece): Piece | null {
  const words = [...question.slice(start, end).matchAll(/\S+/gu)];
  let from = words.findIndex(([word]) => isReported(word));
  if (from < 0) return null;
  let to = from;
  while (from > 0 && HELPS.test(normalize(words[from - 1][0]))) from--;
  while (to < words.length - 1 && HELPS.test(normalize(words[to + 1][0]))) to++;
  return [start + words[from].index, start + words[to].index + words[to][0].length];
}
// "The other one", said beside a named one. "The remaining amount" is still the first one's money.
const REST_OF_IT = "(?! (?:of|amount|money|refund|fare|part|half|sum|payment|paisa|paise|rakam|kiraya|dene|de|taka|dite|पैस|रकम|किराय|रिफंड|देने|दे|টাকা|ভাড়া|রিফান্ড|দিতে))";
const THE_OTHER = new RegExp(`\\b(?:other|another|doosr\\w*|dusr\\w*|onno\\w*|onyo\\w*|arekta)\\b|दूसर|অন্য|আরেকটা|(?:\\b(?:remaining|baa?ki)\\b|बाकी|बाक़ी|বাকি)${REST_OF_IT}`.normalize("NFC"), "u");

// null: it is about one thing. "ask": it is about several, and Haq cannot tell them apart.
export function splitMessage(question: string, cases: Case[]): Part[] | "ask" | null {
  const text = normalize(question);
  // Something that keeps the message whole never makes a train disappear into a flight: then Haq asks.
  if (compares(text) || OPERATED.test(text)) {
    const told = clausesOf(question).map((at) => question.slice(...at)).filter(isReported);
    return told.some((one) => groundIn(one) && !isFlying(one)) && told.some((one) => isFlying(one) && !groundIn(one)) ? "ask" : null;
  }
  // "My train was not cancelled but my flight was": what holds for one does not hold for the other.
  if (NOT_CANCELLED.test(text) && [...text.matchAll(new RegExp(CANCEL.source, "gu"))].length === 1 && groundIn(text) && isFlying(text) && !corrects(text)) return "ask";
  const clauses = clausesOf(question).map((at) => readClause(question, at, cases));
  // Two airlines with a problem each, and nothing between them to cut at.
  if (clauses.some(({ at, isReport }) => {
    const part = question.slice(...at);
    return !isReport && !SENT_TO.test(normalize(part)) && airlinesIn(part).filter((airline) => cases.some((it) => it.details.airline?.value === airline)).length > 1;
  })) return "ask";

  const segments: Segment[] = [];
  let held: Clause[] = [];
  let before: Piece | null = null; // words before the first name
  let current: Segment | null = null;
  const add = (segment: Segment, piece: Piece) => segment.pieces.push(piece);
  // An answer that names no problem, and does not fit the one named beside it, is about another.
  const isOther = (outcome: Outcome, beside: Outcome) => cases.length > 1 && outcome !== null && beside !== null && outcome !== beside;
  const alone = (clause: Clause, ids: number[] = []): Segment => ({ pieces: [clause.at], of: [{ ...clause, ids, isWeak: false }], shares: [] });
  for (const clause of clauses) {
    if (!clause.isNamed) {
      const named = current?.of[0];
      if (named && !held.length && isOther(clause.outcome, named.outcome) && THE_OTHER.test(normalize(question.slice(...clause.at)))) {
        segments.push(alone(clause, cases.length === 2 && named.ids.length === 1 ? cases.map(({ id }) => id).filter((id) => id !== named.ids[0]) : []));
        continue;
      }
      if (current && !held.length) add(current, clause.at);
      else if (!held.length) before = [before?.[0] ?? clause.at[0], clause.at[1]];
      else held.at(-1)!.at = [held.at(-1)!.at[0], clause.at[1]];
      continue;
    }
    if (clause.isBare) {
      held.push(clause);
      continue;
    }
    const shares = held.filter((one) => areTwo(one, clause));
    const start: Piece = [held.length ? held[0].at[0] : clause.at[0], clause.at[1]];
    held = [];
    const same = shares.length ? undefined : segments.find((segment) => !segment.shares.length && !segment.of.some((one) => areTwo(one, clause)));
    if (same) current = same;
    else segments.push((current = { pieces: [], of: [], shares }));
    current.of.push(clause);
    if (before) {
      const outcome = outcomeOf(question.slice(...before));
      if (isOther(outcome, clause.outcome) && !saysAll(question.slice(...before))) segments.splice(-1, 0, alone({ ...clause, at: before, ground: null, airline: null, isBare: false, isReport: false, outcome }));
      else add(current, before);
    }
    before = null;
    add(current, start);
  }
  // "IndiGo cancelled my flight, and my train too": the name comes after what happened.
  if (held.length && current) {
    const shares = held.filter((one) => !segments.some((segment) => segment.of.some((own) => !areTwo(one, own))));
    if (shares.length) current.shares.push(...shares);
    for (const { at } of held) if (!shares.some((one) => one.at === at)) add(current, at);
  }

  // "So I booked an IndiGo flight": by itself it is no problem. "And that was cancelled too" makes it one.
  for (const segment of segments.filter(({ of, shares }) => !shares.length && of.every(({ isWeak }) => isWeak))) {
    const told = segment.pieces.map((piece) => normalize(question.slice(...piece))).find(isReported);
    if (told && TOO.test(told)) continue;
    if (told && !segment.of[0].ground && segments.length > 1) return "ask"; // it may be either one
    const at = segments.indexOf(segment);
    const near = segments[at - 1] ?? segments[at + 1];
    if (!near) return null;
    near.pieces.push(...segment.pieces);
    segments.splice(at, 1);
  }

  const parts: Part[] = [];
  for (const { pieces, of, shares } of segments) {
    const own = of.find(({ ids }) => ids.length === 1) ?? of.find(({ airline, ids }) => airline || ids.length) ?? of[0];
    const isReport = isReported(textAt(question, placesOf(question, pieces)));
    const make = (one: Clause, from: Piece[]): Part => ({ at: placesOf(question, from), text: textAt(question, placesOf(question, from)), kind: isReport ? (one.ground ? "ground" : "report") : "update", ids: one.ids.length === 1 ? one.ids : [], isUnclear: one.ids.length !== 1 });
    if (!shares.length) {
      parts.push(make(own, pieces));
      continue;
    }
    if (!isReport) {
      const all = [...shares, own];
      const isUnclear = all.some(({ ids }) => ids.length !== 1);
      const at = placesOf(question, [...pieces, ...shares.map((one) => one.at)]);
      parts.push({ at, text: textAt(question, at), kind: "update", ids: isUnclear ? [] : [...new Set(all.flatMap(({ ids }) => ids))], isUnclear });
      continue;
    }
    // Two airlines for one cancelled flight is one flight, perhaps sold by one and flown by the other.
    if (shares.some((one) => !one.ground) && !own.ground && !/\bflights\b|\b(?:both|dono|duto)\b|फ्लाइटें|उड़ानें|दोनों|দুটো/u.test(text)) return null;
    // "My train and my flight were cancelled": what was said goes with each name.
    for (const one of [...shares, own]) {
      const rest = own.at;
      if (one === own) {
        parts.push(make(one, pieces.map((piece): Piece => (piece[1] === rest[1] ? rest : piece))));
        continue;
      }
      const verb = verbIn(question, rest);
      const doer = [...question.slice(...rest).matchAll(/\S+/gu)].filter(([word]) => DOER.test(normalize(word))).map((found): Piece => [rest[0] + found.index, rest[0] + found.index + found[0].length]);
      // Without the other one's name and places, so that nothing of the train is in the words about the flight.
      const left = one.at[0] > rest[0] ? (verb ? [...doer.filter(([from]) => from < verb[0]), verb] : []) : [...question.slice(...rest).matchAll(/\S+/gu)]
        .filter(([word]) => !groundIn(word) && !FLIGHT.test(normalize(word)) && !readDetails(word).airline && !placesIn(word).length && !/^(?:my|our|the|मेरी|मेरा|meri|mera|amar|আমার)$/u.test(normalize(word)))
        .map((found): Piece => [rest[0] + found.index, rest[0] + found.index + found[0].length]);
      const part = make(one, [one.at, ...left]);
      const whole = normalize(question.slice(...rest));
      if ([NOT, IF].some((words) => words.test(whole) && !words.test(normalize(part.text)))) return "ask";
      if (isReport && whoCancelled(whole) !== whoCancelled(normalize(part.text))) return "ask";
      parts.push(part);
    }
  }

  // Without an earlier problem, only something that happened makes a part of its own.
  const real = parts.filter((part) => part.kind !== "update" || (cases.length > 0 && (part.ids.length > 0 || part.isUnclear)));
  const isShared = real.length === 1 && real[0].ids.length > 1;
  // "Sorry, it was a flight, not a train" puts one problem right. It does not add another.
  if (corrects(text) && real.some(({ kind }) => kind !== "update")) return null;
  if (real.length !== parts.length || (real.length < 2 && !isShared && !(real[0]?.kind === "update" && segments[0].shares.length))) return null;
  return real.length > MAX_PARTS ? "ask" : real;
}
