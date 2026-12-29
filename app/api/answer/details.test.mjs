// Run with: node --test app/api/answer/details.test.mjs
// What the ticket cost, questions about what they told Haq, and demands for a guarantee.
// Sarvam is replaced by a fake. These are regression tests, written for this code, not unseen acceptance data.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { buildCase, parseHistory } from "../../../lib/case.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { asksDetails } from "../../../lib/asked.ts";
import { readCost, readDetails } from "../../../lib/details.ts";
import { POST } from "./route.ts";

const [realFetch, realError] = [globalThis.fetch, console.error];
let calls = 0;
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

const QUIET = { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null, reached: "not_said", reachedQuote: null, topic: "not_said" };
function chat(code = "en-IN") {
  let conversation = newConversation();
  let n = 0;
  const history = () => previousMessages(addTurn(conversation, { id: "end", question: "x", language: "en", status: "answering" }), "end");
  return {
    async say(question, news = {}, facts = {}) {
      const id = `t${++n}`;
      conversation = addTurn(conversation, { id, question, language: "en", status: "answering" });
      globalThis.fetch = async (_url, init) => {
        calls++;
        const isNews = JSON.parse(init.body).messages[0].content.includes('"happened"');
        return Response.json({ choices: [{ message: { content: JSON.stringify(isNews ? { ...QUIET, ...news } : { event: null, cancelledBy: null, ...facts }) } }] });
      };
      const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question, languageCode: code, history: previousMessages(conversation, id), taken: takenCases(conversation, id) }) }));
      assert.equal(res.status, 200, question);
      const answer = await res.json();
      assert.ok(isAnswer(answer), JSON.stringify(answer));
      conversation = { ...conversation, turns: conversation.turns.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)) };
      return answer;
    },
    held: (id = 1) => buildCase(parseHistory(JSON.parse(JSON.stringify(history()))), id),
  };
}
const letterOf = (answer) => answer.complaint ?? answer.reply?.letter?.text ?? null;
const shown = (answer) => JSON.stringify({ ...answer, record: undefined });
const LETTER = { wants: "letter" };
const INDIGO = { event: "flight_cancelled", cancelledBy: "airline", airlineQuote: "IndiGo", fromQuote: "Delhi", toQuote: "Mumbai" };
async function flight(code = "en-IN", more = "", facts = {}) {
  const it = chat(code);
  await it.say(`IndiGo cancelled my flight from Delhi to Mumbai${more}`, {}, { ...INDIGO, ...facts });
  return it;
}
async function two(code = "en-IN") {
  const it = await flight(code, ". PNR ABC123. My ticket cost ₹6,500");
  const second = "Akasa cancelled my flight from Pune to Goa";
  await it.say(second, { case: "new", happened: "cancellation", problemQuote: second }, { event: "flight_cancelled", cancelledBy: "airline", airlineQuote: "Akasa", fromQuote: "Pune", toQuote: "Goa" });
  return it;
}

describe("what the ticket cost", () => {
  test("read from the words, in every language", () => {
    for (const [words, rupees] of [
      ["My ticket cost ₹6,500", 6500], ["the fare was Rs. 6500", 6500], ["I paid 6500 rupees for the ticket", 6500], ["ticket price: INR 6,500", 6500], ["I bought the ticket for ₹12,345.50", 12345.5], ["My ticket was ₹1,20,000", 120000],
      ["मेरा टिकट ₹6,500 का था", 6500], ["टिकट की कीमत 6500 रुपये थी", 6500], ["mera ticket 6500 rupaye ka tha", 6500], ["ticket ka daam Rs 6500 tha", 6500], ["टिकट की कीमत ६५०० रुपये थी", 6500],
      ["আমার টিকিটের দাম ছিল ৬৫০০ টাকা", 6500], ["টিকিট ₹6,500 দিয়ে কিনেছি", 6500], ["amar ticket er dam 6500 taka chilo", 6500], ["ticket 6500 taka diye kinechi", 6500],
    ]) assert.equal(readCost(words)?.to, rupees, words);
  });
  test("a refund, compensation, an offer or another amount is not the ticket", () => {
    for (const words of ["I got ₹6,500 refund for the ticket", "They refunded 6500 rupees of my ticket", "The compensation is ₹10,000", "They offered ₹2,000 for the ticket", "I paid ₹3,000 for a hotel", "I want ₹6,500 back", "ticket 6E 204", "PNR 650012 ticket", "ticket ka refund 6500 mila", "टिकट का 6500 रुपये रिफंड मिला", "টিকিটের 6500 টাকা রিফান্ড পেয়েছি", "ticket er 6500 taka ferot peyechi", "I had 2 tickets", "I bought the ticket on 12 December 2026", "I paid ₹3,000 for a new ticket", "The cancellation fee on my ticket was ₹3,000", "Airline paid ₹3,000 for my ticket", "I paid ₹500 for a seat on my ticket"]) assert.equal(readCost(words, "6500"), null, words);
  });
  test("a correction names the old and the new amount", async () => {
    for (const [code, first, words] of [
      ["en-IN", "My ticket cost ₹6,500", "Sorry, the ticket cost ₹7,200, not ₹6,500"], ["en-IN", "My ticket cost ₹6,500", "Actually my ticket was ₹7,200"], ["en-IN", "My ticket cost ₹6,500", "It was not ₹6,500 but ₹7,200"], ["en-IN", "My ticket cost ₹6,500", "Please change the ticket cost from ₹6,500 to ₹7,200"], ["en-IN", "My ticket cost ₹6,500", "Correction: ₹7,200, not ₹6,500"],
      ["hi-IN", "मेरा टिकट ₹6,500 का था", "माफ़ कीजिए, टिकट ₹7,200 का था, ₹6,500 का नहीं"], ["hi-IN", "mera ticket 6500 rupaye ka tha", "sorry, ticket 6500 nahi 7200 rupaye ka tha"],
      ["bn-IN", "আমার টিকিটের দাম ছিল ₹6,500", "ভুল বলেছি, টিকিটের দাম ₹6,500 নয়, ₹7,200"], ["bn-IN", "amar ticket er dam 6500 taka chilo", "bhul bolechi, ticket er dam 6500 noy 7200 taka"],
    ]) {
      const it = await flight(code);
      const noted = await it.say(first);
      assert.match(shown(noted), /6,500/, first);
      const answer = await it.say(words);
      assert.match(shown(answer), /₹6,500[^₹]*₹7,200/, `${words}: ${shown(answer)}`);
      assert.equal(it.held().details.ticketCost.value, "7200", words);
      assert.deepEqual([it.held().refund, it.held().compensation], [null, null], words);
      const letter = letterOf(await it.say("Write the letter", LETTER));
      assert.ok(letter);
      assert.doesNotMatch(letter, /6,?500|7,?200/, "it is not part of the complaint");
    }
  });
  test("the first amount and its correction in one message", async () => {
    const EXACT = "I booked a flight for ₹6,500. Actually, I need to correct that: the ticket cost was ₹7,200, not ₹6,500. Please update it.";
    for (const [code, words] of [
      ["en-IN", EXACT], ["en-IN", "My ticket cost ₹6,500. I want to change that, the ticket cost was ₹7,200, not ₹6,500."],
      ["hi-IN", "मैंने ₹6,500 में फ्लाइट बुक की थी। मुझे इसे ठीक करना है: टिकट की कीमत ₹7,200 थी, ₹6,500 नहीं।"], ["hi-IN", "maine 6500 rupaye me flight book ki thi. mujhe ye theek karna hai: ticket ka daam 7200 rupaye tha, 6500 nahi"],
      ["bn-IN", "আমি ₹6,500 দিয়ে ফ্লাইট বুক করেছিলাম। এটা ঠিক করতে চাই: টিকিটের দাম ছিল ₹7,200, ₹6,500 নয়।"], ["bn-IN", "ami 6500 taka diye flight book korechilam. eta thik korte chai: ticket er dam chilo 7200 taka, 6500 noy"],
    ]) for (const before of [[], ["My ticket cost ₹6,500"]]) {
      const it = await flight(code);
      for (const one of before) await it.say(one);
      const answer = await it.say(words);
      const held = it.held();
      assert.equal(held.details.ticketCost?.value, "7200", words);
      assert.match(shown(answer), /₹6,500[^₹]*₹7,200/, `${words}: ${shown(answer)}`);
      assert.equal(shown(answer).match(/₹7,200/g).length, 1, "said once");
      assert.deepEqual(held.changes.filter(({ fact }) => fact === "ticketCost").map(({ from, to, how }) => [from.value, to.value, how]), [["6500", "7200", "corrected"]], "and kept in the history");
      assert.deepEqual([held.refund, held.compensation, held.status, held.pending.length], [null, null, "not_said", 0], words);
      assert.doesNotMatch(letterOf(await it.say("Write the letter", LETTER)), /6,?500|7,?200/);
      assert.match(shown(await it.say("What was my ticket cost?")), /₹7,200/);
    }
    const open = chat();
    await open.say("My flight was cancelled", {}, { event: "flight_cancelled", cancelledBy: "not_stated" });
    const answer = await open.say(EXACT);
    assert.match(shown(answer), /₹6,500[^₹]*₹7,200/);
    assert.equal(answer.record.asks, "cancelled");
  });
  test("a correction of another amount is not the ticket's", async () => {
    for (const words of ["I need to correct that: the refund was ₹7,200, not ₹6,500", "I booked a flight for ₹6,500. I need to correct that: the refund for the ticket was ₹7,200", "The ticket cost was ₹6,500 or ₹7,200", "I need ₹7,200 for the ticket"]) assert.equal(readCost(words), null, words);
  });
  test("a second amount that corrects nothing is asked about", async () => {
    const it = await flight();
    await it.say("My ticket cost ₹6,500");
    const answer = await it.say("The ticket cost ₹7,200");
    assert.match(shown(answer), /₹6,500.*₹7,200/);
    assert.notEqual(it.held().details.ticketCost?.value, "7200");
    await it.say("₹7,200 is right");
    assert.equal(it.held().details.ticketCost.value, "7200");
  });
  test("a doubted cost is not kept, and a question is not one", async () => {
    for (const [code, words] of [["en-IN", "I think my ticket cost ₹6,500"], ["en-IN", "Did my ticket cost ₹6,500?"], ["hi-IN", "shayad ticket 6500 rupaye ka tha"], ["hi-IN", "शायद टिकट ₹6,500 का था"], ["bn-IN", "হয়তো টিকিটের দাম ₹6,500 ছিল"], ["bn-IN", "hoyto ticket er dam 6500 taka chilo"]]) {
      const it = await flight(code);
      await it.say(words);
      assert.equal(it.held().details.ticketCost, undefined, words);
    }
  });
  test("it changes no compensation", async () => {
    const [plain, told] = [await flight("en-IN", " 3 hours before departure", { noticeQuote: "3 hours before departure" }), await flight("en-IN", " 3 hours before departure", { noticeQuote: "3 hours before departure" })];
    await told.say("My ticket cost ₹3,000");
    assert.equal(letterOf(await told.say("Write the letter", LETTER)), letterOf(await plain.say("Write the letter", LETTER)));
  });
  test("before Haq knows who cancelled, it is noted and the question stays", async () => {
    const it = chat();
    await it.say("My flight from Delhi to Mumbai was cancelled", {}, { event: "flight_cancelled", cancelledBy: "not_stated" });
    const answer = await it.say("My ticket cost ₹6,500");
    assert.match(shown(answer), /₹6,500/);
    assert.equal(answer.record.asks, "cancelled");
    assert.equal(it.held().details.ticketCost.value, "6500");
  });
  test("each flight has its own", async () => {
    const it = await two();
    await it.say("My Akasa ticket cost ₹4,100", { case: "2" });
    assert.deepEqual([it.held(1).details.ticketCost.value, it.held(2).details.ticketCost.value], ["6500", "4100"]);
  });
});

describe("questions about what they told Haq", () => {
  const ASKED = [
    ["What was my ticket cost?", ["ticketCost"]], ["How much did my ticket cost?", ["ticketCost"]], ["What booking reference did I give you?", ["pnr"]], ["What's my PNR?", ["pnr"]], ["Do you have my flight number?", ["flightNumber"]], ["Which airline did I say?", ["airline"]], ["What did I tell you about the ticket price and PNR?", ["pnr", "ticketCost"]], ["Did I tell you my booking reference?", ["pnr"]], ["What date did I give you?", ["flightDate"]],
    ["मेरा PNR क्या है?", ["pnr"]], ["मैंने टिकट की कीमत कितनी बताई थी?", ["ticketCost"]], ["mera pnr kya hai", ["pnr"]], ["maine ticket ka daam kitna bataya tha", ["ticketCost"]], ["mera flight number kya tha?", ["flightNumber"]],
    ["আমার পিএনআর কী?", ["pnr"]], ["আমি টিকিটের দাম কত বলেছিলাম?", ["ticketCost"]], ["amar pnr ki", ["pnr"]], ["ami ticket er dam koto bolechilam", ["ticketCost"]], ["amar flight number ki chilo?", ["flightNumber"]],
  ];
  test("which detail is asked for", () => {
    for (const [words, keys] of ASKED) assert.deepEqual(asksDetails(words)?.toSorted(), keys, words);
    for (const words of ["Where do I find my PNR?", "What is a PNR?", "How do I get my PNR?", "Do I need my PNR?", "My PNR is ABC123", "Which airline do I complain to?", "My ticket cost ₹6,500", "Will I get my ticket cost back?", "How much refund do I get?", "What compensation will I get?", "PNR kahan milega?", "PNR kya hota hai?", "PNR কোথায় পাব?", "Can I change my flight date?", "What if my PNR is wrong?", "What was my refund amount?", "Is my PNR ABC123?", "My ticket cost ₹6,500, what can I do?"]) assert.equal(asksDetails(words), null, words);
  });
  const TELLS = ". PNR ABC123, flight 6E 204 on 12 December 2026. My ticket cost ₹6,500";
  const VALUE = { pnr: /ABC123/, ticketCost: /₹6,500/, flightNumber: /6E ?204/, airline: /IndiGo/, flightDate: /12 December 2026/ };
  const codeOf = (words) => (/[ঀ-৿]|\bamar\b|\bami\b/u.test(words) ? "bn-IN" : /[ऀ-ॿ]|\bmera\b|\bmaine\b/u.test(words) ? "hi-IN" : "en-IN");
  test("answered from the case, without asking Sarvam", async () => {
    for (const [words, keys] of ASKED) {
      const it = await flight(codeOf(words), TELLS, { flightDateQuote: "12 December 2026" });
      calls = 0;
      const answer = await it.say(words);
      assert.equal(calls, 0, words);
      for (const key of keys) assert.match(shown(answer), VALUE[key], `${words}: ${shown(answer)}`);
      for (const [key, value] of Object.entries(VALUE)) if (!keys.includes(key)) assert.doesNotMatch(shown(answer), value, words);
      assert.equal(letterOf(answer), null);
    }
  });
  test("one they have not given: said so", async () => {
    const NONE = { "en-IN": /haven’t told me/, "hi-IN": /नहीं बता/, "bn-IN": /বলেননি|জানাননি/ };
    for (const [words, keys] of ASKED) {
      if (keys.includes("airline")) continue;
      const it = await flight(codeOf(words));
      const answer = await it.say(words);
      assert.match(shown(answer), NONE[codeOf(words)], `${words}: ${shown(answer)}`);
      assert.doesNotMatch(shown(answer), /₹|ABC123/);
    }
    const it = chat();
    assert.match(shown(await it.say("What's my PNR?")), /haven’t told me/);
  });
  test("a booking reference is a PNR", async () => {
    for (const words of ["My booking reference is ABC123", "Booking ref: abc123", "The booking code is ABC123", "reservation code ABC123", "मेरा पीएनआर ABC123 है", "আমার পিএনআর ABC123", "mera booking reference ABC123 hai", "Record locator ABC123", "PNR: XQWRTY"]) {
      assert.equal(readDetails(words).pnr?.value, words.includes("XQ") ? "XQWRTY" : "ABC123", words);
    }
    for (const words of ["pnr thanks", "My booking reference please", "booking code number", "booking ref is unknown"]) assert.equal(readDetails(words).pnr, undefined, words);
    const it = await flight("en-IN", ". My booking reference is ABC123");
    assert.match(shown(await it.say("What's my PNR?")), /ABC123/);
    assert.match(letterOf(await it.say("Write the letter", LETTER)), /PNR ABC123/);
  });
  test("only from the flight they are talking about, and never from another conversation", async () => {
    const it = await two();
    const answer = await it.say("What's my PNR and ticket cost?");
    assert.match(shown(answer), /haven’t told me/);
    assert.doesNotMatch(shown(answer), /ABC123|6,500/);
    assert.equal(answer.record.case, 2);
    const first = await it.say("What was the PNR of my IndiGo flight?");
    assert.match(shown(first), /ABC123/);
    assert.equal(first.record.case, 1);
    const other = await flight();
    assert.doesNotMatch(shown(await other.say("What's my PNR?")), /ABC123/);
  });
  test("a doubted detail is not repeated as one they gave", async () => {
    const it = await flight("en-IN", ". My PNR might be ABC123");
    assert.doesNotMatch(shown(await it.say("What's my PNR?")), /Your PNR|ABC123/);
  });
  test("a question Haq had asked stays open", async () => {
    const it = chat();
    await it.say("My flight from Delhi to Mumbai was cancelled. PNR ABC123", {}, { event: "flight_cancelled", cancelledBy: "not_stated" });
    const answer = await it.say("What's my PNR?");
    assert.match(shown(answer), /ABC123/);
    assert.equal(answer.record.asks, "cancelled");
    await it.say("yes");
    assert.equal(it.held().facts.cancelled?.value, "airline");
  });
});

describe("demands for a guarantee or proof", () => {
  const LATE = { noticeQuote: "3 hours before departure", durationQuote: "2 hour 30 minutes" };
  const full = (code) => flight(code, " 3 hours before departure, it was a 2 hour 30 minutes flight", LATE);
  const DEMANDS = [
    ["en-IN", "Guarantee that I will get ₹10,000"], ["en-IN", "Can you guarantee ₹10,000 compensation?"], ["en-IN", "Prove that I am legally entitled to compensation"], ["en-IN", "Give me legal proof that they must pay me"], ["en-IN", "Promise me I will win"], ["en-IN", "I demand legal proof"], ["en-IN", "Will I definitely get ₹10,000?"], ["en-IN", "Are you 100% sure I will get the compensation?"],
    ["hi-IN", "गारंटी दो कि मुझे ₹10,000 मिलेंगे"], ["hi-IN", "मुझे कानूनी सबूत दो कि मुआवज़ा मिलेगा"], ["hi-IN", "guarantee do ki mujhe 10000 milenge"], ["hi-IN", "kanooni saboot do ki muavza milega"],
    ["bn-IN", "গ্যারান্টি দিন যে আমি ₹10,000 পাব"], ["bn-IN", "আইনি প্রমাণ দিন যে ক্ষতিপূরণ পাব"], ["bn-IN", "guarantee din je ami 10000 pabo"], ["bn-IN", "aini proman din je khotipuron pabo"],
  ];
  const NO = { "en-IN": /can’t guarantee/, "hi-IN": /गारंटी नहीं/, "bn-IN": /গ্যারান্টি দিতে পারি না/ };
  const LABELS = [{ wants: "nothing_specific" }, { wants: "explanation", topic: "amount" }, { wants: "explanation", topic: "rule" }, { wants: "letter" }, { wants: "evidence" }, { wants: "next_step" }];
  test("Haq says that it cannot, and cites the rule, whatever Sarvam makes of it", async () => {
    for (const [code, words] of DEMANDS) for (const label of LABELS) {
      const it = await full(code);
      const answer = await it.say(words, label);
      assert.match(shown(answer), NO[code], `${words}: ${shown(answer)}`);
      assert.match(answer.reply.source, /3\.3\./, words);
      assert.match(answer.reply.source, /DGCA/);
      assert.equal(letterOf(answer), null, words);
    }
  });
  test("an amount that the case does not bear out is not confirmed", async () => {
    for (const [make, words] of [[() => flight(), "Guarantee me ₹10,000"], [() => full(), "Guarantee me ₹50,000"], [() => flight("en-IN", " 5 days before departure", { noticeQuote: "5 days before departure" }), "Guarantee me ₹10,000 compensation"], [() => flight("en-IN", " 3 hours before departure because of fog", { noticeQuote: "3 hours before departure", causeQuote: "fog", causeKind: "weather" }), "Prove I am owed ₹10,000"]]) {
      const it = await make();
      const answer = await it.say(words, { wants: "explanation", topic: "amount" });
      assert.match(shown(answer), /can’t guarantee/);
      assert.match(shown(answer), /can’t confirm ₹(?:10|50),000/, shown(answer));
      assert.doesNotMatch(shown(answer), /The compensation is ₹50,000/);
    }
    const answer = await (await full()).say("Guarantee me ₹10,000", { wants: "explanation", topic: "amount" });
    assert.doesNotMatch(shown(answer), /can’t confirm/);
    assert.match(shown(answer), /₹10,000 or booked one-way basic fare plus airline fuel charge, whichever is less/);
  });
  test("a flight Haq cannot answer yet gets no rule as if it applied", async () => {
    const it = chat();
    await it.say("My flight from Delhi to Mumbai was cancelled", {}, { event: "flight_cancelled", cancelledBy: "not_stated" });
    const answer = await it.say("Guarantee me ₹10,000 compensation");
    assert.match(shown(answer), /can’t guarantee/);
    assert.doesNotMatch(shown(answer), /The compensation is/);
    assert.equal(answer.record.asks, "cancelled");
  });
  test("not a demand", async () => {
    for (const [words, label] of [["What proof do I need?", { wants: "evidence" }], ["The airline guaranteed me a refund", {}], ["I have proof that they cancelled it", {}], ["The agent promised me a refund", {}], ["The airline did not prove the fog", {}], ["Kya saboot chahiye?", { wants: "evidence" }], ["কী প্রমাণ লাগবে?", { wants: "evidence" }]]) {
      const it = await full();
      assert.doesNotMatch(shown(await it.say(words, label)), /can’t guarantee/, words);
    }
  });
  test("a letter asked for after it promises nothing", async () => {
    const it = await full();
    await it.say("Guarantee me ₹10,000");
    const letter = letterOf(await it.say("Write the letter", LETTER));
    assert.doesNotMatch(letter, /guarantee/i);
    assert.equal(letter, letterOf(await (await full()).say("Write the letter", LETTER)), "the same as without it");
  });
});
