// The answer to a question that Haq asked. It is read against that one question, about that one problem, from
// everything the person wrote and not only from a "yes" or a "no". Code decides. What the model made of it
// can only bear out a yes or a no that the person really wrote.
import type { CaseRecord, Understanding } from "./case-record.ts";
import { asksForSomething, claimsIn, moneyIn, NOT, saysLeft, saysNothing, saysOver } from "./claims.ts";
import { readRest } from "./complaint.ts";
import { soundsUnsure } from "./doubt.ts";
import { readDetails } from "./details.ts";
import { findNotice, findQuotes, isReported, normalize, readDoer, saysAgo, saysFromFlight, saysOnlyFromFlight, TIME_WORD, whoCancelled, type Doer } from "./facts.ts";

export type Asked = NonNullable<CaseRecord["asks"]>;
// `who`: only for "did the airline cancel it?". `isOnly`: the message says nothing besides the answer.
export type Answer = { is: "yes" | "no"; who?: Doer; isOnly: boolean };

// "Yes" may be followed by anything. "No reply yet" and "nahi mila" begin with a "no" that is not one.
export const YES_FIRST = /^(?:(?:yes|yeah|yep|yup|haan|haa|haanji|ha|hae|hyan|hya|ji|jee|हाँ|हां|जी|হ্যাঁ|হ্যা|হাঁ|জি)(?![\p{L}\p{M}'])|(?:right|correct|exactly|absolutely|indeed|bilkul|sahi|thik|theek|बिल्कुल|बिलकुल|सही|ठीक|ঠিক|একদম)(?: (?:hai|sahi|so|kotha|ache|है|सही|তাই|আছে|কথা))?(?=\s*(?:[.,;!।]|$)))[\s.,;!।]*/u;
const NO_FIRST = /^(?:no|nope|nah|nahi|nahin|nehi|naa?|जी नहीं|नहीं|नही|না)(?:\s*(?:[.,;!।]+|$)|\s+(?=(?:it|that|this|they|i|we|the|my|actually|not|yeh|ye|woh|wo|maine|mene|airline|eta|ota|sheta|ami|ora|यह|ये|वह|वो|मैंने|एयरलाइन|এটা|ওটা|সেটা|আমি|ওরা)(?![\p{L}\p{M}])))/u;
const BUT = /(?:^|\s)(?:but|except|though|although|only|lekin|magar|par|kintu|tobe|लेकिन|मगर|पर|কিন্তু|তবে)(?=\s)/u;

const POINTS_AT = /\b(?:one|wal[aei]|vaal[aei]|flight|train|bus|case)\b|(?:वाल[ाीे]|फ्लाइट|ट्रेन)|(?:টা|টার|ফ্লাইট\S*|ট্রেন\S*)(?=[\s,:])/u;

// "No, that covers everything I was after", to "is anything outstanding?": a no, and words beside it that Haq cannot
// read. Not enough to close a problem, and too much to pass over.
export const maybeNothingLeft = (question: string) => {
  const text = normalize(question).trim();
  const no = text.match(NO_FIRST)?.[0];
  const rest = no ? text.slice(no.length).trim() : "";
  return !!rest && !/\?\s*$/.test(question) && !NOT.test(rest) && !BUT.test(` ${rest}`) && !saysLeft(text) && !asksForSomething(rest) && !claimsIn(rest).length && !moneyIn(rest).length;
};
export function readAnswer(question: string, asked: CaseRecord["asks"] | null | undefined, label?: Understanding["answer"], waiting?: { quote: string; status?: Understanding["status"] }): Answer | null {
  if (!asked || /\?\s*$/.test(question)) return null;
  // "The Goa one: yes, from the departure". Which one it is has been settled by now.
  const text = normalize(question).trim().replace(/^[^.;!?।:,]{1,50}[:,]\s+/u, (lead, at: number, all: string) => (POINTS_AT.test(lead) && (lead.includes(":") || YES_FIRST.test(all.slice(at + lead.length)) || NO_FIRST.test(all.slice(at + lead.length))) && !claimsIn(lead).length && !YES_FIRST.test(lead) && !NO_FIRST.test(lead) ? "" : lead));
  const yes = text.match(YES_FIRST)?.[0];
  const no = yes ? undefined : text.match(NO_FIRST)?.[0];
  const rest = text.slice((yes ?? no ?? "").length).trim();
  // The model read the same yes or no. By itself its label answers nothing.
  const isBorneOut = (is: "yes" | "no") => label?.is === is && findQuotes(text, label.quote).length > 0;
  const isBare = !rest || (!claimsIn(rest).length && !moneyIn(rest).length && !asksForSomething(rest) && !isReported(rest) && !Object.keys(readDetails(rest)).length && rest.split(" ").length <= 14);

  // "Yes, I think so", "haan shayad": not a yes that anything may rest on, so it stays a question.
  if (yes && rest && asked !== "outstanding" && soundsUnsure(rest)) return null;

  switch (asked) {
    case "cancelled": {
      const { who, denied, isOnly } = readDoer(rest || text);
      if (rest && who) return { is: who === "airline" ? "yes" : "no", who, isOnly };
      if (rest && denied.includes("airline")) return { is: "no", isOnly };
      if (yes && rest && whoCancelled(rest) === "happened") return null; // "yes, it was cancelled": still not by whom
      if (yes && !BUT.test(` ${rest}`) && !(rest && NOT.test(rest) && !denied.includes("passenger"))) return { is: "yes", who: "airline", isOnly: !rest || isOnly };
      return no && (!rest || isBorneOut("no")) ? { is: "no", isOnly: !rest || isOnly } : null;
    }
    case "notice": {
      // "It was two hours ago", "aaj se 3 ghante pehle": counted from now, and not from the flight.
      if (saysAgo(text) && !saysFromFlight(text)) return { is: "no", isOnly: isBare };
      const own = findNotice(question, true);
      if (own?.isSure) return null; // a time of its own, which says more than a yes
      if (own && !(waiting && normalize(own.quote) === normalize(waiting.quote))) return null;
      if (!own && TIME_WORD.test(text)) return null; // "2 days before departure"
      if (yes) return rest && NOT.test(rest) ? null : { is: "yes", isOnly: isBare };
      if (no) return saysFromFlight(rest) ? null : { is: "no", isOnly: isBare };
      return saysOnlyFromFlight(text) && !NOT.test(text) && !own ? { is: "yes", isOnly: true } : null;
    }
    case "outstanding": {
      const left = saysOver(text) || saysNothing(text) || saysNothing(rest) ? "none" : saysLeft(text) ? "some" : readRest(question);
      if (left) return { is: left === "some" ? "yes" : "no", isOnly: !rest || (claimsIn(rest).length === 0 && !asksForSomething(rest)) };
      if (yes) return { is: "yes", isOnly: isBare };
      // Only "no" closes a problem, so words Haq cannot read beside it have to be read as a no by the model too.
      return no && (!rest || /^all (?:done|set|fine)\b/.test(rest) || (isBorneOut("no") && !asksForSomething(rest) && !NOT.test(rest) && !BUT.test(` ${rest}`))) ? { is: "no", isOnly: isBare } : null;
    }
    case "status":
      // "Yes. The compensation has not come": then it is not settled, whatever the yes was for.
      if (waiting?.status === "resolved" && saysLeft(text)) return { is: "no", isOnly: false };
      // "No, I have nothing more to claim", to "did the money reach you?": that says that it is over, and not that nothing came.
      if (no && waiting?.status === "refunded" && saysOver(text)) return null;
      return yes && !(rest && BUT.test(` ${rest}`)) ? { is: "yes", isOnly: !rest || (isBare && !NOT.test(rest)) } : no ? { is: "no", isOnly: !rest } : null;
    case "complained":
      if (yes) return rest && (NOT.test(rest) || BUT.test(` ${rest}`) || /airport|counter|gate|हवाई|एयरपोर्ट|काउंटर|বিমানবন্দর|এয়ারপোর্ট|কাউন্টার/u.test(rest)) ? null : { is: "yes", isOnly: !rest };
      return no && (!rest || !claimsIn(rest).some(({ is }) => is === "complained")) ? { is: "no", isOnly: !rest } : null;
    case "india":
    case "fact":
      return yes && !(rest && NOT.test(rest)) ? { is: "yes", isOnly: !rest } : no ? { is: "no", isOnly: !rest } : null;
    default:
      return null;
  }
}
