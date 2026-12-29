// Run with: node --test app/api/answer/uncertain.test.mjs
// What a person doubts, asks, supposes or is told in two ways never becomes a fact, and never reaches a complaint.
// Sarvam is replaced by a fake. These are regression tests, written for this code, not unseen acceptance data.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { buildCase, parseHistory } from "../../../lib/case.ts";
import { addTurn, isAnswer, newConversation, previousMessages, takenCases } from "../../../lib/conversations.ts";
import { POST } from "./route.ts";

const [realFetch, realError] = [globalThis.fetch, console.error];
beforeEach(() => {
  process.env.SARVAM_API_KEY = "test-key";
  process.env.HAQ_UNREVIEWED_RULES = "local";
  console.error = () => {};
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
const questions = (answer) => shown(answer).match(/Reply yes or no|Reply with a number|हाँ या नहीं लिखें|নম্বর লিখে উত্তর দিন|হ্যাঁ বা না লিখুন/g)?.length ?? 0;
const LETTER = { wants: "letter" };
// Whatever Sarvam makes of who it was.
const LABELS = [{ event: "flight_cancelled", cancelledBy: "not_stated" }, { event: "flight_cancelled", cancelledBy: "airline" }, { event: "flight_cancelled", cancelledBy: "someone_else" }, {}];
const PASSIVE = { "en-IN": "My flight from Delhi to Mumbai was cancelled", "hi-IN": "मेरी दिल्ली से मुंबई की फ्लाइट रद्द हो गई", "bn-IN": "আমার দিল্লি থেকে মুম্বাইয়ের ফ্লাইট বাতিল হয়েছে" };
const each = (groups, run) => { for (const [name, [code, list]] of Object.entries(groups)) test(name, () => run(list, code)); };

const DOUBTED = {
  English: ["en-IN", ["I'm not sure whether the airline cancelled it or my travel agent did", "I am not sure whether IndiGo cancelled it", "Maybe the airline cancelled it", "I think the airline cancelled it", "Perhaps IndiGo cancelled it", "I don't know if IndiGo cancelled it", "IndiGo cancelled it, I think", "IndiGo cancelled it, but I'm not sure", "I can't say whether the airline cancelled it", "The airline probably cancelled it", "As far as I know the airline cancelled it", "It's possible that IndiGo cancelled it", "I'm not 100% sure IndiGo cancelled it", "IndiGo cancelled my flight or maybe the agent did"]],
  Hindi: ["hi-IN", ["पता नहीं एयरलाइन ने रद्द की या एजेंट ने", "शायद एयरलाइन ने रद्द की", "मुझे लगता है एयरलाइन ने रद्द की", "एयरलाइन ने रद्द की, पक्का नहीं पता", "एयरलाइन ने रद्द की होगी"]],
  Bengali: ["bn-IN", ["জানি না এয়ারলাইন বাতিল করেছে নাকি এজেন্ট", "হয়তো এয়ারলাইন বাতিল করেছে", "মনে হয় এয়ারলাইন বাতিল করেছে", "এয়ারলাইন বাতিল করেছে কিনা জানি না"]],
  "Roman Hindi": ["hi-IN", ["mujhe nahi pata airline ne cancel ki ya agent ne", "shayad airline ne cancel ki", "mujhe lagta hai airline ne cancel ki", "airline ne cancel ki ya nahi pata nahi", "airline ne cancel ki hogi"]],
  "Roman Bengali": ["bn-IN", ["jani na airline batil koreche naki agent", "hoyto airline batil koreche", "mone hoy airline batil koreche", "airline batil koreche kina jani na"]],
};
const ASKED = {
  English: ["en-IN", ["Did the airline cancel it?", "Has IndiGo cancelled it?", "Was it cancelled by the airline?", "The airline cancelled it?"]],
  Hindi: ["hi-IN", ["क्या एयरलाइन ने रद्द की?", "एयरलाइन ने रद्द की क्या?"]],
  Bengali: ["bn-IN", ["এয়ারলাইন কি বাতিল করেছে?", "এয়ারলাইন বাতিল করেছে কি?"]],
  "Roman Hindi": ["hi-IN", ["kya airline ne cancel ki?", "airline ne cancel ki kya?"]],
  "Roman Bengali": ["bn-IN", ["airline ki batil koreche?", "airline batil koreche ki?"]],
};
const SUPPOSED = {
  English: ["en-IN", ["Assume the airline cancelled it", "Suppose IndiGo cancelled it", "If the airline cancelled it, what do I get?"]],
  Hindi: ["hi-IN", ["मान लो एयरलाइन ने रद्द की", "अगर एयरलाइन ने रद्द की तो क्या मिलेगा?"]],
  Bengali: ["bn-IN", ["ধরে নিন এয়ারলাইন বাতিল করেছে", "যদি এয়ারলাইন বাতিল করে তাহলে কী পাব?"]],
  "Roman Hindi": ["hi-IN", ["maan lo airline ne cancel ki", "agar airline ne cancel ki to kya milega?"]],
  "Roman Bengali": ["bn-IN", ["dhore nin airline batil koreche", "jodi airline batil kore tahole ki pabo?"]],
};
const DISPUTED = {
  English: ["en-IN", ["The airline says my agent cancelled it, my agent says the airline cancelled it", "The airline says I cancelled it", "The airline says my agent cancelled it", "I was told IndiGo cancelled my flight but the airline denies it"]],
  Hindi: ["hi-IN", ["एयरलाइन कहती है मेरे एजेंट ने रद्द की, एजेंट कहता है एयरलाइन ने रद्द की", "एयरलाइन कहती है कि मैंने रद्द की"]],
  Bengali: ["bn-IN", ["এয়ারলাইন বলছে আমার এজেন্ট বাতিল করেছে, এজেন্ট বলছে এয়ারলাইন বাতিল করেছে"]],
  "Roman Hindi": ["hi-IN", ["airline bol rahi hai agent ne cancel ki, agent bol raha hai airline ne cancel ki"]],
  "Roman Bengali": ["bn-IN", ["airline bolche agent batil koreche, agent bolche airline batil koreche"]],
};
// Not settled: no claim, no amount, no letter, and it is still asked.
async function open(list, code) {
  for (const words of list) for (const label of LABELS) {
    const it = chat(code);
    await it.say(PASSIVE[code], {}, { event: "flight_cancelled", cancelledBy: "not_stated" });
    const answer = await it.say(words, {}, label);
    assert.equal(it.held().facts.cancelled, undefined, words);
    assert.equal(it.held().event, "unclear", words);
    assert.deepEqual([answer.covered, answer.record.asks, questions(answer)], [false, "cancelled", 1], `${words}: ${shown(answer)}`);
    assert.ok(!it.held().claims.some(({ field, status }) => field === "cancelled" && (status === "confirmed" || status === "reported")), words);
  }
}
async function noLetter(list, code) {
  for (const words of list) for (const label of LABELS) for (const first of [null, PASSIVE[code]]) {
    const it = chat(code);
    if (first) await it.say(first, {}, { event: "flight_cancelled", cancelledBy: "not_stated" });
    for (const answer of [await it.say(words, {}, label), await it.say("Write the complaint letter", LETTER)]) {
      assert.equal(letterOf(answer), null, `${words}: ${shown(answer)}`);
      assert.doesNotMatch(shown(answer), /₹/, words);
    }
  }
}

describe("who cancelled, in the reply", () => {
  describe("doubted", () => each(DOUBTED, open));
  describe("asked", () => each(ASKED, open));
  describe("supposed", () => each(SUPPOSED, open));
  describe("said in two ways, or only claimed by the airline", () => each(DISPUTED, open));
  test("'Yes, it was cancelled' does not say by whom", async () => {
    for (const [code, words] of [["en-IN", "Yes, it was cancelled"], ["en-IN", "Yes, the flight was cancelled"], ["en-IN", "Yes, I think so"], ["hi-IN", "हाँ, रद्द हो गई थी"], ["hi-IN", "haan, cancel ho gayi thi"], ["hi-IN", "haan shayad"], ["bn-IN", "হ্যাঁ, বাতিল হয়েছে"], ["bn-IN", "hya, batil hoyeche"]]) await open([words], code);
  });
  test("someone who does not know is told where to look, and is asked one thing", async () => {
    const it = chat();
    await it.say(PASSIVE["en-IN"], {}, LABELS[0]);
    const answer = await it.say("I'm not sure whether the airline cancelled it or my agent did", {}, LABELS[1]);
    assert.match(shown(answer), /not settled/);
    assert.equal(questions(answer), 1);
  });
  test("a doubt later takes a cancellation back, a question does not", async () => {
    const it = chat();
    await it.say("IndiGo cancelled my flight from Delhi to Mumbai", {}, LABELS[1]);
    await it.say("Did the airline cancel it?", {}, LABELS[1]);
    assert.equal(it.held().facts.cancelled.value, "airline");
    const answer = await it.say("Actually I'm not sure whether the airline cancelled it", {}, LABELS[1]);
    assert.equal(it.held().facts.cancelled, undefined);
    assert.equal(answer.record.asks, "cancelled");
    assert.equal(letterOf(await it.say("Write the letter", LETTER)), null);
  });
});

describe("who cancelled, in the letter", () => {
  describe("doubted", () => each(DOUBTED, noLetter));
  describe("asked", () => each(ASKED, noLetter));
  describe("supposed", () => each(SUPPOSED, noLetter));
  describe("said in two ways", () => each(DISPUTED, noLetter));
});

describe("what is said clearly is still believed", () => {
  each({
    English: ["en-IN", ["IndiGo cancelled my flight, what can I do?", "IndiGo cancelled my flight and I don't know what to do", "I don't know why IndiGo cancelled my flight", "Can I get a refund, since IndiGo cancelled my flight?", "My travel agent told me that IndiGo cancelled my flight", "I'm not sure how much I am owed, but IndiGo cancelled my flight", "IndiGo cancelled my flight maybe 3 hours before departure", "The airline cancelled my flight. I think I should get a refund", "IndiGo cancelled my flight and didn't say whether I get a refund", "Not sure what my rights are. IndiGo cancelled my flight yesterday", "The airline told me they cancelled my flight"]],
    Hindi: ["hi-IN", ["इंडिगो ने मेरी फ्लाइट रद्द कर दी, अब क्या करूँ?", "पता नहीं क्यों इंडिगो ने मेरी फ्लाइट रद्द कर दी", "इंडिगो ने फ्लाइट रद्द कर दी, पता नहीं पैसे मिलेंगे या नहीं"]],
    Bengali: ["bn-IN", ["ইন্ডিগো আমার ফ্লাইট বাতিল করেছে, এখন কী করব?", "জানি না কেন ইন্ডিগো আমার ফ্লাইট বাতিল করেছে", "ইন্ডিগো ফ্লাইট বাতিল করেছে, জানি না টাকা পাব কিনা"]],
    "Roman Hindi": ["hi-IN", ["IndiGo ne meri flight cancel kar di ab kya karu?", "pata nahi kyun IndiGo ne meri flight cancel kar di"]],
    "Roman Bengali": ["bn-IN", ["IndiGo amar flight batil koreche ekhon ki korbo?", "jani na keno IndiGo amar flight batil koreche"]],
  }, async (list, code) => {
    for (const words of list) for (const label of LABELS.slice(0, 2)) {
      const it = chat(code);
      const answer = await it.say(words, {}, { ...label, airlineQuote: null });
      assert.equal(it.held().facts.cancelled?.value, "airline", words);
      assert.ok(letterOf(answer), words);
    }
  });
  test("clear answers", async () => {
    for (const words of ["The airline cancelled it", "Yes, they cancelled it", "Yes", "Yes, write the complaint", "The airline did it, I don't know why"]) {
      const it = chat();
      await it.say(PASSIVE["en-IN"], {}, LABELS[0]);
      await it.say(words, {}, LABELS[0]);
      assert.equal(it.held().facts.cancelled?.value, "airline", words);
    }
  });
});

const CLEAR = "IndiGo cancelled my flight from Delhi to Mumbai";
const flight = async (code = "en-IN", more = "", facts = {}) => {
  const it = chat(code);
  await it.say(`${CLEAR}${more}`, {}, { event: "flight_cancelled", cancelledBy: "airline", airlineQuote: "IndiGo", fromQuote: "Delhi", toQuote: "Mumbai", ...facts });
  return it;
};
const LATE = /not informed at least 24 hours|कम से कम 24 घंटे पहले|অন্তত 24 ঘণ্টা আগে/;
const MISSED = /missed a connecting|कनेक्टिंग|কানেক্টিং/;

describe("every other fact in the letter", () => {
  test("a doubted time before departure is asked about and not stated", async () => {
    for (const [code, words, quote] of [
      ["en-IN", "I am not sure if I was told 3 hours before departure or 2 days before departure", "3 hours before departure"], ["en-IN", "I think they told me 3 hours before departure", "3 hours before departure"], ["en-IN", "They told me maybe 3 hours before departure", "3 hours before departure"], ["en-IN", "One email says I was told 3 hours before departure. Another message says 2 days before departure", "3 hours before departure"],
      ["hi-IN", "शायद उड़ान से 3 घंटे पहले बताया", "उड़ान से 3 घंटे पहले"], ["hi-IN", "shayad udaan se 3 ghante pehle bataya", "udaan se 3 ghante pehle"], ["bn-IN", "হয়তো ফ্লাইট ছাড়ার 3 ঘণ্টা আগে জানিয়েছে", "ফ্লাইট ছাড়ার 3 ঘণ্টা আগে"], ["bn-IN", "hoyto flight charar 3 ghonta age janiyeche", "flight charar 3 ghonta age"],
    ]) {
      const it = await flight(code);
      const answer = await it.say(words, {}, { noticeQuote: quote });
      assert.equal(it.held().facts.notice, undefined, words);
      assert.equal(answer.record.asks, "notice", `${words}: ${shown(answer)}`);
      assert.equal(questions(answer), 1);
      const letter = letterOf(await it.say("Write the letter", LETTER));
      if (letter) assert.doesNotMatch(letter, LATE, words);
      // Their yes settles it.
      const other = await flight(code);
      await other.say(words, {}, { noticeQuote: quote });
      await other.say("yes");
      assert.equal(other.held().facts.notice?.value, "late", words);
      assert.match(letterOf(await other.say("Write the letter", LETTER)), LATE);
    }
  });
  test("a doubted missed connection is asked about, with no letter until then", async () => {
    for (const [code, words, quote] of [["en-IN", "I may have missed a connecting flight on the same ticket", "missed a connecting flight"], ["hi-IN", "शायद मेरी कनेक्टिंग फ्लाइट मिस हो गई", "कनेक्टिंग फ्लाइट मिस"], ["bn-IN", "হয়তো আমার কানেক্টিং ফ্লাইট মিস হয়েছে", "কানেক্টিং ফ্লাইট মিস"], ["hi-IN", "shayad meri connecting flight miss ho gayi", "connecting flight miss"], ["bn-IN", "hoyto amar connecting flight miss hoyeche", "connecting flight miss"]]) {
      const it = await flight(code);
      const answer = await it.say(words, {}, { missedConnectionQuote: quote, sameTicketQuote: words.includes("same ticket") ? "on the same ticket" : null });
      assert.equal(it.held().facts.missedConnection, undefined, words);
      assert.equal(answer.record.asks, "fact", shown(answer));
      assert.equal(questions(answer), 1);
      const asked = await it.say("Write the letter", LETTER);
      assert.equal(letterOf(asked), null);
      assert.equal(asked.record.asks, "fact");
      const no = await it.say("no");
      assert.equal(it.held().facts.missedConnection, undefined);
      assert.doesNotMatch(letterOf(no), MISSED, "what they had asked for, without it");
    }
  });
  test("a yes to a missed connection counts, and a doubted ticket is not called the same one", async () => {
    const it = await flight();
    await it.say("I may have missed a connecting flight", {}, { missedConnectionQuote: "missed a connecting flight" });
    await it.say("yes");
    assert.equal(it.held().facts.missedConnection.value, true);
    const other = await flight();
    const answer = await other.say("I am not sure if the connecting flight I missed was on the same ticket", {}, { missedConnectionQuote: "connecting flight I missed", sameTicketQuote: "on the same ticket" });
    assert.equal(other.held().facts.sameTicket, undefined);
    assert.equal(other.held().facts.missedConnection.value, true, "that one was missed is not what they doubt");
    assert.doesNotMatch(shown(answer), /booked on the same ticket number/);
    assert.doesNotMatch(letterOf(await other.say("Write the letter", LETTER)), MISSED);
  });
  test("a contact they may not have given, or a flight they may have taken: asked before a claim", async () => {
    for (const [words, facts, fact] of [["I'm not sure, maybe I did not give my phone number when booking", { contactQuote: "did not give my phone number" }, "contactMissing"], ["I think I accepted the other flight", { acceptedQuote: "accepted the other flight" }, "accepted"]]) {
      const it = await flight();
      const answer = await it.say(words, {}, facts);
      assert.equal(it.held().facts[fact], undefined, words);
      assert.equal(answer.record.asks, "fact", shown(answer));
      assert.equal(letterOf(await it.say("Write the letter", LETTER)), null);
      await it.say("yes");
      assert.equal(it.held().facts[fact].value, true);
    }
  });
  test("a doubted date, flight number or PNR stays a blank", async () => {
    for (const [code, words, facts, blank] of [
      ["en-IN", "The flight was maybe on 12 December 2026", { flightDateQuote: "12 December 2026" }, "[date]"], ["en-IN", "Maybe the flight was 6E 204", {}, "[flight number]"], ["en-IN", "My PNR might be ABC123, not sure", {}, "[PNR]"], ["en-IN", "The PNR is ABC123 or ABC124", {}, "[PNR]"], ["en-IN", "Is my PNR ABC123?", {}, "[PNR]"],
      ["hi-IN", "शायद PNR ABC123 है", {}, "[PNR]"], ["hi-IN", "shayad PNR ABC123 hai", {}, "[PNR]"], ["bn-IN", "হয়তো PNR ABC123", {}, "[PNR]"], ["bn-IN", "PNR ABC123 mone hoy", {}, "[PNR]"], ["hi-IN", "shayad flight 6E 204 thi", {}, "[फ्लाइट नंबर]"], ["bn-IN", "hoyto flight 6E 204 chilo", {}, "[ফ্লাইট নম্বর]"],
    ]) {
      const it = await flight(code);
      const answer = await it.say(words, {}, facts);
      if (letterOf(answer)) assert.ok(letterOf(answer).includes(blank), words);
      const letter = letterOf(await it.say("Write the letter", LETTER));
      assert.ok(letter.includes(blank), `${words}: ${letter}`);
    }
  });
  test("a doubted length names no amount", async () => {
    const it = await flight("en-IN", " 3 hours before departure", { noticeQuote: "3 hours before departure" });
    const answer = await it.say("I think the flight takes 2 hours 30 minutes", {}, { durationQuote: "2 hours 30 minutes" });
    assert.equal(it.held().facts.cap, undefined);
    assert.match(shown(answer), /weren’t sure/);
    assert.doesNotMatch(letterOf(await it.say("Write the letter", LETTER)), /₹/);
  });
  test("a doubted cause brings no compensation, and is not stated", async () => {
    const it = await flight("en-IN", " 3 hours before departure", { noticeQuote: "3 hours before departure" });
    await it.say("Maybe it was because of fog", {}, { causeQuote: "fog", causeKind: "weather" });
    assert.equal(it.held().facts.extraordinary, undefined);
    const letter = letterOf(await it.say("Write the letter", LETTER));
    assert.doesNotMatch(letter, /fog|full ticket refund plus/);
  });
  test("an earlier complaint, a refusal or money that they only think of is asked about", async () => {
    for (const [words, news] of [["I think I already complained to IndiGo", { status: "complained", statusQuote: "I already complained to IndiGo" }], ["Maybe they refused my complaint", { status: "refused", statusQuote: "they refused my complaint" }], ["I think I received the full refund", { money: [{ of: "refund", state: "full", quote: "I received the full refund" }] }], ["shayad unhone mana kar diya", { status: "refused", statusQuote: "unhone mana kar diya" }], ["hoyto refund peyechi", { money: [{ of: "refund", state: "received", quote: "refund peyechi" }] }]]) {
      const it = await flight();
      const answer = await it.say(words, news);
      const held = it.held();
      assert.deepEqual([held.complained, held.outcome, held.refund], [null, null, null], words);
      assert.equal(questions(answer) <= 1, true);
      const letter = letterOf(await it.say("Write the letter", LETTER));
      assert.doesNotMatch(letter ?? "", /already complained|refused my request|I have received/, words);
    }
  });
  test("a known fact is not replaced by a doubted one, and a doubt takes it back", async () => {
    const it = await flight("en-IN", ". PNR ABC123", {});
    await it.say("Sorry, maybe the PNR is XYZ789");
    assert.doesNotMatch(letterOf(await it.say("Write the letter", LETTER)), /XYZ789/);
    const other = await flight("en-IN", ". PNR ABC123", {});
    await other.say("I'm not sure if the PNR is ABC123");
    assert.match(letterOf(await other.say("Write the letter", LETTER)), /PNR \[PNR\]/);
  });
  test("clear facts, and rough ones, are still stated", async () => {
    const it = await flight("en-IN", " about 3 hours before departure. PNR ABC123, flight 6E 204 on 12 December 2026", { noticeQuote: "about 3 hours before departure", flightDateQuote: "12 December 2026" });
    const letter = letterOf(await it.say("Write the letter", LETTER));
    assert.match(letter, /6E204 on 12 December 2026, PNR ABC123/);
    assert.match(letter, LATE);
  });
});

describe("news of a cancellation is no news of a complaint", () => {
  const FIRST = "My flight was cancelled. I received a cancellation notification, but I am not sure whether the airline cancelled it or whether something happened with my booking.";
  const THEN = "IndiGo cancelled my flight. I received an SMS from the airline confirming that the flight was cancelled. I did not request the cancellation.";
  const STATUSES = ["not_said", "complained", "acknowledged", "contacted", "filled", "refused", "no_reply", "unsolved", "decided", "resolved"];
  const piecesOf = (words) => [null, words, ...words.split(/(?<=[.।]) /)];
  test("the exact conversation, whatever Sarvam makes of it", async () => {
    for (const status of STATUSES) for (const statusQuote of piecesOf(THEN)) {
      const it = chat();
      const first = await it.say(FIRST, { status, statusQuote: "I received a cancellation notification" }, LABELS[0]);
      assert.equal(first.record.asks, "cancelled");
      assert.doesNotMatch(shown(first), /complaint yourself|Does that mean/);
      const answer = await it.say(THEN, { status, statusQuote }, { ...LABELS[1], airlineQuote: "IndiGo" });
      const held = it.held();
      assert.equal(answer.covered, true, `${status} ${statusQuote}: ${shown(answer)}`);
      assert.doesNotMatch(shown(answer), /Does that mean|sent the complaint yourself|filled in the form/, `${status} ${statusQuote}`);
      assert.deepEqual([held.facts.cancelled.value, held.complained, held.outcome, held.status, held.doubts.length], ["airline", null, null, "not_said", 0], `${status} ${statusQuote}`);
      assert.doesNotMatch(letterOf(answer), /already complained/);
    }
  });
  test("the same in other words and languages", async () => {
    for (const [code, words] of [
      ["en-IN", "IndiGo cancelled my flight. I got an email from the airline saying the flight was cancelled. I never asked for the cancellation."], ["en-IN", "The airline cancelled my flight. I didn't request it."],
      ["hi-IN", "इंडिगो ने मेरी फ्लाइट रद्द कर दी। मैंने रद्द करने को नहीं कहा था।"], ["hi-IN", "IndiGo ne meri flight cancel kar di. maine cancel karne ko nahi kaha tha."],
      ["bn-IN", "ইন্ডিগো আমার ফ্লাইট বাতিল করেছে। আমি বাতিল করতে বলিনি।"], ["bn-IN", "IndiGo amar flight batil koreche. ami batil korte bolini."],
    ]) for (const status of STATUSES) for (const statusQuote of piecesOf(words)) {
      const it = chat(code);
      await it.say(PASSIVE[code], {}, LABELS[0]);
      const answer = await it.say(words, { status, statusQuote }, LABELS[1]);
      assert.notEqual(answer.record.asks, "status", `${words} ${status} ${statusQuote}: ${shown(answer)}`);
      assert.notEqual(answer.record.asks, "submitted", words);
      assert.deepEqual([it.held().facts.cancelled?.value, it.held().complained, it.held().doubts.length], ["airline", null, 0], `${words} ${status} ${statusQuote}`);
    }
  });
  test("a complaint they do talk about is still heard, or asked about", async () => {
    for (const [words, status, statusQuote, asks] of [
      ["I sent the complaint about the cancellation to IndiGo", "complained", "I sent the complaint about the cancellation", null], ["I emailed IndiGo that the flight was cancelled", "complained", "I emailed IndiGo", null],
      ["I received an SMS from the airline confirming my complaint about the cancelled flight", "acknowledged", "confirming my complaint", null],
      ["I took the cancellation up with IndiGo", "complained", "I took the cancellation up with IndiGo", "status"], ["I think I complained about the cancellation", "complained", "I complained about the cancellation", "status"],
      ["I filled in the complaint form on their website", "filled", "I filled in the complaint form", "submitted"],
    ]) {
      const it = await flight();
      const answer = await it.say(words, { status, statusQuote });
      if (asks) assert.equal(answer.record.asks, asks, `${words}: ${shown(answer)}`);
      else assert.ok(it.held().complained, words);
    }
  });
});

test("a doubt about one flight changes nothing in another", async () => {
  const it = await flight("en-IN", " 3 hours before departure. PNR ABC123", { noticeQuote: "3 hours before departure" });
  const words = "Maybe Akasa cancelled my flight from Pune to Goa";
  await it.say(words, { case: "new", happened: "cancellation", problemQuote: words }, { event: "flight_cancelled", cancelledBy: "airline", airlineQuote: "Akasa", fromQuote: "Pune", toQuote: "Goa" });
  assert.equal(it.held(1).facts.cancelled.value, "airline");
  assert.equal(it.held(1).details.pnr.value, "ABC123");
  assert.equal(it.held(2).facts.cancelled, undefined);
  assert.equal(it.held(2).details.pnr, undefined);
});
