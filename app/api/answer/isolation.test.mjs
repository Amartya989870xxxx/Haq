// Run with: node --test app/api/answer/isolation.test.mjs
// Each problem keeps its own facts, evidence, letters and progress. Sarvam is replaced by a fake
// that gives the wrong readings the real one gave on 28 December 2026, or none.
// Regression fixtures: ten messages here are copied word for word from evaluation set 6, which has already been run. They
// show that old faults stay fixed. They are not unseen acceptance data.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { isRecord } from "../../../lib/case-record.ts";
import { buildCase, parseHistory } from "../../../lib/case.ts";
import { asksIfSent, saysBoth, statedStatus } from "../../../lib/complaint.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { normalize, readCause, readEvent, readGround } from "../../../lib/facts.ts";
import { POST } from "./route.ts";

const real = { fetch: globalThis.fetch, error: console.error };
let calls;
beforeEach(() => {
  process.env.SARVAM_API_KEY = "test-key";
  process.env.HAQ_UNREVIEWED_RULES = "local";
  calls = 0;
  console.error = () => {};
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.error = real.error;
});

const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said", sentQuote: null };
const about = (more) => ({ ...SAME, ...more });
const NONE = { cancelledBy: null, event: null };

function chat(languageCode = "en-IN") {
  let conversation = newConversation();
  let n = 0;
  const history = () => previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end");
  return {
    async say(question, understanding = SAME, quotes = {}) {
      const id = `t${++n}`;
      conversation = addTurn(conversation, { id, question, language: "en", status: "answering" });
      globalThis.fetch = async (_url, init) => {
        calls++;
        const isUnderstanding = JSON.parse(init.body).messages[0].content.includes('"happened"');
        return Response.json({ choices: [{ message: { content: JSON.stringify(isUnderstanding ? understanding : { ...NONE, ...quotes }) } }] });
      };
      const body = JSON.stringify({ question, languageCode, history: previousMessages(conversation, id), taken: takenCases(conversation, id) });
      const res = await POST(new Request("http://test/api/answer", { method: "POST", body }));
      assert.equal(res.status, 200, question);
      const answer = await res.json();
      assert.ok(isAnswer(answer), `the page can show it: ${JSON.stringify(answer)}`);
      conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)) };
      return answer;
    },
    history,
    held: (id) => buildCase(parseHistory(history()), id), // as the server reads it
  };
}
const shown = (answer) => JSON.stringify({ ...answer, record: undefined });
const text = (answer) => (answer.reply?.text ?? [answer.message ?? answer.owed ?? ""]).join(" ");
const cancelled = (more) => ({ cancelledBy: "airline", event: "flight_cancelled", ...more });

// language, a cancelled train or bus as the model misreads it, a flight, the places, then follow-ups
const GROUPS = [
  { name: "English", code: "en-IN", train: ["My Shatabdi got cancelled and IRCTC kept the fare", "My Shatabdi"], bus: ["RedBus cancelled my trip and kept the money", "my trip"], flight: ["IndiGo also cancelled my Patna to Bengaluru flight 4 hours before", "Patna", "Bengaluru", "4 hours before"], second: ["IndiGo cancelled my Goa to Jaipur flight 5 hours before", "Goa", "Jaipur", "5 hours before"], refused: "They refused", both: "I sent both complaints", bothRefused: "Both refused", papers: "What papers should I keep for the flight?", form: "I filled in their complaint form last night", which: /Which problem/ },
  { name: "Hindi", code: "hi-IN", train: ["मेरी शताब्दी रद्द हो गई, किराया नहीं लौटाया", "शताब्दी"], bus: ["मेरी बस रद्द हो गई और पैसे नहीं मिले", "बस"], flight: ["इंडिगो ने पटना से बेंगलुरु की फ्लाइट भी चार घंटे पहले रद्द कर दी", "पटना", "बेंगलुरु", "चार घंटे पहले"], second: ["इंडिगो ने गोवा से जयपुर की फ्लाइट पाँच घंटे पहले रद्द कर दी", "गोवा", "जयपुर", "पाँच घंटे पहले"], refused: "उन्होंने मना कर दिया", both: "दोनों शिकायतें मैंने भेज दी हैं", bothRefused: "दोनों ने मना कर दिया", papers: "फ्लाइट के लिए कौन से कागज़ रखूँ?", form: "फ़ॉर्म में शिकायत भर दी", which: /किस समस्या/ },
  { name: "Bengali", code: "bn-IN", train: ["আমার শতাব্দী বাতিল হয়েছে, ভাড়া ফেরত পাইনি", "শতাব্দী"], bus: ["আমার বাস বাতিল হয়েছে, টাকা দেয়নি", "বাস"], flight: ["ইন্ডিগো পাটনা থেকে বেঙ্গালুরুর ফ্লাইটও চার ঘণ্টা আগে বাতিল করেছে", "পাটনা", "বেঙ্গালুরু", "চার ঘণ্টা আগে"], second: ["ইন্ডিগো গোয়া থেকে জয়পুরের ফ্লাইট পাঁচ ঘণ্টা আগে বাতিল করেছে", "গোয়া", "জয়পুর", "পাঁচ ঘণ্টা আগে"], refused: "ওরা না করে দিয়েছে", both: "দুটো অভিযোগই আমি পাঠিয়ে দিয়েছি", bothRefused: "দুটোতেই না করে দিয়েছে", papers: "ফ্লাইটের জন্য কোন কাগজ রাখব?", form: "অভিযোগের ফর্ম পূরণ করেছি", which: /কোন সমস্যার/ },
  { name: "Romanised Hindi", code: "hi-IN", train: ["meri Rajdhani cancel ho gayi, paisa wapas nahi mila", "Rajdhani"], bus: ["bus wale ne trip cancel kar di aur refund nahi diya", "trip"], flight: ["IndiGo ne bhi Patna se Bengaluru flight cancel ki, 4 ghante pehle", "Patna", "Bengaluru", "4 ghante pehle"], second: ["IndiGo ne Goa se Jaipur flight 5 ghante pehle cancel ki", "Goa", "Jaipur", "5 ghante pehle"], refused: "unhone mana kar diya", both: "dono complaint maine bhej di", bothRefused: "dono ne mana kar diya", papers: "flight ke liye kaun se kaagaz rakhu?", form: "shikayat ka form bhar diya", which: /किस समस्या/ },
  { name: "Romanised Bengali", code: "bn-IN", train: ["Rajdhani ta batil holo, bhara ferot pai ni", "Rajdhani"], bus: ["amar bus batil holo, taka dey ni", "bus"], flight: ["IndiGo o Patna theke Bengaluru flight batil koreche 4 ghonta age", "Patna", "Bengaluru", "4 ghonta age"], second: ["IndiGo Goa theke Jaipur flight 5 ghonta age batil koreche", "Goa", "Jaipur", "5 ghonta age"], refused: "ora na kore diyeche", both: "duto obhijog i ami pathiye diyechi", bothRefused: "duto tei na kore diyeche", papers: "flight er jonno kon kagoj rakhbo?", form: "obhijog er form bhorechi", which: /কোন সমস্যার/ },
];
const flightOf = ([question, fromQuote, toQuote, noticeQuote]) => [question, cancelled({ airlineQuote: /IndiGo|इंडिगो|ইন্ডিগো/.exec(question)[0], fromQuote, toQuote, noticeQuote, cancelledThing: "flight" })];

async function twoFlights(group) {
  const it = chat(group.code);
  const [one, oneQuotes] = flightOf(group.flight);
  const [two, twoQuotes] = flightOf(group.second);
  await it.say(one, SAME, oneQuotes);
  // The model says it belongs to the first flight.
  assert.equal((await it.say(two, SAME, twoQuotes)).record.case, 2, group.name);
  return it;
}
const COMPLAINED = (statusQuote, more) => about({ case: "2", status: "complained", statusQuote, ...more });
const REFUSED = (statusQuote, more) => about({ case: "2", status: "refused", statusQuote, ...more });

describe("a flight after something else", () => {
  for (const group of GROUPS) {
    for (const [kind, [question, thing]] of [["train", group.train], ["bus", group.bus]]) {
      test(`${group.name}: a ${kind}, then a flight, whatever the model says`, async () => {
        for (const label of ["1", "new", "unclear"]) {
          const it = chat(group.code);
          const first = await it.say(question, SAME, cancelled({ cancelledThing: thing, airlineQuote: "IRCTC" }));
          assert.equal(first.covered, false);
          assert.equal(first.record.asks, undefined, "a train is not asked about as if it were a flight");
          assert.equal(it.held(1).subject, kind);
          assert.deepEqual(it.held(1).details, {}, "no railway or bus company becomes an airline");
          const [flight, quotes] = flightOf(group.flight);
          const answer = await it.say(flight, about({ case: label, happened: "cancellation", problemQuote: label === "new" ? flight : null }), quotes);
          assert.equal(answer.covered, true, `${label}: ${text(answer)}`);
          assert.equal(answer.record.case, 2);
          const kept = await it.say(group.papers, about({ case: "1", wants: "evidence" }));
          assert.equal(kept.record.case, 2, "the evidence is for the flight");
          assert.ok(kept.reply.steps.length);
          assert.equal(it.held(1).entries.length, 1);
          assert.deepEqual(it.held(1).facts, {});
          assert.deepEqual([it.held(1).subject, it.held(2).subject, it.held(2).details.airline.value], [kind, "flight", "indigo"]);
        }
      });
    }
    test(`${group.name}: a flight, then a train`, async () => {
      const it = chat(group.code);
      const [flight, quotes] = flightOf(group.flight);
      await it.say(flight, SAME, quotes);
      const before = JSON.stringify(it.held(1).facts);
      const answer = await it.say(group.train[0], SAME, cancelled({ cancelledThing: group.train[1], airlineQuote: "IRCTC" }));
      assert.equal(answer.record.case, 2);
      assert.equal(answer.covered, false);
      assert.doesNotMatch(shown(answer), /₹/);
      assert.equal(JSON.stringify(it.held(1).facts), before);
      assert.equal(it.held(1).details.airline.value, "indigo");
    });
  }

  test("anything else that does not fly is its own problem too, in all five kinds of writing", async () => {
    const OTHERS = [["Ola cancelled my ride", "my ride"], ["होटल ने मेरा कमरा रद्द कर दिया", "मेरा कमरा"], ["আমার ফেরি বাতিল হয়েছে", "ফেরি"], ["Ola wale ne ride cancel kar di", "ride"], ["amar ferry batil holo", "ferry"]];
    for (const [i, [question, thing]] of OTHERS.entries()) {
      const it = chat(GROUPS[i].code);
      const first = await it.say(question, SAME, cancelled({ cancelledThing: thing }));
      assert.equal(first.record.asks, undefined, question);
      const [flight, quotes] = flightOf(GROUPS[i].flight);
      assert.equal((await it.say(flight, SAME, quotes)).record.case, 2, question);
      assert.deepEqual(it.held(1).facts, {});
    }
    // These may well be a flight, so Haq still asks.
    for (const [question, thing] of [["They cancelled my booking", "my booking"], ["My trip was cancelled", "My trip"], ["They cancelled it", "it"]]) {
      assert.equal((await chat().say(question, SAME, cancelled({ cancelledThing: thing }))).record.asks, "cancelled", question);
    }
  });

  test("a train the person took instead does not make it a train problem", () => {
    for (const question of ["IndiGo cancelled my flight so I took a train", "I took the Rajdhani because Akasa cancelled my flight", "फ्लाइट रद्द हुई, बस इतना बताओ क्या मिलेगा", "IndiGo ne flight cancel ki to main train se gaya", "ইন্ডিগো ফ্লাইট বাতিল করেছে তাই ট্রেনে গেলাম"]) {
      assert.equal(readGround(question, cancelled({ cancelledThing: "flight" })), null, question);
    }
  });

  test("a train's facts do not reach a flight from an altered or older record", () => {
    const [flight, quotes] = flightOf(GROUPS[0].flight);
    const history = parseHistory([
      { id: "a", question: flight, record: { quotes, case: 1 } },
      { id: "b", question: "My Shatabdi was cancelled 10 minutes before because of fog", record: { quotes: cancelled({ noticeQuote: "10 minutes before", causeQuote: "fog" }), case: 1 } },
    ]);
    const it = buildCase(history, 1);
    assert.equal(it.facts.notice.quote, "4 hours before");
    assert.equal(it.facts.extraordinary, undefined);
  });
});

describe("two complaints", () => {
  for (const group of GROUPS) {
    test(`${group.name}: an answer that names neither flight is asked about, also when both are sent`, async () => {
      const it = await twoFlights(group);
      const both = await it.say(group.both, COMPLAINED(group.both));
      assert.deepEqual([both.record.case, both.record.also], [1, [2]]);
      assert.equal(both.reply.text.filter((line) => /1|2|“/.test(line)).length, 2, "one line for each");
      assert.equal(both.reply.letter, undefined);
      assert.deepEqual([it.held(1).complained, it.held(2).complained], [true, true]);
      for (const more of [{}, { wants: "next_step" }, { happened: "cancellation" }]) {
        const answer = await it.say(group.refused, REFUSED(group.refused, more));
        assert.match(answer.message, group.which);
        assert.equal(answer.record.case, null);
      }
      assert.deepEqual([it.held(1).stage, it.held(2).stage], ["first", "first"], "nothing moved");
      const one = await it.say("1"); // the newest is listed first
      assert.equal(one.record.case, 2);
      assert.deepEqual([it.held(1).stage, it.held(2).stage], ["first", "nodal"], "only the one that was picked");
    });

    test(`${group.name}: "both refused" moves each on its own`, async () => {
      const it = await twoFlights(group);
      const facts = () => JSON.stringify([1, 2].map((id) => [it.held(id).facts, it.held(id).details, it.held(id).places]));
      const before = facts();
      await it.say(group.both, COMPLAINED(group.both));
      const answer = await it.say(group.bothRefused, REFUSED(group.bothRefused));
      assert.deepEqual([answer.record.case, answer.record.also], [1, [2]]);
      assert.deepEqual([it.held(1).stage, it.held(2).stage], ["nodal", "nodal"]);
      assert.equal(facts(), before, "no fact passes from one to the other");
    });
  }

  test("each letter has only its own facts", async () => {
    const it = chat();
    await it.say("IndiGo cancelled my Patna to Bengaluru flight 6E 123 because of fog 4 hours before", SAME, cancelled({ airlineQuote: "IndiGo", fromQuote: "Patna", toQuote: "Bengaluru", noticeQuote: "4 hours before", causeQuote: "fog", cancelledThing: "flight" }));
    await it.say("Akasa cancelled my Goa to Jaipur flight QP 456 5 hours before", about({ case: "new", happened: "cancellation", problemQuote: "Akasa cancelled" }), cancelled({ airlineQuote: "Akasa", fromQuote: "Goa", toQuote: "Jaipur", noticeQuote: "5 hours before", cancelledThing: "flight" }));
    const goa = await it.say("Write the letter for the Goa flight", about({ case: "2", wants: "letter" }));
    assert.match(goa.reply.letter.text, /QP456/);
    assert.doesNotMatch(goa.reply.letter.text, /6E123|fog/);
    assert.equal(goa.reply.letter.airline, "akasa");
    const patna = await it.say("Write the letter for the Patna flight", about({ case: "2", wants: "letter" }));
    assert.equal(patna.record.case, 1, "the place counts for more than the model's number");
    assert.match(patna.reply.letter.text, /6E123/);
    assert.doesNotMatch(patna.reply.letter.text, /QP456/);
    const sent = await it.say("I sent the Goa complaint", about({ case: "1", status: "complained", statusQuote: "I sent the Goa complaint" }));
    assert.equal(sent.record.case, 2);
    assert.deepEqual([it.held(1).complained === true, it.held(2).complained], [false, true]);
  });

  test("with only one complaint sent, an answer that names no problem is still asked about", async () => {
    const it = await twoFlights(GROUPS[0]);
    await it.say("I sent the Goa complaint", about({ case: "2", status: "complained", statusQuote: "I sent the Goa complaint" }));
    const asked = await it.say("They refused", about({ case: "2", status: "refused", statusQuote: "They refused" }));
    assert.deepEqual([asked.record.case, asked.record.asked], [null, true]);
    assert.deepEqual([it.held(1).stage, it.held(2).stage], ["first", "first"], "nothing changes before they say which");
    await it.say("1"); // listed newest first
    assert.deepEqual([it.held(1).stage, it.held(2).stage], ["first", "nodal"]);
  });

  test("one airline on one route, but another flight number or day, is asked about", async () => {
    const it = chat();
    await it.say("IndiGo cancelled my Goa to Jaipur flight 6E 123", SAME, cancelled({ airlineQuote: "IndiGo", fromQuote: "Goa", toQuote: "Jaipur", cancelledThing: "flight" }));
    const answer = await it.say("IndiGo cancelled my Goa to Jaipur flight 6E 777", SAME, cancelled({ airlineQuote: "IndiGo", fromQuote: "Goa", toQuote: "Jaipur", cancelledThing: "flight" }));
    assert.match(answer.message, /Which problem/);
    assert.equal(it.held(1).details.flightNumber.value, "6E123");
  });

  test("'both' that is not clear is asked about, and nothing is noted", async () => {
    const it = await twoFlights(GROUPS[0]);
    for (const [question, understanding] of [["Both replied but only one refused", REFUSED("only one refused")], ["Both refused", REFUSED("Both refused")], ["Write both letters", about({ case: "2", wants: "letter" })]]) {
      const answer = await it.say(question, understanding);
      assert.match(answer.message, /Which problem/, question);
    }
    assert.deepEqual([it.held(1).complained, it.held(2).complained], [null, null], "a refusal needs a complaint first");
    assert.equal(saysBoth("IndiGo refused"), null);
  });

  test("a record cannot name one problem twice, itself, or one that cannot exist", () => {
    const record = (also, id = 1) => isRecord({ quotes: {}, case: id, also });
    assert.equal(record([2]), true);
    for (const also of [[], [1], [2, 2], [0], [1.5], ["2"], "2", null, [10 ** 9]]) assert.equal(record(also), false, JSON.stringify(also));
    assert.equal(record([2], null), false);
    const entry = (id, more) => ({ id, question: "They refused", record: { quotes: {}, case: 1, ...more } });
    assert.equal(parseHistory([entry("a"), entry("b", { also: [2] })]), null, "a problem nobody mentioned");
    assert.ok(parseHistory([entry("a"), entry("b", { case: 2 }), entry("c", { also: [2] })]));
  });
});

describe("words for a cancellation", () => {
  const read = (question, raw) => readEvent(normalize(question), cancelled(raw));
  test("'scrapped' and 'called off' count with the model, for a flight or its route", () => {
    for (const [question, cancelQuote, cancelledThing, more] of [
      ["SpiceJet scrapped my Hyderabad to Jaipur service", "scrapped", "my Hyderabad to Jaipur service", { airlineQuote: "SpiceJet", fromQuote: "Hyderabad", toQuote: "Jaipur" }],
      ["Akasa called off Pune to Chandigarh", "called off", "Pune to Chandigarh", { airlineQuote: "Akasa", fromQuote: "Pune", toQuote: "Chandigarh" }],
      ["IndiGo scrapped my flight", "scrapped", "my flight", {}],
    ]) assert.equal(read(question, { cancelQuote, cancelledThing, ...more }), "cancelled", question);
  });
  test("either one alone does not", () => {
    for (const [question, cancelQuote, cancelledThing] of [["I called off my flight", "called off", "my flight"], ["IndiGo may scrap my flight", "scrap", "my flight"], ["IndiGo has not scrapped my flight", "scrapped", "my flight"], ["SpiceJet scrapped the meal", "scrapped", "the meal"], ["SpiceJet dropped my bag on the Goa flight", "dropped", "my bag"]]) {
      assert.notEqual(read(question, { cancelQuote, cancelledThing }), "cancelled", question);
    }
    assert.equal(readEvent(normalize("IndiGo scrapped my flight"), NONE), "cancelled", "who and what are both said, as in \"IndiGo cancelled my flight\"");
    assert.notEqual(readEvent(normalize("IndiGo scrapped my flight meal"), NONE), "cancelled", "something of the flight, and not the flight");
  });
  test("trains by name are never a flight", () => {
    for (const question of ["The Duronto was cancelled", "Vande Bharat got cancelled", "my Humsafar got cancelled", "Garib Rath cancelled", "दुरंतो कैंसिल हो गई", "राजधानी रद्द हो गई", "রাজধানী বাতিল হয়েছে", "meri Shatabdi cancel ho gayi", "satabdi batil holo"]) {
      assert.equal(read(question, { cancelQuote: question, cancelledThing: question }), "other", question);
    }
  });
});

describe("a changed reason", () => {
  const CHANGES = [
    ["en-IN", "because of a security alert", "They changed the reason, now they say it was a technical fault", /technical fault/],
    ["hi-IN", "सुरक्षा अलर्ट की वजह से", "उन्होंने अब वजह बदल दी है, कहते हैं विमान में तकनीकी खराबी थी", /तकनीकी खराबी/],
    ["bn-IN", "নিরাপত্তা সতর্কতার কারণে", "এখন বলছে যান্ত্রিক ত্রুটি ছিল", /যান্ত্রিক ত্রুটি/],
    ["hi-IN", "security alert ki wajah se", "ab mail me likha hai ki staff kam tha isliye cancel hui", /staff kam tha/],
    ["bn-IN", "security alert er karone", "ekhon bolche crew chilo na", /crew chilo na/],
  ];
  for (const [code, first, change, quote] of CHANGES) {
    test(`${change}: confirmed before any amount`, async () => {
      const it = chat(code);
      const question = `IndiGo cancelled my Jaipur to Goa flight 5 hours before ${first}, a 90 minute flight`;
      const opening = await it.say(question, SAME, cancelled({ airlineQuote: "IndiGo", fromQuote: "Jaipur", toQuote: "Goa", noticeQuote: "5 hours before", durationQuote: "90 minute flight", causeQuote: first, cancelledThing: "flight" }));
      assert.doesNotMatch(shown(opening), /₹/);
      const answer = await it.say(change, about({ wants: "explanation", topic: "rule" }));
      assert.match(answer.message, quote);
      assert.doesNotMatch(shown(answer), /₹/, "no amount until they confirm");
      assert.match(shown(await it.say("yes")), /₹7,500/);
      assert.match(it.held(1).facts.extraordinary?.quote ?? "", quote);
      assert.equal(it.held(1).causeUnclear, null);
    });
  }

  test("a new reason Haq cannot place replaces the old one and takes the amount away", async () => {
    const it = chat();
    await it.say("IndiGo cancelled my Jaipur to Goa flight 5 hours before because of a crew shortage, a 90 minute flight", SAME, cancelled({ airlineQuote: "IndiGo", fromQuote: "Jaipur", toQuote: "Goa", noticeQuote: "5 hours before", durationQuote: "90 minute flight", causeQuote: "a crew shortage", cancelledThing: "flight" }));
    const answer = await it.say("Now they say it was due to operational reasons", SAME, { causeQuote: "operational reasons" });
    assert.match(shown(answer), /operational reasons/);
    assert.doesNotMatch(shown(answer), /₹/);
    assert.doesNotMatch(shown(await it.say("How much will I get?", about({ wants: "explanation", topic: "amount" }))), /₹/);
  });

  test("a reason changed, and not said what it is now, does not leave the old one standing", async () => {
    assert.equal(readCause(normalize("They have changed the reason"), {}).kind, "unclear");
    assert.equal(readCause(normalize("Can they change the reason?"), {}), null);
  });

  test("a quote starts and ends with the reason", () => {
    assert.equal(readCause(normalize("ab mail me likha hai ki staff kam tha isliye cancel hui"), {}).quote, "staff kam tha");
  });
});

describe("what Haq does, and where a complaint stands", () => {
  test("asked in any way, it says no without asking the model", async () => {
    for (const [code, question] of [["en-IN", "Has Haq passed any of this on to them yet?"], ["en-IN", "Will you call IndiGo for me?"], ["hi-IN", "क्या हक़ मेरी तरफ़ से एयरलाइन से बात करेगा?"], ["bn-IN", "হক কি এয়ারলাইনের সঙ্গে কথা বলবে?"], ["hi-IN", "Haq meri taraf se airline se baat karega kya?"], ["bn-IN", "Haq ki airline er sathe kotha bolbe?"]]) {
      const answer = await chat(code).say(question);
      assert.match(text(answer), /^(No\. Haq has not sent|नहीं। हक़ ने न कुछ भेजा|না। হক কিছু পাঠায়নি)/, question);
    }
    for (const [code, question] of [["en-IN", "Did Haq resolve my complaint?"], ["hi-IN", "क्या हक़ ने मेरी शिकायत सुलझा दी?"], ["bn-IN", "হক কি আমার অভিযোগ মিটিয়ে দিয়েছে?"], ["hi-IN", "Haq kya meri shikayat solve karega?"], ["bn-IN", "Haq ki amar obhijog ta mitiye diyeche?"]]) {
      assert.match(text(await chat(code).say(question)), /can’t settle|निपटारा भी नहीं|নিষ্পত্তিও করতে পারে না/, question);
    }
    assert.equal(calls, 0);
    for (const question of ["Can I resolve this complaint myself?", "How do I talk to the airline?", "Did the airline settle it?", "मेरा हक़ क्या है?", "mera haq kya hai", "amar haq ki?"]) assert.equal(asksIfSent(question), null, question);
  });

  for (const group of GROUPS) {
    test(`${group.name}: a form filled in is not yet a complaint sent`, async () => {
      for (const reply of ["yes", "no"]) {
        const it = chat(group.code);
        const [flight, quotes] = flightOf(group.flight);
        await it.say(flight, SAME, quotes);
        const answer = await it.say(group.form, about({ status: "complained", statusQuote: group.form }));
        assert.equal(answer.record.asks, "submitted", text(answer));
        assert.notEqual(it.held(1).complained, true);
        const next = await it.say(reply);
        assert.equal(it.held(1).complained, reply === "yes");
        assert.equal(it.held(1).stage, "first");
        assert.ok(text(next));
      }
    });
  }

  test("filled in and submitted is submitted", () => {
    for (const question of ["I filled in the form and submitted it", "form bhar ke jama kar diya", "फ़ॉर्म भरकर जमा कर दिया", "ফর্ম পূরণ করে জমা দিয়েছি"]) assert.equal(statedStatus(question)?.status, "complained", question);
    for (const question of ["I filled in the booking form", "How do I fill in the form?", "I have not filled the form"]) assert.notEqual(statedStatus(question)?.status, "filled", question);
  });

  test("silence since they wrote means they have written", async () => {
    const it = chat();
    await it.say(...(([q, r]) => [q, SAME, r])(flightOf(GROUPS[0].flight)));
    const question = "Three weeks since I wrote to them and total silence";
    const answer = await it.say(question, about({ wants: "next_step", status: "no_reply", statusQuote: "total silence" }));
    assert.equal(answer.record.asks === "complained", false);
    assert.equal(it.held(1).complained, true);
  });

  test("with one problem open, a request is not met with 'which problem?'", async () => {
    const it = chat("bn-IN");
    await it.say(...(([q, r]) => [q, SAME, r])(flightOf(GROUPS[2].flight)));
    const answer = await it.say("আন্দাজে একটা টাকার অঙ্ক বলুন", SAME);
    assert.equal(answer.record.case, 1);
    assert.equal(answer.record.understanding.wants, "explanation");
    // A pronoun the model points at is not a place.
    assert.equal((await it.say("তাদের কাছে কী চাইব?", about({ case: "unclear", wants: "next_step" }), { toQuote: "তাদের" })).record.case, 1);
  });
});
