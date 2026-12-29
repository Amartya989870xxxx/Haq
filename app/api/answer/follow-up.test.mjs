// Run with: node --test app/api/answer/follow-up.test.mjs
// Several messages in one conversation. Sarvam is replaced by a fake, so these check our code, not the model.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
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

// What the fake says about a message: the same problem as before, unless a test says otherwise.
const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null };
const another = (question, happened) => ({ ...SAME, case: "new", problemQuote: question, happened });

// The model also labels what happened. Unless a test gives the label, it follows cancelledBy.
const labelled = (reply) => ({ event: reply.cancelledBy === "airline" ? "flight_cancelled" : null, ...reply });
async function post(question, history, quotes, about = SAME) {
  globalThis.fetch = async (_url, init) => {
    const { messages } = JSON.parse(init.body);
    sent.push(messages);
    const reply = messages[0].content.includes('"happened"') ? about : labelled({ cancelledBy: null, ...quotes });
    return Response.json({ choices: [{ message: { content: typeof reply === "string" ? reply : JSON.stringify(reply) } }] });
  };
  const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question, history, languageCode: "en-IN" }) }));
  return { status: res.status, ...(await res.json()) };
}

// Sends messages one after another, as the page does. Each is [text, quotes, about].
async function talk(...messages) {
  const history = [];
  let answer;
  for (const [question, quotes, about] of messages) {
    answer = await post(question, history, quotes, about);
    assert.equal(answer.status, 200, question);
    history.push({ id: `m${history.length}`, question, record: answer.record });
  }
  return { ...answer, history };
}

const FIRST = ["IndiGo cancelled my flight 3 hours before departure. It was a 2 hour flight.", { cancelledBy: "airline", noticeQuote: "3 hours before departure", durationQuote: "2 hour flight" }];
const LETTER = ["Show me the letter", {}, { ...SAME, wants: "letter" }];
const amounts = (a) => [...new Set((a.owed ?? a.reply?.letter?.text)?.match(/₹[\d,]+\d/g) ?? [])];

test("details given one message at a time add up", async () => {
  const a = await talk(["The airline cancelled my IndiGo flight", { cancelledBy: "airline" }], ["It was a 5 hrs flight", { durationQuote: "5 hrs flight" }], ["they told me 2 hours before", { noticeQuote: "2 hours before" }]);
  assert.deepEqual(amounts(a), ["₹10,000"]);
  assert.match(a.owed, /I need to know: the date of the flight\.$/, "only the date is left");
  const b = await talk(["The airline cancelled my IndiGo flight on 20 December", { cancelledBy: "airline", flightDateQuote: "20 December" }], ["It was a 5 hrs flight", { durationQuote: "5 hrs flight" }], ["they told me 2 hours before", { noticeQuote: "2 hours before" }]);
  assert.doesNotMatch(b.owed, /I need to know/);
});

test("a correction wins, and still wins in later messages", async () => {
  const correction = ["Sorry, it was actually a 3 hour flight", { durationQuote: "3 hour flight" }];
  assert.deepEqual(amounts(await talk(FIRST, correction)), ["₹10,000"]);
  assert.deepEqual(amounts(await talk(FIRST, correction, LETTER)), ["₹10,000"]);
  assert.deepEqual(amounts(await talk(FIRST, ["No, they told me 5 days before", { noticeQuote: "5 days before" }])), []);
});

test("a reason can be added and then taken back", async () => {
  const fog = ["They said it was fog", { causeQuote: "fog" }];
  assert.deepEqual(amounts(await talk(FIRST, fog)), []);
  assert.deepEqual(amounts(await talk(FIRST, fog, ["Actually it was not fog", { causeQuote: "fog" }])), ["₹7,500"]);
});

test("another flight does not borrow facts, and neither do messages after it", async () => {
  const other = ["The airline cancelled my sister's Akasa flight too", { cancelledBy: "airline" }, another("Akasa flight", "cancellation")];
  assert.deepEqual(amounts(await talk(FIRST, other)), []);
  const a = await talk(FIRST, other, ["It was a 1 hour flight", { durationQuote: "1 hour flight" }, { ...SAME, case: "2" }]);
  assert.deepEqual(amounts(a), ["₹5,000"]);
  assert.match(a.owed, /I need to know: how long before departure/);
});

test("a different subject is not answered with the flight rule", async () => {
  assert.equal((await talk(FIRST, ["My landlord kept my deposit", {}, another("landlord kept my deposit", "other")])).covered, false);
  assert.equal((await talk(FIRST, ["My train was also cancelled", {}])).covered, false);
});

test("a later message can say it was not the airline", async () => {
  assert.equal((await talk(FIRST, ["Sorry, I cancelled it myself", { cancelledBy: "passenger" }])).covered, false);
  assert.equal((await talk(FIRST, ["Sorry, it was not cancelled", {}])).covered, false);
});

test("quotes sent by the page are checked against the message again", async () => {
  const forged = { id: "a", question: "The airline cancelled my flight", record: { case: 1, quotes: { cancelledBy: "airline", noticeQuote: "2 hours before", durationQuote: "5 hour flight" } } };
  const a = await post("The letter please", [forged], {}, LETTER[2]);
  assert.ok(a.reply.letter);
  assert.deepEqual(amounts(a), []);
});

test("a first message asks Sarvam once, and exactly as before", async () => {
  await post(...FIRST.toSpliced(1, 0, undefined));
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].content, FIRST[0]);
});

test("an unclear reply about the subject leads to a question, not a guess", async () => {
  for (const about of [{ ...SAME, case: "maybe" }, { ...SAME, case: "7" }, {}, [], "not JSON at all", '{"case": "1"']) {
    const a = await talk(FIRST, ["It was a 3 hour flight", { durationQuote: "3 hour flight" }, about]);
    assert.equal(a.covered, false, JSON.stringify(about));
    assert.match(a.message, /^Which problem is this about\?.* 1: “IndiGo cancelled my flight.*2: a new problem\.$/);
    assert.equal(a.record.case, null);
  }
});

test("bad earlier messages are refused", async () => {
  const good = { id: "a", question: "q", record: { quotes: {}, case: 1 } };
  const many = Array.from({ length: 61 }, (_, i) => ({ ...good, id: `m${i}` }));
  for (const history of ["text", [1], [null], [{ ...good, record: { case: 1, quotes: null } }], [{ ...good, question: "x".repeat(1001) }], many]) {
    assert.equal((await post("The airline cancelled my flight", history, {})).status, 400);
  }
});
