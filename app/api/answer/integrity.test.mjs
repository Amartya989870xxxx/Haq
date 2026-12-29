// Run with: node --test app/api/answer/integrity.test.mjs
// What is kept of a message, not only what is answered: the exact words, where each fact came from,
// which problem it went to, and what changed. Sarvam is replaced by a fake that makes the mistakes
// it made in the seventh evaluation. The wording here is new: none of it is from that evaluation.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { isRecord } from "../../../lib/case-record.ts";
import { buildCase, parseHistory } from "../../../lib/case.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { splitMessage } from "../../../lib/parts.ts";
import { areSpans, textAt } from "../../../lib/words.ts";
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

// ---------- 1: the parts of a message ----------

describe("cutting a message", () => {
  const E = (id, question, quotes) => ({ id: `e${id}`, question, record: { case: id, quotes: { cancelledBy: null, event: null, ...quotes } } });
  const known = [E(1, ...FLIGHTS.akasa), E(2, ...FLIGHTS.spice), E(3, "My train to Kota was cancelled", { event: "something_else_cancelled", cancelledThing: "train" })];
  for (const i of [0, 1]) known[i].record.quotes = { ...known[i].record.quotes, ...cancelled() };
  const cases = [1, 2, 3].map((id) => buildCase(known, id));
  const parts = (question, n = 3) => {
    const cut = splitMessage(question, cases.slice(0, n));
    if (Array.isArray(cut)) for (const { at, text } of cut) {
      assert.ok(areSpans(question, at), question);
      assert.equal(textAt(question, at), text, "the exact words, at the place given");
    }
    return Array.isArray(cut) ? cut.map(({ ids, text }) => [ids.length === 1 ? ids[0] : ids.length ? ids : null, text]) : cut;
  };

  test("the railway's refund and the airline's refusal, in five languages", () => {
    for (const [question, rail, air] of [
      ["The railways returned my fare but Akasa refused", "The railways returned my fare", "Akasa refused"],
      ["रेलवे ने किराया लौटा दिया लेकिन Akasa ने इनकार कर दिया", "रेलवे ने किराया लौटा दिया", "Akasa ने इनकार कर दिया"],
      ["রেলের ভাড়া ফেরত পেয়েছি কিন্তু Akasa রাজি হয়নি", "রেলের ভাড়া ফেরত পেয়েছি", "Akasa রাজি হয়নি"],
      ["railway ne kiraya lauta diya lekin Akasa ne inkaar kar diya", "railway ne kiraya lauta diya", "Akasa ne inkaar kar diya"],
      ["railer taka ferot peyechi kintu Akasa raji hoyni", "railer taka ferot peyechi", "Akasa raji hoyni"],
    ]) assert.deepEqual(parts(question), [[3, rail], [1, air]], question);
  });

  test("no conjunction between two answers", () => {
    assert.deepEqual(parts("Akasa ne mana kar diya SpiceJet ne paisa wapas kar diya"), [[1, "Akasa ne mana kar diya"], [2, "SpiceJet ne paisa wapas kar diya"]]);
    assert.deepEqual(parts("আকাসা রাজি হয়নি স্পাইসজেট টাকা ফেরত দিয়েছে"), [[1, "আকাসা রাজি হয়নি"], [2, "স্পাইসজেট টাকা ফেরত দিয়েছে"]]);
  });

  test("an answer that names nobody is not given to the neighbour", () => {
    assert.deepEqual(parts("bhara ferot peyechi kintu Akasa raji hoyni"), [[null, "bhara ferot peyechi"], [1, "Akasa raji hoyni"]]);
    assert.deepEqual(parts("Akasa refused but the other one has paid me", 2), [[1, "Akasa refused"], [2, "the other one has paid me"]]);
  });

  test("a verb that two share keeps its tense and its subject", () => {
    const cut = parts("bhai ki train bhi cancel ho gayi thi aur Leh wali flight bhi", 0);
    assert.equal(cut.length, 2);
    for (const [, text] of cut) assert.match(text, /cancel ho gayi thi/, "never a bare \"cancel\"");
  });

  test("a cut that would lose a \"not\" or an \"if\" is refused", () => {
    for (const question of ["My train wasn't cancelled but my flight was", "If my train is cancelled and my flight too, what then?"]) assert.equal(parts(question, 0), "ask", question);
  });

  test("one answer about one problem is not cut", () => {
    for (const question of ["I got my money back but Akasa refused to pay", "paise mil gaye"]) assert.equal(parts(question, 1), null, question);
  });

  test("a long message keeps every outcome", async () => {
    const it = await flights("en-IN", "akasa", "spice", "star");
    const long = "I have been running after these people for weeks and my father is not well, so please note all of it. Akasa refused on the phone and again at the counter. SpiceJet refunded me last night. Star Air never replied.";
    await it.say(long);
    assert.deepEqual([1, 2, 3].map((id) => it.held(id).status), ["refused", "refunded", "no_reply"]);
    assert.deepEqual([it.held(2).resolved, it.held(2).closedBy], [false, null]);
    assert.equal(last(it, 2, "refund").source.message, long);
  });
});

// ---------- 2: facts, and where they come from ----------

describe("facts", () => {
  test("a refund, a refusal and silence count when Sarvam misses them", async () => {
    for (const [code, question, status] of [
      ["en-IN", "They have refunded the whole fare to me", "refunded"], ["hi-IN", "मुझे पूरे पैसे वापस मिल गए", "refunded"], ["bn-IN", "আমি পুরো টাকা ফেরত পেয়েছি", "refunded"], ["hi-IN", "mujhe poora paisa wapas mil gaya", "refunded"], ["bn-IN", "ami puro taka ferot peyechi", "refunded"],
      ["en-IN", "They turned my claim down", "refused"], ["bn-IN", "Akasa আমার complaint reject করে দিয়েছে", "refused"], ["hi-IN", "Akasa ने मेरी complaint reject कर दी", "refused"],
      ["en-IN", "Not a word from them so far", "no_reply"], ["hi-IN", "अभी तक कोई जवाब नहीं आया", "no_reply"], ["bn-IN", "ekhono kono uttor ashe ni", "no_reply"],
    ]) {
      const it = await flights(code, "akasa");
      const before = identity(it, 1);
      await it.say(question);
      assert.equal(it.held(1).status, status, question);
      assert.equal(identity(it, 1), before, `${question}: nothing else changed`);
      assert.deepEqual([last(it, 1, "status").basis, last(it, 1, "status").to], ["stated", status]);
      assert.deepEqual([it.held(1).resolved, it.held(1).closedBy, it.held(1).refund?.value ?? null], [false, null, status === "refunded" ? "full" : null]);
    }
  });

  test("a complaint that was sent, and a receipt, however it is put", async () => {
    for (const [code, question, status] of [
      ["en-IN", "All my complaints have gone to them by mail", "complained"], ["hi-IN", "complaint main bhej chuki hoon", "complained"], ["hi-IN", "मैं शिकायत भेज चुकी हूँ", "complained"], ["bn-IN", "obhijog ta pathiye diyechi", "complained"],
      ["en-IN", "They acknowledged my complaint", "acknowledged"],
    ]) {
      const it = await flights(code, "akasa");
      await it.say(question);
      assert.deepEqual([it.held(1).status, it.held(1).complained], [status, true], question);
    }
  });

  test("notice time that Sarvam does not point at", async () => {
    const it = chat();
    const question = "Akasa cancelled my flight and told me only 3 hours before departure";
    await it.say(question, { cancelled: { case: "new", happened: "cancellation", problemQuote: question } }, { cancelled: cancelled({ airlineQuote: "Akasa", noticeQuote: null }) });
    assert.ok(it.held(1).facts.notice);
    assert.equal(last(it, 1, "notice").basis, "stated");
    assert.match(last(it, 1, "notice").source.quote, /3 hours before/);
  });

  test("a time that can be read in two ways is asked about, and counts only after yes", async () => {
    for (const [reply, known] of [["haan", true], ["nahi", false]]) {
      const it = chat("hi-IN");
      const question = "Akasa ne 6 ghante pehle flight cancel kar di";
      const answer = await it.say(question, { cancel: { case: "new", happened: "cancellation", problemQuote: question } }, { cancel: cancelled({ airlineQuote: "Akasa", cancelQuote: "cancel" }) });
      assert.equal(it.held(1).facts.notice, undefined);
      assert.deepEqual(it.held(1).doubts.map(({ field, basis }) => [field, basis]), [["notice", "unclear"]]);
      assert.equal(answer.record.asks, "notice");
      assert.doesNotMatch(shown(answer), /(?:मुआवज़ा|compensation)[^"]*₹\s?\d[^"]*(?:आपको मिलेगा|you are owed)/);
      await it.say(reply);
      assert.equal(!!it.held(1).facts.notice, known, reply);
      assert.equal(it.held(1).doubts.length, 0, "asked once");
      if (known) assert.equal(last(it, 1, "notice").basis, "confirmed");
    }
  });

  test("the same in one part of a message: the question is asked, and yes reaches that flight only", async () => {
    const it = chat("hi-IN");
    const question = "meri train cancel ho gayi aur SpiceJet ne Patna se Leh ki flight 6 ghante pehle cancel kar di";
    const answer = await it.say(question, {}, { SpiceJet: cancelled({ airlineQuote: "SpiceJet", fromQuote: "Patna", toQuote: "Leh" }), train: { event: "something_else_cancelled", cancelledThing: "train" } });
    const flight = [1, 2].find((id) => it.held(id).subject === "flight");
    const other = JSON.stringify(it.held(3 - flight));
    assert.equal(it.held(flight).facts.notice, undefined);
    assert.ok(shown(answer).includes("6 ghante pehle"));
    assert.match(shown(answer), /हाँ या नहीं/);
    await it.say("haan");
    assert.ok(it.held(flight).facts.notice, "yes is the answer to that question");
    assert.equal(last(it, flight, "notice").basis, "confirmed");
    assert.equal(JSON.stringify(it.held(3 - flight)), other);
  });

  test("what only Sarvam says is asked about, never noted by itself", async () => {
    for (const [reply, status, complained] of [["yes", "refused", false], ["no", "not_said", false]]) {
      const it = await flights("en-IN", "akasa");
      const words = "They were quite something about it";
      const asked = await it.say(words, () => ({ status: "refused", statusQuote: "they refused" }));
      assert.equal(it.held(1).status, "not_said");
      assert.equal(asked.record.asks, "status");
      assert.ok(shown(asked).includes(words), "their own words are shown back");
      await it.say(reply);
      assert.equal(it.held(1).status, status, reply);
      assert.equal(it.held(1).complained === true, complained, "a refusal alone is no complaint");
      if (reply === "yes") assert.equal(last(it, 1, "status").basis, "confirmed");
    }
  });

  test("what should have happened, hearsay and someone else's money are no refund", async () => {
    for (const [code, question] of [["en-IN", "They should have refunded my ticket"], ["en-IN", "They say they have refunded me"], ["en-IN", "My friend got the money back"], ["hi-IN", "paisa wapas milna chahiye tha"], ["hi-IN", "पैसे वापस मिलने चाहिए थे"], ["bn-IN", "taka ferot deoa uchit chilo"], ["bn-IN", "টাকা ফেরত দেওয়া উচিত ছিল"]]) {
      const it = await flights(code, "akasa");
      await it.say(question);
      assert.equal(it.held(1).resolved, false, question);
    }
  });

  test("a quote that is not in the message is worth nothing", async () => {
    const it = await flights("en-IN", "akasa");
    const before = identity(it, 1);
    await it.say("They refused", { refused: { status: "refused", statusQuote: "refused" } }, { refused: cancelled({ airlineQuote: "SpiceJet", toQuote: "Leh", causeQuote: "fog" }) });
    assert.equal(identity(it, 1), before);
  });
});

// ---------- 3: the right problem, and every change on record ----------

describe("problems stay apart", () => {
  test("a refund goes only to the flight that is named, whatever number Sarvam gives", async () => {
    for (const question of ["SpiceJet has refunded me", "SpiceJet ne paise lauta diye", "স্পাইসজেট টাকা ফেরত দিয়েছে"]) {
      const it = await flights("en-IN", "akasa", "spice");
      const before = JSON.stringify(it.held(1));
      await it.say(question, () => ({ case: "1", status: "resolved", statusQuote: question }));
      assert.equal(JSON.stringify(it.held(1)), before, `${question}: the other flight is untouched`);
      assert.deepEqual([it.held(2).refund?.value, it.held(2).resolved, it.held(2).closedBy], ["received", false, null], question);
    }
  });

  test("a refund that names no flight is asked about, and the answer files it", async () => {
    const it = await flights("en-IN", "akasa", "spice");
    const asked = await it.say("I got the refund", () => ({ case: "unclear", status: "resolved", statusQuote: "got the refund" }));
    assert.match(asked.message, /Which problem/);
    assert.deepEqual([it.held(1).refund, it.held(2).refund], [null, null]);
    await it.say("the one that went to Leh");
    assert.deepEqual([it.held(1).refund, it.held(2).refund?.value, it.held(2).resolved], [null, "received", false]);
  });

  test("railway news never enters a flight", async () => {
    const it = await flights("en-IN", "akasa");
    const before = JSON.stringify(it.held(1));
    await it.say("IRCTC refunded my train ticket", () => ({ case: "1", status: "resolved", statusQuote: "refunded" }));
    assert.equal(JSON.stringify(it.held(1)), before);
    const two = await flights("en-IN", "akasa", "train");
    await two.say("The railways returned my fare but Akasa refused");
    assert.deepEqual([two.held(1).status, two.held(2).status], ["refused", "refunded"]);
    assert.deepEqual([two.held(1).subject, two.held(2).subject], ["flight", "train"]);
  });

  test("a later message does not move a flight, or turn it into something else", async () => {
    const it = await flights("bn-IN", "akasa");
    const before = identity(it, 1);
    await it.say("এরপর আমি কী করব?", () => ({ wants: "next_step" }), () => ({ toQuote: "এরপর" }));
    await it.say("They refused my refund", { refused: { status: "refused", statusQuote: "refused" } }, { refused: { event: "something_else_cancelled", cancelledThing: "refund" } });
    assert.equal(identity(it, 1), before);
  });

  test("another destination is a question, unless they say it is a correction", async () => {
    const said = (toQuote) => () => ({ event: "flight_cancelled", cancelledBy: "airline", cancelledThing: "flight", airlineQuote: "Akasa", toQuote });
    const it = await flights("en-IN", "akasa");
    await it.say("My Akasa flight was to Kochi", () => ({ case: "1" }), said("Kochi"));
    assert.equal(it.held(1).places.to, "Mysuru", "the known one stands until they settle it");
    assert.equal(it.held(1).places.from, "Surat");
    const other = await flights("en-IN", "akasa");
    await other.say("Sorry, I meant Kochi, not Mysuru", () => ({ case: "1" }), said("Kochi"));
    assert.equal(other.held(1).places.to, "Kochi");
    const change = last(other, 1, "to");
    assert.deepEqual([change.from, change.to, change.why, change.source.quote], ["Mysuru", "Kochi", "corrected", "Kochi"]);
  });

  test("every change says what it was, what it is, and which words did it", async () => {
    const it = await flights("en-IN", "akasa");
    await sent(it, 1, "I emailed my complaint to Akasa");
    await it.say("Akasa refused it");
    const changes = it.held(1).trail.filter(({ field }) => field === "status").map(({ from, to, source }) => [from, to, source.message]);
    assert.deepEqual(changes, [[null, "complained", "I emailed my complaint to Akasa"], ["complained", "refused", "Akasa refused it"]]);
    const from = last(it, 1, "from");
    assert.deepEqual([from.to, from.why, from.basis, from.source.quote], ["Surat", "first", "extracted", "Surat"]);
  });
});

// ---------- 4: what happened to the complaint, and who cancelled ----------

describe("one thing is not taken for another", () => {
  test("a refusal is no proof of a complaint", async () => {
    for (const [code, question] of [["en-IN", "Akasa said no"], ["hi-IN", "Akasa ने मना कर दिया"], ["bn-IN", "Akasa না করে দিয়েছে"], ["hi-IN", "Akasa ne mana kar diya"], ["bn-IN", "Akasa na kore diyeche"]]) {
      const it = await flights(code, "akasa");
      const answer = await it.say(question, () => ({ status: "refused", statusQuote: question, reached: "airline", reachedQuote: question, wants: "explanation" }));
      assert.deepEqual([it.held(1).status, it.held(1).complained === true, it.held(1).stage, it.held(1).outcome], ["refused", false, "first", "refused"], question);
      assert.equal(answer.record.asks, "complained", `${question}: it asks`);
    }
  });

  test("a refusal of the complaint is one", async () => {
    const it = await flights("en-IN", "akasa");
    await it.say("Akasa rejected my complaint");
    assert.deepEqual([it.held(1).status, it.held(1).complained, it.held(1).stage], ["refused", true, "nodal"]);
  });

  test("calling them, filling a form, sending, a receipt, a refund and an end are six things", async () => {
    const seen = [];
    for (const [question, label] of [["I called Akasa", "complained"], ["I filled out the form on their website", "filled"], ["I sent my complaint to Akasa", "complained"], ["Akasa acknowledged my complaint", "acknowledged"], ["Akasa refunded me", "not_said"], ["It is all settled now", "resolved"]]) {
      const it = await flights("en-IN", "akasa");
      await it.say(question, () => ({ status: label, statusQuote: question }));
      const { status, complained, closedBy } = it.held(1);
      seen.push([status, complained === true, closedBy]);
    }
    assert.deepEqual(seen, [["contacted", false, null], ["filled", false, null], ["complained", true, null], ["acknowledged", true, null], ["refunded", false, null], ["resolved", false, "word"]]);
  });

  test("the airline's cancellation and the passenger's own", async () => {
    const it = chat();
    const own = "I cancelled my Akasa ticket myself";
    await it.say(own, () => ({ case: "new", happened: "cancellation", problemQuote: own }), () => ({ cancelledBy: "passenger", event: "flight_cancelled", cancelledThing: "ticket", airlineQuote: "Akasa", cancelQuote: "cancelled" }));
    assert.equal(it.held(1).event, "passenger");
    for (const [code, question] of [["en-IN", "My Akasa flight got cancelled"], ["hi-IN", "meri Akasa flight cancel ho gayi"], ["bn-IN", "amar Akasa flight batil hoye geche"], ["hi-IN", "मेरी Akasa flight cancel हो गई"], ["bn-IN", "আমার Akasa flight cancel হয়ে গেছে"]]) {
      const wrong = chat(code);
      await wrong.say(question, () => ({ case: "new", happened: "cancellation", problemQuote: question }), () => ({ cancelledBy: "passenger", event: "flight_cancelled", cancelledThing: "flight", airlineQuote: "Akasa", cancelQuote: question }));
      assert.notEqual(wrong.held(1).event, "passenger", `${question}: nobody said that they did it themselves`);
    }
  });

  test("a reason that was never given is not made up, nor called changed", async () => {
    const it = chat();
    const question = "Akasa cancelled my Surat to Mysuru flight 5 hours before";
    await it.say(question, () => ({ case: "new", happened: "cancellation", problemQuote: question }), () => cancelled({ airlineQuote: "Akasa", noticeQuote: "5 hours before", causeQuote: "cancelled my Surat to Mysuru flight" }));
    assert.equal(it.held(1).facts.extraordinary, undefined);
    assert.equal(it.held(1).causeUnclear, null);
    const answer = await it.say("Akasa now says it was fog", () => ({ case: "1" }), () => ({ causeQuote: "it was fog" }));
    assert.deepEqual(it.held(1).changes, [], "a first reason changes nothing");
    assert.doesNotMatch(shown(answer), /I changed/);
    const both = [it.held(1).facts.extraordinary, it.held(1).causeUnclear].filter(Boolean);
    assert.equal(both.length, 1);
    assert.match(both[0].quote, /fog/);
  });
});

// ---------- 5: answers to Haq's own questions ----------

describe("clarifying", () => {
  test("which one, with small words around the name, in five languages", async () => {
    for (const [code, news, reply] of [
      ["en-IN", "They refused", "it is about the one to Leh"], ["hi-IN", "उन्होंने मना कर दिया", "Leh वाली के लिए"], ["bn-IN", "ওরা রাজি হয়নি", "Leh যেটা ছিল সেটা"],
      ["hi-IN", "unhone mana kar diya", "Leh wali ke liye"], ["bn-IN", "ora raji hoyni", "Leh er jeta chilo"],
    ]) {
      const it = await flights(code, "akasa", "spice");
      const asked = await it.say(news, () => ({ case: "unclear", status: "refused", statusQuote: news }));
      assert.equal(asked.record.case, null, news);
      await it.say(reply, () => ({ case: "unclear" }));
      assert.deepEqual([it.held(1).status, it.held(2).status], ["not_said", "refused"], reply);
      const next = await it.say("What should I do now?", () => ({ case: "2", wants: "next_step" }));
      assert.doesNotMatch(shown(next), /Which problem|किस समस्या|কোন সমস্যার/, "not asked again");
    }
  });

  test("one problem: it is never asked which", async () => {
    for (const question of ["They refused", "They refunded me", "I called them", "No reply yet"]) {
      const it = await flights("en-IN", "akasa");
      const answer = await it.say(question, () => ({ case: "unclear" }));
      assert.doesNotMatch(shown(answer), /Which problem/, question);
      assert.equal(answer.record.case, 1, question);
    }
  });

  test("what is clear is kept while the rest is asked about", async () => {
    const it = await flights("en-IN", "akasa", "spice");
    const answer = await it.say("Akasa refused but SpiceJet was peculiar");
    assert.deepEqual([it.held(1).status, it.held(2).status], ["refused", "not_said"]);
    assert.ok(shown(answer).includes("SpiceJet was peculiar"));
  });

  test("the answer to \"did you complain?\" moves the refusal it was asked about", async () => {
    const it = await flights("en-IN", "akasa");
    await it.say("Akasa said no");
    await it.say("yes");
    assert.deepEqual([it.held(1).complained, it.held(1).stage, it.held(1).outcome], [true, "nodal", "refused"]);
  });

  test("every airline, no airline: the news reaches each one that is waiting", async () => {
    for (const [code, question] of [["en-IN", "No airline has replied"], ["hi-IN", "किसी भी एयरलाइन ने जवाब नहीं दिया"], ["bn-IN", "কোনো এয়ারলাইনই উত্তর দেয়নি"], ["hi-IN", "kisi bhi airline ne jawab nahi diya"], ["bn-IN", "kono airline i uttor dey ni"]]) {
      const it = await flights(code, "akasa", "spice");
      await sent(it, 1, "I sent the Akasa complaint");
      await sent(it, 2, "I sent the SpiceJet complaint");
      await it.say(question, () => ({ case: "1,2", status: "no_reply", statusQuote: question }));
      assert.deepEqual([1, 2].map((id) => it.held(id).status), ["no_reply", "no_reply"], question);
    }
  });
});

// ---------- 6: money, compensation and the end of a problem ----------

const trailOf = (it, id, field) => it.held(id).trail.filter((one) => one.field === field).map(({ from, to, why, basis }) => [from, to, why, basis]);

const MONEY = [
  { name: "English", code: "en-IN", full: "They refunded the full fare", part: "They sent back half the fare", some: "They have paid me back", due: "The refund came but the compensation has not", rest: "The rest of the refund came too", both: "The refund and the compensation have both come", over: "Everything is settled now", no: "no", yes: "yes", none: "No, nothing is left", more: "Yes, the compensation is still pending" },
  { name: "Hindi", code: "hi-IN", full: "पूरा किराया वापस मिल गया", part: "आधा किराया वापस आया", some: "पैसे वापस आ गए", due: "रिफंड आ गया लेकिन मुआवज़ा नहीं आया", rest: "बाकी पैसे भी आ गए", both: "रिफंड और मुआवज़ा दोनों मिल गए", over: "अब मामला सुलझ गया है", no: "नहीं", yes: "हाँ", none: "नहीं, अब कुछ बाकी नहीं है", more: "हाँ, मुआवज़ा बाकी है" },
  { name: "Bengali", code: "bn-IN", full: "পুরো ভাড়া ফেরত পেয়েছি", part: "অর্ধেক ভাড়া ফেরত পেয়েছি", some: "টাকা ফেরত এসেছে", due: "রিফান্ড এসেছে কিন্তু ক্ষতিপূরণ আসেনি", rest: "বাকি টাকাও পেয়েছি", both: "রিফান্ড আর ক্ষতিপূরণ দুটোই পেয়েছি", over: "এখন ব্যাপারটা মিটে গেছে", no: "না", yes: "হ্যাঁ", none: "না, আর কিছু বাকি নেই", more: "হ্যাঁ, ক্ষতিপূরণ বাকি আছে" },
  { name: "Roman Hindi", code: "hi-IN", full: "poora kiraya wapas mil gaya", part: "aadha kiraya wapas aaya", some: "paise wapas aa gaye", due: "refund aa gaya lekin muavza nahi aaya", rest: "baaki paise bhi aa gaye", both: "refund aur muavza dono mil gaye", over: "ab mamla sulajh gaya hai", no: "nahi", yes: "haan", none: "nahi, ab kuch baaki nahi hai", more: "haan, muavza baaki hai" },
  { name: "Roman Bengali", code: "bn-IN", full: "puro taka ferot peyechi", part: "ardhek taka ferot peyechi", some: "taka ferot esheche", due: "refund esheche kintu khotipuron asheni", rest: "baki taka o peyechi", both: "refund ar khotipuron dutoi peyechi", over: "ekhon byapar ta mite geche", no: "na", yes: "haa", none: "na, ar kichu baki nei", more: "haa, khotipuron baki ache" },
];
const moneyOf = (it, id = 1) => { const { refund, compensation, remaining, resolved, closedBy } = it.held(id); return [refund?.value ?? null, compensation?.value ?? null, remaining, resolved, closedBy]; };

describe("a refund is not the end of a problem", () => {
  for (const { name, code, full, part, some, due, rest, both, over, no, yes, none, more } of MONEY) {
    test(`${name}: full, partial or unsaid, it stays open and Haq asks what is left`, async () => {
      for (const [question, state] of [[full, "full"], [part, "partial"], [some, "received"]]) for (const label of ["resolved", "not_said"]) {
        const it = await flights(code, "akasa");
        await sent(it, 1, "I emailed my complaint to Akasa");
        const answer = await it.say(question, () => ({ status: label, statusQuote: question }));
        if (state === "partial") assert.deepEqual(moneyOf(it), ["partial", null, true, false, null], question);
        else {
          assert.deepEqual(moneyOf(it), [state, null, null, false, null], question);
          assert.equal(answer.record.asks, "outstanding", question);
        }
        assert.deepEqual([it.held(1).status, it.held(1).progress, it.held(1).stage], ["refunded", "refunded", "first"], "and it opens no later step");
        assert.doesNotMatch(shown(answer), /₹|settled\. Keep|सुलझ गया। कागज़|মিটে গেছে বলে আমি/, question);
        assert.equal(last(it, 1, "refund").source.message, question);
      }
    });

    test(`${name}: no closes it, yes keeps it open`, async () => {
      for (const [reply, end] of [[no, true], [none, true], [yes, false], [more, false]]) {
        const it = await flights(code, "akasa", "spice");
        const other = JSON.stringify(it.held(1));
        await it.say(`SpiceJet: ${full}`, (text) => ({ case: "2", status: "resolved", statusQuote: text }));
        assert.equal(it.held(2).refund?.value, "full");
        await it.say(reply);
        assert.deepEqual([it.held(2).resolved, it.held(2).closedBy, it.held(2).remaining], end ? [true, "confirmed", false] : [false, null, true], reply);
        assert.ok(["confirmed", "answered"].includes(last(it, 2, "remaining").why), reply);
        assert.equal(it.held(2).compensation?.value ?? null, reply === more ? "outstanding" : null);
        assert.equal(JSON.stringify(it.held(1)), other, "the other flight is untouched");
      }
    });

    test(`${name}: compensation is kept apart from the refund`, async () => {
      const it = await flights(code, "akasa");
      const answer = await it.say(due, () => ({ status: "resolved", statusQuote: due }));
      assert.deepEqual(moneyOf(it), ["received", "outstanding", true, false, null], due);
      assert.notEqual(answer.record.asks, "outstanding", "they have said what is missing");
      assert.doesNotMatch(shown(answer), /₹/);
      const two = await flights(code, "akasa");
      await two.say(both, () => ({ status: "resolved", statusQuote: both }));
      assert.deepEqual(moneyOf(two), ["received", "received", null, false, null], both);
    });

    test(`${name}: first a part, then the rest`, async () => {
      const it = await flights(code, "akasa");
      await it.say(part);
      const answer = await it.say(rest);
      assert.deepEqual(moneyOf(it), ["full", null, null, false, null], rest);
      assert.equal(answer.record.asks, "outstanding");
      assert.deepEqual(trailOf(it, 1, "refund").map(([from, to]) => [from, to]), [[null, "partial"], ["partial", "full"]]);
    });

    test(`${name}: only their own word ends it`, async () => {
      const it = await flights(code, "akasa");
      await it.say(over, () => ({ status: "resolved", statusQuote: over }));
      assert.deepEqual(moneyOf(it), [null, null, false, true, "word"], over);
    });
  }

  test("an end that only Sarvam sees is asked about", async () => {
    for (const [reply, end] of [["yes", true], ["no", false]]) {
      const it = await flights("en-IN", "akasa");
      const asked = await it.say("I am happy with the outcome", () => ({ status: "resolved", statusQuote: "happy with the outcome" }));
      assert.deepEqual([it.held(1).resolved, asked.record.asks], [false, "status"]);
      await it.say(reply);
      assert.deepEqual([it.held(1).resolved, it.held(1).closedBy], end ? [true, "confirmed"] : [false, null]);
      const steps = it.held(1).trail.filter(({ field }) => field === "status").map(({ to, why }) => [to, why]);
      assert.deepEqual(steps, [["resolved", "pending"], ["resolved", end ? "confirmed" : "denied"]]);
    }
  });

  test("the airline calling it closed is not the person's word", async () => {
    for (const question of ["Akasa says it is resolved", "They have closed my complaint", "Akasa marked it as settled"]) {
      const it = await flights("en-IN", "akasa");
      await it.say(question, () => ({ status: "resolved", statusQuote: question }));
      assert.equal(it.held(1).resolved, false, question);
    }
  });

  test("a refusal of compensation is never compensation received", async () => {
    for (const [code, question] of [
      ["en-IN", "They have refused to pay the compensation"], ["hi-IN", "अब उन्होंने मुआवज़ा देने से इनकार कर दिया"], ["bn-IN", "ওরা ক্ষতিপূরণ দিতে অস্বীকার করে দিয়েছে"],
      ["hi-IN", "unhone muavza dene se mana kar diya"], ["bn-IN", "ora khotipuron dite na kore diyeche"],
    ]) {
      const it = await flights(code, "akasa");
      const answer = await it.say(question, () => ({ status: "refused", statusQuote: question }));
      assert.deepEqual([it.held(1).status, it.held(1).compensation?.value ?? null, it.held(1).refund, it.held(1).resolved], ["refused", "refused", null, false], question);
      assert.doesNotMatch(shown(answer), /मुआवज़ा आपको मिल|compensation has reached|ক্ষতিপূরণ পেয়েছেন/);
    }
    for (const question of ["Akasa ne refund ka case band kar diya", "अकासा ने रिफंड का केस बंद कर दिया", "Akasa refund er case bondho kore diyeche", "আকাসা রিফান্ডের কেস বন্ধ করে দিয়েছে"]) {
      const it = await flights("hi-IN", "akasa");
      await it.say(question, () => ({ status: "resolved", statusQuote: question }));
      assert.deepEqual([it.held(1).refund, it.held(1).resolved], [null, false], question);
    }
  });

  test("words that only sound like an end, or like money, change nothing", async () => {
    for (const [code, question] of [
      ["en-IN", "I settled for a train"], ["en-IN", "Please get this settled"], ["en-IN", "It is not resolved yet"], ["en-IN", "I hope this gets resolved"], ["en-IN", "They did nothing more"], ["en-IN", "My flight is over"],
      ["hi-IN", "कुछ नहीं मिला"], ["hi-IN", "मामला सुलझ जाएगा"], ["bn-IN", "সমাধান হয়নি"], ["bn-IN", "কিছুই পাইনি"], ["hi-IN", "kuch nahi mila"], ["hi-IN", "yeh mamla suljhana hai"], ["bn-IN", "somadhan hoyni"], ["bn-IN", "kichui paini"],
    ]) for (const label of ["resolved", "not_said"]) {
      const it = await flights(code, "akasa");
      await it.say(question, () => ({ status: label, statusQuote: question }));
      assert.deepEqual([it.held(1).resolved, it.held(1).refund, it.held(1).compensation], [false, null, null], question);
    }
  });

  test("a letter after a refund says that it came, and a later step is still theirs to ask for", async () => {
    const it = await flights("en-IN", "akasa");
    await it.say("They sent back half the fare");
    const letter = await it.say("Write the letter", () => ({ wants: "letter" }));
    assert.match(letter.reply.letter.text, /I have received only part of the refund\./);
    await sent(it, 1, "I emailed my complaint to Akasa");
    await it.say("They refused the remaining amount", () => ({ status: "refused", statusQuote: "refused the remaining amount" }));
    assert.deepEqual([it.held(1).stage, it.held(1).refund.value, it.held(1).resolved], ["nodal", "partial", false]);
  });

  test("a partial payment and a refusal of the rest are one airline's news", async () => {
    for (const question of ["Akasa paid half but refused the remaining amount", "Akasa ne aadha paisa diya par baaki dene se mana kar diya"]) {
      const it = await flights("en-IN", "akasa", "spice");
      const other = JSON.stringify(it.held(2));
      await it.say(question, () => ({ case: "1", status: "refused", statusQuote: question.split(/ but | par /)[1] }));
      assert.deepEqual([it.held(1).refund?.value, it.held(1).status, it.held(1).resolved], ["partial", "refused", false], question);
      assert.equal(JSON.stringify(it.held(2)), other);
    }
  });

  test("two flights paid at once: each is noted, none is closed", async () => {
    const it = await flights("en-IN", "akasa", "spice");
    await it.say("Both airlines refunded me", () => ({ case: "1,2", status: "resolved", statusQuote: "refunded me" }));
    assert.deepEqual([1, 2].map((id) => moneyOf(it, id)), [["received", null, null, false, null], ["received", null, null, false, null]]);
  });
});

// ---------- 7: a time that may mean two things ----------

const TIMES = [
  { name: "English", code: "en-IN", ago: "Akasa cancelled my flight two hours ago", maybe: "Akasa cancelled my flight two hours earlier", quote: "two hours earlier", sure: "Akasa cancelled my flight two hours before departure", yes: "yes", no: "no", exact: "two hours before departure" },
  { name: "Hindi", code: "hi-IN", maybe: "Akasa ने मेरी फ्लाइट दो घंटे पहले रद्द कर दी", quote: "दो घंटे पहले", sure: "Akasa ने मेरी फ्लाइट उड़ान से दो घंटे पहले रद्द कर दी", yes: "हाँ", no: "नहीं", exact: "उड़ान से दो घंटे पहले" },
  { name: "Bengali", code: "bn-IN", maybe: "Akasa আমার ফ্লাইট দুই ঘণ্টা আগে বাতিল করেছে", quote: "দুই ঘণ্টা আগে", sure: "Akasa আমার ফ্লাইট ছাড়ার দুই ঘণ্টা আগে বাতিল করেছে", yes: "হ্যাঁ", no: "না", exact: "ফ্লাইট ছাড়ার দুই ঘণ্টা আগে" },
  { name: "Roman Hindi", code: "hi-IN", maybe: "Akasa ne meri flight do ghante pehle cancel kar di", quote: "do ghante pehle", sure: "Akasa ne meri flight udaan se do ghante pehle cancel kar di", yes: "haan", no: "nahi", exact: "udaan se do ghante pehle" },
  { name: "Roman Bengali", code: "bn-IN", maybe: "Akasa amar flight dui ghonta age batil koreche", quote: "dui ghonta age", sure: "Akasa amar flight charar dui ghonta age batil koreche", yes: "haa", no: "na", exact: "flight charar dui ghonta age" },
];
const akasa = () => cancelled({ airlineQuote: "Akasa" });

describe("when they were told", () => {
  for (const { name, code, ago, maybe, quote, sure, yes, no, exact } of TIMES) {
    test(`${name}: the words are kept, with their place, until it is settled`, async () => {
      const it = chat(code);
      const answer = await it.say(maybe, {}, akasa);
      assert.equal(it.held(1).facts.notice, undefined);
      const [doubt] = it.held(1).doubts;
      assert.deepEqual([doubt.quote, doubt.source.message, maybe.slice(...doubt.source.at)], [quote, maybe, quote]);
      assert.deepEqual([answer.record.asks, last(it, 1, "notice").why, last(it, 1, "notice").basis], ["notice", "pending", "unclear"]);
      assert.ok(shown(answer).includes(quote), "shown back in their own words");
      // Something else in between: it is not forgotten.
      await it.say("Akasa refused", () => ({ status: "refused", statusQuote: "Akasa refused" }));
      assert.equal(it.held(1).doubts.find(({ field }) => field === "notice")?.quote, quote);
    });

    test(`${name}: yes, no, and the exact time`, async () => {
      for (const [reply, known, whys] of [[yes, quote, ["pending", "confirmed"]], [no, null, ["pending", "denied"]], [exact, "said", ["pending", "answered"]], ["It was two hours ago", null, ["pending", "denied"]]]) {
        const it = chat(code);
        await it.say(maybe, {}, akasa);
        const answer = await it.say(reply);
        const steps = it.held(1).trail.filter(({ field }) => field === "notice");
        assert.deepEqual(steps.map(({ why }) => why), whys, reply);
        assert.deepEqual([steps[1].about.message, steps[1].about.quote], [maybe, quote], "the answer points at what was asked about");
        assert.equal(steps[1].source.message, reply);
        assert.equal(it.held(1).facts.notice?.value ?? null, known && "late", reply);
        assert.equal(it.held(1).doubts.length, 0);
        if (!known) {
          assert.ok(shown(answer).includes(quote), "it says which words it does not use");
          await it.say(exact);
          assert.equal(it.held(1).facts.notice?.value, "late", "and the real time can still be given");
        }
      }
    });

    test(`${name}: a clear time needs no question`, async () => {
      const it = chat(code);
      const answer = await it.say(sure, {}, akasa);
      assert.equal(it.held(1).facts.notice?.value, "late", sure);
      assert.deepEqual([it.held(1).doubts.length, last(it, 1, "notice").basis], [0, "stated"]);
      assert.notEqual(answer.record.asks, "notice");
    });

    if (ago) test("two hours ago is when it happened, not how long before departure", async () => {
      const it = chat(code);
      const answer = await it.say(ago, {}, () => cancelled({ airlineQuote: "Akasa", noticeQuote: "two hours ago" }));
      assert.deepEqual([it.held(1).facts.notice, it.held(1).doubts.length], [undefined, 0]);
      assert.equal(answer.covered, true);
      assert.match(shown(answer), /how long before departure/);
    });
  }

  test("two flights, each with a time to settle: the answer reaches the one that was asked about", async () => {
    const it = chat();
    await it.say("Akasa cancelled my Surat to Mysuru flight two hours earlier", {}, () => cancelled({ airlineQuote: "Akasa", fromQuote: "Surat", toQuote: "Mysuru" }));
    const second = "SpiceJet cancelled my Patna to Leh flight three hours earlier";
    await it.say(second, () => ({ case: "new", happened: "cancellation", problemQuote: second }), () => cancelled({ airlineQuote: "SpiceJet", fromQuote: "Patna", toQuote: "Leh" }));
    const first = JSON.stringify(it.held(1));
    const answer = await it.say("yes");
    assert.deepEqual([it.held(1).facts.notice, it.held(2).facts.notice?.quote], [undefined, "three hours earlier"]);
    assert.equal(JSON.stringify(it.held(1)), first);
    assert.ok(shown(answer).includes("two hours earlier"), "the first one is not forgotten");
    const back = await it.say("Write the letter for the Mysuru flight", () => ({ case: "1", wants: "letter" }));
    assert.equal(back.record.asks, "notice");
    await it.say("yes");
    assert.equal(it.held(1).facts.notice?.quote, "two hours earlier");
  });

  test("said before it is clear who cancelled, it is kept for later", async () => {
    const it = chat("hi-IN");
    const asked = await it.say("do ghante pehle Akasa wali flight cancel kar di", {}, akasa);
    assert.equal(asked.record.asks, "cancelled");
    assert.equal(it.held(1).doubts[0]?.quote, "do ghante pehle");
    const next = await it.say("haan");
    assert.equal(next.record.asks, "notice");
    await it.say("haan");
    assert.equal(it.held(1).facts.notice?.value, "late");
  });

  test("their own telling is not the airline's notice", async () => {
    const it = await flights("en-IN", "akasa");
    const before = JSON.stringify(it.held(1).facts);
    await it.say("maine Akasa ko do ghante pehle bataya");
    assert.deepEqual([JSON.stringify(it.held(1).facts), it.held(1).doubts.length], [before, 0]);
  });
});

// The same words, with Sarvam pointing at them as the time before departure.
const POINTED = [
  { name: "English", code: "en-IN", bare: "three hours earlier", report: "Akasa cancelled my flight", yes: "yes",
    open: ["My Akasa flight was cancelled three hours earlier", "Akasa told me 3 hours earlier that my flight was cancelled", "Akasa cancelled my flight two days earlier"],
    clear: ["Akasa cancelled my flight three hours earlier than the scheduled departure", "Akasa cancelled my flight 3 hours before departure", "Akasa gave me 3 hours' notice that my flight was cancelled", "Akasa cancelled my flight and told me 3 hours in advance"] },
  { name: "Hindi", code: "hi-IN", bare: "तीन घंटे पहले", report: "Akasa ने मेरी फ्लाइट रद्द कर दी", yes: "हाँ",
    open: ["Akasa ने मेरी फ्लाइट तीन घंटे पहले रद्द कर दी", "Akasa ने तीन घंटे पहले बताया कि फ्लाइट रद्द है", "Akasa ने मेरी फ्लाइट दो दिन पहले रद्द कर दी"],
    clear: ["Akasa ने मेरी फ्लाइट उड़ान से तीन घंटे पहले रद्द कर दी", "Akasa ने रवानगी से करीब तीन घंटे पहले मेरी फ्लाइट रद्द कर दी", "Akasa ने फ्लाइट के समय से सिर्फ़ 3 घंटे पहले उसे रद्द कर दिया"] },
  { name: "Bengali", code: "bn-IN", bare: "তিন ঘণ্টা আগে", report: "Akasa আমার ফ্লাইট বাতিল করেছে", yes: "হ্যাঁ",
    open: ["Akasa আমার ফ্লাইট তিন ঘণ্টা আগে বাতিল করেছে", "Akasa তিন ঘণ্টা আগে জানিয়েছে যে ফ্লাইট বাতিল", "Akasa আমার ফ্লাইট দুই দিন আগে বাতিল করেছে"],
    clear: ["Akasa ফ্লাইট ছাড়ার তিন ঘণ্টা আগে সেটা বাতিল করেছে", "Akasa ছাড়ার মাত্র ৩ ঘণ্টা আগে আমার ফ্লাইট বাতিল করেছে", "Akasa ফ্লাইটের প্রায় তিন ঘণ্টা আগে সেটা বাতিল করেছে"] },
  { name: "Roman Hindi", code: "hi-IN", bare: "3 ghante pehle", report: "Akasa ne meri flight cancel kar di", yes: "haan",
    open: ["Akasa ne meri flight 3 ghante pehle cancel kar di", "Akasa ne teen ghante pehle bataya ki flight cancel hai", "Akasa ne meri flight 2 din pehle cancel kar di"],
    clear: ["Akasa ne meri flight udaan se 3 ghante pehle cancel kar di", "Akasa ne departure se sirf teen ghante pehle flight cancel kar di", "Akasa ne flight ke time se 3 ghante pehle use cancel kar diya"] },
  { name: "Roman Bengali", code: "bn-IN", bare: "3 ghonta age", report: "Akasa amar flight batil koreche", yes: "haa",
    open: ["Akasa amar flight 3 ghonta age batil koreche", "Akasa tin ghonta age janiyeche je flight batil", "Akasa amar flight 2 din age batil koreche"],
    clear: ["Akasa flight charar 3 ghonta age seta batil koreche", "Akasa charar matro tin ghonta age amar flight batil koreche", "Akasa flight er 3 ghonta age seta batil koreche"] },
];
const TIME = /(?:\S+) (?:hours?'?|days?|घंटे|दिन|ঘণ্টা|দিন|ghante|din|ghonta) ?(?:earlier|before departure|notice|in advance|पहले|আগে|pehle|age)/u;
const timeIn = (question) => TIME.exec(question)[0];

describe("Sarvam's reading of a time does not settle what it is counted from", () => {
  for (const { name, code, bare, report, open, clear, yes } of POINTED) {
    test(`${name}: unclear words stay a question, with no amount`, async () => {
      for (const question of open) {
        const quote = timeIn(question);
        const it = chat(code);
        let answer = await it.say(question, {}, () => cancelled({ airlineQuote: "Akasa", noticeQuote: quote, durationQuote: null }));
        // "It was cancelled" does not say by whom. That is asked first, and the time is still there afterwards.
        if (answer.record.asks === "cancelled") {
          assert.ok(!it.held(1).facts.cancelled && !/₹/.test(shown(answer)), question);
          answer = await it.say(yes);
          assert.equal(it.held(1).event, "cancelled", question);
        }
        const [doubt] = it.held(1).doubts;
        assert.equal(it.held(1).facts.notice, undefined, question);
        assert.deepEqual([doubt.quote, question.slice(...doubt.source.at), doubt.source.message], [quote, quote, question]);
        assert.deepEqual([answer.record.asks, last(it, 1, "notice").why, last(it, 1, "notice").basis], ["notice", "pending", "unclear"], question);
        assert.doesNotMatch(shown(answer), /₹/);
        await it.say(yes);
        assert.equal(it.held(1).facts.notice?.quote, quote, question);
        assert.deepEqual([last(it, 1, "notice").why, last(it, 1, "notice").about.quote], ["confirmed", quote]);
      }
    });

    test(`${name}: words that name the flight need no question`, async () => {
      for (const question of clear) for (const points of [true, false]) {
        if (!points && /notice|advance/.test(question)) continue; // there code alone reads nothing, and Haq says what it needs
        const it = chat(code);
        const answer = await it.say(question, {}, () => cancelled({ airlineQuote: "Akasa", noticeQuote: points ? timeIn(question) : null }));
        assert.deepEqual([it.held(1).facts.notice?.value, it.held(1).doubts.length], ["late", 0], `${question} ${points}`);
        assert.notEqual(answer.record.asks, "notice", question);
      }
    });

    test(`${name}: the bare time answers "how long before departure were you told?"`, async () => {
      for (const points of [true, false]) {
        const it = chat(code);
        const first = await it.say(report, {}, akasa);
        assert.match(shown(first), /how long before departure|कितने समय पहले|কত আগে/);
        await it.say(bare, () => ({ case: "1" }), () => ({ noticeQuote: points ? bare : null }));
        assert.deepEqual([it.held(1).facts.notice?.value, it.held(1).doubts.length], ["late", 0]);
        // Said with something else, it is not that answer.
        const other = chat(code);
        await other.say(report, {}, akasa);
        await other.say(`Akasa refused ${bare}`, () => ({ case: "1", status: "refused", statusQuote: "Akasa refused" }), () => ({ noticeQuote: points ? bare : null }));
        assert.equal(other.held(1).facts.notice, undefined);
      }
    });

    test(`${name}: a time they gave is not replaced by an unclear one`, async () => {
      const it = await flights(code, "akasa");
      const before = JSON.stringify(it.held(1).facts.notice);
      const [, , days] = open;
      await it.say(open[0], () => ({ case: "1" }), () => cancelled({ airlineQuote: "Akasa", noticeQuote: timeIn(open[0]) }));
      assert.equal(JSON.stringify(it.held(1).facts.notice), before);
      assert.equal(it.held(1).pending.length, 0, "it would change nothing, so nothing is asked");
      for (const question of [days, `Sorry, ${days}`]) {
        await it.say(question, () => ({ case: "1" }), () => cancelled({ airlineQuote: "Akasa", noticeQuote: timeIn(days) }));
        assert.equal(JSON.stringify(it.held(1).facts.notice), before, question);
        assert.equal(it.held(1).pending.at(-1)?.fact, "notice", "but it is asked about");
      }
    });
  }

  test("the flight leaving is a reference, and the person leaving is not", async () => {
    for (const [question, isClear] of [["Akasa ne chalne se 3 ghante pehle flight cancel kar di", true], ["Akasa ने निकलने से 3 घंटे पहले फ्लाइट रद्द कर दी", true], ["mere ghar se nikalne se 3 ghante pehle Akasa ne flight cancel kar di", false], ["मेरे घर से निकलने से 3 घंटे पहले Akasa ने फ्लाइट रद्द कर दी", false]]) {
      const it = chat("hi-IN");
      await it.say(question, {}, () => cancelled({ airlineQuote: "Akasa", noticeQuote: timeIn(question) }));
      assert.deepEqual([it.held(1).facts.notice?.value ?? null, it.held(1).doubts.length], isClear ? ["late", 0] : [null, 1], question);
    }
  });

  test("where the time cannot change the answer it is kept, and not asked about", async () => {
    const it = chat("hi-IN");
    const question = "kohre ki wajah se Akasa ne meri flight 3 ghante pehle cancel kar di";
    const answer = await it.say(question, {}, () => cancelled({ airlineQuote: "Akasa", noticeQuote: "3 ghante pehle", causeQuote: "kohre ki wajah se", causeKind: "weather" }));
    assert.deepEqual([it.held(1).facts.extraordinary?.value, it.held(1).facts.notice, it.held(1).doubts[0]?.quote], [true, undefined, "3 ghante pehle"]);
    assert.notEqual(answer.record.asks, "notice");
    assert.doesNotMatch(shown(answer), /₹|रकम इसी पर/);
  });

  test("the flight named elsewhere in the message does not settle it", async () => {
    for (const [code, question] of [
      ["en-IN", "I was ready for departure and Akasa cancelled my flight two hours earlier"], ["hi-IN", "Akasa ki flight udne wali thi, 2 ghante pehle cancel kar di"], ["hi-IN", "उड़ान के लिए निकला था और Akasa ने 2 घंटे पहले फ्लाइट रद्द कर दी"],
      ["bn-IN", "ফ্লাইট ছাড়ার কথা ছিল, Akasa 2 ঘণ্টা আগে বাতিল করেছে"], ["bn-IN", "flight charar kotha chilo, Akasa 2 ghonta age batil koreche"],
    ]) for (const points of [true, false]) {
      const it = chat(code);
      await it.say(question, {}, () => cancelled({ airlineQuote: "Akasa", noticeQuote: points ? timeIn(question) : null }));
      assert.equal(it.held(1).facts.notice, undefined, question);
      assert.equal(it.held(1).doubts.length, 1, question);
    }
  });
});

// ---------- 8: who cancelled ----------

const WHO = [
  { name: "English", code: "en-IN", airline: "Akasa cancelled my flight", happened: "My Akasa flight got cancelled", own: "I cancelled my Akasa flight", unclear: "Cancelled my Akasa flight yesterday", they: "they did", me: "No, I did it myself", told: "They told me 8 hours before departure" },
  { name: "Hindi", code: "hi-IN", airline: "Akasa ने मेरी फ्लाइट रद्द कर दी", happened: "मेरी Akasa फ्लाइट रद्द हो गई", own: "मैंने Akasa वाली फ्लाइट रद्द कर दी", unclear: "Akasa वाली फ्लाइट रद्द कर दी", they: "एयरलाइन ने", me: "नहीं, मैंने की थी", told: "उन्होंने उड़ान से 8 घंटे पहले बताया" },
  { name: "Bengali", code: "bn-IN", airline: "Akasa আমার ফ্লাইট বাতিল করেছে", happened: "আমার Akasa ফ্লাইট বাতিল হয়ে গেছে", own: "আমি Akasa ফ্লাইট বাতিল করেছি", unclear: "আমার এজেন্ট Akasa ফ্লাইট বাতিল করেছে", they: "ওরা করেছে", me: "না, আমি করেছি", told: "ফ্লাইট ছাড়ার 8 ঘণ্টা আগে জানিয়েছে" },
  { name: "Roman Hindi", code: "hi-IN", airline: "Akasa ne meri flight cancel kar di", happened: "meri Akasa flight cancel ho gayi", own: "maine Akasa wali flight cancel kar di", unclear: "Akasa wali flight cancel kar di", they: "airline ne", me: "nahi, maine ki thi", told: "unhone udaan se 8 ghante pehle bataya" },
  { name: "Roman Bengali", code: "bn-IN", airline: "Akasa amar flight batil koreche", happened: "amar Akasa flight batil hoye geche", own: "ami Akasa flight batil korechi", unclear: "amar agent Akasa flight batil koreche", they: "ora koreche", me: "na, ami korechi", told: "flight charar 8 ghonta age janiyeche" },
];
const LABELS = { airline: { event: "flight_cancelled", cancelledBy: "airline" }, passenger: { event: "passenger_cancelled", cancelledBy: "passenger" } };

describe("who cancelled", () => {
  for (const { name, code, airline, happened, own, unclear, they, me, told } of WHO) {
    test(`${name}: the airline, whatever Sarvam says, and it is not asked`, async () => {
      for (const question of [airline]) for (const label of Object.values(LABELS)) {
        const it = chat(code);
        const answer = await it.say(question, {}, () => ({ ...label, airlineQuote: "Akasa" }));
        assert.equal(it.held(1).event, "cancelled", `${question} ${label.cancelledBy}`);
        assert.notEqual(answer.record.asks, "cancelled");
        const next = await it.say(told, () => ({ case: "1" }), () => ({ event: "flight_may_be_cancelled" }));
        assert.notEqual(next.record.asks, "cancelled", "nor later");
        assert.equal(it.held(1).event, "cancelled");
      }
    });

    test(`${name}: "it was cancelled" names nobody, whatever Sarvam says, so it is asked`, async () => {
      for (const label of Object.values(LABELS)) for (const [reply, event] of [[they, "cancelled"], [me, "passenger"]]) {
        const it = chat(code);
        const answer = await it.say(happened, {}, () => ({ ...label, airlineQuote: "Akasa" }));
        assert.deepEqual([it.held(1).event, it.held(1).facts.cancelled, answer.covered, answer.record.asks], ["unclear", undefined, false, "cancelled"], happened);
        assert.doesNotMatch(shown(answer), /₹/);
        assert.equal(answer.reply?.letter, undefined);
        await it.say(reply);
        assert.equal(it.held(1).event, event, reply);
      }
    });

    test(`${name}: the passenger, whatever Sarvam says`, async () => {
      for (const label of Object.values(LABELS)) {
        const it = chat(code);
        const answer = await it.say(own, {}, () => ({ ...label, airlineQuote: "Akasa" }));
        assert.deepEqual([it.held(1).event, it.held(1).facts.cancelled?.value, answer.covered], ["passenger", "not", false], own);
      }
    });

    test(`${name}: not said who, so Haq asks, and the answer settles it`, async () => {
      for (const label of Object.values(LABELS)) for (const [reply, event] of [[they, "cancelled"], [me, "passenger"]]) {
        const it = chat(code);
        const asked = await it.say(unclear, {}, () => ({ ...label, airlineQuote: "Akasa" }));
        assert.deepEqual([it.held(1).event, it.held(1).facts.cancelled, asked.record.asks], ["unclear", undefined, "cancelled"], unclear);
        assert.deepEqual([last(it, 1, "event").why, last(it, 1, "event").basis, last(it, 1, "event").source.message], ["pending", "unclear", unclear]);
        await it.say(reply);
        assert.equal(it.held(1).event, event, reply);
        assert.deepEqual([last(it, 1, "cancelled").why, last(it, 1, "cancelled").source.message, last(it, 1, "cancelled").about.message], ["answered", reply, unclear]);
      }
    });

    test(`${name}: it was cancelled, Sarvam noticed nothing, and then they were told`, async () => {
      const it = chat(code);
      await it.say(happened, {}, () => ({ airlineQuote: "Akasa" }));
      const next = await it.say(told, () => ({ case: "1" }));
      assert.deepEqual([it.held(1).event, it.held(1).facts.notice?.value], ["unclear", "late"], told);
      assert.equal(next.record.asks, "cancelled", "being told is not who did it, and nobody has answered that yet");
      const after = await it.say(they);
      assert.deepEqual([it.held(1).event, it.held(1).facts.notice?.value], ["cancelled", "late"], they);
      assert.notEqual(after.record.asks, "cancelled", "once answered, it is not asked again");
    });
  }

  test("said in the passive, or with whose flight it was, it is still not the passenger", async () => {
    for (const [code, question] of [
      ["hi-IN", "मेरी Akasa फ्लाइट रद्द कर दी गई"], ["hi-IN", "meri Akasa flight cancel kar di gayi"], ["bn-IN", "আমার Akasa ফ্লাইট বাতিল করে দেওয়া হয়েছে"], ["bn-IN", "amar Akasa flight batil kora hoyeche"], ["en-IN", "My Akasa flight has been cancelled"],
      ["en-IN", "Akasa cancelled my brother's flight"], ["hi-IN", "Akasa ने मेरे भाई की फ्लाइट रद्द कर दी"], ["hi-IN", "Akasa ne mere bhai ki flight cancel kar di"], ["bn-IN", "Akasa আমার ভাইয়ের ফ্লাইট বাতিল করেছে"], ["bn-IN", "Akasa amar bhai er flight batil koreche"],
    ]) for (const label of Object.values(LABELS)) {
      const it = chat(code);
      const answer = await it.say(question, {}, () => ({ ...label, airlineQuote: "Akasa" }));
      const isNamed = /^Akasa (?:cancelled|ने|ne|আমার|amar)/u.test(question);
      assert.equal(it.held(1).event, isNamed ? "cancelled" : "unclear", question);
      assert.equal(answer.record.asks === "cancelled", !isNamed, question);
      assert.notEqual(it.held(1).facts.cancelled?.value, "not", question);
    }
  });

  test("a train and a flight that share one verb: who did it goes with both", async () => {
    for (const [code, question, event] of [
      ["en-IN", "My train was cancelled that morning and my flight too", "unclear"], ["hi-IN", "usi subah train bhi cancel hui aur flight bhi", "unclear"], ["hi-IN", "उसी सुबह ट्रेन भी रद्द हुई और फ्लाइट भी", "unclear"], ["bn-IN", "সেদিন ট্রেনও বাতিল হয়েছে আর ফ্লাইটও", "unclear"], ["bn-IN", "sedin train o batil hoyeche ar flight o", "unclear"],
      ["en-IN", "I cancelled my train and my flight too", "passenger"], ["hi-IN", "maine train cancel ki aur flight bhi", "passenger"], ["hi-IN", "मैंने ट्रेन रद्द की और फ्लाइट भी", "passenger"], ["bn-IN", "আমি ট্রেন বাতিল করেছি আর ফ্লাইটও", "passenger"], ["bn-IN", "ami train batil korechi ar flight o", "passenger"],
    ]) {
      const it = chat(code);
      // Sarvam reads the piece the wrong way round, as it did before.
      await it.say(question, {}, () => (event !== "passenger" ? { ...LABELS.passenger, cancelledThing: "flight" } : { ...LABELS.airline, cancelledThing: "flight" }));
      const flight = [1, 2].find((id) => it.held(id).subject === "flight");
      assert.ok(flight, question);
      assert.equal(it.held(flight).event, event, question);
    }
  });

  test("a flight they told Haq about is not undone by a label", async () => {
    for (const label of [{ event: "flight_delayed" }, { event: "passenger_cancelled", cancelledBy: "passenger" }, { event: "boarding_denied" }, { event: "flight_may_be_cancelled" }, { event: "something_else_cancelled" }]) {
      const it = await flights("en-IN", "akasa");
      const before = identity(it, 1);
      await it.say("I waited at the counter until midnight", () => ({ case: "1" }), () => ({ cancelQuote: "midnight", ...label }));
      assert.equal(identity(it, 1), before, JSON.stringify(label));
    }
  });
});

// ---------- 9: what is on record ----------

describe("the record of questions and answers", () => {
  test("another route: the question, and yes or no to it", async () => {
    for (const [reply, to, why] of [["yes", "Kochi", "confirmed"], ["no", "Mysuru", "denied"]]) {
      const it = await flights("en-IN", "akasa");
      await it.say("My Akasa flight was to Kochi", () => ({ case: "1" }), () => cancelled({ airlineQuote: "Akasa", toQuote: "Kochi" }));
      await it.say("1"); // it is about that flight
      assert.equal(last(it, 1, "route").why, "pending");
      await it.say(reply);
      assert.equal(it.held(1).places.to, to);
      const answer = it.held(1).trail.findLast(({ field, about }) => about && (field === "to" || field === "route"));
      assert.deepEqual([answer.why, answer.source.message, answer.about.message], [why, reply, "My Akasa flight was to Kochi"]);
    }
  });

  test("the problem they picked from Haq's list", async () => {
    const it = await flights("en-IN", "akasa", "spice");
    await it.say("They refused", () => ({ case: "unclear", status: "refused", statusQuote: "They refused" }));
    await it.say("1");
    assert.deepEqual([last(it, 2, "case").why, last(it, 2, "case").to, last(it, 2, "case").source.message], ["answered", 2, "1"]);
    assert.equal(last(it, 2, "status").source.message, "They refused");
    assert.equal(it.held(1).trail.some(({ field }) => field === "case"), false);
  });

  test("an inference never replaces what they said or confirmed", async () => {
    const it = chat("hi-IN");
    await it.say("Akasa ne 6 ghante pehle flight cancel kar di", {}, akasa);
    await it.say("haan"); // confirmed
    const notice = JSON.stringify(it.held(1).facts.notice);
    await it.say("Akasa refused my claim", () => ({ status: "refused", statusQuote: "Akasa refused my claim" })); // stated
    for (const status of ["resolved", "complained", "acknowledged", "no_reply"]) {
      await it.say("Bahut ajeeb log hain", () => ({ status, statusQuote: "words that are not there" }), () => ({ ...LABELS.passenger, noticeQuote: "20 din pehle", airlineQuote: "IndiGo", causeQuote: "kohra" }));
      const now = it.held(1);
      assert.deepEqual([now.status, now.event, now.details.airline.value, now.resolved, now.causeUnclear, JSON.stringify(now.facts.notice)], ["refused", "cancelled", "akasa", false, null, notice], status);
    }
    assert.ok(it.held(1).trail.some(({ why, basis }) => why === "pending" && basis === "inferred"), "what was inferred is on record as a question");
  });

  test("an ambiguous time does not touch one they gave", async () => {
    const it = await flights("en-IN", "akasa");
    const before = identity(it, 1);
    await it.say("Akasa cancelled my flight two hours earlier", () => ({ case: "1" }), akasa);
    assert.equal(identity(it, 1), before);
  });
});

test("a saved record with words that are not in the message is refused", () => {
  const question = "Akasa refused but SpiceJet paid me";
  const part = (more) => ({ case: 1, text: "Akasa refused", at: [[0, 13]], quotes: { cancelledBy: null, event: null }, ...more });
  const entry = (one) => [{ id: "a", question, record: { case: null, quotes: {}, parts: [one, { ...part(), case: 2, text: "SpiceJet paid me", at: [[18, 34]] }] } }];
  assert.equal(isRecord(entry(part())[0].record), true);
  assert.ok(parseHistory(entry(part())));
  for (const wrong of [{ at: [[0, 12]] }, { at: [[1, 14]] }, { at: [[0, 999]] }, { at: [] }, { at: "0-13" }, { text: "Akasa agreed" }]) assert.equal(parseHistory(entry(part(wrong))), null, JSON.stringify(wrong));
});
