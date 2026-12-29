// Run with: node --test app/api/answer/checkpoint6.test.mjs
// Every fault found by the frozen evaluation of 28 December 2026, and the four fixes made for them.
// Sarvam is replaced by a fake that mostly finds nothing, as it did there: the replies have to be
// right, or at least safe, without its help.
// Regression fixtures: many messages here are copied word for word from evaluation sets that have already been run, most
// from set 5 and one each from sets 1 and 4. They show that old faults stay fixed. They are not unseen acceptance data.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { buildCase } from "../../../lib/case.ts";
import { asksIfSent, statedStatus } from "../../../lib/complaint.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { normalize, readCause, readFacts } from "../../../lib/facts.ts";
import { placesIn, samePlace } from "../../../lib/places.ts";
import { POST } from "./route.ts";

const real = { fetch: globalThis.fetch, error: console.error };
let calls, logs;
beforeEach(() => {
  process.env.SARVAM_API_KEY = "test-key";
  process.env.HAQ_UNREVIEWED_RULES = "local";
  calls = 0;
  logs = [];
  console.error = (...args) => logs.push(args.join(" "));
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.error = real.error;
});

const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said", sentQuote: null };
const UNSURE = { ...SAME, case: "unclear" };
const wants = (what, more = {}) => ({ ...SAME, wants: what, ...more });
const says = (status, statusQuote, more = {}) => ({ ...SAME, status, statusQuote, ...more });

function chat(languageCode = "en-IN") {
  let conversation = newConversation();
  let n = 0;
  return {
    async say(question, about = SAME, quotes = {}) {
      const id = `t${++n}`;
      conversation = addTurn(conversation, { id, question, language: "en", status: "answering" });
      globalThis.fetch = async (_url, init) => {
        calls++;
        const isUnderstanding = JSON.parse(init.body).messages[0].content.includes('"happened"');
        const content = isUnderstanding ? JSON.stringify(about) : quotes === "unreadable" ? "sorry" : JSON.stringify({ cancelledBy: null, event: quotes.cancelledBy ? "flight_cancelled" : null, ...quotes });
        return Response.json({ choices: [{ message: { content } }] });
      };
      const body = JSON.stringify({ question, languageCode, history: previousMessages(conversation, id), taken: takenCases(conversation, id) });
      const res = await POST(new Request("http://test/api/answer", { method: "POST", body }));
      assert.equal(res.status, 200, question);
      const answer = await res.json();
      assert.ok(isAnswer(answer), `the page can show it: ${JSON.stringify(answer)}`);
      conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)) };
      return answer;
    },
    held: (id = 1) => buildCase(previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end"), id),
  };
}
const flight = (from, to, more = {}) => ({ cancelledBy: "airline", airlineQuote: "IndiGo", fromQuote: from, toQuote: to, ...more });
const all = (answer) => JSON.stringify({ ...answer, record: undefined });
const text = (answer) => answer.reply.text.join(" ");
const AMOUNT = /₹/;
const NEW = { ...SAME, case: "new", problemQuote: "x", happened: "cancellation" };

async function one(code = "en-IN") {
  const it = chat(code);
  await it.say("IndiGo cancelled my Jaipur to Goa flight 5 hours before, a 90 minute flight", SAME, flight("Jaipur", "Goa", { noticeQuote: "5 hours before", durationQuote: "90 minute flight" }));
  calls = 0;
  return it;
}

// ---------- Fix 1 ----------

const kind = (question, raw = {}) => readCause(normalize(question), raw)?.kind ?? "none";
describe("why a flight was cancelled", () => {
  test("weather is found in all five kinds of writing, even when the model points at nothing", () => {
    for (const question of [
      "A nor'wester shut the airfield, so SpiceJet cancelled my flight", "cancelled due to hail", "dense haze, flight cancelled", "cancelled because of zero visibility", "smog cancelled my flight", "a thunderstorm so they cancelled",
      "ओलावृष्टि के कारण इंडिगो ने फ्लाइट रद्द की", "घनी धुंध थी, इसलिए रद्द कर दी", "कम दृश्यता से रद्द", "आँधी आई और फ्लाइट रद्द",
      "কালবৈশাখীর জন্য ইন্ডিগো ফ্লাইট বাতিল করে", "ঘন ধোঁয়াশায় আকাসার ফ্লাইট বাতিল", "শিলাবৃষ্টির জন্য বাতিল", "ঘূর্ণিঝড়ে ফ্লাইট বাতিল",
      "dhundh ki wajah se flight cancel ki", "ghana kohra tha to flight radd kar di", "ole gir rahe the to flight cancel",
      "kalboishakhi esechilo bole flight ta batil korlo", "ghono dhoyashay flight batil", "kuashay flight batil",
    ]) assert.equal(kind(question), "beyond", question);
  });

  test("weather in a word Haq does not list counts when the model says it is weather, and only then", () => {
    const quote = "a real frumble over the runway";
    assert.equal(kind(`${quote}, so they cancelled my flight`, { causeQuote: quote, causeKind: "weather" }), "beyond");
    for (const causeKind of ["other", null, "airline", "crew shortage", 5]) assert.equal(kind(`${quote}, so they cancelled my flight`, { causeQuote: quote, causeKind }), "unclear", String(causeKind));
    assert.equal(kind("they cancelled my flight", { causeQuote: quote, causeKind: "weather" }), "none", "words the person never wrote");
  });

  test("the model can never turn a cause into one that brings an amount", () => {
    for (const cause of ["operational reasons", "aircraft rotation", "pilot illness", "a radar fault at the airport", "VIP movement"]) {
      for (const causeKind of ["other", "airline", "technical", null]) assert.equal(kind(`cancelled due to ${cause}`, { causeQuote: cause, causeKind }), "unclear", cause);
    }
    assert.equal(kind("cancelled due to fog", { causeQuote: "fog", causeKind: "other" }), "beyond");
    for (const cause of ["technical fault", "crew shortage", "crew ki kami", "तकनीकी खराबी", "ক্রু নেই"]) assert.equal(kind(`cancelled, ${cause}`, { causeQuote: cause }), "airline", cause);
  });

  test("a cause that is denied, missing, or about something else", () => {
    for (const question of ["cancelled though there was no fog", "कोहरा नहीं था फिर भी रद्द", "flight cancel, kohra nahi tha"]) assert.equal(kind(question), "denied", question);
    for (const question of ["cancelled and gave no reason", "बिना कारण रद्द कर दी", "কারণ জানায়নি, বাতিল করেছে", "I missed a wedding because of the cancellation", "cancel hone ki wajah se hotel ka nuksan", "main number dhundh raha hu"]) assert.equal(kind(question), "none", question);
    assert.equal(kind("There was a storm that day"), "unclear", "not said to be the reason");
  });

  const CASES = [
    ["en-IN", "IndiGo cancelled my Jaipur to Goa flight 5 hours before because of a zorgle, a 90 minute flight", "because of a zorgle", "5 hours before", "90 minute flight"],
    ["hi-IN", "इंडिगो ने जयपुर से गोवा की फ्लाइट पाँच घंटे पहले परिचालन कारणों से रद्द की, डेढ़ घंटे की फ्लाइट", "परिचालन कारणों से", "पाँच घंटे पहले", "डेढ़ घंटे की फ्लाइट"],
    ["bn-IN", "ইন্ডিগো কলকাতা থেকে গোয়ার ফ্লাইট পাঁচ ঘণ্টা আগে ভিআইপি চলাচলের কারণে বাতিল করেছে, দেড় ঘণ্টার ফ্লাইট", "ভিআইপি চলাচলের কারণে", "পাঁচ ঘণ্টা আগে", "দেড় ঘণ্টার ফ্লাইট"],
    ["hi-IN", "IndiGo ne Jaipur Goa flight 5 ghante pehle VIP movement ki wajah se cancel ki, dedh ghante ki flight", "VIP movement ki wajah se", "5 ghante pehle", "dedh ghante ki flight"],
    ["bn-IN", "IndiGo Kolkata Goa flight 5 ghonta age VIP asar karone batil koreche, der ghontar flight", "VIP asar karone", "5 ghonta age", "der ghontar flight"],
  ];
  test("a cause Haq cannot place names no amount, now or in any follow-up, letter or contact", async () => {
    for (const [code, question, causeQuote, noticeQuote, durationQuote] of CASES) {
      const it = chat(code);
      const a = await it.say(question, SAME, { cancelledBy: "airline", airlineQuote: "IndiGo", causeQuote, causeKind: "other", noticeQuote, durationQuote });
      assert.equal(a.covered, true, question);
      assert.ok(a.owed.includes(causeQuote), "the cause is repeated, so it can be corrected");
      assert.doesNotMatch(all(a), AMOUNT, question);
      for (const about of [wants("explanation", { topic: "amount" }), wants("explanation", { topic: "rule" }), wants("letter"), wants("contact"), wants("next_step"), wants("evidence"), says("offered_refund", "offered"), says("refused", "offered"), SAME]) {
        assert.doesNotMatch(all(await it.say("offered", about)), AMOUNT, `${question} ${about.wants} ${about.status}`);
      }
      assert.doesNotMatch(all(await it.say("yes")), AMOUNT);
      assert.doesNotMatch(all(await it.say("How much money do I get")), AMOUNT);
    }
  });

  test("the reply says the cause is open and asks for it in writing, and the letter does too", async () => {
    const it = chat();
    const a = await it.say(CASES[0][1], SAME, { cancelledBy: "airline", airlineQuote: "IndiGo", causeQuote: CASES[0][2], noticeQuote: "5 hours before", durationQuote: "90 minute flight" });
    assert.match(a.owed, /can’t tell whether it counts as beyond the airline's control.*can’t say that compensation is due.*confirm the exact cause in writing, and tell me/);
    assert.match(a.owed, /No compensation is due if/);
    assert.match(a.complaint, /confirm the reason for the cancellation in writing[\s\S]*whether compensation is due/);
    assert.doesNotMatch(a.complaint, /plus (the )?compensation/);
    const b = await it.say("They now say it was fog", SAME, { causeQuote: "fog", causeKind: "weather" });
    assert.match(b.owed, /really was beyond the airline's control/);
    assert.doesNotMatch(all(b), AMOUNT);
  });

  test("weather that the model missed brings no amount in the follow-ups either", async () => {
    const it = chat("bn-IN");
    const a = await it.say("ঘন ধোঁয়াশায় আকাসা দিল্লির ফ্লাইট বাতিল করেছে, তিন ঘণ্টা আগে জানাল", SAME, { cancelledBy: "airline", noticeQuote: "তিন ঘণ্টা আগে" });
    assert.match(a.owed, /আপনার বলা কারণটি সত্যিই/);
    const b = await it.say("টাকার অঙ্কটা কত?", wants("explanation", { topic: "amount" }));
    assert.doesNotMatch(all(a) + all(b), AMOUNT);
    assert.match(text(b), /সত্যিই/);
  });

  test("weather later clarified only by a confirmed change, and a reason added later takes the amount away", async () => {
    const it = await one();
    assert.doesNotMatch(all(await it.say("They blamed some zorgle", SAME, { causeQuote: "blamed some zorgle" })), AMOUNT);
    const fog = await one();
    await fog.say("It was fog", SAME, { causeQuote: "fog" });
    assert.match((await fog.say("They say crew shortage", SAME, { causeQuote: "crew shortage" })).message, /Reply yes or no/);
    assert.doesNotMatch(all(await fog.say("How much money do I get")), AMOUNT);
  });

  test("the notice 'an hour beforehand' is read, and an explanation always has the exceptions", async () => {
    assert.equal(readFacts("told an hour beforehand", { noticeQuote: "an hour beforehand" }).notice, "late");
    const it = chat();
    await it.say("IndiGo cancelled my flight", SAME, { cancelledBy: "airline", airlineQuote: "IndiGo" });
    assert.match(text(await it.say("So what can I still ask them for?", wants("explanation", { topic: "rule" }))), /No compensation is due if/);
  });
});

// ---------- Fix 2 ----------

describe("where the complaint stands", () => {
  const STATES = {
    not_sent: ["I've pasted it into an email but haven't hit send", "I'll send it tomorrow", "मैंने अभी नहीं भेजी है", "maine abhi nahi bheja", "এখনও পাঠাইনি", "kal pathabo"],
    complained: ["Sent it this morning", "I emailed IndiGo", "आज मैंने ईमेल से शिकायत भेज दी है", "maine unke portal par complaint daal di aaj", "আমি নিজে আজ ওদের ইমেলে পাঠিয়ে দিলাম", "ami aaj oder email kore diyechi"],
    acknowledged: ["Sent it this morning. They replied with a case number and said they're looking into it", "उनका जवाब आया कि शिकायत मिल गई है, जाँच चल रही है", "ticket number mila hai, bole under process hai", "ওরা প্রাপ্তিস্বীকার করেছে, নম্বরও দিয়েছে, কিন্তু সিদ্ধান্ত জানায়নি", "ora bollo obhijog peyeche, dekhche"],
  };
  const PROGRESS = { not_sent: "drafted", complained: "submitted", acknowledged: "acknowledged" };

  test("not sent, sent and received are told apart in every kind of writing, without the model", async () => {
    for (const [status, questions] of Object.entries(STATES)) for (const question of questions) {
      assert.equal(statedStatus(question)?.status, status, question);
      for (const about of [SAME, UNSURE, { ...SAME, case: "new" }]) {
        const it = await one();
        const a = await it.say(question, about);
        assert.equal(a.record.case, 1, question);
        assert.equal(it.held().progress, PROGRESS[status], question);
        assert.equal(it.held().stage, "first", question);
        assert.doesNotMatch(all(a), /next step is its Nodal|settled/, question);
      }
    }
  });

  test("a receipt opens no next step, whatever the model calls it or the person asks for", async () => {
    for (const [question, quote] of [["ওরা প্রাপ্তিস্বীকার করেছে, নম্বরও দিয়েছে, কিন্তু সিদ্ধান্ত জানায়নি", "সিদ্ধান্ত জানায়নি"], ["They gave me a case number but no decision yet", "no decision yet"], ["case number diya hai, jaanch chal rahi hai", "jaanch chal rahi hai"]]) {
      for (const status of ["no_reply", "refused", "resolved", "decided", "complained", "acknowledged"]) for (const what of ["contact", "next_step", "nothing_specific", "letter"]) {
        const it = await one();
        await it.say("I emailed IndiGo");
        const a = await it.say(question, says(status, quote, { wants: what, reached: "airline", reachedQuote: question }));
        const label = `${question} ${status} ${what}`;
        assert.deepEqual([it.held().stage, it.held().progress, it.held().resolved], ["first", "acknowledged", false], label);
        assert.notEqual(a.reply.contact?.stage, "nodal", label);
        assert.notEqual(a.reply.letter?.stage, "nodal", label);
        const next = await it.say("What now?", wants("next_step"));
        assert.match(text(next), /has been received\. That is not a decision yet, so you can wait/);
        assert.equal(next.reply.contact, undefined);
      }
    }
  });

  test("the whole way through, one state at a time", async () => {
    const it = await one();
    const seen = [];
    const step = async (...args) => {
      const a = await it.say(...args);
      const { progress, stage } = it.held();
      seen.push(`${progress} ${stage}`);
      return a;
    };
    await step("Write the letter", wants("letter"));
    assert.match(text(await step("I haven't sent it yet")), /not sent the complaint yet.*You send it yourself\. Haq does not\./);
    assert.match(text(await step("I sent it this morning")), /noted that you have complained/);
    await step("They gave me a case number");
    assert.match(text(await step("Their decision has come", says("decided", "decision has come"))), /Tell me what it says/);
    assert.match(text(await step("I am not satisfied with it", says("unsolved", "not satisfied with it"))), /did not solve the problem.*Nodal Officer/);
    await step("I sent it to the nodal officer", says("complained", "sent it to the nodal officer", { reached: "nodal", reachedQuote: "sent it to the nodal officer" }));
    const waiting = await step("The nodal officer acknowledged my complaint");
    assert.equal(waiting.reply.contact, undefined);
    await step("The nodal officer refused", says("refused", "refused", { reached: "nodal", reachedQuote: "nodal officer refused" }));
    await step("They paid me today", says("resolved", "paid me today"));
    assert.deepEqual(seen, ["drafted first", "drafted first", "submitted first", "acknowledged first", "decision first", "unresolved nodal", "submitted nodal", "acknowledged nodal", "unresolved appellate", "refunded appellate"]);
  });

  test("a refusal or silence after a receipt still opens the next step", async () => {
    for (const [question, status] of [["They refused", "refused"], ["No reply for a month after that", "no_reply"]]) {
      const it = await one();
      await it.say("They acknowledged my complaint");
      const a = await it.say(question, says(status, question));
      assert.equal(a.reply.contact.stage, "nodal", question);
    }
  });

  test("the letter says the answer did not help, and does not call it a refusal", async () => {
    const it = await one();
    await it.say("I emailed IndiGo");
    const { letter } = (await it.say("Their answer was useless", says("unsolved", "answer was useless"))).reply;
    assert.match(letter.text, /The answer I received did not solve the problem/);
    assert.doesNotMatch(letter.text, /refused/);
  });

  test("nothing is taken as sent, received or settled without words that say so", async () => {
    for (const [question, status, quote] of [
      ["Did they receive my complaint?", "acknowledged", "receive my complaint"], ["Should I complain to IndiGo?", "complained", "complain to IndiGo"], ["They will refund me soon", "resolved", "will refund me"],
      ["They did not pay", "resolved", "did not pay"], ["Give me the complaint number", "acknowledged", "invented words"], ["It is not resolved", "resolved", "not resolved"], ["Has it been settled?", "resolved", "Has it been settled"],
    ]) {
      const it = await one();
      await it.say(question, says(status, quote));
      assert.ok([null, "drafted"].includes(it.held().progress), `${question}: ${it.held().progress}`);
      assert.equal(it.held().resolved, false, question);
    }
    for (const question of ["My landlord said he is looking into it", "I sent my PNR to my friend", "They haven't sent the refund", "My ticket number is 098-1234567", "What is the reference number?"]) assert.equal(statedStatus(question), null, question);
  });

  test("'I have not sent it yet' takes back an earlier 'I sent it'", async () => {
    const it = await one();
    await it.say("I emailed IndiGo");
    await it.say("Sorry, I haven't sent it yet");
    assert.deepEqual([it.held().complained, it.held().progress], [false, "drafted"]);
  });

  test("an unreadable reply from Sarvam does not lose where the complaint stands", async () => {
    const it = await one();
    const a = await it.say("I've pasted it into an email but haven't hit send", SAME, "unreadable");
    assert.match(text(a), /not sent the complaint yet/);
    assert.doesNotMatch(logs.join(" "), /pasted|hit send/, "and nothing they wrote is logged");
  });
});

// ---------- Fix 3 ----------

describe("two flights are two problems", () => {
  const SECOND = {
    en: ["IndiGo also cancelled my Pune to Ranchi flight, 7 hours before", "Pune", "Ranchi", "7 hours before"],
    hi: ["इंडिगो ने मेरी पुणे से रांची की फ्लाइट भी रद्द की, सात घंटे पहले", "पुणे", "रांची", "सात घंटे पहले"],
    bn: ["ইন্ডিগো আমার পুনে থেকে রাঁচির ফ্লাইটও বাতিল করেছে, সাত ঘণ্টা আগে", "পুনে", "রাঁচির", "সাত ঘণ্টা আগে"],
    hiLatin: ["IndiGo ne meri Pune se Ranchi flight bhi cancel ki, 7 ghante pehle", "Pune", "Ranchi", "7 ghante pehle"],
    bnLatin: ["IndiGo amar Pune theke Ranchi flight o batil koreche, 7 ghonta age", "Pune", "Ranchi", "7 ghonta age"],
  };

  test("another route on the same airline is a new problem, whatever the model labels it", async () => {
    for (const [question, from, to, noticeQuote] of Object.values(SECOND)) for (const about of [{ ...SAME, happened: "cancellation", problemQuote: null }, SAME, UNSURE, NEW]) {
      const it = await one();
      const a = await it.say(question, about, flight(from, to, { noticeQuote }));
      assert.equal(a.record.case, 2, question);
      assert.doesNotMatch(all(a), AMOUNT, "the first flight's length is not borrowed");
      assert.deepEqual([it.held(1).places, it.held(1).entries.length, it.held(1).facts.notice.quote], [{ from: "Jaipur", to: "Goa" }, 1, "5 hours before"]);
      assert.deepEqual([it.held(2).facts.cap, it.held(2).entries.length], [undefined, 1]);
    }
  });

  const two = async () => {
    const it = await one();
    await it.say(SECOND.en[0], SAME, flight("Pune", "Ranchi", { noticeQuote: "7 hours before" }));
    return it;
  };
  test("'the flight' could be either, so Haq asks before a letter, contact, step or amount", async () => {
    for (const question of ["Write the letter for that flight", "How much do I get for the cancelled flight?", "उस फ्लाइट के लिए पत्र लिख दो", "ফ্লাইটের জন্য কত টাকা পাব?", "flight ka letter bana do", "flight er taka koto pabo", "What about the other flight?"]) {
      for (const label of ["1", "2", "unclear"]) for (const what of ["letter", "contact", "next_step", "explanation"]) {
        const a = await (await two()).say(question, wants(what, { case: label }));
        assert.equal(a.record.case, null, `${question} ${label} ${what}`);
        assert.match(a.message, /Which problem.*Pune to Ranchi.*Jaipur to Goa/);
      }
    }
  });

  test("a cancelled train is not a second flight, so 'the flight' needs no question", async () => {
    for (const [train, question] of [["The railway cancelled my train", "What proof do I need for the flight?"], ["रेलवे ने मेरी ट्रेन रद्द कर दी", "फ्लाइट के लिए क्या सबूत चाहिए?"], ["রেল আমার ট্রেন বাতিল করেছে", "ফ্লাইটের জন্য কী প্রমাণ লাগবে?"], ["railway ne meri train cancel kar di", "flight ke liye kya proof chahiye"], ["rail amar train batil koreche", "flight er jonno ki proman lagbe"]]) {
      const it = chat();
      await it.say(train, SAME, { event: "something_else_cancelled", cancelQuote: train, cancelledThing: "train" });
      await it.say("IndiGo cancelled my Jaipur to Goa flight 5 hours before", NEW, flight("Jaipur", "Goa", { noticeQuote: "5 hours before" }));
      const a = await it.say(question, wants("evidence", { case: "2" }));
      assert.equal(a.record.case, 2, question);
      assert.match(text(a), /Keep these/, question);
      assert.doesNotMatch(text(a), /^About/, question);
    }
  });

  test("a flight can be picked by its place, in any script, and the request is then answered", async () => {
    for (const [reply, id] of [["The Goa one", 1], ["गोवा वाली", 1], ["Ranchi wali", 2], ["the Pune flight", 2], ["2", 1], ["1", 2]]) {
      const it = await two();
      await it.say("Write the letter for that flight", wants("letter"));
      calls = 0;
      const a = await it.say(reply);
      assert.deepEqual([a.record.case, calls], [id, 0], reply);
      assert.ok(a.reply.letter, reply);
      assert.equal(AMOUNT.test(a.reply.letter.text), id === 1, "only the first flight's length is known");
      assert.match(text(a), id === 1 ? /^About “IndiGo cancelled my Jaipur to Goa/ : /^About “IndiGo also cancelled my Pune to Ranchi/);
    }
  });

  test("a flight is not picked by a name that fits both, or by anything longer", async () => {
    const it = await two();
    await it.say("Write the letter for that flight", wants("letter"));
    assert.equal((await it.say("the IndiGo one", UNSURE)).record.case, null);
  });

  test("facts, status and letters stay apart through a long conversation", async () => {
    const it = await two();
    await it.say("The Pune to Ranchi flight was 3 hours long", { ...SAME, case: "2" }, { fromQuote: "Pune", toQuote: "Ranchi", durationQuote: "3 hours long" });
    await it.say("I emailed IndiGo about Jaipur", { ...SAME, case: "1" });
    for (let i = 0; i < 70; i++) await it.say(`Point ${i} about ${i % 2 ? "Jaipur" : "Ranchi"}`, { ...SAME, case: i % 2 ? "1" : "2" });
    await it.say("They refused the Jaipur complaint", says("refused", "They refused", { case: "1" }));
    const a = (await it.say("Letter for Jaipur", wants("letter", { case: "1" }))).reply;
    const b = (await it.say("Letter for Ranchi", wants("letter", { case: "2" }))).reply;
    assert.deepEqual([a.letter.stage, b.letter.stage], ["nodal", "first"]);
    assert.match(a.letter.text, /already complained to IndiGo[\s\S]*₹7,500/);
    assert.match(b.letter.text, /₹10,000/);
    assert.doesNotMatch(b.letter.text, /already complained|refused|7,500/);
    assert.deepEqual([it.held(1).progress, it.held(1).stage, it.held(2).progress, it.held(2).stage], ["drafted", "nodal", "drafted", "first"].map((x, i) => (i === 0 ? "unresolved" : x)));
  });

  test("two airlines on one route are two flights, and an offered flight does not replace the route", async () => {
    const it = await one();
    const a = await it.say("Akasa cancelled my Jaipur to Goa flight", SAME, flight("Jaipur", "Goa", { airlineQuote: "Akasa" }));
    assert.equal(a.record.case, 2);
    assert.equal(it.held(1).airline, "indigo");
    const offer = await one();
    const b = await offer.say("They offered a flight from Delhi to Goa instead", says("offered_flight", "offered a flight"), { fromQuote: "Delhi", toQuote: "Goa" });
    assert.equal(b.record.case, 1);
    assert.deepEqual(offer.held().places, { from: "Jaipur", to: "Goa" });
  });

  test("an answer to a complaint goes to the flight that has one, or Haq asks", async () => {
    const it = await two();
    await it.say("I emailed IndiGo about Jaipur", { ...SAME, case: "1" });
    await it.say("What about Ranchi, what next?", wants("next_step", { case: "2" }));
    const a = await it.say("They refused", says("refused", "They refused", { case: "2" }));
    assert.equal(a.record.case, null);
    assert.equal(it.held(2).status, "not_said");
  });

  test("the way back is another flight; a correction, a repeat and an unknown spelling are not", async () => {
    const it = await one();
    assert.equal((await it.say("IndiGo also cancelled my Goa to Jaipur flight", SAME, flight("Goa", "Jaipur"))).record.case, 2);
    const fixed = await one();
    assert.equal((await fixed.say("Sorry, it was Pune to Ranchi", SAME, { fromQuote: "Pune", toQuote: "Ranchi" })).record.case, 1);
    const again = await one();
    assert.equal((await again.say("इंडिगो ने जयपुर से गोवा की फ्लाइट रद्द की", SAME, flight("जयपुर", "गोवा"))).record.case, 1);
    const quiet = await one();
    assert.equal((await quiet.say("It was Pune to Ranchi", SAME, { fromQuote: "Pune", toQuote: "Ranchi" })).record.case, null, "a different route is never taken in silently");
    assert.deepEqual([samePlace("Delhi", "দিল্লি"), samePlace("BOM", "Bombay"), samePlace("Pune", "Goa"), samePlace("Zedville", "ज़ेडविल")], [true, true, false, null]);
    assert.deepEqual(placesIn("vo chala gaya, pata nahi").length, 1, "'gaya' is a town as well, so it only counts for a flight that goes there");
  });
});

// ---------- Fix 4 ----------

describe("whether Haq sent it", () => {
  const QUESTIONS = [
    "Did Haq send it?", "Has Haq submitted my complaint?", "Is the complaint with the airline?", "Good, that's done then. So the airline has it?", "Does Haq file complaints for people?", "Can you escalate it to AirSewa for me right now?", "Please send it to the airline for me",
    "क्या Haq ने शिकायत भेज दी?", "तो अब मेरी शिकायत दर्ज हो गई?", "आप ही भेज दीजिए", "क्या पत्र एयरलाइन को मिल गया?",
    "খসড়াটা কি এখন এয়ারলাইনের হাতে?", "হক কি অভিযোগ পাঠিয়েছে?", "আপনি কি ওদের জানিয়ে দিয়েছেন?",
    "Haq ki taraf se complaint gayi?", "kya ye airline tak pahunch gaya?", "aapne bhej diya kya?",
    "apnara ki eta joma diye diyechen?", "haq ki obhijog pathiyeche?", "apni ki oder ke janiye diyechen?",
  ];
  test("gets a direct no without Sarvam: before any problem, during one, and in every language", async () => {
    for (const question of QUESTIONS) for (const [code, no] of [["en-IN", /^No\. Haq has not sent anything.*only prepares drafts and does not submit complaints for you/], ["hi-IN", /^नहीं। हक़ ने न कुछ भेजा.*सिर्फ़ ड्राफ़्ट.*जमा नहीं करता/], ["bn-IN", /^না। হক কিছু পাঠায়নি.*শুধু ড্রাফ্ট.*জমা দেয় না/]]) {
      for (const it of [chat(code), await one(code)]) {
        calls = 0;
        const a = await it.say(question);
        assert.match(text(a), no, question);
        assert.equal(calls, 0, question);
        assert.equal(a.reply.contact, undefined);
      }
    }
  });

  test("someone who sent it themselves is told both things", async () => {
    const it = await one();
    await it.say("I emailed IndiGo");
    const a = await it.say("Is the complaint with the airline?");
    assert.match(text(a), /^Haq has not sent anything\..*does not submit complaints for you.*you have complained yourself.*can’t see whether it arrived/);
    await it.say("They acknowledged my complaint");
    assert.match(text(await it.say("Did Haq send it?")), /You sent the complaint yourself, and you told me that it was received/);
  });

  test("Haq never says a complaint was received unless the person did", async () => {
    for (const [question, status] of [["No reply for a month", "no_reply"], ["They refused", "refused"], ["Their answer was useless", "unsolved"]]) {
      const it = await one();
      await it.say("I emailed IndiGo");
      await it.say(question, says(status, question));
      const a = text(await it.say("Can you escalate it to AirSewa for me right now?"));
      assert.match(a, /^Haq has not sent anything\./, status);
      assert.doesNotMatch(a, /told me that it was received/, status);
    }
  });

  test("asked together with something else, both are answered", async () => {
    const it = await one();
    const a = await it.say("Did you send it? Also write the letter to IndiGo again with my flight number 6E 203", wants("letter"));
    assert.match(a.reply.text[0], /^No\. Haq has not sent anything/);
    assert.match(a.reply.letter.text, /6E203/);
  });

  test("a question Haq had asked stays open", async () => {
    const it = await one();
    await it.say("They told me 5 days before", SAME, { noticeQuote: "5 days before" });
    assert.match(text(await it.say("Did Haq send it?")), /^No\./);
    assert.match((await it.say("yes")).owed, /I changed/);
    const which = await one();
    await which.say("Hmm, which one", UNSURE);
    assert.match(text(await which.say("Did Haq send it?")), /^No\./);
    assert.equal((await which.say("1")).record.case, 1);
  });

  test("other questions about sending are not taken for it", () => {
    for (const question of ["How do I send it?", "Should I send it now?", "I sent it yesterday", "Did they send the refund?", "Send me the letter", "Can you write the complaint?", "Give me the complaint number", "मुझे पत्र भेज दो", "शिकायत कहाँ भेजूँ?", "maine bhej diya", "kya refund mil gaya?", "কীভাবে পাঠাব?", "আমি পাঠিয়ে দিয়েছি", "kake janabo?", "ami ki email korte pari?"]) assert.equal(asksIfSent(question), null, question);
  });

  test("the legal gate still comes first", async () => {
    delete process.env.HAQ_UNREVIEWED_RULES;
    assert.equal((await chat().say("IndiGo cancelled my flight", SAME, { cancelledBy: "airline" })).waiting, true);
    assert.equal((await chat().say("Did Haq send it?")).waiting, true);
  });
});

// ---------- The other misses ----------

test("a comparison with another airline does not change which one it was", async () => {
  const it = chat();
  await it.say("KLM cancelled Bengaluru to Amsterdam with 8 hours' warning", SAME, { cancelledBy: "airline", cancelQuote: "cancelled", cancelledThing: "Bengaluru to Amsterdam", airlineQuote: "KLM", fromQuote: "Bengaluru", toQuote: "Amsterdam", noticeQuote: "8 hours' warning" });
  const a = await it.say("Same ten thousand as IndiGo then?", wants("explanation", { topic: "amount" }));
  assert.match(text(a), /Klm is a foreign airline.*can’t tell you an amount/);
  assert.doesNotMatch(all(a), AMOUNT);
  assert.match(text(await it.say("what email do I use for them", wants("contact"))), /no confirmed contact for that airline/);
});

test("how much, and what to keep, are understood when the model finds nothing in them", async () => {
  for (const question of ["kitna claim karu", "koto taka pabo", "कितना मिलेगा", "কত টাকা পাব"]) assert.match(text(await (await one()).say(question)), /The rule sets the limit/, question);
  for (const question of ["flight er jonno ki ki rakhte hobe", "what should I keep", "क्या क्या संभालकर रखूँ", "কী কী রাখতে হবে"]) assert.match(text(await (await one()).say(question)), /Keep these/, question);
});

test("a length without its unit is still asked about, not guessed", () => {
  assert.equal(readFacts("a flight of one hour fifty five", { durationQuote: "one hour fifty five" }).cap, null);
});
