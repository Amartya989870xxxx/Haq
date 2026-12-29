// Run with: node --test app/api/answer/parts.test.mjs
// One message about several problems: the same news for all, different news for each, and a train
// with a flight. Sarvam is replaced by a fake that reads each part by itself, or badly on purpose.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { isRecord } from "../../../lib/case-record.ts";
import { buildCase, parseHistory } from "../../../lib/case.ts";
import { saysAll } from "../../../lib/complaint.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { splitMessage } from "../../../lib/parts.ts";
import { isPartOf } from "../../../lib/words.ts";
import { POST } from "./route.ts";

const real = { fetch: globalThis.fetch, error: console.error };
let calls;
beforeEach(() => {
  process.env.SARVAM_API_KEY = "test-key";
  process.env.HAQ_UNREVIEWED_RULES = "local";
  calls = [];
  console.error = () => {};
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.error = real.error;
});

const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said", sentQuote: null };
const cancelled = (more) => ({ cancelledBy: "airline", event: "flight_cancelled", cancelledThing: "flight", ...more });

function chat(code = "en-IN") {
  let conversation = newConversation();
  let n = 0;
  const history = () => previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end");
  return {
    // `news` and `facts` say what Sarvam reads: from a phrase in the text it is given.
    async say(question, news = {}, facts = {}) {
      const id = `t${++n}`;
      conversation = addTurn(conversation, { id, question, language: "en", status: "answering" });
      const of = (all, text) => Object.entries(all).find(([words]) => text.includes(words))?.[1];
      globalThis.fetch = async (_url, init) => {
        const { messages } = JSON.parse(init.body);
        const isNews = messages[0].content.includes('"happened"');
        const text = isNews ? JSON.parse(messages[1].content.split("New message:\n").at(-1)) : messages[1].content;
        calls.push(text);
        const status = of(news, text);
        const read = typeof status === "string" ? { status, statusQuote: text } : status;
        return Response.json({ choices: [{ message: { content: JSON.stringify(isNews ? { ...SAME, ...read } : { cancelledBy: null, event: null, ...of(facts, text) }) } }] });
      };
      const body = JSON.stringify({ question, languageCode: code, history: previousMessages(conversation, id), taken: takenCases(conversation, id) });
      const res = await POST(new Request("http://test/api/answer", { method: "POST", body }));
      assert.equal(res.status, 200, question);
      const answer = await res.json();
      assert.ok(isAnswer(answer), `the page can show it: ${JSON.stringify(answer)}`);
      assert.ok(parseHistory([...previousMessages(conversation, id), { id, question, record: answer.record }]), "and send it back");
      conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)) };
      return answer;
    },
    held: (id) => buildCase(parseHistory(history()), id),
    count: () => new Set(parseHistory(history()).flatMap(({ record }) => record?.case ?? [])).size,
  };
}
const shown = (answer) => JSON.stringify({ ...answer, record: undefined });

// The three flights every conversation about complaints starts with.
const FLIGHTS = [
  ["IndiGo cancelled my Patna to Goa flight 6E 123 because of fog 4 hours before", { airlineQuote: "IndiGo", fromQuote: "Patna", toQuote: "Goa", noticeQuote: "4 hours before", causeQuote: "fog" }],
  ["Akasa cancelled my Pune to Delhi flight QP 456 6 hours before", { airlineQuote: "Akasa", fromQuote: "Pune", toQuote: "Delhi", noticeQuote: "6 hours before" }],
  ["Star Air cancelled my Indore to Surat flight S5 789 3 hours before", { airlineQuote: "Star Air", fromQuote: "Indore", toQuote: "Surat", noticeQuote: "3 hours before" }],
  ["IndiGo cancelled my Kochi to Jaipur flight 6E 777 5 hours before", { airlineQuote: "IndiGo", fromQuote: "Kochi", toQuote: "Jaipur", noticeQuote: "5 hours before" }],
];
async function flights(code, which, sent = []) {
  const it = chat(code);
  for (const [i, at] of which.entries()) {
    const [question, facts] = FLIGHTS[at];
    assert.deepEqual((await it.say(question, { cancelled: { case: "new", happened: "cancellation", problemQuote: question } }, { cancelled: cancelled(facts) })).record.case, i + 1);
  }
  for (const id of sent) {
    const place = FLIGHTS[which[id - 1]][1].toQuote;
    assert.equal((await it.say(`I sent the ${place} complaint`, { sent: "complained" })).record.case, id);
  }
  calls = [];
  return it;
}
const facts = (it, ids) => JSON.stringify(ids.map((id) => [it.held(id).facts, it.held(id).details, it.held(id).places, it.held(id).causeUnclear]));
// Sent, the step, and whether money came. Money never settles a problem by itself.
const states = (it, ids) => ids.map((id) => {
  assert.equal(it.held(id).resolved, false, `problem ${id} stays open`);
  return [it.held(id).complained === true, it.held(id).stage, it.held(id).refund !== null];
});

const GROUPS = [
  { name: "English", code: "en-IN", sentAll: "I sent all three", allRefused: "All of them refused", noneReplied: "None of them replied", mixed: ["IndiGo refused but Akasa paid me", "IndiGo refused", "Akasa paid me"], named: ["IndiGo and Akasa both refused", "refused"], journeys: ["My train was cancelled and IndiGo cancelled my flight 3 hours before", "3 hours before"], together: "My train and my flight were both cancelled", which: /Which problem/ },
  { name: "Hindi", code: "hi-IN", sentAll: "तीनों शिकायतें मैंने भेज दी हैं", allRefused: "सबने मना कर दिया", noneReplied: "किसी ने भी जवाब नहीं दिया", mixed: ["इंडिगो ने मना कर दिया लेकिन आकासा ने पैसे दे दिए", "इंडिगो ने मना कर दिया", "आकासा ने पैसे दे दिए"], named: ["इंडिगो और आकासा दोनों ने मना कर दिया", "मना कर दिया"], journeys: ["मेरी ट्रेन रद्द हो गई और इंडिगो ने फ्लाइट भी तीन घंटे पहले रद्द कर दी", "तीन घंटे पहले"], together: "ट्रेन और फ्लाइट दोनों रद्द हो गईं", which: /किस समस्या/ },
  { name: "Bengali", code: "bn-IN", sentAll: "তিনটে অভিযোগই আমি পাঠিয়ে দিয়েছি", allRefused: "সবাই না করে দিয়েছে", noneReplied: "কেউই উত্তর দেয়নি", mixed: ["ইন্ডিগো না করে দিয়েছে কিন্তু আকাসা টাকা দিয়েছে", "ইন্ডিগো না করে দিয়েছে", "আকাসা টাকা দিয়েছে"], named: ["ইন্ডিগো আর আকাসা দুটোই না করে দিয়েছে", "না করে দিয়েছে"], journeys: ["আমার ট্রেন বাতিল হয়েছে আর ইন্ডিগো ফ্লাইটও তিন ঘণ্টা আগে বাতিল করেছে", "তিন ঘণ্টা আগে"], together: "ট্রেন আর ফ্লাইট দুটোই বাতিল হয়েছে", which: /কোন সমস্যার/ },
  { name: "Romanised Hindi", code: "hi-IN", sentAll: "teeno complaint maine bhej di", allRefused: "sabne mana kar diya", noneReplied: "kisi ne bhi jawab nahi diya", mixed: ["IndiGo ne mana kar diya lekin Akasa ne paise de diye", "IndiGo ne mana kar diya", "Akasa ne paise de diye"], named: ["IndiGo aur Akasa dono ne mana kar diya", "mana kar diya"], journeys: ["meri train cancel ho gayi aur IndiGo ne flight bhi 3 ghante pehle cancel kar di", "3 ghante pehle"], together: "train aur flight dono cancel ho gayi", which: /किस समस्या/ },
  { name: "Romanised Bengali", code: "bn-IN", sentAll: "tinte obhijog i pathiye diyechi", allRefused: "shobai na kore diyeche", noneReplied: "keui uttor dey ni", mixed: ["IndiGo na kore diyeche kintu Akasa taka diyeche", "IndiGo na kore diyeche", "Akasa taka diyeche"], named: ["IndiGo ar Akasa dutoi na kore diyeche", "na kore diyeche"], journeys: ["amar train batil holo ar IndiGo flight o 3 ghonta age batil korlo", "3 ghonta age"], together: "train ar flight duto i batil hoyeche", which: /কোন সমস্যার/ },
];

describe("the same news for all", () => {
  for (const group of GROUPS) {
    test(`${group.name}: "all three" and "all of them" reach every open complaint, each by itself`, async () => {
      const it = await flights(group.code, [0, 1, 2]);
      const before = facts(it, [1, 2, 3]);
      const sent = await it.say(group.sentAll, { [group.sentAll]: "complained" });
      assert.deepEqual([sent.record.case, sent.record.also], [1, [2, 3]], group.sentAll);
      assert.equal(sent.reply.text.filter((line) => line.includes("“")).length, 3, "one line for each");
      assert.deepEqual(states(it, [1, 2, 3]), [[true, "first", false], [true, "first", false], [true, "first", false]]);
      const refused = await it.say(group.allRefused, { [group.allRefused]: "refused" });
      assert.deepEqual([refused.record.case, refused.record.also], [1, [2, 3]], group.allRefused);
      assert.deepEqual(states(it, [1, 2, 3]), [[true, "nodal", false], [true, "nodal", false], [true, "nodal", false]]);
      assert.equal(facts(it, [1, 2, 3]), before, "no fact passes from one to another");
    });

    test(`${group.name}: only the complaints that are open and sent`, async () => {
      const it = await flights(group.code, [0, 1, 2], [1, 3]);
      const answer = await it.say(group.noneReplied, { [group.noneReplied]: "no_reply" });
      assert.deepEqual([answer.record.case, answer.record.also], [1, [3]], group.noneReplied);
      assert.deepEqual(states(it, [2]), [[false, "first", false]]);
    });

    test(`${group.name}: a number that does not fit is asked about`, async () => {
      const it = await flights(group.code, [0, 1]);
      const answer = await it.say(group.sentAll, { [group.sentAll]: "complained" });
      assert.match(answer.message, group.which);
      assert.equal(answer.record.case, null);
      assert.deepEqual(states(it, [1, 2]), [[false, "first", false], [false, "first", false]]);
    });
  }

  test("the question can be answered with several numbers", async () => {
    const it = await flights("en-IN", [0, 1, 2, 3], [1, 2, 4]);
    const asked = await it.say("Both refused", { refused: "refused" });
    assert.match(asked.message, /several numbers/);
    const answer = await it.say("1 and 3"); // newest first: 4 and 2
    assert.deepEqual([answer.record.case, answer.record.also], [4, [2]]);
    assert.deepEqual(states(it, [1, 2, 3, 4]).map(([, stage]) => stage), ["first", "nodal", "first", "nodal"]);
  });

  test("all but one, and some, are not all", async () => {
    for (const question of ["All of them refused except Akasa", "Not all of them refused", "Almost all of them refused", "All of them refused but Akasa paid me"]) {
      const it = await flights("en-IN", [0, 1, 2], [1, 2, 3]);
      const answer = await it.say(question, { refused: "refused" });
      assert.match(answer.message, /Which problem/, question);
      assert.deepEqual(states(it, [1, 2, 3]).map(([, stage]) => stage), ["first", "first", "first"], question);
    }
    for (const question of ["They did not reply at all", "They took all my money", "That is all", "sab kuch theek hai"]) assert.equal(saysAll(question), null, question);
  });

  test("the airline's name narrows it", async () => {
    const it = await flights("en-IN", [0, 1, 3], [1, 2, 3]);
    const answer = await it.say("Both IndiGo complaints were refused", { refused: "refused" });
    assert.deepEqual([answer.record.case, answer.record.also], [1, [3]]);
    assert.equal(it.held(2).stage, "first");
  });
});

describe("different news for each", () => {
  for (const group of GROUPS) {
    test(`${group.name}: each outcome goes to its own airline`, async () => {
      const it = await flights(group.code, [0, 1], [1, 2]);
      const before = facts(it, [1, 2]);
      const [question, refused, paid] = group.mixed;
      const answer = await it.say(question, { [refused]: "refused", [paid]: "resolved" });
      assert.deepEqual(Object.fromEntries(answer.record.parts.map((part) => [part.text, part.case])), { [refused]: 1, [paid]: 2 });
      assert.deepEqual(states(it, [1, 2]), [[true, "nodal", false], [true, "first", true]]);
      assert.equal(facts(it, [1, 2]), before);
      assert.equal(answer.reply.letter.airline, "indigo", "the open one gets its next step");
      assert.match(answer.reply.letter.text, /6E123/);
      assert.doesNotMatch(answer.reply.letter.text, /QP456/);
      assert.match(answer.reply.text.join(" "), /Akasa cancelled/, "and the other is not left out");
    });

    test(`${group.name}: two airlines named, one outcome`, async () => {
      const it = await flights(group.code, [0, 1, 2], [1, 2, 3]);
      const [question, words] = group.named;
      const answer = await it.say(question, { [words]: "refused" });
      assert.deepEqual(answer.record.parts.map((part) => [part.case, part.also]), [[1, [2]]], question);
      assert.deepEqual(states(it, [1, 2, 3]).map(([, stage]) => stage), ["nodal", "nodal", "first"]);
    });

    test(`${group.name}: a name that fits two flights is asked about, and only that part`, async () => {
      const it = await flights(group.code, [0, 1, 3], [1, 2, 3]);
      const [question, refused, paid] = group.mixed;
      const answer = await it.say(question, { [refused]: "refused", [paid]: "resolved" });
      assert.match(answer.reply.text.join(" "), group.which);
      assert.ok(answer.reply.text.join(" ").includes(refused), "it says which part it means");
      assert.deepEqual(states(it, [1, 2, 3]), [[true, "first", false], [true, "first", true], [true, "first", false]]);
      const picked = await it.say("1"); // the newest, flight 3
      assert.equal(picked.record.case, 3);
      assert.deepEqual(states(it, [1, 2, 3]).map(([, stage]) => stage), ["first", "first", "nodal"]);
    });
  }

  test("places tell two flights of one airline apart", async () => {
    const it = await flights("en-IN", [0, 3], [1, 2]);
    await it.say("The Goa one was refused and the Jaipur one paid", { refused: "refused", paid: "resolved" });
    assert.deepEqual(states(it, [1, 2]), [[true, "nodal", false], [true, "first", true]]);
  });

  test("two parts that fit nothing, or nothing to cut at: nothing is noted", async () => {
    for (const question of ["IndiGo refused but Vistara paid me", "IndiGo refused Akasa paid"]) {
      const it = await flights("en-IN", [0, 1, 3], [1, 2, 3]);
      const answer = await it.say(question, { refused: "refused", paid: "resolved" });
      assert.match(answer.message, /one message for each/, question);
      assert.deepEqual(states(it, [1, 2, 3]).map(([, stage, done]) => [stage, done]), [["first", false], ["first", false], ["first", false]], question);
    }
  });

  test("an outcome that cannot be read is said back, not dropped", async () => {
    const it = await flights("en-IN", [0, 1], [1, 2]);
    const answer = await it.say("IndiGo refused but Akasa was peculiar", { refused: "refused" });
    assert.match(answer.reply.text.join(" "), /couldn’t tell what “Akasa was peculiar”/);
    assert.deepEqual(states(it, [1, 2]).map(([, stage]) => stage), ["nodal", "first"]);
  });

  test("news beside 'did Haq send it?' is not lost, and both are answered", async () => {
    const it = await flights("en-IN", [0, 1], [1, 2]);
    const answer = await it.say("Did Haq send these? IndiGo refused but Akasa paid me", { refused: "refused", paid: "resolved" });
    assert.match(answer.reply.text.join(" "), /Haq has not sent anything/);
    assert.deepEqual(states(it, [1, 2]), [[true, "nodal", false], [true, "first", true]]);
    const one = await flights("en-IN", [0], [1]);
    await one.say("They refused. Did you send it?", { refused: "refused" });
    assert.equal(one.held(1).stage, "nodal");
  });

  test("other ways to put it", async () => {
    for (const [question, first, second] of [
      ["Akasa se paisa mil gaya par IndiGo ne mana kar diya", "refused", "refunded"], ["Akasa paid. IndiGo refused because of fog.", "refused", "refunded"],
      ["Neither IndiGo nor Akasa replied", "no_reply", "no_reply"], ["IndiGo has not replied and neither has Akasa", "no_reply", "no_reply"],
    ]) {
      const it = await flights("en-IN", [0, 1], [1, 2]);
      await it.say(question, { "paisa mil": "resolved", mana: "refused", paid: "resolved", refused: "refused", replied: "no_reply" });
      assert.deepEqual([it.held(1).status, it.held(2).status], [first, second], question);
    }
  });

  test("two names and no outcome that can be read: Haq says so", async () => {
    const it = await flights("en-IN", [0, 1], [1, 2]);
    assert.match((await it.say("IndiGo was odd but Akasa was peculiar")).message, /one message for each/);
  });

  test("the airline a person was moved to is not one that answered", async () => {
    const it = await flights("en-IN", [0, 1], [1, 2]);
    await it.say("IndiGo refused but offered me an Akasa flight", { refused: "refused" });
    assert.equal(it.held(2).status, "complained");
  });

  test("each airline keeps its own reason, and one sent complaint is not two", async () => {
    const it = await flights("en-IN", [1, 2]);
    await it.say("I sent the Akasa complaint but Star Air refused", { sent: "complained", refused: "refused" });
    assert.deepEqual([it.held(1).complained, it.held(2).complained], [true, null]);
    assert.equal(it.held(2).open, "complained", "a refusal alone does not say they had complained");
    await it.say("yes");
    assert.deepEqual(states(it, [1, 2]), [[true, "first", false], [true, "nodal", false]]);
  });

  test("news of one, and a new flight", async () => {
    const it = await flights("en-IN", [0], [1]);
    const answer = await it.say("IndiGo refused, and now Akasa cancelled my Pune to Delhi flight 2 hours before", { refused: "refused", Akasa: { case: "new", happened: "cancellation", problemQuote: "Akasa cancelled" } }, { "Akasa cancelled": cancelled({ airlineQuote: "Akasa", fromQuote: "Pune", toQuote: "Delhi", noticeQuote: "2 hours before" }) });
    assert.deepEqual(answer.record.parts.map((part) => part.case).sort(), [1, 2]);
    assert.deepEqual([it.held(1).stage, it.held(1).facts.notice.quote], ["nodal", "4 hours before"]);
    assert.deepEqual([it.held(2).details.airline.value, it.held(2).facts.notice.quote, it.held(2).complained], ["akasa", "2 hours before", null]);
  });

  test("after it, a word that names neither open flight is asked about", async () => {
    const it = await flights("en-IN", [0, 1], [1, 2]);
    await it.say("IndiGo refused but Akasa has not replied", { refused: "refused", replied: "no_reply" });
    assert.match((await it.say("What should I do next?", { next: { wants: "next_step", case: "2" } })).message, /Which problem/);
  });
});

describe("a train and a flight in one message", () => {
  for (const group of GROUPS) {
    test(`${group.name}: two problems, each with its own words`, async () => {
      const [question, notice] = group.journeys;
      const it = chat(group.code);
      const answer = await it.say(question, {}, { [notice]: cancelled({ airlineQuote: /IndiGo|इंडिगो|ইন্ডিগো/.exec(question)[0], noticeQuote: notice }) });
      assert.equal(answer.covered, true, shown(answer));
      assert.equal(calls.length, 1, "the train needs no reading");
      assert.deepEqual([it.held(1).subject, it.held(2).subject], ["train", "flight"]);
      assert.deepEqual([it.held(1).facts, it.held(1).details], [{}, {}]);
      assert.equal(it.held(2).details.airline.value, "indigo");
      // Only the English "before" says what it is counted from. The others may be "ago", so Haq asks.
      if (group.code !== "en-IN") {
        assert.deepEqual([it.held(2).facts.notice, it.held(2).doubts.map(({ quote }) => quote)], [undefined, [notice.toLowerCase()]]);
        await it.say(group.code === "hi-IN" ? "haan" : "হ্যাঁ");
      }
      assert.equal(it.held(2).facts.notice.value, "late");
      assert.equal(it.held(1).facts.notice, undefined);
      assert.equal(it.count(), 2);
      // What was missing is asked for the flight, and the answer goes there.
      await it.say("20 December 2026");
      assert.ok(it.held(2).facts.flightDate);
      assert.equal(it.held(1).facts.flightDate, undefined);
      // The same message again makes no new problems.
      const again = chat(group.code);
      await again.say(question, {}, { [notice]: cancelled({ noticeQuote: notice }) });
      await again.say(question);
      assert.equal(again.count(), 2);
    });

    test(`${group.name}: one verb for both`, async () => {
      const it = chat(group.code);
      const answer = await it.say(group.together, {}, { "": cancelled({ cancelledThing: /flight|फ्लाइट|ফ্লাইট/.exec(group.together)[0] }) });
      assert.deepEqual([it.held(1).subject, it.held(2).subject], ["train", "flight"], shown(answer));
      assert.equal(it.count(), 2);
      assert.deepEqual([answer.covered, it.held(2).event], [false, "unclear"], shown(answer));
      assert.doesNotMatch(shown(answer), /₹/, "nobody has said who cancelled the flight");
      await it.say(group.code === "en-IN" ? "yes" : group.code === "hi-IN" ? "haan" : "হ্যাঁ");
      assert.deepEqual([it.held(1).facts.cancelled, it.held(2).facts.cancelled?.value], [undefined, "airline"], "the answer goes to the flight");
    });
  }

  test("a bus, a train and a flight", async () => {
    const it = chat();
    await it.say("My bus was cancelled, then my train was cancelled, then Akasa cancelled my flight 2 hours before", {}, { Akasa: cancelled({ airlineQuote: "Akasa", noticeQuote: "2 hours before" }) });
    assert.deepEqual([1, 2, 3].map((id) => it.held(id).subject), ["bus", "train", "flight"]);
  });

  test("the flight they booked instead, cancelled as well", async () => {
    const it = chat();
    const answer = await it.say("My train was cancelled so I booked an IndiGo flight and that was cancelled too 2 hours before", {}, { IndiGo: cancelled({ airlineQuote: "IndiGo", noticeQuote: "2 hours before" }) });
    assert.deepEqual([answer.covered, it.held(2).event], [false, "unclear"], "nothing says who cancelled that flight");
    assert.deepEqual([it.held(1).subject, it.held(2).subject], ["train", "flight"]);
    const after = await it.say("yes");
    assert.deepEqual([after.covered, it.held(2).facts.cancelled?.value, it.held(2).facts.notice?.value], [true, "airline", "late"]);
  });

  test("a train and a flight that are already there are updated, not made again", async () => {
    const it = chat();
    await it.say("My train was cancelled and IndiGo cancelled my flight 3 hours before", {}, { IndiGo: cancelled({ airlineQuote: "IndiGo", noticeQuote: "3 hours before" }) });
    const answer = await it.say("The railway refunded me but IndiGo refused", { refunded: "resolved", refused: "refused" });
    assert.deepEqual(answer.record.parts.map((part) => part.case).sort(), [1, 2]);
    assert.deepEqual([it.held(1).status, it.held(1).resolved, it.held(2).refund, it.held(2).status], ["refunded", false, null, "refused"]);
    assert.equal(it.count(), 2);
  });

  test("two airlines, two cancelled flights: neither amount nor fact is mixed", async () => {
    const it = chat();
    const answer = await it.say("IndiGo cancelled my Patna to Goa flight 3 hours before, a 90 minute flight, and Akasa cancelled my Pune to Delhi flight 5 days before", {}, {
      "IndiGo": cancelled({ airlineQuote: "IndiGo", fromQuote: "Patna", toQuote: "Goa", noticeQuote: "3 hours before", durationQuote: "90 minute flight" }),
      "Akasa": cancelled({ airlineQuote: "Akasa", fromQuote: "Pune", toQuote: "Delhi", noticeQuote: "5 days before" }),
    });
    assert.deepEqual([it.held(1).facts.notice.value, it.held(2).facts.notice.value], ["late", "oneDay"]);
    assert.equal(it.held(2).facts.cap, undefined);
    const lines = answer.reply.text;
    assert.match(lines[0], /IndiGo.*₹7,500.*beyond the airline's control/s);
    assert.doesNotMatch(lines[1], /₹/);
  });

  test("one journey is not made into two", () => {
    for (const question of ["IndiGo cancelled my flight so I took a train", "My train was late so I missed my flight", "IndiGo cancelled my flight so I took a train. They cancelled it 3 hours before", "My train was cancelled but my flight was not cancelled", "IndiGo cancelled my flight and booked me on Akasa", "My flight was cancelled. IndiGo told me 3 hours before, and it was fog", "IndiGo and Akasa cancelled my flight", "फ्लाइट रद्द हुई तो ट्रेन से गया", "IndiGo ne flight cancel ki to main train se gaya", "ইন্ডিগো ফ্লাইট বাতিল করেছে তাই ট্রেনে গেলাম", "What can I claim?", "Sorry, it was a flight, not a train. IndiGo cancelled it"]) {
      assert.equal(splitMessage(question, []), null, question);
    }
  });

  test("a pronoun that could mean either is asked about", async () => {
    const it = chat();
    const answer = await it.say("My train was cancelled, so I booked an IndiGo flight. They cancelled it 3 hours before");
    assert.match(answer.message, /one message for each/);
    assert.equal(calls.length, 0);
    assert.equal(it.count(), 0);
  });

  test("trouble with Sarvam notes nothing, and each call is tried at most twice", async () => {
    let tried = 0;
    globalThis.fetch = async () => { tried++; return new Response("{}", { status: 500 }); };
    const body = JSON.stringify({ question: "My train was cancelled and IndiGo cancelled my flight 3 hours before", languageCode: "en-IN", history: [] });
    const res = await POST(new Request("http://test/api/answer", { method: "POST", body }));
    assert.notEqual(res.status, 200);
    assert.equal(tried, 2);
  });
});

describe("what the page sends back", () => {
  const quotes = { event: "something_else_cancelled" };
  const part = (more) => ({ text: "My train was cancelled", quotes, case: 1, ...more });
  const record = (parts, more) => ({ quotes: {}, case: null, parts, ...more });
  const question = "My train was cancelled and IndiGo cancelled my flight";
  test("only parts as this server writes them", () => {
    assert.equal(isRecord(record([part(), part({ text: "IndiGo", case: 2 })])), true);
    for (const [why, bad] of Object.entries({
      "one problem twice": record([part(), part()]), "none": record([]), "too many": record([1, 2, 3, 4, 5].map((id) => part({ case: id }))), "a problem beside them": { ...record([part()]), case: 1 },
      "quotes beside them": { ...record([part()]), quotes }, "no place and no question": record([part({ case: null })]), "a question before the last": record([part({ case: null, asked: true }), part()]),
      "parts in parts": record([part({ parts: [part()] })]), "an amount": record([part({ owed: "₹10,000" })]), "no words": record([part({ text: " " })]), "one in another's also": record([part({ also: [2] }), part({ case: 2 })]),
    })) assert.equal(isRecord(bad), false, why);
  });
  test("a part has only words of its message", () => {
    assert.ok(parseHistory([{ id: "a", question, record: record([part()]) }]));
    assert.equal(parseHistory([{ id: "a", question, record: record([part({ text: "IndiGo cancelled 2 hours before" })]) }]), null);
    assert.equal(isPartOf(question, "cancelled my flight My train"), false, "in their order");
  });
  test("a long conversation keeps the message that began two problems", async () => {
    let conversation = newConversation();
    const turn = (id, text, value) => { conversation = addTurn(conversation, { id, question: text, language: "en", status: "done", answer: { covered: false, record: value } }); };
    turn("first", question, record([part(), { text: "IndiGo cancelled my flight", quotes: cancelled({}), case: 2 }]));
    for (let i = 0; i < 90; i++) turn(`n${i}`, `hello ${i}`, { quotes: {}, case: null });
    turn("end", "x", undefined);
    const sent = previousMessages(conversation, "end");
    assert.equal(sent.length, 60);
    assert.equal(sent[0].id, "first");
    assert.deepEqual([1, 2].map((id) => buildCase(parseHistory(sent), id).subject), ["train", "flight"]);
    assert.equal(takenCases({ ...conversation, turns: [{ id: "z", question: "y" }, ...conversation.turns] }, "z"), 2);
  });
});
