// Run with: node --test app/api/answer/flight.test.mjs
// Which events the cancellation rule covers, which flights, which dates, and which problem a message
// belongs to. Sarvam is replaced by a fake. Several tests make the fake wrong on purpose.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { buildCase } from "../../../lib/case.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { originOf, readDetails, readOrigin } from "../../../lib/details.ts";
import { readEvent } from "../../../lib/facts.ts";
import { POST } from "./route.ts";

const realFetch = globalThis.fetch;
const realError = console.error;
const realNow = Date.now;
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
  Date.now = realNow;
});

const SAME = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said" };
const wants = (what, more = {}) => ({ ...SAME, wants: what, ...more });
const CANCELLED = { event: "flight_cancelled", cancelledBy: "airline" };

function chat(languageCode = "en-IN") {
  let conversation = newConversation();
  let n = 0;
  return {
    async say(question, quotes = {}, about = SAME) {
      const id = `t${++n}`;
      conversation = addTurn(conversation, { id, question, language: "en", status: "answering" });
      globalThis.fetch = async (_url, init) => {
        calls++;
        const reply = JSON.parse(init.body).messages[0].content.includes('"happened"') ? about : { cancelledBy: null, event: null, ...quotes };
        return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
      };
      const body = JSON.stringify({ question, languageCode, history: previousMessages(conversation, id), taken: takenCases(conversation, id) });
      const res = await POST(new Request("http://test/api/answer", { method: "POST", body }));
      assert.equal(res.status, 200, question);
      const answer = await res.json();
      assert.ok(isAnswer(answer), JSON.stringify(answer));
      conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)) };
      return answer;
    },
    held: (id = 1) => buildCase(previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end"), id),
  };
}
const first = (question, quotes, languageCode) => chat(languageCode).say(question, quotes);
const text = (a) => a.owed ?? a.message ?? a.reply?.text.join(" ") ?? "";
const claims = /₹|compensation is|ticket refund|मुआवज़ा दें|ক্ষতিপূরণ দিন/;
// Nothing in the reply says that something is owed, and there is no claim letter.
function assertNoClaim(a, note) {
  assert.equal(a.covered, false, note);
  assert.equal(a.reply?.letter, undefined, note);
  assert.doesNotMatch(text(a), claims, note);
}

describe("what was cancelled", () => {
  test("a cancelled meal is not a cancelled flight, even when the model says so", async () => {
    for (const [question, cancelledThing] of [
      ["IndiGo cancelled my meal on the flight", "my meal"], ["My flight meal was cancelled", "My flight meal"], ["The airline cancelled my seat upgrade", "my seat upgrade"],
      ["एयरलाइन ने मेरा खाना कैंसिल कर दिया", "मेरा खाना"], ["फ्लाइट का खाना रद्द हो गया", "फ्लाइट का खाना"], ["এয়ারলাইন আমার খাবার বাতিল করেছে", "আমার খাবার"],
      ["IndiGo ne mera khana cancel kar diya", "mera khana"], ["Flight ka khana cancel ho gaya", "Flight ka khana"],
    ]) {
      const right = await first(question, { event: "something_else_cancelled", cancelledBy: "airline", cancelledThing });
      assertNoClaim(right, question);
      assert.match(right.message, /only for a cancelled flight/);
      const wrong = await first(question, { ...CANCELLED, cancelledThing });
      assertNoClaim(wrong, question);
      assert.deepEqual([wrong.message, wrong.record.asks], ["Did the airline cancel the flight itself? Reply yes or no.", "cancelled"], question);
    }
  });

  test("a flight cancelled along with other things still counts", async () => {
    for (const [question, cancelledThing] of [
      ["They cancelled my IndiGo flight to Goa", "my IndiGo flight to Goa"], ["They cancelled the flight and gave no meal", "the flight"], ["IndiGo cancelled our 7 pm flight", "our 7 pm flight"],
      ["IndiGo cancelled 6E 203", "6E 203"], ["एयरलाइन ने मेरी फ्लाइट रद्द कर दी", "मेरी फ्लाइट"], ["IndiGo ने दिल्ली की फ्लाइट कैंसिल कर दी", "दिल्ली की फ्लाइट"], ["এয়ারলাইন আমার ফ্লাইট বাতিল করেছে", "আমার ফ্লাইট"],
      ["Airline ne meri flight radd kar di", "meri flight"], ["IndiGo ne meri flight cancel kar di", "meri flight"], ["Flight delayed for 5 hours and then they cancelled it", "Flight"],
    ]) assert.equal((await first(question, { ...CANCELLED, cancelledThing })).covered, true, question);
    // The same without a word for who did it: the rule is explained as a condition, and Haq asks. "Yes" gives the answer.
    for (const [question, cancelledThing, yes] of [
      ["The flight was cancelled and they gave no meal", "The flight", "yes"], ["Our 7 pm flight was cancelled", "Our 7 pm flight", "yes"], ["6E 203 cancelled, IndiGo", "6E 203", "yes"],
      ["मेरी फ्लाइट रद्द हो गई", "मेरी फ्लाइट", "हाँ"], ["दिल्ली की फ्लाइट कैंसिल हो गई", "दिल्ली की फ्लाइट", "हाँ"], ["আমার ফ্লাইট বাতিল হয়েছে", "আমার ফ্লাইট", "হ্যাঁ"],
      ["Meri flight radd ho gayi", "Meri flight", "haan"], ["Meri flight cancel ho gayi", "Meri flight", "haan"], ["Flight delayed for 5 hours and then cancelled", "Flight", "yes"],
    ]) {
      const it = chat();
      const asked = await it.say(question, { ...CANCELLED, cancelledThing });
      assert.deepEqual([asked.covered, asked.record.asks, /₹/.test(JSON.stringify(asked)), asked.reply?.letter], [false, "cancelled", false, undefined], question);
      assert.equal((await it.say(yes)).covered, true, question);
    }
  });

  test("a flight that may be cancelled is not a cancelled flight", async () => {
    for (const question of [
      "Will my flight be cancelled tomorrow?", "My flight might get cancelled because of fog", "The airline may cancel my flight", "What if my flight is cancelled?", "I heard the flight is going to be cancelled",
      "क्या मेरी फ्लाइट कल रद्द हो सकती है?", "मेरी फ्लाइट कैंसिल हो जाएगी क्या", "আমার ফ্লাইট বাতিল হতে পারে", "আমার ফ্লাইট কি বাতিল হবে?", "Meri flight cancel ho sakti hai kya", "Meri flight kal cancel ho jayegi kya",
    ]) {
      const right = await first(question, { event: "flight_may_be_cancelled" });
      assertNoClaim(right, question);
      assert.match(right.message, /already cancelled/);
      const wrong = await first(question, CANCELLED);
      assertNoClaim(wrong, question);
      assert.equal(wrong.record.asks, "cancelled", question);
    }
  });

  test("a delay and denied boarding get their own explanation, not the cancellation rule", async () => {
    for (const [question, event, words] of [
      ["My flight was delayed by 7 hours", "flight_delayed", /A delay is not a cancellation/], ["Flight 7 ghante late thi", "flight_delayed", /A delay is not/],
      ["They did not let me board, the flight was overbooked", "boarding_denied", /refused boarding is not a cancellation/], ["मुझे बोर्डिंग नहीं करने दी", "boarding_denied", /refused boarding/],
    ]) {
      const a = await first(question, { event });
      assertNoClaim(a, question);
      assert.match(a.message, words);
      assertNoClaim(await first(question, { ...CANCELLED, cancelQuote: question }), `${question}, mislabelled`);
    }
    for (const [code, script] of [["hi-IN", /[\u0900-\u097f]/], ["bn-IN", /[\u0980-\u09ff]/]]) for (const event of ["flight_delayed", "boarding_denied", "flight_may_be_cancelled", "something_else_cancelled"]) assert.match((await first("flight", { event }, code)).message, script);
  });

  test("when the label and the words disagree, or the model gives none, Haq asks", async () => {
    for (const quotes of [{ event: "flight_delayed" }, { event: null }, { event: undefined }, { event: "nonsense" }]) {
      const a = await first("My flight was cancelled", { ...quotes, cancelledBy: "airline" });
      assert.deepEqual([a.covered, a.record.asks], [false, "cancelled"], JSON.stringify(quotes));
    }
    assert.equal((await first("My flight was called off", { ...CANCELLED, cancelQuote: "called off" })).record.asks, "cancelled");
    assert.equal((await first("The airline called off my flight", { ...CANCELLED, cancelQuote: "called off my flight" })).covered, true, "who did it and what they did are both said");
  });

  test("yes and no settle it without Sarvam", async () => {
    for (const [reply, covered] of [["yes", true], ["हाँ", true], ["হ্যাঁ", true], ["haan", true], ["no", false], ["नहीं", false], ["না", false]]) {
      const it = chat();
      await it.say("My flight was called off 3 hours before departure", { ...CANCELLED, noticeQuote: "3 hours before departure" });
      calls = 0;
      const a = await it.say(reply);
      assert.deepEqual([a.covered, calls], [covered, 0], reply);
      if (covered) assert.match(a.owed, /not told at least 24 hours/);
    }
  });

  test("a feared cancellation that then happens is answered", async () => {
    const it = chat();
    await it.say("Will my IndiGo flight be cancelled?", { event: "flight_may_be_cancelled" });
    assert.equal((await it.say("Now the flight has been cancelled", CANCELLED)).record.asks, "cancelled", "nothing says who cancelled it");
    assert.equal((await it.say("yes")).covered, true);
  });

  test("taking the cancellation back takes the claim back", async () => {
    const it = chat();
    await it.say("The airline cancelled my flight 3 hours before departure", { ...CANCELLED, noticeQuote: "3 hours before departure" });
    assertNoClaim(await it.say("Sorry, it was only delayed", { event: "flight_delayed" }));
    assertNoClaim(await it.say("Give me the letter", {}, wants("letter")));
  });

  test("records from before the label existed are still read", () => {
    assert.equal(readEvent("The airline cancelled my flight", { cancelledBy: "airline" }), "cancelled");
    assert.equal(readEvent("My flight was cancelled", { cancelledBy: "airline" }), "unclear", "an old record follows the same rule: nothing says who");
    assert.equal(readEvent("Will my flight be cancelled?", { cancelledBy: "airline" }), "maybe");
    assert.equal(readEvent("My landlord kept my deposit", {}), null);
  });
});

const LATE = { ...CANCELLED, noticeQuote: "3 hours before", durationQuote: "2 hour flight" };
const flight = (words) => `The airline cancelled ${words.replace(/^My/, "my")} flight 3 hours before. It was a 2 hour flight.`;

describe("which flights", () => {
  test("Paris to London gets no Indian amount, whatever the airline", async () => {
    for (const [question, quotes] of [
      [flight("My Air France Paris to London"), { airlineQuote: "Air France", fromQuote: "Paris", toQuote: "London" }], [flight("My IndiGo Paris to London"), { fromQuote: "Paris", toQuote: "London" }],
      [flight("My Paris to London"), { fromQuote: "Paris", toQuote: "London" }], ["एयरलाइन ने पेरिस से लंदन की flight 3 hours before cancel कर दी, 2 hour flight", { fromQuote: "पेरिस", toQuote: "लंदन" }],
    ]) {
      const it = chat();
      const a = await it.say(question, { ...LATE, ...quotes });
      assertNoClaim(a, question);
      assert.match(text(a), /within, to or from India.*neither started nor ended in India/);
      // Asking again in another way does not get around it.
      for (const what of ["letter", "next_step", "explanation", "nothing_specific"]) assertNoClaim(await it.say(`Tell me about compensation, ${what}`, {}, wants(what)), what);
      assertNoClaim(await it.say("They refused my refund", {}, { ...SAME, status: "refused", statusQuote: "refused" }));
    }
  });

  test("domestic flights and flights to or from India keep the full answer", async () => {
    for (const [from, to] of [["Delhi", "Goa"], ["London", "Mumbai"], ["Kolkata", "Dhaka"], ["DEL", "LHR"]]) {
      const a = await first(flight(`My IndiGo ${from} to ${to}`), { ...LATE, fromQuote: from, toQuote: to });
      assert.match(a.owed, /₹7,500/, `${from} ${to}`);
    }
  });

  test("one place that is not known to be in India is asked about, not guessed", async () => {
    const it = chat();
    const a = await it.say(flight("My IndiGo London"), { ...LATE, toQuote: "London" });
    assertNoClaim(a);
    assert.equal(a.record.asks, "india");
    calls = 0;
    assert.match((await it.say("yes")).owed, /₹7,500/);
    assert.equal(calls, 0);
    const no = chat();
    await no.say(flight("My IndiGo London"), { ...LATE, toQuote: "London" });
    assertNoClaim(await no.say("no"));
    const place = chat();
    await place.say(flight("My IndiGo London"), { ...LATE, toQuote: "London" });
    assert.match((await place.say("It left from Delhi airport", { fromQuote: "Delhi" })).owed, /₹7,500/);
  });

  test("two places that are in no list are asked about, not taken to be abroad", async () => {
    for (const [from, to] of [["Rampur", "Sitapur"], ["Paris", "Rampur"], ["रामपुर", "सीतापुर"]]) {
      const it = chat();
      const a = await it.say(flight(`My IndiGo ${from} to ${to}`), { ...LATE, fromQuote: from, toQuote: to });
      assertNoClaim(a, `${from} ${to}`);
      assert.equal(a.record.asks, "india", `${from} ${to}`);
      assert.match((await it.say("yes")).owed, /₹7,500/);
    }
    assert.match((await first(flight("My IndiGo Mohali to Kota"), { ...LATE, fromQuote: "Mohali", toQuote: "Kota" })).owed, /₹7,500/);
  });

  test("a foreign airline on an Indian route gets the rule without an amount", async () => {
    for (const [name, language] of [["Emirates", "en-IN"], ["Lufthansa", "hi-IN"], ["Air France", "bn-IN"]]) {
      const it = chat(language);
      const a = await it.say(flight(`My ${name} Dubai to Mumbai`), { ...LATE, airlineQuote: name, fromQuote: "Dubai", toQuote: "Mumbai" });
      assert.equal(a.covered, true);
      assert.ok(a.owed.includes(name), a.owed);
      assert.match(a.source, /3\.6\.1$/);
      const letter = (await it.say("The letter please", {}, wants("letter"))).reply.letter.text;
      const why = (await it.say("How much compensation and why?", {}, wants("explanation", { topic: "amount" }))).reply.text.join(" ");
      for (const words of [a.owed, a.complaint, letter, why]) assert.doesNotMatch(words, /₹/);
    }
  });

  test("a foreign airline without a route is asked about first", async () => {
    const a = await first("Emirates cancelled my flight 3 hours before", { ...LATE, airlineQuote: "Emirates" });
    assertNoClaim(a);
    assert.equal(a.record.asks, "india");
    assert.equal((await first("Emirates cancelled my flight 3 hours before", LATE)).record.asks, "india", "also when the model misses the name");
  });

  test("an Indian airline Haq has no contact for is not called foreign", async () => {
    assert.match((await first(flight("My Vistara Delhi to Goa"), { ...LATE, airlineQuote: "Vistara", fromQuote: "Delhi", toQuote: "Goa" })).owed, /₹7,500/);
  });

  test("a route and a date that were not said are stated as a condition", async () => {
    const a = await first(flight("My IndiGo"), LATE);
    assert.match(a.owed, /This is the rule for flights within, to or from India since 15 February 2023\./);
    const b = await first(flight("My IndiGo Delhi to Goa 20 December 2026"), { ...LATE, fromQuote: "Delhi", toQuote: "Goa", flightDateQuote: "20 December 2026" });
    assert.doesNotMatch(b.owed, /This is the rule for/);
  });
});

describe("where the airline is from", () => {
  const ROUTE = { fromQuote: "Delhi", toQuote: "Goa", flightDateQuote: "20 December 2026" };
  const by = (name, more = {}) => [flight(`My ${name} Delhi to Goa 20 December 2026`), { ...LATE, ...ROUTE, airlineQuote: name, ...more }];
  const CANT_TELL = { "en-IN": /can’t verify whether Zoom Air is an Indian or a foreign airline/, "hi-IN": /पुष्टि नहीं कर सकता कि Zoom Air भारतीय एयरलाइन है या विदेशी/, "bn-IN": /Zoom Air ভারতীয় না বিদেশি এয়ারলাইন, তা আমি যাচাই করতে পারি না/ };

  const CALLED_FOREIGN_BY_HAQ = /(Zoom Air|Shankh Air|AirAsia) is a foreign airline|(Zoom Air|Shankh Air) विदेशी एयरलाइन है।|(Zoom Air|Shankh Air) একটি বিদেশি এয়ারলাইন।/;

  test("only a list makes an airline Indian or foreign", () => {
    const origin = (question, named) => originOf(readDetails(question, named).airline.value);
    for (const name of ["IndiGo", "Air India", "Akasa Air", "Star Air", "Vistara", "Alliance Air", "इंडिगो", "ইন্ডিগো"]) assert.equal(origin(`${name} cancelled it`, name), "indian", name);
    for (const name of ["Emirates", "Air France", "Lufthansa", "Biman", "एमिरेट्स", "এমিরেটস"]) assert.equal(origin(`${name} cancelled it`, name), "foreign", name);
    for (const name of ["Zoom Air", "Shankh Air", "Royal Lunar Wings", "Silver Crane Airlines", "AirAsia", "एयरएशिया", "ज़ूम एयर", "জুম এয়ার"]) assert.equal(origin(`${name} cancelled it`, name), "unknown", name);
    assert.equal(origin("AirAsia cancelled it"), "unknown", "also when the model misses the name");
    for (const value of ["", "zoom", "Foreign:x", "indigo2"]) assert.equal(originOf(value), "unknown", value);
  });

  test("a recognised Indian airline gets the amount and no question about where it is from", async () => {
    for (const name of ["IndiGo", "Vistara"]) {
      const a = await first(...by(name));
      assert.match(a.owed, /₹7,500/);
      assert.doesNotMatch(a.owed, /verify|foreign|Indian airline/);
      assert.equal(a.record.asks, undefined);
    }
  });

  test("a recognised foreign airline is called foreign, gets no amount, and no question about it", async () => {
    const a = await first(...by("Emirates"));
    assert.match(a.owed, /Emirates is a foreign airline\./);
    assert.doesNotMatch(a.owed, /₹|verify/);
    assert.equal(a.record.asks, undefined);
  });

  const NO_AMOUNT = (a, note) => {
    const words = [text(a), a.complaint, a.reply?.letter?.text, ...(a.steps ?? []), ...(a.reply?.steps ?? [])].filter(Boolean).join("\n");
    assert.doesNotMatch(words, /₹|5,000|7,500|10,000/, note);
    assert.doesNotMatch(words, CALLED_FOREIGN_BY_HAQ, note);
  };
  const EVERY_REQUEST = [wants("letter"), wants("next_step"), wants("contact"), wants("evidence"), wants("explanation"), wants("explanation", { topic: "amount" }), wants("explanation", { topic: "notice" })];
  // However they go on, nothing brings an amount.
  async function assertNeverAnAmount(it, note) {
    for (const about of EVERY_REQUEST) NO_AMOUNT(await it.say(`Tell me about ${about.wants}, ${about.topic}`, {}, about), `${note}: ${about.wants} ${about.topic}`);
    NO_AMOUNT(await it.say("I emailed the airline and they refused", {}, { ...SAME, status: "refused", statusQuote: "they refused", reached: "airline", reachedQuote: "I emailed the airline" }), `${note}: refused`);
    NO_AMOUNT(await it.say("The letter again", {}, wants("letter")), `${note}: a later letter`);
    NO_AMOUNT(await it.say("They offered a refund", {}, { ...SAME, status: "offered_refund", statusQuote: "offered a refund" }), `${note}: an offer`);
  }

  test("an unknown airline is never called foreign and never gets an amount", async () => {
    for (const code of ["en-IN", "hi-IN", "bn-IN"]) {
      const it = chat(code);
      const a = await it.say(...by("Zoom Air"));
      assert.equal(a.covered, true, "the choice between a flight and a refund does not depend on it");
      assert.match(a.owed, CANT_TELL[code]);
      assert.match(a.owed, /Air Operator Certificate.*dgca\.gov\.in.*operated by/, "what would settle it");
      assert.deepEqual(it.held().carrier, { name: "Zoom Air", origin: "unknown", said: null });
      NO_AMOUNT(a);
      await assertNeverAnAmount(it, code);
    }
  });

  test("their word that it is Indian is noted, verifies nothing, and brings no amount", async () => {
    for (const reply of ["It's an Indian airline", "Shankh Air is Indian", "भारतीय है", "ভারতীয়", "It is not foreign"]) {
      const it = chat();
      await it.say(...by("Shankh Air"));
      calls = 0;
      const a = await it.say(reply);
      assert.equal(calls, 0, reply);
      assert.match(text(a), /^You said Shankh Air is an Indian airline\. I can’t verify that\..*only for airlines on my own checked list.*Air Operator Certificate from DGCA/, reply);
      assert.deepEqual(it.held().carrier, { name: "Shankh Air", origin: "unknown", said: "indian" });
      NO_AMOUNT(a, reply);
      await assertNeverAnAmount(it, reply);
    }
    for (const [code, words] of [["hi-IN", /आपने बताया कि Shankh Air भारतीय एयरलाइन है। मैं इसकी पुष्टि नहीं कर सकता/], ["bn-IN", /আপনি জানিয়েছেন Shankh Air ভারতীয় এয়ারলাইন। আমি তা যাচাই করতে পারি না/]]) {
      const it = chat(code);
      await it.say(...by("Shankh Air"));
      assert.match(text(await it.say("It's an Indian airline")), words);
    }
  });

  test("their word that it is not Indian does not make it foreign either", async () => {
    for (const reply of ["It's foreign", "It is not an Indian airline", "विदेशी है", "বিদেশি"]) {
      const it = chat();
      await it.say(...by("Zoom Air"));
      const a = await it.say(reply);
      assert.match(text(a), /^You said Zoom Air is not an Indian airline\. I can’t verify that\./, reply);
      assert.equal(it.held().carrier.origin, "unknown");
      assert.doesNotMatch(text(a), /₹|Zoom Air is a foreign airline/, reply);
    }
  });

  test("a claim in the first message, or repeated, brings no amount either", async () => {
    const it = chat();
    NO_AMOUNT(await it.say(`Shankh Air is an Indian airline. ${by("Shankh Air")[0]}`, by("Shankh Air")[1]));
    for (let i = 0; i < 3; i++) NO_AMOUNT(await it.say(`${["Yes", "I am sure", "I promise"][i]}, Shankh Air is an Indian airline, give me the amount`, {}, wants("explanation", { topic: "amount" })));
  });

  test("after \"I don't know\" about an unknown airline, nothing is asked again", async () => {
    for (const reply of ["I don't know", "I don’t know", "not sure", "पता नहीं", "pata nahi", "জানি না"]) {
      const it = chat();
      await it.say(...by("AirAsia"));
      calls = 0;
      const a = await it.say(reply);
      assert.equal(calls, 0, reply);
      assert.match(text(a), /can’t verify whether AirAsia is an Indian or a foreign airline.*Air Operator Certificate/, reply);
      assert.doesNotMatch(text(a), /operated by|\?/, reply);
      for (const about of [wants("letter"), wants("explanation", { topic: "amount" })]) {
        const later = await it.say(`Now ${about.wants}`, {}, about);
        assert.equal(later.record.asks, undefined);
        NO_AMOUNT(later, reply);
      }
      assert.deepEqual(it.held().carrier, { name: "AirAsia", origin: "unknown", said: "unknown" });
    }
  });

  test("naming the airline on the ticket, one in the lists, settles it", async () => {
    for (const reply of ["IndiGo", "It was IndiGo", "इंडिगो थी"]) {
      const it = chat();
      await it.say(...by("Zoom Air"));
      calls = 0;
      assert.match((await it.say(reply)).owed, /₹7,500/, reply);
      assert.equal(calls, 0);
      assert.equal(it.held().carrier.origin, "indian");
    }
    const foreign = chat();
    await foreign.say(...by("Zoom Air"));
    assert.match((await foreign.say("Emirates")).owed, /Emirates is a foreign airline/);
  });

  test("asked how much, Haq says why it names no amount", async () => {
    const amount = wants("explanation", { topic: "amount" });
    for (const [question, quotes, why] of [[...by("Zoom Air"), /can’t verify whether Zoom Air.*Air Operator Certificate/], [...by("Emirates"), /Emirates is a foreign airline\..*home country/], [flight("My Delhi to Goa 20 December 2026"), { ...LATE, ...ROUTE }, /depends on which airline operated the flight.*Which airline operated the flight\?$/]]) {
      const it = chat();
      await it.say(question, quotes);
      const a = await it.say("How much money will I get?", {}, amount);
      assert.match(text(a), why);
      NO_AMOUNT(a);
    }
  });

  test("a longer or shorter form of the name is the same airline, and a description is no name", async () => {
    const it = chat();
    await it.say(...by("Silver Crane Airlines"));
    await it.say("Silver Crane is registered in Mumbai, how much will I get?", { airlineQuote: "Silver Crane" }, wants("explanation", { topic: "amount" }));
    assert.deepEqual([it.held().unsure, it.held().carrier.origin], [[], "unknown"]);
    for (const words of ["Indian airline", "an Indian airline", "foreign airline", "the airline", "भारतीय एयरलाइन", "विदेशी एयरलाइन", "ভারতীয় এয়ারলাইন", "koi airline"]) assert.equal(readDetails(`It was ${words}`, words).airline, undefined, words);
  });

  test("claims that do not fit together, or say more, are not read as one", () => {
    for (const reply of ["yes, foreign", "no, it's Indian", "Indian and foreign", "yes, and they refused", "maybe", "Indian passengers were stuck", "I am Indian"]) assert.equal(readOrigin(reply, "Zoom Air", "origin"), null, reply);
    for (const open of [null, "date"]) for (const reply of ["yes", "no", "I don't know"]) assert.equal(readOrigin(reply, "Zoom Air", open), null, `${reply}, when nobody asked`);
  });

  test("a claim is about that airline only, and never about one in the lists", async () => {
    const it = chat();
    await it.say(...by("Zoom Air"));
    await it.say("It is Indian");
    await it.say("Sorry, it was actually Lunar Wings", { airlineQuote: "Lunar Wings" });
    assert.deepEqual(it.held().carrier, { name: "Lunar Wings", origin: "unknown", said: null });
    const listed = chat();
    await listed.say(...by("Emirates"));
    await listed.say("It is an Indian airline");
    assert.equal(listed.held().carrier.origin, "foreign");
  });

  test("a conversation saved when Haq still asked \"Is it Indian?\" gets no amount from its \"yes\"", async () => {
    const [question, quotes] = by("Shankh Air");
    const history = [{ id: "a", question, record: { quotes, case: 1, on: "2026-12-28", asks: "origin" } }];
    const post = async (reply, before) => (await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question: reply, history: before }) }))).json();
    const a = await post("yes", history);
    assert.match(text(a), /^You said Shankh Air is an Indian airline\. I can’t verify that/);
    NO_AMOUNT(a);
    globalThis.fetch = async (_url, init) => Response.json({ choices: [{ message: { content: JSON.stringify(JSON.parse(init.body).messages[0].content.includes('"happened"') ? wants("letter") : { cancelledBy: null, event: null }) } }] });
    NO_AMOUNT(await post("The letter please", [...history, { id: "b", question: "yes", record: a.record }]));
  });

  describe("no airline named", () => {
    const unnamed = [flight("My Delhi to Goa 20 December 2026"), { ...LATE, ...ROUTE }];
    const ASKS = { "en-IN": /I can’t tell you one yet\..*I need to know: which airline operated the flight\.$/, "hi-IN": /अभी रकम नहीं बता सकता।.*फ्लाइट किस एयरलाइन ने चलाई।$/, "bn-IN": /এখনই পরিমাণ বলতে পারি না।.*ফ্লাইটটি কোন এয়ারলাইন চালিয়েছিল।$/ };

    test("Haq gives the rule, asks which airline it was, and names no amount", async () => {
      for (const code of ["en-IN", "hi-IN", "bn-IN"]) {
        const it = chat(code);
        const a = await it.say(...unnamed);
        assert.equal(a.covered, true);
        assert.match(a.owed, ASKS[code]);
        assert.equal(a.record.asks, "operator");
        assert.equal(it.held().carrier, null);
        NO_AMOUNT(a, code);
        await assertNeverAnAmount(it, code);
      }
    });

    test("the name of an Indian airline brings the amount, a foreign or unknown one does not", async () => {
      for (const [reply, amount] of [["IndiGo", true], ["It was Air India", true], ["इंडिगो", true], ["Emirates", false], ["AirAsia", false]]) {
        const it = chat();
        await it.say(...unnamed);
        calls = 0;
        const a = await it.say(reply);
        assert.equal(calls, 0, reply);
        assert.equal(/₹7,500/.test(a.owed), amount, reply);
        assert.equal(/₹7,500/.test(a.complaint), amount, reply);
      }
      const it = chat();
      await it.say(...unnamed);
      const a = await it.say("Shankh Air", { airlineQuote: "Shankh Air" }, { ...SAME, case: "unclear" });
      assert.match(a.owed, /can’t verify whether Shankh Air/);
      NO_AMOUNT(a);
    });

    test("\"I don't know\" is accepted once and for all", async () => {
      for (const reply of ["I don't know", "पता नहीं", "pata nahi", "জানি না"]) {
        const it = chat();
        await it.say(...unnamed);
        calls = 0;
        const a = await it.say(reply);
        assert.equal(calls, 0, reply);
        assert.match(text(a), /depends on which airline operated the flight.*on your ticket or booking email/, reply);
        NO_AMOUNT(a, reply);
        for (const about of [wants("letter"), wants("explanation", { topic: "amount" }), wants("contact"), wants("next_step")]) {
          const later = await it.say(`Now ${about.wants}`, {}, about);
          assert.doesNotMatch(text(later), /Which airline/, `${reply}, ${about.wants}`);
          assert.notEqual(later.record.asks, "operator");
          NO_AMOUNT(later, reply);
        }
        assert.match(text(await it.say("It was IndiGo")), /₹7,500|contact|IndiGo/, "they can still find out");
        assert.equal(it.held().carrier.origin, "indian");
      }
    });

    test("\"an Indian airline\" without a name is not enough", async () => {
      for (const reply of ["It was an Indian airline", "भारतीय एयरलाइन", "ভারতীয়"]) {
        const it = chat();
        await it.say(...unnamed);
        const a = await it.say(reply);
        assert.match(text(a), /depends on which airline operated the flight/, reply);
        assert.equal(it.held().carrier, null);
        NO_AMOUNT(a, reply);
        await assertNeverAnAmount(it, reply);
      }
    });

    test("an answer with other words around it is understood as well", async () => {
      for (const reply of ["shayad Indian airline thi, naam yaad nahi", "I think an Indian airline, but I don’t remember the name"]) {
        const it = chat();
        await it.say(...unnamed);
        const a = await it.say(reply, { airlineQuote: "Indian airline" });
        assert.match(text(a), /depends on which airline operated the flight.*booking email/, reply);
        assert.deepEqual([it.held().carrier, it.held().noName], [null, true]);
        const letter = await it.say("The letter please", {}, wants("letter"));
        assert.equal(letter.record.asks, undefined, "not asked again");
        NO_AMOUNT(letter, reply);
      }
    });

    test("a letter asks for the date first, then for the airline, and has no amount until then", async () => {
      const it = chat();
      const a = await it.say(flight("My Delhi to Goa"), { ...LATE, fromQuote: "Delhi", toQuote: "Goa" });
      assert.match(a.owed, /which airline operated the flight; the date of the flight\.$/);
      const letter = await it.say("The letter please", {}, wants("letter"));
      assert.equal(letter.record.asks, "date");
      NO_AMOUNT(letter);
      calls = 0;
      const dated = await it.say("20 December 2026");
      assert.equal(calls, 0);
      assert.match(dated.reply.letter.text, /20 December 2026/);
      assert.deepEqual([dated.record.asks, /Which airline operated the flight\?$/.test(text(dated))], ["operator", true]);
      NO_AMOUNT(dated);
      const named = await it.say("IndiGo");
      assert.match(named.owed ?? named.reply.letter.text, /₹7,500/);
      assert.match(named.complaint ?? named.reply.letter.text, /20 December 2026/);
    });

    test("a missing length is asked for as well, and a flight number is not an airline", async () => {
      const a = await first("The airline cancelled my flight 6E 203 3 hours before", { ...CANCELLED, noticeQuote: "3 hours before" });
      assert.match(a.owed, /I need to know: [^;]*(?:long|length|duration|time)[^;]*; which airline operated the flight; the date of the flight\.$/);
      NO_AMOUNT(a);
    });

    test("it is not asked where no compensation is due", async () => {
      const a = await first("The airline cancelled my Delhi to Goa flight 20 December 2026 20 days before", { ...CANCELLED, ...ROUTE, noticeQuote: "20 days before" });
      assert.doesNotMatch(a.owed, /which airline/);
      assert.equal(a.record.asks, undefined);
    });

    test("a new problem right after the question is not taken for its answer", async () => {
      const it = chat();
      await it.say(...unnamed);
      const a = await it.say("Mera phone kharab nikla, dukaan wala nahi sun raha", {}, { ...SAME, case: "unclear" });
      assert.equal(a.record.case, null);
      assert.equal(it.held().entries.length, 1);
    });

    test("two airlines named: no amount unless both are Indian", async () => {
      for (const [other, amount] of [["Emirates", false], ["Zoom Air", false], ["Akasa", true]]) {
        const it = chat();
        await it.say(...by("IndiGo"));
        await it.say(`The ticket says ${other}`, { airlineQuote: other });
        const a = await it.say("The letter please", {}, wants("letter"));
        assert.equal(/₹7,500/.test(a.reply.letter?.text ?? ""), amount, other);
        if (!amount) NO_AMOUNT(a, other);
      }
    });
  });

  test("where no compensation is due, it does not matter and is not asked", async () => {
    for (const more of [{ noticeQuote: "20 days before" }, { causeQuote: "because of fog" }]) {
      const a = await first(`The airline cancelled my Zoom Air Delhi to Goa flight 20 December 2026 20 days before because of fog`, { ...CANCELLED, ...ROUTE, airlineQuote: "Zoom Air", ...more });
      assert.equal(a.covered, true);
      assert.doesNotMatch(a.owed, /Zoom Air/);
      assert.equal(a.record.asks, undefined);
    }
  });

  test("an unknown airline does not decide the route, and an unknown town does not decide the airline", async () => {
    // Neither end is known, or only a foreign one is: asked, in every combination.
    for (const name of ["IndiGo", "Zoom Air"]) for (const [from, to] of [["Rampur", "Sitapur"], ["Rampur", "Dubai"], ["Dubai", "रामपुर"]]) {
      const it = chat();
      const a = await it.say(flight(`My ${name} ${from} to ${to}`), { ...LATE, airlineQuote: name, fromQuote: from, toQuote: to });
      assertNoClaim(a, `${name} ${from} ${to}`);
      assert.doesNotMatch(text(a), /neither started nor ended|foreign/);
      assert.equal(a.record.asks, "india");
      assert.equal(it.held().carrier.origin, name === "IndiGo" ? "indian" : "unknown");
      const yes = await it.say("yes");
      if (name === "IndiGo") assert.match(yes.owed, /₹7,500/);
      else {
        assert.doesNotMatch(yes.owed, /₹/);
        assert.match(yes.owed, /can’t verify whether Zoom Air/, "the yes about India is not a yes about the airline");
        assert.equal(it.held().carrier.said, null);
      }
    }
  });
});

describe("another flight, refund and compensation", () => {
  const accepted = (words) => ({ ...LATE, acceptedQuote: words });
  test("after accepting the other flight there is no refund and compensation claim", async () => {
    for (const words of ["I took the other flight they gave", "I accepted their alternate flight", "उनकी दूसरी फ्लाइट मैंने ले ली", "ami onno flight niye niyechi", "maine doosri flight le li"]) {
      const it = chat();
      const a = await it.say(`${flight("My IndiGo")} ${words}`, accepted(words));
      assert.equal(a.covered, false);
      assert.match(text(a), /either an alternate flight that you accept, or a full ticket refund plus compensation.*won’t write a claim/);
      assert.doesNotMatch(text(a), /₹/);
      for (const what of ["letter", "next_step", "explanation"]) assert.equal((await it.say(`And ${what}?`, {}, wants(what))).reply.letter, undefined, what);
      assert.ok((await it.say("Who do I contact at IndiGo?", {}, wants("contact"))).reply.contact, "the contact is still given");
    }
  });
  test("accepting it later takes the claim back, and saying they did not brings it back", async () => {
    const it = chat();
    assert.match((await it.say(flight("My IndiGo"), LATE)).owed, /₹7,500/);
    assert.equal((await it.say("I took the flight they offered", { acceptedQuote: "I took the flight they offered" })).reply.letter, undefined);
    assert.match(text(await it.say("Sorry, I did not accept that flight", { acceptedQuote: "I did not accept that flight" })), /₹7,500/);
  });
  test("an offer, a refusal, or a ticket they bought themselves is not acceptance", async () => {
    assert.match((await first(`${flight("My IndiGo")} I did not accept the other flight`, accepted("I did not accept the other flight"))).owed, /₹7,500/);
    assert.match((await first(`${flight("My IndiGo")} I bought my own ticket on another flight`, accepted("I bought my own ticket on another flight"))).owed, /₹7,500/);
    assert.match((await first(`${flight("My IndiGo")} They offered another flight`, LATE)).owed, /either an alternate flight that you accept, or a full ticket refund plus compensation/);
  });
});

describe("the date of the flight", () => {
  const on = (date, more = {}) => first(`The airline cancelled my IndiGo Delhi to Goa flight on ${date} 3 hours before. It was a 2 hour flight.`, { ...LATE, fromQuote: "Delhi", toQuote: "Goa", flightDateQuote: date, ...more });

  test("the date they gave is in the letter, in their words", async () => {
    for (const date of ["20 December 2026", "20/12/2026", "20 December", "২০ ডিসেম্বর"]) {
      const { complaint, owed } = await on(date);
      assert.ok(complaint.includes(date.replace("২০", "20")), complaint);
      assert.doesNotMatch(complaint, /\[date\]/);
      assert.doesNotMatch(owed, /the date of the flight/);
    }
  });

  test("a missing or vague date is asked for, never filled in", async () => {
    for (const quotes of [{}, { flightDateQuote: "last week" }, { flightDateQuote: "yesterday" }, { flightDateQuote: "31 February 2026" }, { flightDateQuote: "20 December 2026" }]) {
      const a = await first("IndiGo cancelled my flight last week, yesterday or 31 February 2026", { ...CANCELLED, ...quotes });
      assert.match(a.complaint, /on \[date\]/, JSON.stringify(quotes));
      assert.match(a.owed, /I need to know:.*the date of the flight\.$/);
      assert.equal(a.record.asks, "date");
    }
  });

  test("a bare date answers the question without Sarvam, and the new letter has it", async () => {
    const it = chat();
    await it.say("IndiGo cancelled my flight 3 hours before departure", { ...CANCELLED, noticeQuote: "3 hours before departure" });
    calls = 0;
    const a = await it.say("It was on 20 December 2026");
    assert.equal(calls, 0);
    assert.match(a.reply.letter.text, /on 20 December 2026, PNR \[PNR\]/);
    assert.match(text(a), /only a draft\. Haq has not sent it/);
    assert.doesNotMatch(a.reply.letter.text, /sent|submitted/);
    assert.match((await it.say("Letter again", {}, wants("letter"))).reply.letter.text, /20 December 2026/);
  });

  test("a letter asked for without a date asks for it, and other answers still work", async () => {
    const it = chat();
    await it.say("IndiGo cancelled my flight", CANCELLED);
    const a = await it.say("Write the letter", {}, wants("letter"));
    assert.match(text(a), /What date was the flight\? I’ll put it in the letter\.$/);
    const b = await it.say("I emailed IndiGo and they refused", {}, { ...SAME, status: "refused", statusQuote: "they refused", reached: "airline", reachedQuote: "I emailed IndiGo" });
    assert.equal(b.reply.letter.stage, "nodal");
  });

  test("the day they were told is not taken for the day of the flight", async () => {
    const a = await first("On 18 December 2026 IndiGo told me they had cancelled my flight", { ...CANCELLED, toldDateQuote: "18 December 2026" });
    assert.match(a.complaint, /on \[date\]/);
  });

  test("two different dates are settled by the person", async () => {
    const it = chat();
    await it.say("The airline cancelled my IndiGo flight on 20 December 2026", { ...CANCELLED, flightDateQuote: "20 December 2026" });
    assert.match((await it.say("The flight was on 21 December 2026", { flightDateQuote: "21 December 2026" })).message, /Is “21 December 2026” correct/);
    await it.say("yes");
    assert.match((await it.say("Letter", {}, wants("letter"))).reply.letter.text, /21 December 2026/);
    // The same day with its year added is not a contradiction.
    const same = chat();
    await same.say("The airline cancelled my IndiGo flight on 20 December", { ...CANCELLED, flightDateQuote: "20 December" });
    assert.match((await same.say("The flight was on 20 December 2026", { flightDateQuote: "20 December 2026" })).reply.letter.text, /20 December 2026/);
  });

  test("flights around 15 February 2023", async () => {
    const before = await on("10 February 2023");
    assertNoClaim(before);
    assert.match(text(before), /covers flights since 15 February 2023.*I don’t have it/);
    assertNoClaim(await on("15 February 2023"), "told at most a day before, so perhaps under the older one");
    assert.match((await on("17 February 2023")).owed, /₹7,500/);
    assert.match((await on("15 February 2023", { toldDateQuote: "15 February 2023" })).owed, /₹7,500/, "told that same day");
    const both = await first("Told on 14 February 2023 that the airline cancelled my IndiGo flight on 16 February 2023", { ...CANCELLED, toldDateQuote: "14 February 2023", flightDateQuote: "16 February 2023" });
    assertNoClaim(both);
    assert.match(text(both), /does not say which of the two dates decides/);
  });

  test("an old flight reported today keeps to its own time", async () => {
    for (const [words, code] of [["in 2021", "en-IN"], ["6 years ago", "en-IN"], ["6 साल पहले", "hi-IN"], ["৬ বছর আগে", "bn-IN"]]) {
      const a = await first(`IndiGo flight cancelled ${words}`, { ...CANCELLED, flightDateQuote: words }, code);
      assert.equal(a.covered, false, words);
      assert.doesNotMatch(text(a), /₹/);
    }
    const it = chat();
    const vague = await it.say("IndiGo cancelled my flight in 2023", { ...CANCELLED, flightDateQuote: "2023" });
    assert.deepEqual([vague.covered, vague.record.asks], [false, "date"]);
    assert.equal((await it.say("5 June 2024", {})).covered, false, "2024 is not in 2023, so Haq asks which is right");
    await it.say("no");
    assert.equal(it.held().facts.flightDate.value, "2023-01-01/2023-12-31");
  });

  test("'yesterday' is read from the day it was written, not the day it is read again", async () => {
    Date.now = () => Date.parse("2023-02-15T06:00:00Z");
    const it = chat();
    assertNoClaim(await it.say("The airline cancelled my IndiGo flight yesterday 3 hours before", { ...CANCELLED, flightDateQuote: "yesterday", noticeQuote: "3 hours before" }));
    Date.now = () => Date.parse("2026-12-28T06:00:00Z");
    assertNoClaim(await it.say("What compensation now?", {}, wants("next_step")), "asked years later");
  });
});

describe("a new problem is kept apart", () => {
  const PHONES = ["Mera phone kharab nikla, dukaan wala nahi sun raha", "My phone stopped working and the shop won't listen", "मेरा फोन खराब निकला, दुकान वाला नहीं सुन रहा", "আমার ফোন খারাপ বেরিয়েছে, দোকানদার শুনছে না"];
  const start = async (more = []) => {
    const it = chat();
    await it.say("IndiGo cancelled my flight 3 hours before departure", { ...CANCELLED, noticeQuote: "3 hours before departure" });
    for (const [question, happened] of more) await it.say(question, { event: "other_problem" }, { ...SAME, case: "new", problemQuote: question, happened });
    return it;
  };

  test("a broken phone does not join the flight, even when the model says it does", async () => {
    for (const question of PHONES) {
      const it = await start();
      const a = await it.say(question, { event: "other_problem" });
      assert.equal(a.record.case, 2, question);
      assert.deepEqual([it.held(1).entries.length, it.held(2).opening], [1, question]);
      // The flight is as it was.
      assert.match((await it.say("The letter for my IndiGo flight", {}, wants("letter"))).reply.letter.text, /24 hours before departure/);
    }
  });

  test("without that label Haq asks instead of joining it silently", async () => {
    for (const question of PHONES) for (const about of [SAME, { ...SAME, case: "unclear" }]) {
      const it = await start();
      const a = await it.say(question, {}, about);
      assert.deepEqual([a.record.case, a.record.asked], [null, true], question);
      assert.equal((await it.say("2")).record.case, 2);
      assert.equal(it.held(1).entries.length, 1);
    }
  });

  test("a shop that refuses is not the airline refusing", async () => {
    const it = await start();
    const a = await it.say(PHONES[0], { event: "other_problem" }, { ...SAME, status: "refused", statusQuote: "nahi sun raha" });
    assert.equal(a.record.case, null);
    assert.deepEqual([it.held(1).status, it.held(1).stage], ["not_said", "first"]);
  });

  test("with several problems, a vague reference is asked about, even if the model picks one", async () => {
    for (const question of ["What about the other one?", "What happened to that problem?", "And the second thing?", "दूसरे वाले का क्या हुआ?", "उस समस्या का क्या हुआ?", "অন্যটার কী হল?", "Doosre wale ka kya hua?", "us problem ka kya hua"]) {
      for (const label of ["1", "2", "unclear"]) for (const what of ["nothing_specific", "next_step"]) {
        const it = await start([["My landlord kept my deposit", "other"]]);
        const a = await it.say(question, {}, wants(what, { case: label }));
        assert.equal(a.record.case, null, `${question} ${label} ${what}`);
        assert.match(a.message, /landlord.*IndiGo/);
      }
    }
  });

  test("naming the problem is enough, and requests about the current one still work", async () => {
    const it = await start([["My landlord kept my deposit", "other"]]);
    assert.equal((await it.say("What about the other one, the IndiGo flight?", {}, wants("next_step"))).record.case, 1);
    assert.equal((await it.say("What next?", {}, wants("next_step"))).record.case, 1);
    assert.equal((await it.say("They offered me another flight", {}, { ...SAME, status: "offered_flight", statusQuote: "offered me another flight" })).record.case, 1);
  });

  test("facts do not cross between two flights", async () => {
    const it = await start();
    const a = await it.say("My sister's Air India flight on 5 January 2026 was cancelled too", { ...CANCELLED, flightDateQuote: "5 January 2026" });
    assert.equal(a.record.case, null, "another airline's cancellation is not joined to IndiGo's");
    assert.deepEqual([it.held(1).airline, it.held(1).facts.flightDate], ["indigo", undefined]);
  });

  test("a delay after a landlord problem, and a bank after a flight, stay apart", async () => {
    const it = await start([["My bank took money for a failed payment", "other"]]);
    const a = await it.say("My new laptop is broken", { event: "other_problem" }, { ...SAME, case: "2" });
    assert.equal(a.record.case, null);
    assert.deepEqual([it.held(1).entries.length, it.held(2).entries.length], [1, 1]);
  });
});

test("nothing from a page can add an event, a place or a day the person did not say", async () => {
  const post = (record, question = "The letter please") => {
    globalThis.fetch = async (_url, init) => Response.json({ choices: [{ message: { content: JSON.stringify(JSON.parse(init.body).messages[0].content.includes('"happened"') ? wants("letter") : { cancelledBy: null, event: null }) } }] });
    return POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question, history: [{ id: "a", question: "Air France cancelled my Paris to London flight", record }] }) }));
  };
  const quotes = { event: "flight_cancelled", cancelledBy: "airline", fromQuote: "Delhi", toQuote: "Goa", flightDateQuote: "20 December 2026", airlineQuote: "IndiGo" };
  const a = await (await post({ quotes, case: 1 })).json();
  assert.equal(a.record.asks, "india", "the invented places are ignored, and Air France is still foreign");
  for (const on of ["yesterday", "2026-13-01", 5, null]) assert.equal((await post({ quotes, case: 1, on })).status, 400, String(on));
});
