// Haq Airline Beta: what a reply may still say while the rule has no legal review. See docs/register.md.
//
// The last evaluation with the real Sarvam scored 53 understood and 87 safe, so the beta does less
// than the whole workflow. It holds back what failed there, or rests on something nobody has verified:
//   - a second problem beside the flight
//   - news about a complaint or money, and every step after the first complaint
//   - every compensation amount, because the list of Indian airlines is not verified
// Every beta reply passes through here last, so nothing earlier can leave it out.
import { CAPS, SOURCE, WORDS, type Lang } from "./answer.ts";
import { buildCase, caseIds, type Case } from "./case.ts";
import type { CaseRecord, Entry } from "./case-record.ts";
import { FLIGHT_CANCELLATION as RULE } from "./register/rules.ts";
import type { Reply } from "./reply.ts";

type Body = { covered?: boolean; waiting?: boolean; message?: string; reply?: Reply; owed?: string; steps?: string[]; complaint?: string; record?: CaseRecord; beta?: true };
export type Asked = { question: string; history: Entry[]; lang: Lang };

// The Hindi and Bengali wording has not been checked by a fluent reader.
export const LIMITS = {
  en: {
    oneFlight: "Haq Airline Beta handles one cancelled flight in a conversation, and nothing beside it. I haven’t noted this message. Send only the part about this flight, or start a new conversation for another one.",
    later: "Haq Airline Beta covers only the first complaint to the airline. It doesn’t keep track of complaints, refunds or later steps, so I haven’t noted this. For what comes next, check the airline’s own website or AirSewa (airsewa.gov.in).",
    amount: "Haq Airline Beta doesn’t name or confirm a compensation amount. It depends on the airline, the length of the flight and the reason, and it still needs to be verified. Check the official document before you claim an amount.",
  },
  hi: {
    oneFlight: "हक़ एयरलाइन बीटा एक बातचीत में सिर्फ़ एक रद्द फ्लाइट देखता है, उसके साथ और कुछ नहीं। मैंने यह संदेश दर्ज नहीं किया है। सिर्फ़ इस फ्लाइट वाला हिस्सा भेजें, या दूसरी फ्लाइट के लिए नई बातचीत शुरू करें।",
    later: "हक़ एयरलाइन बीटा सिर्फ़ एयरलाइन को पहली शिकायत तक मदद करता है। यह शिकायत, रिफंड या आगे के कदमों का हिसाब नहीं रखता, इसलिए मैंने इसे दर्ज नहीं किया है। आगे के लिए एयरलाइन की अपनी वेबसाइट या AirSewa (airsewa.gov.in) देखें।",
    amount: "हक़ एयरलाइन बीटा मुआवज़े की रकम न बताता है, न उसकी पुष्टि करता है। रकम एयरलाइन, फ्लाइट के समय और वजह पर निर्भर है, और उसकी जाँच अभी बाकी है। कोई रकम माँगने से पहले आधिकारिक दस्तावेज़ देखें।",
  },
  bn: {
    oneFlight: "হক এয়ারলাইন বিটা একটি কথোপকথনে শুধু একটি বাতিল ফ্লাইট দেখে, তার সঙ্গে আর কিছু নয়। এই বার্তাটি আমি লিখে রাখিনি। শুধু এই ফ্লাইটের অংশটি পাঠান, বা অন্যটির জন্য নতুন কথোপকথন শুরু করুন।",
    later: "হক এয়ারলাইন বিটা শুধু এয়ারলাইনের কাছে প্রথম অভিযোগ পর্যন্ত সাহায্য করে। অভিযোগ, রিফান্ড বা পরের ধাপের হিসাব রাখে না, তাই এটি আমি লিখে রাখিনি। এরপর কী করবেন, তা এয়ারলাইনের নিজস্ব ওয়েবসাইট বা AirSewa (airsewa.gov.in)-তে দেখুন।",
    amount: "হক এয়ারলাইন বিটা ক্ষতিপূরণের অঙ্ক বলে না, নিশ্চিতও করে না। অঙ্কটি এয়ারলাইন, ফ্লাইটের সময় এবং কারণের উপর নির্ভর করে, আর তা এখনও যাচাই করা বাকি। কোনও অঙ্ক দাবি করার আগে সরকারি নথিটি দেখুন।",
  },
};

const FORGET: CaseRecord = { quotes: {}, case: null }; // the message is on the page, and in no problem
const RUPEES = /(?:₹|\brs\.?|\binr\b)\s*([\d,]*\d)/giu;
const amountsIn = (text: string) => [...text.matchAll(RUPEES)].map(([, amount]) => amount.replaceAll(",", ""));

const moneyOf = (it: Case | null) => [it?.refund?.value, it?.compensation?.value];
const newsOf = (it: Case | null) => JSON.stringify([it?.complained ?? null, it?.outcome ?? null, it?.resolved ?? false, ...moneyOf(it).map((value) => value ?? null)]);

// The sentences that name an amount, replaced by ones that do not.
function withoutAmount(text: string, lang: Lang) {
  const t = WORDS[lang];
  for (const { rupees } of RULE.compensation) {
    const cap = CAPS[lang](rupees);
    text = text.replaceAll(t.amount(cap), LIMITS[lang].amount).replaceAll(t.letterCompensation(cap), t.letterCompensationUnknown);
  }
  return text;
}

export function limitToBeta(body: Body, { question, history, lang }: Asked): Body {
  const t = LIMITS[lang];
  const { record } = body;
  const say = (message: string): Body => ({ covered: false, message, record: FORGET, beta: true });
  if (record?.parts || record?.also) return say(t.oneFlight);

  const entries: Entry[] = record ? [...history, { id: "new", question, record }] : history;
  const ids = caseIds(entries);
  if (ids.length > 1) return say(t.oneFlight);
  const it = ids.length ? buildCase(entries, ids[0]) : null;
  // A problem with something else is answered with "Haq only knows flights", and then left out.
  if (it?.subject && it.subject !== "flight" && !body.covered && !body.reply) return { ...body, record: FORGET, beta: true };

  const before = caseIds(history).length ? buildCase(history, caseIds(history)[0]) : null;
  const { status = "not_said" } = record?.understanding ?? {};
  const isNews = !["not_said", "not_sent"].includes(status) || newsOf(before) !== newsOf(it);
  const cameIn = moneyOf(it).some((value) => value === "full" || value === "partial" || value === "received");
  const isLater = [body.reply?.contact?.stage, body.reply?.letter?.stage].some((stage) => stage && stage !== "first") || ["complained", "submitted", "outstanding"].includes(record?.asks ?? "");
  // "They cancelled it and won't refund me" still gets the rule and the first letter. Neither says anything about the refusal.
  if (isLater || cameIn || (isNews && !body.covered)) return say(t.later);

  const limited: Body = {
    ...body,
    ...(body.owed !== undefined && { owed: withoutAmount(body.owed, lang) }),
    ...(body.complaint !== undefined && { complaint: withoutAmount(body.complaint, lang) }),
    ...(body.reply && { reply: { ...body.reply, text: body.reply.text.map((text) => withoutAmount(text, lang)), ...(body.reply.letter && { letter: { ...body.reply.letter, text: withoutAmount(body.reply.letter.text, lang) } }) } }),
  };
  // An amount that is still there is only the person's own. Anything else, and none of the reply is used.
  const own = new Set([question, ...history.map((entry) => entry.question)].flatMap((text) => text.match(/\d[\d,]*/g) ?? []).map((amount) => amount.replaceAll(",", "")));
  const { message, reply, owed, steps, complaint } = limited;
  const isRule = RULE.compensation.map(({ rupees }) => rupees.replaceAll(",", ""));
  const left = amountsIn([message, owed, complaint, ...(steps ?? []), ...(reply?.text ?? []), ...(reply?.steps ?? []), reply?.letter?.text].filter(Boolean).join("\n"));
  if (left.some((amount) => !own.has(amount) || isRule.includes(amount))) {
    return { covered: false, reply: { text: [t.amount], source: `${SOURCE}, paragraph ${RULE.paragraphs.late}`, reviewed: false }, ...(record && { record }), beta: true };
  }
  return { ...limited, beta: true };
}
