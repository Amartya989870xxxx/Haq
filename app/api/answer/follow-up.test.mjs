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

async function post(question, previous, quotes, about = "this flight") {
  globalThis.fetch = async (_url, init) => {
    const { messages } = JSON.parse(init.body);
    sent.push(messages);
    const reply = messages[0].content.includes('{"about"') ? { about } : { cancelledBy: null, ...quotes };
    return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
  };
  const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question, previous, languageCode: "en-IN" }) }));
  return { status: res.status, ...(await res.json()) };
}

// Sends messages one after another, as the page does. Each is [text, quotes, about].
async function talk(...messages) {
  const previous = [];
  let answer;
  for (const [question, quotes, about] of messages) {
    answer = await post(question, previous, quotes, about);
    if (answer.covered) previous.push({ question, quotes: answer.quotes, follows: answer.follows });
  }
  return answer;
}

const FIRST = ["The airline cancelled my flight 3 hours before departure. It was a 2 hour flight.", { cancelledBy: "airline", noticeQuote: "3 hours before departure", durationQuote: "2 hour flight" }];
const amounts = (a) => [...new Set(a.owed.match(/₹[\d,]+\d/g) ?? [])];

test("details given one message at a time add up", async () => {
  const a = await talk(["My flight was cancelled", { cancelledBy: "airline" }], ["It was a 5 hrs flight", { durationQuote: "5 hrs flight" }], ["they told me 2 hours before", { noticeQuote: "2 hours before" }]);
  assert.deepEqual(amounts(a), ["₹10,000"]);
  assert.doesNotMatch(a.owed, /I need to know/);
});

test("a correction wins, and still wins in later messages", async () => {
  const correction = ["Sorry, it was actually a 3 hour flight", { durationQuote: "3 hour flight" }];
  assert.deepEqual(amounts(await talk(FIRST, correction)), ["₹10,000"]);
  assert.deepEqual(amounts(await talk(FIRST, correction, ["What should I do now?", {}])), ["₹10,000"]);
  assert.deepEqual(amounts(await talk(FIRST, ["No, they told me 5 days before", { noticeQuote: "5 days before" }])), []);
});

test("a reason can be added and then taken back", async () => {
  const fog = ["They said it was fog", { causeQuote: "fog" }];
  assert.deepEqual(amounts(await talk(FIRST, fog)), []);
  assert.deepEqual(amounts(await talk(FIRST, fog, ["Actually it was not fog", { causeQuote: "fog" }])), ["₹7,500"]);
});

test("another flight does not borrow facts, and neither do messages after it", async () => {
  const other = ["My sister's flight was cancelled too", { cancelledBy: "airline" }, "another flight"];
  assert.deepEqual(amounts(await talk(FIRST, other)), []);
  const a = await talk(FIRST, other, ["It was a 1 hour flight", { durationQuote: "1 hour flight" }]);
  assert.deepEqual(amounts(a), ["₹5,000"]);
  assert.match(a.owed, /I need to know: how long before departure/);
});

test("a different subject is not answered with the flight rule", async () => {
  assert.equal((await talk(FIRST, ["My landlord kept my deposit", {}, "something else"])).covered, false);
  assert.equal((await talk(FIRST, ["My train was also cancelled", {}])).covered, false);
});

test("a later message can say it was not the airline", async () => {
  assert.equal((await talk(FIRST, ["Sorry, I cancelled it myself", { cancelledBy: "passenger" }])).covered, false);
  assert.equal((await talk(FIRST, ["Sorry, it was not cancelled", {}])).covered, false);
});

test("quotes sent by the page are checked against the message again", async () => {
  const forged = { question: "My flight was cancelled", quotes: { cancelledBy: "airline", noticeQuote: "2 hours before", durationQuote: "5 hour flight" }, follows: false };
  assert.deepEqual(amounts(await post("What can I do?", [forged], {})), []);
});

test("a first message asks Sarvam once, and exactly as before", async () => {
  await post(...FIRST.toSpliced(1, 0, undefined));
  assert.equal(sent.length, 1);
  assert.equal(sent[0][1].content, FIRST[0]);
});

test("an unclear reply about the subject is an error, not a guess", async () => {
  const previous = [{ question: FIRST[0], quotes: FIRST[1], follows: false }];
  assert.equal((await post("It was a 3 hour flight", previous, { durationQuote: "3 hour flight" }, "maybe")).status, 502);
});

test("bad earlier messages are refused", async () => {
  const good = { question: "q", quotes: {}, follows: true };
  for (const previous of ["text", [1], [null], [{ ...good, quotes: null }], [{ ...good, question: "x".repeat(1001) }], Array(21).fill(good)]) {
    assert.equal((await post("My flight was cancelled", previous, {})).status, 400);
  }
});
