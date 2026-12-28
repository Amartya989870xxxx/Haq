// Run with: node --test app/api/answer/case.test.mjs
// One grievance over many messages: what is remembered, what is asked, and what is refused.
// Sarvam is replaced by a fake, so these cost nothing and check our code, not the model.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { buildCase, describe, isAcknowledgement, parseHistory } from "../../../lib/case.ts";
import { addTurn, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { readUnderstanding } from "../../../lib/understand.ts";
import { POST } from "./route.ts";

const realFetch = globalThis.fetch;
const realError = console.error;
let sent;
beforeEach(() => {
  process.env.SARVAM_API_KEY = "test-key";
  process.env.HAQ_UNREVIEWED_RULES = "local";
  console.error = () => {};
  sent = [];
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null };
const isUnderstanding = (messages) => messages[0].content.includes('"happened"');

// The model also labels what happened. Unless a test gives the label, it follows cancelledBy.
const labelled = (reply) => ({ event: reply.cancelledBy === "airline" ? "flight_cancelled" : null, ...reply });
// `read` maps a message to the quotes the model would find in it. `about` is the model's label.
function fake(read, about = SAME) {
  globalThis.fetch = async (_url, init) => {
    const { messages } = JSON.parse(init.body);
    sent.push(messages);
    const reply = isUnderstanding(messages) ? about : labelled({ cancelledBy: null, ...(typeof read === "function" ? read(messages[1].content) : read) });
    return Response.json({ choices: [{ message: { content: typeof reply === "string" ? reply : JSON.stringify(reply) } }] });
  };
}
async function request(body) {
  const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ languageCode: "en-IN", ...body }) }));
  return { status: res.status, ...(await res.json()) };
}

// A conversation as the page keeps it, using the page's own code.
function chat() {
  let conversation = newConversation();
  let n = 0;
  return {
    get: () => conversation,
    async say(question, quotes = {}, about) {
      const id = `t${++n}`;
      const turn = { id, question, language: "en", status: "answering" };
      conversation = addTurn(conversation, turn);
      fake(quotes, about);
      const answer = await request({ question, history: previousMessages(conversation, id), taken: takenCases(conversation, id) });
      assert.equal(answer.status, 200, `${question}: ${answer.error}`);
      conversation = { ...conversation, turns: conversation.turns.map((it) => (it.id === id ? { ...it, status: "done", answer } : it)) };
      return answer;
    },
    // Haq could not answer: Sarvam was down, or the network was.
    fail(question) {
      conversation = addTurn(conversation, { id: `t${++n}`, question, language: "en", status: "failed", failure: "answerFailed" });
      return `t${n}`;
    },
    history: () => parseHistory(previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end")),
  };
}

const CANCELLED = ["IndiGo cancelled my flight 6E 203 three hours before departure. PNR ABC123. It was a 2 hour flight.", { cancelledBy: "airline", cancelQuote: "cancelled my flight", noticeQuote: "three hours before departure", durationQuote: "2 hour flight" }];
const FIVE_DAYS = { noticeQuote: "five days before departure" };
const NEW_FLIGHT = (words) => ({ ...SAME, case: "new", problemQuote: words, happened: "cancellation" });
// The letter names only what this case leads to, so it shows which facts Haq is holding.
const LETTER = { ...SAME, wants: "letter" };
const amounts = (a) => [...new Set((a.owed ?? a.reply?.letter?.text)?.match(/₹[\d,]+\d/g) ?? [])];

// ---------- 1 and 2: long conversations ----------

test("the original grievance survives a conversation of 100 messages", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  for (let i = 0; i < 100; i++) await it.say(`What about point ${i}?`);
  const history = it.history();
  assert.equal(history.length, 60);
  assert.equal(history[0].question, CANCELLED[0], "in the person's own words");
  const { facts, details } = buildCase(history, 1);
  assert.equal(facts.notice.quote, "three hours before departure");
  assert.deepEqual([details.airline.value, details.flightNumber.value, details.pnr.value], ["indigo", "6E203", "ABC123"]);
  assert.deepEqual(amounts(await it.say("Show me the letter", {}, LETTER)), ["₹7,500"]);
});

test("facts and corrections from the middle of a long conversation are kept too", async () => {
  const it = chat();
  await it.say("The airline cancelled my flight", { cancelledBy: "airline" });
  await it.say("It was a 2 hour flight", { durationQuote: "2 hour flight" });
  await it.say("They told me 5 days before", { noticeQuote: "5 days before" });
  await it.say("Sorry, it was 3 hours before", { noticeQuote: "3 hours before" });
  for (let i = 0; i < 45; i++) await it.say(`Question ${i}?`);
  for (let i = 0; i < 45; i++) await it.say("thanks");
  assert.deepEqual(amounts(await it.say("Show me the letter", {}, LETTER)), ["₹7,500"]);
});

test("what is sent to Sarvam stays short however long the conversation is", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  for (let i = 0; i < 80; i++) await it.say(`Point ${i} ${"and more words ".repeat(50)}`);
  const last = sent.findLast(isUnderstanding)[1].content;
  assert.ok(last.length < 4500, String(last.length));
  assert.ok(last.includes("IndiGo cancelled my flight 6E 203"));
  assert.ok(last.includes("Point 78") && !last.includes("Point 40 "));
});

// ---------- 3: messages Haq could not answer ----------

test("a message Haq could not answer is still seen by the understanding step", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  it.fail("I already wrote to them on Monday");
  await it.say("What next?");
  const [, { content }] = sent.find(isUnderstanding);
  assert.match(content, /\[not answered\] "I already wrote to them on Monday"/);
});

test("a first message that failed is read again with the next one", async () => {
  const it = chat();
  it.fail(CANCELLED[0]);
  const a = await it.say("What am I owed?", (text) => (text === CANCELLED[0] ? CANCELLED[1] : {}));
  assert.deepEqual(amounts(a), ["₹7,500"]);
  // It is remembered, so it is not read a second time.
  await it.say("And now?");
  assert.equal(sent.length, 5);
});

test("a problem Haq has no rule for is remembered", async () => {
  const it = chat();
  assert.equal((await it.say("My landlord kept my deposit")).covered, false);
  assert.equal(it.history()[0].record.case, 1);
});

// ---------- 4 and 5: contradictions and corrections ----------

test("a different fact without a correction is asked about, and nothing changes until then", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  const a = await it.say("It was cancelled five days before departure", FIVE_DAYS);
  assert.equal(a.covered, false);
  assert.equal(a.message, "Earlier you wrote “three hours before departure”. Now you wrote “five days before departure”. Is “five days before departure” correct? Reply yes or no.");
  assert.equal(buildCase(it.history(), 1).facts.notice.quote, "three hours before departure");
  assert.match((await it.say("What do I do?")).message, /Reply yes or no/, "still open");
});

test("yes records the change and no keeps the first fact, without asking Sarvam", async () => {
  for (const [reply, quote, changed] of [["Yes", "five days before departure", true], ["no", "three hours before departure", false], ["हाँ", "five days before departure", true], ["না", "three hours before departure", false]]) {
    const it = chat();
    await it.say(...CANCELLED);
    await it.say("It was cancelled five days before departure", FIVE_DAYS);
    sent = [];
    const a = await it.say(reply);
    assert.equal(sent.length, 0);
    if (changed) assert.match(a.owed, /^I changed “three hours before departure” to “five days/);
    else assert.deepEqual(a.reply.text, ["All right, I kept “three hours before departure”. Nothing has changed."]);
    const { facts, changes, pending } = buildCase(it.history(), 1);
    assert.deepEqual([facts.notice.quote, pending.length, changes.map(({ how }) => how)], [quote, 0, changed ? ["confirmed"] : []], reply);
    assert.deepEqual(amounts(await it.say("Show me the letter", {}, LETTER)), changed ? [] : ["₹7,500"], reply);
  }
});

test("a clear correction is recorded with both values, and said out loud", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  const a = await it.say("Actually, it was cancelled five days before departure.", FIVE_DAYS);
  assert.deepEqual(amounts(a), []);
  assert.match(a.owed, /^I changed “three hours before departure” to “five days before departure”, as you said\./);
  const { opening, changes } = buildCase(it.history(), 1);
  assert.equal(changes.length, 1);
  assert.deepEqual([changes[0].from.quote, changes[0].to.quote, changes[0].how], ["three hours before departure", "five days before departure", "corrected"]);
  assert.ok(opening.startsWith("IndiGo cancelled my flight 6E 203 three hours before"), "the original words are not touched");
  assert.doesNotMatch(JSON.stringify((await it.say("What now?")).reply), /I changed/, "only said once");
});

test("a number the rule treats the same way is still noticed", async () => {
  const first = ["The airline cancelled my flight 3 hours before departure", { cancelledBy: "airline", noticeQuote: "3 hours before departure" }];
  let it = chat();
  await it.say(...first);
  await it.say("They told me 5 hours before", { noticeQuote: "5 hours before" });
  assert.deepEqual(buildCase(it.history(), 1).unsure, [{ fact: "notice", quotes: ["3 hours before departure", "5 hours before"] }]);
  it = chat();
  await it.say(...first);
  assert.match((await it.say("Sorry, 5 hours before", { noticeQuote: "5 hours before" })).reply.text.join(" "), /^I changed “3 hours before departure” to “5 hours before”.* stays the same\.$/);
});

test("who cancelled is asked about too, and can change both ways", async () => {
  const it = chat();
  assert.equal((await it.say("I cancelled my flight", { cancelledBy: "passenger", cancelQuote: "cancelled my flight" })).covered, false);
  assert.match((await it.say("The airline cancelled my flight", { cancelledBy: "airline", cancelQuote: "airline cancelled my flight" })).message, /Is “airline cancelled my flight” correct/);
  assert.equal((await it.say("yes")).covered, true);
});

// ---------- 6 and 7: separate problems ----------

test("two flights keep their own facts, and the person can go back to the first", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  const second = await it.say("My Air India flight was cancelled too, 1 hour before", { cancelledBy: "airline", noticeQuote: "1 hour before" }, NEW_FLIGHT("Air India flight was cancelled"));
  assert.equal(second.record.case, 2);
  assert.deepEqual(amounts(second), []);
  assert.deepEqual(amounts(await it.say("Show me the letter for the IndiGo one", {}, LETTER)), ["₹7,500"]);
  const [one, two] = [1, 2].map((id) => buildCase(it.history(), id));
  assert.deepEqual([one.details.airline.value, two.details.airline.value, two.facts.cap], ["indigo", "air-india", undefined]);
});

test("a message that could be either is asked about, and the answer decides where it goes", async () => {
  const start = async () => {
    const it = chat();
    await it.say(...CANCELLED);
    const a = await it.say("The flight was cancelled 1 hour before", { cancelledBy: "airline", noticeQuote: "1 hour before" }, { ...SAME, case: "unclear" });
    assert.match(a.message, /^Which problem is this about\?.*1: “IndiGo cancelled my flight.*2: a new problem\.$/);
    sent = [];
    return it;
  };
  let it = await start();
  assert.equal((await it.say("1")).record.case, 1);
  assert.deepEqual(amounts(await it.say("Show me the letter", {}, LETTER)), ["₹7,500"]);
  it = await start();
  const a = await it.say("2");
  assert.equal(sent.length, 0);
  assert.equal(a.record.case, 2);
  assert.deepEqual(amounts(a), [], "the length of the first flight is not borrowed");
  it = await start();
  assert.match((await it.say("ok")).message, /Which problem/);
  assert.equal((await it.say("yes")).record.case, 1, "after an ok, the question is still open");
  assert.equal(buildCase(it.history(), 1).entries.length, 4, "and the message it was about is not lost");
});

test("a correction is still said out loud when Haq first had to ask where it belongs", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  await it.say("Actually it was five days before departure", FIVE_DAYS, { ...SAME, case: "unclear" });
  assert.match((await it.say("1")).owed, /^I changed “three hours before departure” to “five days/);
});

test("a yes that picks a problem does not also settle a fact", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  await it.say("The flight was cancelled five days before departure", { cancelledBy: "airline", ...FIVE_DAYS }, { ...SAME, case: "unclear" });
  assert.match((await it.say("yes")).message, /Is “five days before departure” correct/);
  assert.equal(buildCase(it.history(), 1).pending.length, 1);
});

test("a label that disagrees with the message is not believed", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  assert.match((await it.say("My phone is faulty", {}, { ...SAME, problemQuote: "phone is faulty", happened: "other" })).message, /Which problem/);
  assert.match((await it.say("What do I do?", {}, { ...SAME, case: "new" })).message, /Which problem/);
});

test("a message tried again later does not land in someone else's problem", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  const failed = it.fail("My sister's flight was cancelled");
  await it.say("My Air India flight was cancelled", { cancelledBy: "airline" }, NEW_FLIGHT("Air India flight was cancelled"));
  const conversation = it.get();
  assert.equal(takenCases(conversation, failed), 2);
  fake({ cancelledBy: "airline" }, NEW_FLIGHT("sister's flight was cancelled"));
  const a = await request({ question: "My sister's flight was cancelled", history: previousMessages(conversation, failed), taken: 2 });
  assert.equal(a.record.case, 3);
});

// ---------- 8: what the page sends is not trusted ----------

test("a history with anything unexpected in it is refused before Sarvam is asked", async () => {
  fake({});
  const good = { id: "a", question: "My flight was cancelled", record: { quotes: { cancelledBy: "airline" }, case: 1 } };
  const record = (more) => [{ ...good, record: { ...good.record, ...more } }];
  const bad = {
    "an amount": record({ compensation: "₹50,000" }),
    "an eligibility": record({ eligible: true }),
    "a fact": record({ facts: { notice: "late" } }),
    "a contact on the message": [{ ...good, contact: "x@example.com" }],
    "an unknown quote": record({ quotes: { capQuote: "10,000" } }),
    "a quote that is an object": record({ quotes: { noticeQuote: { value: "late" } } }),
    "a quote that is too long": record({ quotes: { noticeQuote: "x".repeat(1001) } }),
    "case 0": record({ case: 0 }),
    "case 1.5": record({ case: 1.5 }),
    "case as text": record({ case: "1" }),
    "an unknown status": record({ understanding: { ...SAME, case: undefined, status: "won" } }),
    "an outcome": record({ understanding: { happened: "other", wants: "letter", status: "refused", statusQuote: null, outcome: "eligible" } }),
    "a question that is also placed": record({ asked: true }),
    "an answer nobody asked for": record({ settles: true }),
    "the same message twice": [good, good],
    "no question": [{ ...good, question: " " }],
    "a list as a record": [{ ...good, record: [] }],
  };
  for (const [name, history] of Object.entries(bad)) assert.equal((await request({ question: "How much?", history })).status, 400, name);
  for (const taken of [-1, 1.5, "2", 1e9]) assert.equal((await request({ question: "How much?", history: [good], taken })).status, 400);
  assert.equal(sent.length, 0);
});

test("forged quotes, statuses and top-level fields change nothing", async () => {
  fake({});
  const history = [{ id: "a", question: "The airline cancelled my flight", record: { quotes: { cancelledBy: "airline", noticeQuote: "1 hour before", durationQuote: "9 hour flight" }, case: 1, understanding: { happened: "cancellation", wants: "contact", status: "refused", statusQuote: "they refused" } } }];
  fake({}, LETTER);
  const a = await request({ question: "The letter please", history, facts: { cap: "10,000" }, reviewed: true, record: { case: 9 }, stage: "appellate" });
  assert.deepEqual([amounts(a), a.reply.reviewed, a.reply.letter.stage, a.record.case], [[], false, "first", 1]);
  assert.equal(buildCase(history, 1).status, "not_said");
});

// ---------- 9 and 10: what the model sends is not trusted ----------

test("only known words are accepted from the model", () => {
  const read = (more, text = "they refused my refund") => readUnderstanding({ ...SAME, ...more }, text, [1, 2]);
  assert.equal(read({ case: "2" }).label, 2);
  for (const label of ["3", "0", "1 or 2", "", null, true, { id: 1 }, ["1", "2"], "same"]) assert.equal(read({ case: label }).label, "unclear", JSON.stringify(label));
  assert.deepEqual(read({ status: "refused", statusQuote: "refused my refund" }).understanding.status, "refused");
  assert.deepEqual(read({ status: "refused", statusQuote: "they said no" }).understanding.status, "not_said", "words the person never wrote");
  assert.deepEqual(read({ status: "won", statusQuote: "refused" }).understanding.status, "not_said");
  assert.deepEqual(read({ wants: "₹10,000" }).understanding.wants, "nothing_specific");
  assert.deepEqual(read({ problemQuote: "refused my refund", happened: "eligible" }).understanding.happened, "other", "a real quote, but no known kind");
  assert.deepEqual(read({ problemQuote: "never written", happened: "delay" }).understanding.happened, "not_said");
  assert.deepEqual(Object.keys(read({ amount: "₹10,000", eligible: true }).understanding).sort(), ["happened", "reached", "reachedQuote", "statusQuote", "status", "topic", "wants"].sort());
});

test("a broken reply leads to a question, without asking again and again", async () => {
  for (const reply of ["", "sorry, I cannot", "[]", "null", '"1"', '{"case":', "{}"]) {
    const it = chat();
    await it.say(...CANCELLED);
    sent = [];
    assert.match((await it.say("And then?", {}, reply)).message, /Which problem/, reply);
    assert.equal(sent.length, 2, reply);
  }
});

test("when Sarvam is down the number of calls is limited", async () => {
  let calls = 0;
  globalThis.fetch = async () => (calls++, new Response("down", { status: 503 }));
  const history = [{ id: "a", question: CANCELLED[0], record: { quotes: CANCELLED[1], case: 1 } }];
  assert.equal((await request({ question: "What now?", history })).status, 502);
  assert.equal(calls, 4);
});

// ---------- 11: replies that need no model ----------

test("thanks and okay are answered without Sarvam, in three languages", async () => {
  for (const text of ["Thanks!", "ok", "Okay, thank you.", "धन्यवाद", "ठीक है।", "theek hai", "ধন্যবাদ", "ঠিক আছে", "👍"]) {
    const it = chat();
    await it.say(...CANCELLED);
    sent = [];
    const a = await it.say(text);
    assert.equal(sent.length, 0, text);
    assert.match(a.message, /^You’re welcome/);
    assert.deepEqual(amounts(await it.say("Show me the letter", {}, LETTER)), ["₹7,500"], "and nothing is forgotten");
  }
});

test("a message with anything more in it is not taken for a thank you", () => {
  for (const text of ["Thanks, but it was 5 days before", "ok what next", "Is it ok?", "no thanks to IndiGo", "ठीक है, अब क्या करूँ?", "ধন্যবাদ, এখন কী করব?", "5 hours", "?", "..."]) {
    assert.equal(isAcknowledgement(text), false, text);
  }
});

test("asking the same thing again uses what is already known", async () => {
  const it = chat();
  await it.say(...CANCELLED);
  sent = [];
  assert.deepEqual(amounts(await it.say(CANCELLED[0])), ["₹7,500"]);
  assert.equal(sent.length, 0);
});

// ---------- What is kept apart ----------

test("the model's reading never becomes a fact", async () => {
  const it = chat();
  await it.say("My flight is delayed");
  await it.say("What now for the delayed flight?", {}, { ...SAME, problemQuote: "delayed flight", happened: "cancellation" });
  const { facts, entries } = buildCase(it.history(), 1);
  assert.deepEqual(facts, {});
  assert.equal(entries[1].record.understanding.happened, "cancellation");
  assert.match(describe(it.history()), /could not answer it/);
});
