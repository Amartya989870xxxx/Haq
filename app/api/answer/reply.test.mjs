// Run with: node --test app/api/answer/reply.test.mjs
// Follow-ups about a problem Haq has already explained: the latest message decides the reply.
// Sarvam is replaced by a fake, so these cost nothing and check our code, not the model.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { buildCase } from "../../../lib/case.ts";
import { addTurn, isAnswer, newConversation, parseConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { AIRLINES } from "../../../lib/register/contacts.ts";
import { POST } from "./route.ts";

const realFetch = globalThis.fetch;
const realError = console.error;
let calls;
beforeEach(() => {
  process.env.SARVAM_API_KEY = "test-key";
  process.env.HAQ_UNREVIEWED_RULES = "local";
  console.error = () => {};
  calls = 0;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.error = realError;
});

const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said" };
const says = (status, statusQuote, more = {}) => ({ ...SAME, status, statusQuote, ...more });
const wants = (what, more = {}) => ({ ...SAME, wants: what, ...more });

// The model also labels what happened. Unless a test gives the label, it follows cancelledBy.
const labelled = (reply) => ({ event: reply.cancelledBy === "airline" ? "flight_cancelled" : null, ...reply });
function chat(languageCode = "en-IN") {
  let conversation = newConversation();
  let n = 0;
  const ask = async (id, question, quotes, about) => {
    globalThis.fetch = async (_url, init) => {
      calls++;
      const isUnderstanding = JSON.parse(init.body).messages[0].content.includes('"happened"');
      return Response.json({ choices: [{ message: { content: JSON.stringify(isUnderstanding ? about : labelled({ cancelledBy: null, ...quotes })) } }] });
    };
    const body = JSON.stringify({ question, languageCode, history: previousMessages(conversation, id), taken: takenCases(conversation, id) });
    const res = await POST(new Request("http://test/api/answer", { method: "POST", body }));
    assert.equal(res.status, 200, question);
    const answer = await res.json();
    assert.ok(isAnswer(answer), `the page can show it: ${JSON.stringify(answer)}`);
    conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", failure: undefined, answer } : turn)) };
    return answer;
  };
  return {
    async say(question, about = SAME, quotes = {}) {
      const id = `t${++n}`;
      conversation = addTurn(conversation, { id, question, language: "en", status: "answering" });
      return ask(id, question, quotes, about);
    },
    fail(question) {
      conversation = addTurn(conversation, { id: `t${++n}`, question, language: "en", status: "failed", failure: "answerFailed" });
      return `t${n}`;
    },
    retry: (id, about = SAME, quotes = {}) => ask(id, conversation.turns.find((turn) => turn.id === id).question, quotes, about),
    get: () => conversation,
    held: (id = 1) => buildCase(previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end"), id),
  };
}

const LATE = { cancelledBy: "airline", cancelQuote: "cancelled my flight", noticeQuote: "3 hours before departure", durationQuote: "2 hour flight" };
async function start(airline = "IndiGo", language) {
  const it = chat(language);
  const first = await it.say(`${airline} cancelled my flight 3 hours before departure. It was a 2 hour flight.`, SAME, LATE);
  assert.equal(first.covered, true);
  calls = 0;
  return it;
}
const all = (answer) => JSON.stringify(answer.reply ?? answer);
const text = (answer) => answer.reply.text.join(" ");
const EMAILED = says("complained", "I emailed IndiGo", { reached: "airline", reachedQuote: "I emailed IndiGo" });

describe("contacts", () => {
  test("asking for the number gives the first step only, without the rights again", async () => {
    const it = await start();
    const a = await it.say("Give me the complaint number", wants("contact"));
    assert.deepEqual(a.reply.contact, { airline: "indigo", stage: "first" });
    assert.match(text(a), /^A complaint to IndiGo starts here\./);
    assert.match(text(a), /The Nodal Officer comes after this step, not before it/);
    assert.doesNotMatch(all(a), /₹|compensation|refund/i);
    assert.equal(a.reply.letter, undefined);
  });

  test("each airline leads to its own contact", async () => {
    for (const { id, name } of AIRLINES) {
      const a = await (await start(name)).say("Who do I complain to?", wants("contact"));
      assert.deepEqual(a.reply.contact, { airline: id, stage: "first" }, name);
    }
  });

  test("asking for the nodal officer first still gives the first step", async () => {
    const it = await start();
    // The model wrongly says they already wrote to one. Their words only ask about one.
    const a = await it.say("What is the nodal officer's email?", wants("contact", { reached: "nodal", reachedQuote: "nodal officer's email" }));
    assert.equal(a.reply.contact.stage, "first");
    assert.doesNotMatch(all(a), /nodalofficer@|appellate/);
  });

  test("without an airline Haq asks, and a bare name is enough without Sarvam", async () => {
    const it = await start("The airline");
    const a = await it.say("complaint number kya hai", wants("contact"));
    assert.match(text(a), /^Which airline was it\?.*IndiGo, Air India, Air India Express, Akasa Air, SpiceJet, Star Air, FLY91\./);
    assert.deepEqual([a.reply.contact, a.record.asks], [undefined, "airline"]);
    calls = 0;
    assert.deepEqual((await it.say("It was SpiceJet.")).reply.contact, { airline: "spicejet", stage: "first" });
    assert.equal(calls, 0);
  });

  test("an airline Haq has no contact for gets none, not a guess", async () => {
    const it = await start("The airline");
    await it.say("Give me their number", wants("contact"));
    for (const about of [SAME, { ...SAME, case: "unclear" }]) {
      const a = await it.say("Emirates", about);
      assert.match(text(a), /no confirmed contact for that airline, so I won’t guess/);
      assert.equal(a.reply.contact, undefined);
      assert.doesNotMatch(all(a), /@|\d{5}/);
    }
  });

  test("two airlines in one problem are asked about, and the answer settles it", async () => {
    const it = await start();
    await it.say("Air India had seats that day");
    assert.match(text(await it.say("Who do I contact?", wants("contact"))), /^Which airline was it\?/);
    assert.deepEqual((await it.say("IndiGo")).reply.contact, { airline: "indigo", stage: "first" });
  });
});

describe("explanations", () => {
  test("why this amount: the bands, their own words, and the source", async () => {
    const a = await (await start()).say("Why only ₹7,500?", wants("explanation", { topic: "amount" }));
    assert.match(text(a), /₹5,000 for up to 1 hour, ₹7,500 for more than 1 and up to 2 hours, and ₹10,000 for longer/);
    assert.match(text(a), /You wrote “2 hour flight”\. The compensation is ₹7,500 or booked one-way basic fare/);
    assert.match(a.reply.source, /paragraph 3\.3\.2/);
    assert.equal(a.reply.reviewed, false);
    assert.equal(a.reply.letter, undefined);
  });

  test("why the rule applies, and in which order to complain", async () => {
    const it = await start();
    const a = await it.say("Why does this apply to me?", wants("explanation", { topic: "rule" }));
    assert.match(text(a), /You wrote “3 hours before departure”\. You were not told at least 24 hours before departure\./);
    const b = await it.say("What is a nodal officer?", wants("explanation", { topic: "process" }));
    assert.equal(b.reply.steps.length, 4);
    assert.doesNotMatch(all(b), /₹|@/);
  });

  test("no amount is explained when none is due", async () => {
    for (const [extra, quotes, reason] of [
      ["Fog", { ...LATE, causeQuote: "because of fog" }, /beyond the airline's control/],
      ["Early", { ...LATE, noticeQuote: "5 days before" }, /does not add compensation/],
    ]) {
      const it = chat();
      await it.say("IndiGo cancelled my flight 3 hours before departure because of fog, 5 days before. It was a 2 hour flight.", SAME, quotes);
      const a = await it.say("Why?", wants("explanation", { topic: "amount" }));
      assert.match(text(a), reason, extra);
      assert.doesNotMatch(text(a), /₹/, extra);
    }
  });
});

describe("letters", () => {
  test("a letter is a draft with what they said, and never claims to be sent", async () => {
    const it = await start();
    const a = await it.say("Add my flight number, 6E 123. PNR is ABC123");
    assert.match(a.reply.letter.text, /My flight 6E123 on \[date\], PNR ABC123, was cancelled/);
    assert.match(text(a), /This is only a draft\. Haq has not sent it to anyone\./);
    const b = await it.say("Write the complaint", wants("letter"));
    assert.deepEqual([b.reply.letter.stage, b.reply.letter.airline], ["first", "indigo"]);
    assert.match(b.reply.letter.text, /6E123/);
    assert.match(b.reply.letter.text, /₹7,500/);
    assert.doesNotMatch(all(b), /has been (sent|submitted|filed)/i);
  });

  test("a detail said in two ways stays blank", async () => {
    const it = await start();
    await it.say("Flight 6E 123");
    await it.say("6E 456 was the flight");
    assert.match((await it.say("Letter please", wants("letter"))).reply.letter.text, /My flight \[flight number\]/);
  });

  test("a corrected fact changes the letter, and the change is said", async () => {
    const it = await start();
    const a = await it.say("Actually it was a 3 hour flight, redo the letter", wants("letter"), { durationQuote: "3 hour flight" });
    assert.match(text(a), /^I changed “2 hour flight” to “3 hour flight”/);
    assert.match(a.reply.letter.text, /₹10,000/);
  });
});

describe("what the airline did", () => {
  test("a refusal does not skip the first step: Haq asks, and no leads back to it", async () => {
    const it = await start();
    const a = await it.say("They refused", says("refused", "They refused"));
    assert.match(text(a), /^I’ve noted|^Did you already complain to IndiGo/);
    assert.deepEqual([a.reply.contact, a.reply.letter, a.record.asks], [undefined, undefined, "complained"]);
    calls = 0;
    const b = await it.say("no");
    assert.equal(calls, 0);
    assert.deepEqual(b.reply.contact, { airline: "indigo", stage: "first" });
    assert.match(text(b), /The first step is a complaint to the airline itself/);
    assert.equal(it.held().stage, "first");
  });

  test("yes opens the Nodal Officer, with a letter that says what happened", async () => {
    for (const reply of ["yes", "हाँ", "হ্যাঁ", "haan"]) {
      const it = await start();
      await it.say("They refused", says("refused", "They refused"));
      const a = await it.say(reply);
      assert.deepEqual(a.reply.contact, { airline: "indigo", stage: "nodal" }, reply);
      assert.equal(a.reply.letter.stage, "nodal");
      assert.match(a.reply.letter.text, /I have already complained to IndiGo\. My case or reference number is \[case or reference number\]\.\n\nThe airline refused my request\./);
      assert.match(a.reply.letter.text, /as the Nodal Officer and answer me in writing/);
      assert.doesNotMatch(all(a), /appellate/i);
    }
  });

  test("the request made before Haq's question is the one answered", async () => {
    const it = await start("The airline");
    await it.say("They refused, who do I email now?", says("refused", "They refused", { wants: "contact" }));
    assert.match(text(await it.say("yes")), /^Which airline was it/);
    const a = await it.say("IndiGo");
    assert.deepEqual(a.reply.contact, { airline: "indigo", stage: "nodal" });
    assert.equal(a.reply.letter, undefined, "they asked who to email, not for a letter");
  });

  test("steps open one at a time, up to AirSewa", async () => {
    const it = await start();
    const a = await it.say("I emailed IndiGo", EMAILED);
    assert.match(text(a), /noted that you have complained.*no confirmed time limit/);
    assert.equal(a.reply.contact, undefined);
    const seen = [];
    seen.push((await it.say("No reply for a month, now what?", says("no_reply", "No reply for a month", { wants: "next_step" }))).reply.contact.stage);
    assert.equal(it.held().stage, "nodal");
    // Said again without having written to the officer: nothing is skipped.
    seen.push((await it.say("Still no reply", says("no_reply", "Still no reply"))).reply.contact.stage);
    seen.push((await it.say("The nodal officer refused too", says("refused", "refused", { reached: "nodal", reachedQuote: "The nodal officer refused" }))).reply.contact.stage);
    seen.push((await it.say("The appellate authority said no", says("refused", "said no", { reached: "appellate", reachedQuote: "The appellate authority said no" }))).reply.contact.stage);
    assert.deepEqual(seen, ["nodal", "nodal", "appellate", "airsewa"]);
    const { letter } = (await it.say("Write it", wants("letter"))).reply;
    assert.equal(letter.stage, "airsewa");
    assert.match(letter.text, /I then wrote to the Nodal Officer, but.*\n\nI also wrote to the Appellate Authority/);
  });

  test("a complaint made only after the refusal has to be answered first", async () => {
    const it = await start();
    await it.say("They refused at the airport", says("refused", "They refused at the airport"));
    await it.say("I emailed IndiGo just now", EMAILED);
    assert.equal(it.held().stage, "first");
    assert.equal((await it.say("Who next?", wants("contact"))).reply.contact.stage, "first");
  });

  test("an airline with no officer on its website goes on to AirSewa, and says why", async () => {
    const it = await start("FLY91");
    await it.say("I emailed them", says("complained", "I emailed them", { reached: "airline", reachedQuote: "I emailed them" }));
    const a = await it.say("They refused", says("refused", "They refused"));
    assert.match(text(a), /I found no Nodal Officer on the website of FLY91/);
    assert.deepEqual(a.reply.contact, { airline: "fly91", stage: "airsewa" });
  });

  test("offers: one or the other, and nothing about what follows accepting", async () => {
    const it = await start();
    const a = await it.say("They offered me another flight", says("offered_flight", "offered me another flight"));
    assert.match(text(a), /either an alternate flight that you accept, or a full ticket refund plus compensation.*in writing before you accept.*can’t yet say/);
    const b = await it.say("They offered a refund", says("offered_refund", "offered a refund"));
    assert.match(text(b), /noted that the airline offered a refund/);
  });

  test("a refund is noted, and the problem is settled only once they say that nothing is left", async () => {
    const it = await start();
    const paid = await it.say("Got my money back, thank you", says("resolved", "Got my money back"));
    assert.match(text(paid), /^I’ve noted that money has reached you.*still outstanding/);
    assert.equal(it.held().resolved, false);
    const a = await it.say("no");
    assert.match(text(a), /^Good, I’ve noted that this is settled/);
    assert.doesNotMatch(all(a), /₹|@|letter/i);
    assert.equal(it.held().resolved, true);
    await it.say("I emailed IndiGo", EMAILED);
    assert.equal(it.held().resolved, false);
  });
});

describe("other follow-ups", () => {
  test("what to do now gives steps, not the rights again", async () => {
    const a = await (await start()).say("What should I do now?", wants("next_step"));
    assert.equal(a.covered, false);
    assert.equal(a.reply.steps.length, 3);
    assert.deepEqual(a.reply.contact, { airline: "indigo", stage: "first" });
    assert.doesNotMatch(all(a), /₹/);
  });

  test("evidence fits the case", async () => {
    const it = await start();
    assert.equal((await it.say("What proof do I need?", wants("evidence"))).reply.steps.length, 3);
    await it.say("I missed my connection too", SAME, { missedConnectionQuote: "missed my connection" });
    assert.match(all(await it.say("What proof do I need?", wants("evidence"))), /ticket for the connecting flight/);
  });

  test("a fact that changes the rights brings the full answer back", async () => {
    const a = await (await start()).say("They said it was fog. What now?", wants("next_step"), { causeQuote: "fog" });
    assert.equal(a.covered, true);
    assert.match(a.owed, /beyond the airline's control/);
  });

  test("when it is not clear what they want, Haq asks", async () => {
    const a = await (await start()).say("Hmm, the airport was very crowded");
    assert.match(text(a), /^I’m not sure what you need here.*where to complain, the letter, what to do next.*If this is a different problem, tell me what happened/);
    assert.equal(a.reply.letter, undefined);
  });

  test("a contradiction is settled before the request is answered, and the request is kept", async () => {
    const it = await start();
    const a = await it.say("They told me 5 days before. Who do I call?", wants("contact"), { noticeQuote: "5 days before" });
    assert.match(a.message, /Is “5 days before” correct/);
    const b = await it.say("no");
    assert.match(text(b), /^All right, I kept “3 hours before departure”/);
    assert.deepEqual(b.reply.contact, { airline: "indigo", stage: "first" });
  });

  test("a problem Haq has no rule for gets no airline contact", async () => {
    const it = chat();
    await it.say("My landlord kept my deposit");
    const a = await it.say("Who do I call?", wants("contact"));
    assert.deepEqual([a.covered, a.reply, a.message], [false, undefined, undefined]);
  });

  test("the first message still gets the full answer, even after it failed once", async () => {
    const it = chat();
    it.fail("IndiGo cancelled my flight 3 hours before departure. It was a 2 hour flight.");
    assert.equal((await it.say("Who do I call?", wants("contact"), LATE)).covered, true);
  });
});

describe("languages", () => {
  test("every kind of reply exists in Hindi and Bengali, with the same contacts", async () => {
    for (const [code, script] of [["hi-IN", /[\u0900-\u097f]/], ["bn-IN", /[\u0980-\u09ff]/]]) {
      const it = await start("IndiGo", code);
      const kinds = [
        ["a", wants("contact")], ["b", wants("letter")], ["c", wants("next_step")], ["d", wants("evidence")],
        ["e", wants("explanation", { topic: "amount" })], ["f", wants("explanation", { topic: "process" })], ["g", SAME],
        ["offered another flight", says("offered_flight", "offered another flight")], ["offered refund", says("offered_refund", "offered refund")],
        ["I emailed IndiGo", EMAILED], ["They refused", says("refused", "They refused")], ["got it back", says("resolved", "got it back")],
      ];
      for (const [question, about] of kinds) {
        const { reply } = await it.say(question, about);
        for (const line of [...reply.text, ...(reply.steps ?? [])]) assert.match(line, script, `${code}: ${line}`);
        assert.doesNotMatch(JSON.stringify(reply), /undefined|null,"|\[object/);
      }
    }
  });
});

describe("nothing is lost", () => {
  test("a failed message keeps its place, and adds nothing until it is tried again", async () => {
    const it = await start();
    const failed = it.fail("Actually it was a 3 hour flight");
    assert.match((await it.say("Letter", wants("letter"))).reply.letter.text, /₹7,500/);
    assert.equal(it.get().turns.find(({ id }) => id === failed).question, "Actually it was a 3 hour flight");
    await it.retry(failed, SAME, { durationQuote: "3 hour flight" });
    assert.match((await it.say("Letter again", wants("letter"))).reply.letter.text, /₹10,000/);
  });

  test("a message is not done while Sarvam is down, and is not tried again without end", async () => {
    let tries = 0;
    globalThis.fetch = async () => (tries++, new Response("busy", { status: 429 }));
    const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question: "IndiGo cancelled my flight" }) }));
    assert.deepEqual([res.status, Object.keys(await res.json()), tries], [502, ["error"], 2]);
  });

  test("three problems keep their own airline, facts and step through 150 messages", async () => {
    const it = await start();
    await it.say("6E 123, PNR ABC123");
    await it.say("I emailed IndiGo", EMAILED);
    const fresh = (words) => ({ ...SAME, case: "new", problemQuote: words, happened: "cancellation" });
    await it.say("SpiceJet cancelled my flight 5 days before. It was a 1 hour flight", fresh("SpiceJet cancelled my flight"), { cancelledBy: "airline", noticeQuote: "5 days before", durationQuote: "1 hour flight" });
    await it.say("Air India cancelled my flight 1 hour before. It was a 5 hour flight", fresh("Air India cancelled my flight"), { cancelledBy: "airline", noticeQuote: "1 hour before", durationQuote: "5 hour flight" });
    await it.say("IndiGo refused", says("refused", "IndiGo refused"));
    for (let i = 0; i < 145; i++) await it.say(`Point ${i} about ${["IndiGo", "SpiceJet", "Air India"][i % 3]}`, { ...SAME, case: String((i % 3) + 1) });
    assert.equal(previousMessages(addTurn(it.get(), { id: "z", question: "z", language: "en", status: "answering" }), "z").length, 60);
    const [one, two, three] = [1, 2, 3].map((id) => it.held(id));
    assert.deepEqual([one, two, three].map((c) => [c.airline, c.stage, c.facts.notice.value, c.facts.cap.value]), [["indigo", "nodal", "late", "7,500"], ["spicejet", "first", "oneDay", "5,000"], ["air-india", "first", "late", "10,000"]]);
    const letter = async (id) => (await it.say(`Letter for ${["IndiGo", "SpiceJet", "Air India"][id - 1]}`, wants("letter", { case: id }))).reply.letter;
    const [a, b, c] = [await letter("1"), await letter("2"), await letter("3")];
    assert.match(a.text, /6E123.*PNR ABC123[\s\S]*already complained to IndiGo[\s\S]*₹7,500/);
    assert.doesNotMatch(b.text, /₹|6E123|ABC123|IndiGo/);
    assert.match(c.text, /₹10,000/);
    assert.doesNotMatch(c.text, /6E123|ABC123|IndiGo|7,500/);
  });

  test("a message that fits more than one problem is asked about, whatever the model says", async () => {
    const it = await start();
    await it.say("My landlord kept my deposit", { ...SAME, case: "new", problemQuote: "landlord kept my deposit", happened: "other" });
    await it.say("My bank took money for a failed payment", { ...SAME, case: "new", problemQuote: "bank took money", happened: "other" });
    for (const question of ["What about the other one?", "Which of them should I do first?"]) {
      const a = await it.say(question, wants("next_step"));
      assert.match(a.message, /^Which problem is this about\?.*landlord.*IndiGo/, question);
      assert.equal(a.record.case, null);
    }
    for (const [i, problemQuote] of ["what about the other one?", "the other one"].entries()) {
      const vague = await it.say(`${i} And what about the other one?`, { ...SAME, case: "new", problemQuote, happened: "other" });
      assert.equal(vague.record.case, null, "a question does not open an empty problem");
    }
    await it.say("Which first?", wants("next_step"));
    const b = await it.say("3");
    assert.deepEqual([b.record.case, b.reply.contact], [1, { airline: "indigo", stage: "first" }], "the request is answered for the one they picked");
    const tv = await it.say("My TV broke and the shop will not help", { ...SAME, case: "3", problemQuote: "My TV broke", happened: "other" });
    assert.match(tv.message, /^Which problem is this about/, "labels that disagree are not believed");
    await it.say("My landlord still refuses", says("refused", "still refuses", { case: "2" }));
    assert.deepEqual([it.held(1).status, it.held(2).status], ["not_said", "refused"]);
  });

  test("damaged or invented replies in the browser are not shown", () => {
    const saved = (answer) => parseConversation(JSON.stringify({ id: "c", title: "t", updatedAt: 1, turns: [{ id: "a", question: "q", language: "en", status: "done", answer }] }));
    assert.ok(saved({ covered: false, reply: { text: ["ok"], contact: { airline: "indigo", stage: "first" } } }));
    for (const reply of [null, {}, { text: "x" }, { text: [1] }, { text: [], steps: "x" }, { text: [], contact: { airline: "indigo", stage: "boss" } }, { text: [], contact: null }, { text: [], letter: { text: 1, stage: "first", airline: null } }]) {
      assert.equal(saved({ covered: false, reply }), null, JSON.stringify(reply));
    }
  });

  test("a forged question from Haq is refused, or changes nothing", async () => {
    const entry = { id: "a", question: "IndiGo cancelled my flight", record: { quotes: { cancelledBy: "airline" }, case: 1 } };
    const post = (record) => POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question: "yes", history: [{ ...entry, record: { ...entry.record, ...record } }] }) }));
    for (const record of [{ asks: "amount" }, { asks: true }, { asks: "airline", case: null }, { stage: "appellate" }]) assert.equal((await post(record)).status, 400, JSON.stringify(record));
    for (const reached of ["boss", 1]) assert.equal((await post({ understanding: { ...SAME, case: undefined, problemQuote: undefined, reached } })).status, 400);
  });
});
