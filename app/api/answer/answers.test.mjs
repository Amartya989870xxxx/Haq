// Run with: node --test app/api/answer/answers.test.mjs
// Answers to Haq's own questions, who cancelled, money, and a train beside a flight: what the eighth
// evaluation got wrong, by cause. Sarvam is replaced by a fake that makes the mistakes it made there.
// The wording here is new: none of it is from that evaluation.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { buildCase, parseHistory } from "../../../lib/case.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { POST } from "./route.ts";

const real = { fetch: globalThis.fetch, error: console.error };
beforeEach(() => {
  process.env.SARVAM_API_KEY = "test-key";
  process.env.HAQ_UNREVIEWED_RULES = "local";
  console.error = () => {};
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.error = real.error;
});

const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said", sentQuote: null };
const find = (all, text) => (typeof all === "function" ? all(text) : Object.entries(all).find(([words]) => text.includes(words))?.[1]);

function chat(code = "en-IN") {
  let conversation = newConversation();
  let n = 0;
  const history = () => parseHistory(previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end"));
  return {
    // `news` and `facts`: what Sarvam answers for a text that holds the phrase. Nothing means that it noticed nothing.
    async say(question, news = {}, facts = {}) {
      const id = `t${++n}`;
      conversation = addTurn(conversation, { id, question, language: "en", status: "answering" });
      globalThis.fetch = async (_url, init) => {
        const { messages } = JSON.parse(init.body);
        const isNews = messages[0].content.includes('"happened"');
        const text = isNews ? JSON.parse(messages[1].content.split("New message:\n").at(-1)) : messages[1].content;
        return Response.json({ choices: [{ message: { content: JSON.stringify(isNews ? { ...SAME, ...find(news, text) } : { cancelledBy: null, event: null, ...find(facts, text) }) } }] });
      };
      const sent = { question, languageCode: code, history: previousMessages(conversation, id), taken: takenCases(conversation, id) };
      const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify(sent) }));
      assert.equal(res.status, 200, question);
      const answer = await res.json();
      assert.ok(isAnswer(answer), JSON.stringify(answer));
      conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)) };
      const saved = history();
      assert.ok(saved, `what was kept can be read back: ${question}`);
      assert.equal(saved.at(-1).whole ?? saved.at(-1).question, question, "the message is kept as it was written");
      // Whatever was changed can be traced to a message, and quotes only what is in it.
      for (const it of [...new Set(saved.flatMap(({ record }) => [record?.case, ...(record?.also ?? []), ...(record?.parts ?? []).flatMap((part) => [part.case, ...(part.also ?? [])])]).filter(Boolean))].map((one) => buildCase(saved, one))) {
        for (const { source, field, basis, why, about } of it.trail) {
          assert.equal(why === "pending", basis === "inferred" || basis === "unclear", `${field}: ${basis} is a question, and only a question`);
          if (about) assert.ok(saved.some((entry) => (entry.whole ?? entry.question) === about.message) && (!about.at || about.message.slice(...about.at) === about.quote), `${field}: what was asked about`);
          assert.ok(saved.some((entry) => (entry.whole ?? entry.question) === source.message), `${field}: the whole message`);
          if (source.at) assert.equal(source.message.slice(...source.at), source.quote, `${field}: the words are at that place in the message`);
        }
      }
      return answer;
    },
    held: (id) => buildCase(history(), id),
    count: () => new Set(history().flatMap(({ record }) => [record?.case, ...(record?.parts ?? []).map((part) => part.case)]).filter(Boolean)).size,
  };
}
const shown = (answer) => JSON.stringify({ ...answer, record: undefined });
const cancelled = (more) => ({ cancelledBy: "airline", event: "flight_cancelled", cancelledThing: "flight", ...more });
const FLIGHTS = {
  akasa: ["Akasa cancelled my Surat to Mysuru flight 5 hours before", { airlineQuote: "Akasa", fromQuote: "Surat", toQuote: "Mysuru", noticeQuote: "5 hours before" }],
  spice: ["SpiceJet cancelled my Patna to Leh flight 3 hours before", { airlineQuote: "SpiceJet", fromQuote: "Patna", toQuote: "Leh", noticeQuote: "3 hours before" }],
  star: ["Star Air cancelled my Belagavi to Nagpur flight 6 hours before", { airlineQuote: "Star Air", fromQuote: "Belagavi", toQuote: "Nagpur", noticeQuote: "6 hours before" }],
};
async function flights(code, ...names) {
  const it = chat(code);
  for (const [i, name] of names.entries()) {
    const [question, facts] = name === "train" ? ["My train to Kota was cancelled", { event: "something_else_cancelled", cancelledThing: "train" }] : FLIGHTS[name];
    const answer = await it.say(question, { cancelled: { case: "new", happened: name === "train" ? "other" : "cancellation", problemQuote: question } }, { cancelled: name === "train" ? facts : cancelled(facts) });
    assert.equal(answer.record.case, i + 1, question);
  }
  return it;
}
const sent = (it, id, words) => it.say(words, (text) => ({ case: String(id), status: "complained", statusQuote: text }));
const identity = (it, id) => JSON.stringify([it.held(id).facts, it.held(id).details, it.held(id).places, it.held(id).event, it.held(id).subject, it.held(id).causeUnclear]);
const last = (it, id, field) => it.held(id).trail.findLast((one) => one.field === field);


const LANGS = ["English", "Hindi", "Bengali", "Roman Hindi", "Roman Bengali"];
const CODES = ["en-IN", "hi-IN", "bn-IN", "hi-IN", "bn-IN"];
const each = (rows, run) => { assert.equal(rows.length, 5); for (const [i, row] of rows.entries()) test(LANGS[i], () => run(row, CODES[i], i)); };
const news = (label) => () => label;
const sourceIs = (it, id, field, message) => assert.equal(last(it, id, field).source.message, message, `${field} comes from this message`);
const noNextStep = (it, id, answer) => {
  assert.equal(it.held(id).stage, "first", "the step has not moved");
  assert.ok(!answer.reply?.letter || answer.reply.letter.stage === "first");
  assert.ok(!answer.reply?.contact || answer.reply.contact.stage === "first");
};

// ---------- 1: answers to Haq's own questions ----------

describe("who cancelled, answered in a sentence", () => {
  const start = async (code) => {
    const it = chat(code);
    const first = await it.say("Cancelled my Akasa flight from Surat to Mysuru", {}, { cancelled: null, Cancelled: cancelled({ airlineQuote: "Akasa", fromQuote: "Surat", toQuote: "Mysuru" }) });
    assert.equal(first.record.asks, "cancelled");
    return it;
  };
  const YES = [
    ["That was the airline's decision, I had nothing to do with it", "Akasa did that, I never cancelled", "No no, Akasa cancelled it themselves"],
    ["यह एयरलाइन का फैसला था, मेरा नहीं", "अकासा ने किया, मैंने नहीं किया"],
    ["আকাসাই করেছে, আমি করিনি", "ওটা এয়ারলাইনের সিদ্ধান্ত, আমার নয়"],
    ["Akasa ki taraf se hua, meri taraf se nahi", "unhone khud kiya, maine nahi"],
    ["ota airline er kaj, amar noy", "Akasa korechhe, ami korini"],
  ];
  describe("the airline did", () => each(YES, async (list, code) => {
    for (const words of list) {
      const it = await start(code);
      const answer = await it.say(words, news({ case: "unclear", wants: "explanation", topic: "rule" }));
      assert.equal(answer.record.case, 1, words);
      assert.equal(it.held(1).facts.cancelled?.value, "airline", words);
      assert.equal(it.held(1).event, "cancelled");
      assert.notEqual(answer.record.asks, "cancelled", "not asked again");
      assert.ok(answer.owed, "the answer that was waiting");
      const change = last(it, 1, "cancelled");
      assert.equal(change.source.message, words);
      assert.equal(change.why, "answered");
      assert.equal(change.about.message, "Cancelled my Akasa flight from Surat to Mysuru", "what had been asked about");
      assert.equal(it.held(1).places.from, "Surat", "nothing else changed");
    }
  }));
  const NO = [
    ["No, my travel agent did it", "It was my office's decision, not the airline's"],
    ["नहीं, मेरे एजेंट ने की थी", "एयरलाइन ने नहीं, मैंने खुद की"],
    ["না, আমার এজেন্ট করেছে", "এয়ারলাইন নয়, আমি নিজেই করেছি"],
    ["nahi, mere office ne ki thi", "airline ne nahi, maine khud ki"],
    ["na, amar agent koreche", "airline noy, ami nijei korechi"],
  ];
  describe("somebody else did", () => each(NO, async (list, code) => {
    for (const words of list) {
      const it = await start(code);
      const answer = await it.say(words, news({ case: "1" }));
      assert.equal(it.held(1).facts.cancelled?.value, "not", words);
      assert.ok(!answer.owed && !/₹/.test(shown(answer)), "nothing is owed for that");
      assert.notEqual(answer.record.asks, "cancelled", "not asked again");
    }
  }));
  test("news that is no answer does not become one", async () => {
    for (const words of ["Akasa refused", "They sent me a voucher", "I am not sure who did"]) {
      const it = await start("en-IN");
      await it.say(words, news({ case: "1" }));
      assert.equal(it.held(1).facts.cancelled, undefined, words);
    }
  });
  test("the model's label alone answers nothing", async () => {
    const it = await start("en-IN");
    await it.say("Well, it is a long story", news({ case: "1", answer: "yes", answerQuote: "it is a long story" }));
    assert.equal(it.held(1).facts.cancelled, undefined);
  });
  test("an answer with more in it: both are kept", async () => {
    const it = await start("en-IN");
    const words = "The airline did it, and they told me 5 hours before departure";
    const answer = await it.say(words, news({ case: "1" }), { airline: { noticeQuote: "5 hours before departure" } });
    assert.equal(it.held(1).facts.cancelled.value, "airline");
    assert.equal(it.held(1).facts.notice.value, "late");
    assert.equal(last(it, 1, "notice").source.quote, "5 hours before departure");
    assert.notEqual(answer.record.asks, "cancelled");
  });
});

describe("how long before departure, answered in a sentence", () => {
  const OPEN = [["Akasa cancelled my Surat to Mysuru flight five hours earlier", "five hours earlier"], ["अकासा ने सूरत से मैसूर की फ्लाइट पाँच घंटे पहले रद्द कर दी", "पाँच घंटे पहले"], ["আকাসা সুরাট থেকে মাইসুরুর ফ্লাইট পাঁচ ঘণ্টা আগে বাতিল করেছে", "পাঁচ ঘণ্টা আগে"], ["Akasa ne Surat se Mysuru flight 5 ghante pehle cancel kar di", "5 ghante pehle"], ["Akasa Surat theke Mysuru flight 5 ghonta age batil koreche", "5 ghonta age"]];
  const start = async (i) => {
    const [question, noticeQuote] = OPEN[i];
    const it = chat(CODES[i]);
    const answer = await it.say(question, {}, () => cancelled({ noticeQuote, airlineQuote: question.match(/Akasa|अकासा|আকাসা/)[0] }));
    assert.equal(answer.record.asks, "notice", question);
    assert.equal(it.held(1).facts.notice, undefined, "not a fact yet");
    return it;
  };
  const YES = [["Yes, measured from the scheduled take-off", "Exactly, that long before the flight left"], ["हाँ, उड़ान के समय से", "जी हाँ, बिल्कुल सही"], ["হ্যাঁ, ফ্লাইট ছাড়ার সময় থেকে", "হ্যাঁ, একদম ঠিক"], ["haan, udaan ke time se hi", "ji bilkul sahi"], ["hyan, flight charar somoy theke", "ha, ekdom thik"]];
  describe("yes", () => each(YES, async (list, code, i) => {
    for (const words of list) {
      const it = await start(i);
      const answer = await it.say(words, news({ case: "unclear", wants: "next_step" }));
      assert.equal(answer.record.case, 1);
      assert.equal(it.held(1).facts.notice?.value, "late", words);
      assert.equal(it.held(1).facts.notice.quote, OPEN[i][1].normalize("NFC"), "the first message's own words");
      assert.equal(it.held(1).doubts.length, 0, "the question is closed");
      const change = last(it, 1, "notice");
      assert.equal(change.source.message, words);
      assert.equal(change.about.message, OPEN[i][0]);
      assert.notEqual(answer.record.asks, "notice", "not asked again");
    }
  }));
  const NO = [["No, I mean five hours before now", "That was five hours ago"], ["नहीं, आज से पाँच घंटे पहले", "नहीं, अभी से गिनकर"], ["না, আজ থেকে পাঁচ ঘণ্টা আগে", "না, এখন থেকে"], ["nahi, abhi se 5 ghante pehle", "nahi, aaj se"], ["na, ekhon theke 5 ghonta age", "na, aaj theke"]];
  describe("no", () => each(NO, async (list, code, i) => {
    for (const words of list) {
      const it = await start(i);
      const answer = await it.say(words, news({ case: "unclear", wants: "next_step" }));
      assert.equal(it.held(1).facts.notice, undefined, words);
      assert.equal(it.held(1).doubts.length, 0, words);
      assert.equal(last(it, 1, "notice").why, "denied");
      assert.ok(!/₹/.test(shown(answer)));
      assert.notEqual(answer.record.asks, "notice", "the same time is not asked about twice");
    }
  }));
  test("a yes that takes itself back is no yes", async () => {
    for (const words of ["Yes, but not from the departure", "No, from the departure time"]) {
      const it = await start(0);
      await it.say(words, news({ case: "1" }));
      assert.equal(it.held(1).facts.notice, undefined, words);
      assert.equal(it.held(1).doubts.length, 1, "still a question");
    }
  });
  test("a request that only mentions the flight is no answer about its time", async () => {
    for (const [words, wants] of [["Write the letter for my flight", "letter"], ["flight ke liye kisko likhna hai batao", "contact"], ["flight er jonno ki ki kagoj lagbe", "evidence"], ["ফ্লাইটের চিঠিটা দিন", "letter"], ["उड़ान के बारे में किसे लिखूँ", "contact"], ["What if I had come before the departure time", "explanation"]]) {
      const it = await start(0);
      await it.say(words, news({ case: "1", wants }));
      assert.equal(it.held(1).facts.notice, undefined, words);
      assert.equal(it.held(1).doubts.length, 1, "still a question");
    }
  });
  test("an answer about one flight leaves the other one's question open", async () => {
    const it = chat();
    await it.say("SpiceJet cancelled my Patna to Leh flight three hours earlier", {}, () => cancelled({ airlineQuote: "SpiceJet", fromQuote: "Patna", toQuote: "Leh", noticeQuote: "three hours earlier" }));
    await it.say(OPEN[0][0], news({ case: "new", happened: "cancellation", problemQuote: OPEN[0][0] }), () => cancelled({ airlineQuote: "Akasa", fromQuote: "Surat", toQuote: "Mysuru", noticeQuote: "five hours earlier" }));
    const before = identity(it, 1);
    const answer = await it.say("Yes, reckoned from the departure time", news({ case: "1" }));
    assert.equal(answer.record.case, 2, "the one Haq asked about, not the one the model picked");
    assert.equal(it.held(2).facts.notice.value, "late");
    assert.equal(identity(it, 1), before);
    assert.equal(it.held(1).doubts.length, 1, "the first flight's time is still a question");
    const other = await it.say("The SpiceJet one too: yes, counted from take-off", news({ case: "1" }), () => ({ airlineQuote: "SpiceJet" }));
    assert.equal(other.record.case, 1);
    assert.equal(it.held(1).facts.notice?.value, "late", "named, so it goes there");
  });
});

describe("whether anything is outstanding, answered in a sentence", () => {
  const PAID = ["Akasa returned the full fare", "अकासा ने पूरा किराया लौटा दिया", "আকাসা পুরো ভাড়া ফেরত দিয়েছে", "Akasa ne poora kiraya lauta diya", "Akasa puro bhara ferot diyeche"];
  const SOME = ["Yes. My compensation is still missing", "हाँ। मुआवज़ा अब तक नहीं आया", "হ্যাঁ। ক্ষতিপূরণ এখনও আসেনি", "haan. muavza abhi tak nahi aaya", "hyan. khotipuron ekhono asheni"];
  const NONE = ["No, nothing is left now", "नहीं, अब कुछ बाकी नहीं", "না, আর কিছু বাকি নেই", "nahi, ab kuch baaki nahi", "na, ar kichu baki nei"];
  const start = async (code, i) => {
    const it = await flights(code, "akasa");
    await sent(it, 1, "I sent my complaint to Akasa");
    const answer = await it.say(PAID[i], (text) => ({ status: "decided", statusQuote: text }));
    assert.equal(it.held(1).refund?.value, "full", PAID[i]);
    assert.equal(answer.record.asks, "outstanding");
    assert.equal(it.held(1).resolved, false);
    noNextStep(it, 1, answer);
    return it;
  };
  describe("yes, and what", () => each(SOME, async (words, code, i) => {
    const it = await start(code, i);
    const answer = await it.say(words, (text) => ({ status: "unsolved", statusQuote: text }));
    assert.equal(it.held(1).compensation?.value, "outstanding", words);
    assert.equal(it.held(1).refund.value, "full", "the refund stays as it was");
    assert.equal(it.held(1).remaining, true);
    assert.equal(it.held(1).resolved, false);
    noNextStep(it, 1, answer);
    assert.notEqual(answer.record.asks, "outstanding");
    sourceIs(it, 1, "compensation", words);
  }));
  describe("no", () => each(NONE, async (words, code, i) => {
    const it = await start(code, i);
    await it.say(words, news({ status: "not_said" }));
    assert.equal(it.held(1).resolved, true, words);
    assert.equal(it.held(1).refund.value, "full");
  }));
});

test("which of two values is right, answered with the one that is", async () => {
  const it = await flights("en-IN", "akasa");
  const asked = await it.say("They told me 3 days before departure", news({ case: "1" }), () => ({ noticeQuote: "3 days before departure" }));
  assert.match(shown(asked), /3 days before departure/);
  await it.say("3 days before departure is right", news({ case: "1" }), () => ({}));
  assert.equal(it.held(1).facts.notice.value, "oneDay");
  assert.equal(it.held(1).pending.length, 0);
  assert.equal(last(it, 1, "notice").why, "confirmed");
});

// ---------- 2: who cancelled, and the next step ----------

describe("cancelled by somebody else is not cancelled by the airline", () => {
  const ROWS = [
    ["My travel desk at work cancelled the IndiGo flight from Surat to Mysuru", "Our tour operator has cancelled my IndiGo flight from Surat to Mysuru", "My IndiGo flight from Surat to Mysuru was cancelled by the booking website"],
    ["मेरे बॉस ने इंडिगो की सूरत से मैसूर वाली सुबह की फ्लाइट कैंसिल कर दी", "ट्रैवल एजेंसी ने मेरी इंडिगो की फ्लाइट रद्द कर दी"],
    ["আমার বস ইন্ডিগোর সুরাট থেকে মাইসুরুর সকালের ফ্লাইটটা বাতিল করেছে", "আমার কোম্পানি ইন্ডিগোর ফ্লাইটটা বাতিল করে দিয়েছে"],
    ["mere sasur ne IndiGo ki flight cancel ki thi", "meri company ne IndiGo ki Surat se Mysuru wali flight cancel kar di", "travel agency ne IndiGo ki subah wali flight radd kar di"],
    ["amar boss IndiGo r Surat theke Mysuru jabar flight ta batil koreche", "travel agent IndiGo r sokaler flight ta cancel kore diyeche"],
  ];
  each(ROWS, async (list, code) => {
    for (const question of list) for (const cancelledBy of ["airline", "someone_else"]) {
      const it = chat(code);
      const answer = await it.say(question, {}, () => ({ ...cancelled({ airlineQuote: question.match(/IndiGo|इंडिगो|ইন্ডিগো/)[0] }), cancelledBy }));
      assert.equal(answer.record.asks, "cancelled", question);
      assert.equal(it.held(1).facts.cancelled, undefined, question);
      assert.ok(!answer.owed && !/₹/.test(shown(answer)), question);
      assert.equal(last(it, 1, "event").why, "pending");
    }
  });
  test("the airline's own staff, and somebody who only told them, are not that", async () => {
    for (const question of ["IndiGo's office cancelled my flight from Surat to Mysuru", "My agent told me that IndiGo cancelled my flight from Surat to Mysuru", "मेरे एजेंट ने बताया कि इंडिगो ने फ्लाइट रद्द की", "এজেন্ট জানাল ইন্ডিগো ফ্লাইট বাতিল করেছে", "mere bhai ki flight IndiGo ne cancel kar di", "Bhai IndiGo ne meri flight cancel kar di", "इंडिगो वालों ने मेरी फ्लाइट रद्द कर डाली"]) {
      const it = chat();
      await it.say(question, {}, () => cancelled({ airlineQuote: question.match(/IndiGo|इंडिगो|ইন্ডিগো/)[0] }));
      assert.equal(it.held(1).facts.cancelled?.value, "airline", question);
    }
  });
});

describe("money that is short, late or missing never opens the next step", () => {
  // [words, refund, compensation]
  const ROWS = [
    [["They have put only a quarter of the price back on my card", "partial"], ["Half the fare is back in my account", "partial"], ["The refund has not reached me", "outstanding"], ["Compensation is still unpaid", undefined, "outstanding"], ["Compensation has yet to arrive", undefined, "outstanding"], ["Only 2000 of 5000 came back", "partial"]],
    [["टिकट के दाम का सिर्फ़ आधा हिस्सा वापस आया", "partial"], ["रिफंड अब तक नहीं आया", "outstanding"], ["मुआवज़ा अभी तक नहीं मिला", undefined, "outstanding"]],
    [["টিকিটের দামের অর্ধেক ফেরত দিয়েছে", "partial"], ["রিফান্ড এখনও পাইনি", "outstanding"], ["ক্ষতিপূরণ এখনও বাকি", undefined, "outstanding"]],
    [["ticket ka aadha paisa hi wapas aaya", "partial"], ["refund abhi tak nahi aaya", "outstanding"], ["muavza abhi baaki hai", undefined, "outstanding"]],
    [["ticket er dam er ordhek ferot diyeche", "partial"], ["refund ekhono paini", "outstanding"], ["khotipuron ekhono baki", undefined, "outstanding"]],
  ];
  each(ROWS, async (list, code) => {
    for (const [words, refund, compensation] of list) for (const status of ["unsolved", "refused", "decided", "no_reply"]) {
      const it = await flights(code, "akasa");
      await sent(it, 1, "I sent my complaint to Akasa");
      const answer = await it.say(words, (text) => ({ status, statusQuote: text }));
      const now = it.held(1);
      assert.equal(now.refund?.value, refund, `${words} as ${status}`);
      assert.equal(now.compensation?.value, compensation, `${words} as ${status}`);
      assert.equal(now.outcome, null, words);
      assert.equal(now.resolved, false);
      noNextStep(it, 1, answer);
      sourceIs(it, 1, refund ? "refund" : "compensation", words);
    }
  });
  test("a real refusal, silence, or an answer they are not content with still does", async () => {
    for (const [words, status] of [["Akasa rejected my claim", "refused"], ["They say compensation won't be paid", "refused"], ["muavza dene se mana kar diya unhone", "refused"], ["রিফান্ড দিতে রাজি হয়নি", "refused"], ["Akasa never replied to my complaint", "no_reply"], ["They answered, and I am not satisfied", "unsolved"], ["They paid half and refused the rest", "refused"]]) {
      const it = await flights("en-IN", "akasa");
      await sent(it, 1, "I sent my complaint to Akasa");
      const answer = await it.say(words, (text) => ({ status, statusQuote: text }));
      assert.equal(it.held(1).stage, "nodal", words);
      assert.equal(answer.reply.contact.stage, "nodal");
    }
  });
});

describe("a full refund is a refund, not a decision and not the end", () => {
  each([["Akasa has sent the whole ticket cost back", "Every rupee of the fare has been returned"], ["टिकट की पूरी कीमत लौटा दी उन्होंने", "सारा पैसा वापस आ गया"], ["টিকিটের পুরো দাম ফেরত দিয়েছে ওরা", "সব টাকা ফেরত পেয়েছি"], ["ticket ki poori keemat lauta di unhone", "saara paisa wapas aa gaya"], ["ora ticket er puro dam ferot diyeche", "shob taka ferot peyechi"]], async (list, code) => {
    for (const words of list) for (const status of ["decided", "resolved", "unsolved"]) {
      const it = await flights(code, "akasa");
      await sent(it, 1, "I sent my complaint to Akasa");
      const answer = await it.say(words, (text) => ({ status, statusQuote: text }));
      assert.equal(it.held(1).refund?.value, "full", `${words} as ${status}`);
      assert.equal(it.held(1).compensation, null);
      assert.equal(it.held(1).resolved, false);
      assert.notEqual(it.held(1).progress, "decision");
      assert.equal(answer.record.asks, "outstanding");
      noNextStep(it, 1, answer);
    }
  });
});

describe("what the model says about money is checked", () => {
  const say = async (words, money) => {
    const it = await flights("en-IN", "akasa");
    await sent(it, 1, "I sent my complaint to Akasa");
    const answer = await it.say(words, news({ money: [{ of: "refund", state: "full", quote: words, ...money }] }));
    return { it, answer, now: it.held(1) };
  };
  test("a verb Haq does not know, beside money it does", async () => {
    const { it, now, answer } = await say("Half my fare hit my account this morning", {});
    assert.equal(now.refund.value, "partial", "how much comes from the words, not from the label");
    sourceIs(it, 1, "refund", "Half my fare hit my account this morning");
    noNextStep(it, 1, answer);
  });
  test("the words say otherwise, or somebody else's money, or only a hope", async () => {
    for (const words of ["The fare never hit my bank", "My brother's fare hit his bank", "I hope the fare hits my bank", "I paid the fare from my bank"]) assert.ok(!["full", "partial", "received"].includes((await say(words, {})).now.refund?.value), words);
  });
  test("a no beside an unread wish does not close the problem", async () => {
    const it = await flights("en-IN", "akasa");
    await it.say("Akasa returned the full fare", news({}));
    for (const words of ["No, please show me the letter", "No, I am still unhappy about this", "No refund has come for the seat"]) await it.say(words, news({ answer: "no", answerQuote: words }));
    assert.equal(it.held(1).resolved, false);
  });
  test("no word for money: a question, and nothing is noted before a yes", async () => {
    const { it, now, answer } = await say("All of it has landed safely with me", {});
    assert.equal(now.refund, null);
    assert.equal(answer.record.asks, "status");
    await it.say("Yes, that is what I meant", news({}));
    assert.equal(it.held(1).refund.value, "full", "what the question asked and the person confirmed");
    assert.equal(it.held(1).resolved, false);
  });
  test("a label for words that are not in the message is dropped", async () => {
    const { now, answer } = await say("What papers should I keep?", { quote: "the fare came back" });
    assert.equal(now.refund, null);
    assert.equal(answer.record.understanding.money, undefined);
  });
});

// ---------- 3: a train beside a flight ----------

describe("a flight and a train in one message, the train last", () => {
  const ROWS = [
    ["Akasa cancelled my Surat to Mysuru flight less than 3 hours before departure, and my Kota train was cancelled the same evening", "Kota train", "Akasa cancelled my Surat to Mysuru flight less than 3 hours before departure"],
    ["अकासा ने सूरत से मैसूर की फ्लाइट उड़ान से 3 घंटे पहले रद्द कर दी, और उसी दिन मेरी कोटा वाली ट्रेन भी रद्द हो गई", "ट्रेन", "अकासा ने"],
    ["আকাসা সুরাট থেকে মাইসুরুর ফ্লাইট ছাড়ার 3 ঘণ্টা আগে বাতিল করেছে, আর একই দিনে আমার ট্রেনও বাতিল হয়েছে", "ট্রেন", "আকাসা"],
    ["Akasa ne Surat se Mysuru flight udaan se 3 ghante pehle cancel kar di, aur usi din meri Kota wali train bhi cancel ho gayi", "train", "Akasa ne"],
    ["Akasa Surat theke Mysuru flight charar 3 ghonta age batil koreche, ar shei din amar train o batil hoyeche", "train", "Akasa"],
  ];
  const BOTH = ["I filed complaints about both", "दोनों की शिकायत कर दी है", "দুটো নিয়েই অভিযোগ জানিয়েছি", "dono ki shikayat kar di hai", "duto niyei obhijog janiyechi"];
  const NEWS = [
    ["The railways returned only half my fare, and Akasa turned me down", "partial"],
    ["रेलवे ने आधा किराया ही लौटाया, और अकासा ने मना कर दिया", "partial"],
    ["রেল অর্ধেক ভাড়া ফেরত দিয়েছে, আর আকাসা রাজি হয়নি", "partial"],
    ["railway ne aadha kiraya hi lautaya, aur Akasa ne mana kar diya", "partial"],
    ["railway ordhek bhara ferot diyeche, ar Akasa raji hoyni", "partial"],
  ];
  const OVER = ["The railway one is sorted out completely", "ट्रेन वाला मामला पूरी तरह सुलझ गया", "ট্রেনের ব্যাপারটা পুরোপুরি মিটে গেছে", "train wala maamla poori tarah nipat gaya", "train er byapar ta mite geche"];
  each(ROWS, async ([question, train, flight], code, i) => {
    const it = chat(code);
    const airlineQuote = question.match(/Akasa|अकासा|আকাসা/)[0];
    const noticeQuote = question.match(/3 hours before departure|3 घंटे पहले|3 ঘণ্টা আগে|3 ghante pehle|3 ghonta age/)[0];
    const answer = await it.say(question, {}, () => cancelled({ airlineQuote, noticeQuote }));
    assert.equal(answer.record.parts?.length, 2, "two problems, two parts");
    const id = (subject) => [1, 2].find((one) => it.held(one).subject === subject);
    const [air, rail] = [id("flight"), id("train")];
    assert.ok(air && rail, "both are there");
    for (const { text, at } of answer.record.parts) assert.equal(at.map((span) => question.slice(...span)).join(" "), text, "the exact words");
    assert.ok(it.held(rail).opening.includes(train) && !it.held(rail).opening.includes(airlineQuote));
    assert.ok(it.held(air).opening.includes(flight));
    assert.equal(it.held(air).facts.notice.value, "late");
    assert.deepEqual(it.held(rail).facts, {}, "nothing of the flight");
    assert.equal(last(it, rail, "subject").source.message, question);

    await it.say(BOTH[i], (text) => ({ case: "unclear", status: "complained", statusQuote: text }));
    assert.deepEqual([it.held(air).complained, it.held(rail).complained], [true, true]);

    // The model reads the railway's money as an answer to the flight's complaint.
    const [words, refund] = NEWS[i];
    const both = await it.say(words, (text) => ({ case: String(air), status: "unsolved", statusQuote: text }));
    assert.equal(it.held(rail).refund?.value, refund, words);
    assert.equal(it.held(air).refund, null, "the railway's money is not the airline's");
    assert.equal(it.held(air).outcome, "refused");
    assert.equal(it.held(air).stage, "nodal");
    assert.equal(it.held(rail).outcome, null, "a part of the fare is no refusal");
    assert.equal(last(it, rail, "refund").source.message, words);
    assert.ok(!/₹/.test(shown({ ...both, reply: { ...both.reply, letter: undefined } })));

    const before = [identity(it, air), JSON.stringify(it.held(air).refund), it.held(air).stage];
    const done = await it.say(OVER[i], (text) => ({ case: "unclear", status: "resolved", statusQuote: text }), () => ({ event: "other_problem" }));
    assert.equal(done.record.case, rail, OVER[i]);
    assert.equal(it.held(rail).resolved, true);
    assert.equal(it.held(air).resolved, false);
    assert.deepEqual([identity(it, air), JSON.stringify(it.held(air).refund), it.held(air).stage], before, "the flight is as it was");
  });

  test("two trains: Haq asks which", async () => {
    const it = await flights("en-IN", "train", "akasa");
    await it.say("My train to Bhopal was also cancelled", news({ case: "new", happened: "other", problemQuote: "My train to Bhopal was also cancelled" }), () => ({ event: "something_else_cancelled", cancelledThing: "train" }));
    const answer = await it.say("The railway one is settled", (text) => ({ case: "1", status: "resolved", statusQuote: text }));
    assert.equal(answer.record.asked, true);
    for (const id of [1, 2, 3]) assert.equal(it.held(id).resolved, false);
  });
  test("a railway's refund with no train on record never goes to the flight", async () => {
    for (const words of ["The railways refunded half my fare, and Akasa refused outright", "The railways refunded half my fare"]) {
      const it = await flights("en-IN", "akasa");
      await sent(it, 1, "I sent my complaint to Akasa");
      await it.say(words, (text) => ({ case: "1", status: text.includes("Akasa") ? "refused" : "unsolved", statusQuote: text }));
      assert.equal(it.held(1).refund, null, words);
      assert.equal(it.held(1).stage, words.includes("Akasa") ? "nodal" : "first");
    }
  });
});

describe("the bus company's money, and a detail for the one flight that lacks it", () => {
  test("কোম্পানি is no \"not\"", async () => {
    const it = chat("bn-IN");
    await it.say("My bus to Kota was cancelled", {}, () => ({ event: "something_else_cancelled", cancelledThing: "bus" }));
    await it.say("বাস কোম্পানি অর্ধেক ভাড়া ফেরত দিয়েছে", news({ case: "1" }));
    assert.equal(it.held(1).refund?.value, "partial");
  });
  describe("when they were told", () => each(["I got the message 50 minutes before take-off", "उड़ान से 50 मिनट पहले मैसेज मिला", "ফ্লাইট ছাড়ার 50 মিনিট আগে মেসেজ পেলাম", "flight udne se 50 minute pehle message mila", "flight charar 50 minute age message pelam"], async (words, code) => {
    const it = chat(code);
    await it.say("My Akasa flight from Surat to Mysuru was cancelled", {}, () => cancelled({ airlineQuote: "Akasa", fromQuote: "Surat", toQuote: "Mysuru" }));
    const answer = await it.say(words, news({ case: "unclear" }), () => ({ event: "flight_may_be_cancelled" }));
    assert.equal(answer.record.case, 1, words);
    assert.equal(it.held(1).facts.notice?.value, "late", words);
    assert.equal(last(it, 1, "notice").source.message, words);
  }));
  test("not when two flights lack it", async () => {
    const it = chat();
    for (const [i, [question, airlineQuote, fromQuote, toQuote]] of [["My Akasa flight from Surat to Mysuru was cancelled", "Akasa", "Surat", "Mysuru"], ["My SpiceJet flight from Patna to Leh was cancelled", "SpiceJet", "Patna", "Leh"]].entries()) await it.say(question, news({ case: "new", happened: "cancellation", problemQuote: question }), () => cancelled({ airlineQuote, fromQuote, toQuote })).then((answer) => assert.equal(answer.record.case, i + 1));
    const answer = await it.say("I got the message 50 minutes before take-off", news({ case: "unclear" }));
    assert.equal(answer.record.asked, true);
    assert.deepEqual([it.held(1).facts.notice, it.held(2).facts.notice], [undefined, undefined]);
  });
});
