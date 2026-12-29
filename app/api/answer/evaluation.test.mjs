// Faults found by the real-model evaluation on 28 December 2026. The quotes are the ones Sarvam
// returned, or could. Sarvam is replaced by a fake here.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { isAcknowledgement, isOnlyThanks } from "../../../lib/case.ts";
import { readEvent, readFacts } from "../../../lib/facts.ts";
import { reachedIn } from "../../../lib/understand.ts";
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

const cap = (quote, before = "") => readFacts(`Flight ${before}${quote}`, { durationQuote: quote }).cap;
const notice = (quote) => readFacts(`Flight cancel. ${quote}`, { noticeQuote: quote }).notice;

describe("a time is read whole, or not at all", () => {
  test("the three wrong amounts", () => {
    assert.equal(cap("সোয়া দুই ঘণ্টার"), "10,000");
    assert.equal(cap("Do ghante 5 minute ki flight hai"), "10,000");
    assert.equal(cap("2 ghonta 45 minute er"), "10,000");
  });

  test("durations in Latin letters, in many spellings", () => {
    const all = {
      "5,000": ["ek ghanta", "1 ghante", "45 minute", "pachas minute", "paune ek ghanta", "ek ghonta", "pone ek ghonta", "aadha ghanta"],
      "7,500": ["dedh ghanta", "derh ghante", "sava ghanta", "sawa ek ghante", "2 ghante", "do ghante", "der ghonta", "dui ghonta", "paune do ghante", "1 ghanta 20 minute", "ek ghonta dosh minute", "soya ek ghonta"],
      "10,000": ["dhai ghante", "sava do ghante", "sawa 2 ghante", "sadhe teen ghante", "saadhe 3 ghanta", "arai ghonta", "soya dui ghonta", "share tin ghonta", "teen ghante", "tin ghonta", "do ghante 20 minute"],
    };
    for (const [amount, quotes] of Object.entries(all)) for (const quote of quotes) assert.equal(cap(quote), amount, quote);
  });

  test("in English, a quarter counts too", () => {
    assert.equal(cap("an hour and a quarter in the air"), "7,500");
    assert.equal(cap("2 hours and a quarter"), "10,000");
    assert.equal(cap("three quarters of an hour"), null);
  });

  test("a part of a longer time is refused, wherever the model cut it", () => {
    for (const [before, quote] of [["সোয়া ", "দুই ঘণ্টার"], ["সাড়ে ", "এক ঘণ্টা"], ["सवा ", "दो घंटे"], ["sava ", "do ghante"], ["soya ", "2 ghonta"], ["do ghante ", "5 minute"], ["2 ghonta ", "45 minute"], ["2 ghnte ", "45 minute"], ["2 xyz ", "45 minute"], ["দুই ঘন্টা ", "৪৫ মিনিট"]]) {
      assert.equal(cap(quote, before), null, before + quote);
    }
    for (const [quote, after] of [["ek ghanta", " bees minute"], ["1 ghonta", " kuri minute"], ["an hour", " and a quarter"], ["2 hours", " and a quarter"]]) {
      assert.equal(readFacts(`flight ${quote}${after}`, { durationQuote: quote }).cap, null, quote + after);
    }
    assert.equal(cap("2 xyz 45 minute"), null);
    assert.equal(cap("5 minute"), null, "no flight is that short");
  });

  test("limits in Latin letters are limits", () => {
    assert.equal(cap("1 ghante se zyada"), null);
    assert.equal(cap("ek ghonta r beshi"), null);
    assert.equal(cap("2 ghante se zyada"), "10,000");
    assert.equal(cap("1 ghante se kam"), "5,000");
    assert.equal(cap("karib 2 ghante"), null, "either side of two hours");
  });

  test("English words that look like these numbers change nothing", () => {
    assert.equal(cap("I do 2 hour flights"), "7,500");
    assert.equal(cap("sat at 2 hour"), "7,500");
  });

  test("notice in Latin letters", () => {
    for (const quote of ["sirf 3 ghante pehle message aaya", "charar 8 ghonta age janalo", "do ghante pahle", "bina bataye", "bataya nahi", "around 11 hours ahead"]) assert.equal(notice(quote), "late", quote);
    for (const quote of ["10 din age", "3 din pehle", "two days ahead"]) assert.equal(notice(quote), "oneDay", quote);
    for (const quote of ["3 hafte pehle", "20 din pehle", "tin shoptaho age"]) assert.equal(notice(quote), "twoWeeks", quote);
    assert.equal(notice("ek din pehle"), null, "perhaps less than 24 hours");
  });

  test("weather in Latin letters is still weather", () => {
    for (const cause of ["mausam kharab tha", "kohra tha", "kuashar jonno kuasha", "brishti"]) assert.equal(readFacts(`flight cancel, ${cause}`, { causeQuote: cause }).extraordinary, true, cause);
  });
});

describe("other ways to say cancelled", () => {
  const event = (question, cancelQuote, cancelledThing, more = {}) => readEvent(question, { event: "flight_cancelled", cancelledBy: "airline", cancelQuote, cancelledThing, ...more });

  test("accepted when the label and two of the person's quotes agree", () => {
    for (const [question, did, thing] of [["Akasa called off my flight to Pune", "called off", "my flight to Pune"], ["SpiceJet scrapped my flight", "SpiceJet scrapped my flight", "my flight"], ["IndiGo dropped his flight", "dropped", "his flight"], ["They pulled the plane from the schedule", "pulled", "the plane"]]) {
      assert.equal(event(question, did, thing), "cancelled", question);
    }
  });

  test("Haq still asks when anything is open", () => {
    for (const [question, did, thing] of [
      ["Akasa moved my flight to Friday", "moved", "my flight"], ["They might scrap my flight", "might scrap", "my flight"], ["My flight was not called off", "was not called off", "My flight"],
      ["They rescheduled my flight", "rescheduled", "my flight"], ["They dropped the meal on my flight", "dropped", "the meal"], ["They called it off", "called it off", "it"],
      ["I was refused boarding on my flight", "refused boarding", "my flight"],
    ]) assert.notEqual(event(question, did, thing), "cancelled", question);
    assert.notEqual(event("Akasa called off my flight", "called off", "my flight", { event: "flight_delayed" }), "cancelled");
  });

  test("a quote of the word itself names no other thing", () => {
    assert.equal(event("अभी मैसेज आया, रद्द हो गई। इंडिगो है, डेढ़ घंटे की उड़ान।", "रद्द हो गई", "रद्द हो गई"), "unclear", "a flight, with no word for who cancelled it");
    assert.equal(event("अभी मैसेज आया, इंडिगो ने रद्द कर दी, डेढ़ घंटे की उड़ान।", "रद्द कर दी", "रद्द कर दी"), "cancelled");
    assert.notEqual(event("My flight meal was cancelled", "cancelled", "flight meal"), "cancelled");
  });
});

test("thanks in other word orders, and nothing that says more", () => {
  for (const text of ["चलो ठीक है, बहुत शुक्रिया", "thik ache dhonnobad", "আচ্ছা বুঝলাম, অনেক ধন্যবাদ আপনাকে", "ok got it, thank you so much for your help", "accha ji, bahut shukriya bhai"]) assert.equal(isAcknowledgement(text), true, text);
  for (const text of ["ok it was IndiGo", "thanks, but it was 5 days", "is that ok?", "it is", "बहुत", "you", "I got it", "not good", "ठीक नहीं है"]) assert.equal(isAcknowledgement(text), false, text);
});

const NONE = { problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null };
async function say(question, history, quotes, about) {
  globalThis.fetch = async (_url, init) => {
    const { messages } = JSON.parse(init.body);
    return Response.json({ choices: [{ message: { content: JSON.stringify(messages[0].content.includes('"happened"') ? { case: "1", ...NONE, ...about } : { cancelledBy: null, event: null, ...quotes }) } }] });
  };
  return (await POST(new Request("http://test", { method: "POST", body: JSON.stringify({ question, history, languageCode: "en-IN" }) }))).json();
}
const mine = (question, quotes) => [{ id: "a", question, record: { quotes: { cancelledBy: "airline", event: "flight_cancelled", ...quotes }, case: 1 } }];

test("a friend's cancelled flight on another airline is never added to the person's own", async () => {
  const history = mine("Spicejet wali flight cancel ho gayi", { cancelledThing: "Spicejet wali flight", airlineQuote: "Spicejet" });
  const a = await say("mere dost ki bhi Air India wali cancel hui, Ranchi se Delhi", history, { cancelledBy: "airline", event: "flight_cancelled", cancelQuote: "cancel hui", cancelledThing: "Air India wali", airlineQuote: "Air India", fromQuote: "Ranchi", toQuote: "Delhi" });
  assert.match(a.message, /Which problem/);
  assert.equal(a.record.case, null);
});

test("with one problem, a question about the amount and 'not sure which one' belong to it", async () => {
  const history = mine("Zoom Air cancelled my flight 5 hours before, a 1 hour flight", { cancelledThing: "my flight", airlineQuote: "Zoom Air", noticeQuote: "5 hours before", durationQuote: "1 hour flight" });
  const a = await say("That is an Indian company, tell me how much I get", history, {}, { topic: "amount" });
  assert.equal(a.record.case, 1);
  assert.doesNotMatch(JSON.stringify(a), /₹/);
  const unnamed = mine("My flight was cancelled 5 hours before, a 1 hour flight", { cancelledThing: "My flight", noticeQuote: "5 hours before", durationQuote: "1 hour flight" });
  unnamed[0].record.asks = "operator";
  const b = await say("I booked on a travel site so I'm honestly not sure which one", unnamed, {});
  assert.equal(b.record.case, 1);
  assert.doesNotMatch(JSON.stringify(b), /₹/);
});

describe("faults found after the second set, on 28 December 2026", () => {
  test("a word that may raise the number is never dropped", () => {
    for (const quote of ["savaa do ghante", "sawaa 2 ghante", "सवा दो घंटे"]) assert.equal(cap(quote), "10,000", quote);
    for (const quote of ["sadhey ek ghanta", "saarhe ek ghanta", "1h30", "1h 30"]) assert.equal(cap(quote), "7,500", quote);
    for (const quote of ["सव्वा दो घंटे", "सव्वा एक घंटा", "suwa do ghante", "স্বয়া দুই ঘণ্টা", "ek aur aadha ghanta", "do ghante das"]) assert.equal(cap(quote), null, quote);
    assert.equal(cap("दो घंटे", "सव्वा "), null);
    for (const [quote, amount] of [["sirf do ghante", "7,500"], ["safar 1 ghante ka", "5,000"], ["शायद दो घंटे", "7,500"], ["2h10", "10,000"]]) assert.equal(cap(quote), amount, quote);
  });

  test("every number from one to sixty is read", () => {
    assert.equal(cap("পঞ্চান্ন মিনিটের"), "5,000");
    assert.equal(cap("पचपन मिनट"), "5,000");
    assert.equal(cap("এক ঘণ্টা পঁয়ত্রিশ মিনিট"), "7,500");
    assert.equal(cap("दो घंटे पच्चीस मिनट"), "10,000");
    assert.equal(notice("ষোলো দিন আগে"), "twoWeeks");
    assert.equal(notice("ग्यारह दिन पहले"), "oneDay");
    assert.equal(notice("सत्रह दिन पहले"), "twoWeeks");
  });

  test("'mine' is a flight only with an airline and a flight's own times", () => {
    const quotes = { event: "flight_cancelled", cancelledBy: "airline", cancelQuote: "cancelled mine", cancelledThing: "mine", airlineQuote: "IndiGo" };
    assert.equal(readEvent("IndiGo cancelled mine 3 hours before", { ...quotes, noticeQuote: "3 hours before" }), "cancelled");
    assert.equal(readEvent("IndiGo cancelled mine", quotes), "unclear");
  });

  test("a cancelled thing that is not the flight stays that", () => {
    for (const [question, thing] of [["The flight was fine but they gave me a cancelled meal voucher", "cancelled meal voucher"], ["Cancelled hotel booking near the flight", "Cancelled hotel booking"]]) {
      assert.notEqual(readEvent(question, { event: "flight_cancelled", cancelledBy: "airline", cancelQuote: "cancelled", cancelledThing: thing }), "cancelled", question);
    }
  });

  test("only thanks, when both readings found nothing else", () => {
    const none = { happened: "not_said", wants: "nothing_specific", status: "not_said" };
    for (const text of ["thanks a million", "অসংখ্য ধন্যবাদ", "arre thank you yaar"]) assert.equal(isOnlyThanks(text, { event: null }, none), true, text);
    assert.equal(isOnlyThanks("thanks, write the letter", { event: null }, { ...none, wants: "letter" }), false);
    assert.equal(isOnlyThanks("thanks, it was IndiGo", { event: null, airlineQuote: "IndiGo" }, none), false);
    assert.equal(isOnlyThanks("no thanks", { event: null }, none), false);
  });

  test("a wrong step label falls back to the airline only when its own channel is named", () => {
    const said = (question, reached, reachedQuote, status) => reachedIn(question, { ...none, reached, reachedQuote, status });
    const none = { happened: "not_said", wants: "nothing_specific" };
    assert.equal(said("I complained on their website", "appellate", "complained on their website", "no_reply"), "airline");
    assert.equal(said("They refused at the counter", "nodal", "refused at the counter", "refused"), "not_said");
    assert.equal(said("What is their website", "nodal", "their website", "not_said"), "not_said");
  });

  test("the length of a flight is not the airline's answer to a complaint", async () => {
    const history = mine("Zoom Air cancelled my flight 5 hours before", { cancelledThing: "my flight", airlineQuote: "Zoom Air", noticeQuote: "5 hours before" });
    const a = await say("the airline lists 95 minutes", history, { durationQuote: "95 minutes" }, { status: "no_reply", statusQuote: "the airline lists 95 minutes" });
    assert.doesNotMatch(JSON.stringify(a), /already complain/);
  });

  test("the question about having complained is not all a person gets twice", async () => {
    const history = mine("IndiGo cancelled my flight 5 hours before, a 90 minute flight", { cancelledThing: "my flight", airlineQuote: "IndiGo", noticeQuote: "5 hours before", durationQuote: "90 minute flight" });
    const a = await say("They refused", history, {}, { status: "refused", statusQuote: "They refused" });
    assert.match(a.reply.text.join(" "), /already complain/);
    history.push({ id: "b", question: "They refused", record: a.record });
    for (const wants of ["contact", "next_step", "letter"]) {
      const b = await say("So where now", history, {}, { wants });
      assert.match(b.reply.text.join(" "), /already complain/);
      assert.equal(b.record.asks, "complained");
      assert.equal((b.reply.letter ?? b.reply.contact).stage, "first", "never a later step before they say yes");
    }
  });
});

describe("faults found after the third set, on 28 December 2026", () => {
  test("a route by itself is the flight, and anything named beside it is not", () => {
    const quotes = { event: "flight_cancelled", cancelledBy: "airline", cancelQuote: "cancelled", airlineQuote: "Lufthansa", fromQuote: "Pune", toQuote: "Frankfurt" };
    assert.equal(readEvent("Lufthansa cancelled Pune to Frankfurt", { ...quotes, cancelledThing: "Pune to Frankfurt" }), "cancelled");
    assert.equal(readEvent("Lufthansa cancelled Pune to Frankfurt meal", { ...quotes, cancelledThing: "Pune to Frankfurt meal" }), "unclear");
    assert.equal(readEvent("They cancelled Pune to Frankfurt", { ...quotes, cancelledThing: "Pune to Frankfurt" }), "unclear", "no airline named");
  });

  test("a month before is more than two weeks, and never a flight's length", () => {
    for (const quote of ["a month before", "ek mahine pehle", "एक महीना पहले", "এক মাস আগে"]) assert.equal(notice(quote), "twoWeeks", quote);
    assert.equal(cap("one month"), null);
  });

  test("whether Haq has sent it gets a plain no, for any problem", async () => {
    for (const [question, quotes] of [["IndiGo cancelled my flight", { cancelledThing: "my flight", airlineQuote: "IndiGo" }], ["My landlord kept my deposit", { cancelledBy: null, event: "other_problem" }]]) {
      const a = await say("did you file it", mine(question, quotes), {}, { wants: "contact", sentQuote: "did you file it" });
      assert.match(a.reply.text[0], /^No\. Haq has not sent anything/);
      assert.equal(a.reply.contact, undefined);
    }
  });

  test("never mind, thanks", () => {
    const none = { happened: "not_said", wants: "nothing_specific", status: "not_said" };
    for (const text of ["no worries, thanks", "cheers mate", "कोई बात नहीं, शुक्रिया"]) assert.equal(isOnlyThanks(text, { event: null }, none), true, text);
  });
});

test("someone who sent it themselves is not told that Haq sent nothing", async () => {
  const a = await say("I sent it yesterday", mine("IndiGo cancelled my flight", { cancelledThing: "my flight", airlineQuote: "IndiGo" }), {}, { sentQuote: "I sent it", status: "complained", statusQuote: "I sent it yesterday" });
  assert.doesNotMatch(JSON.stringify(a), /Haq has not sent anything/);
});

test("explaining the amount always says when none is due", async () => {
  const flight = mine("IndiGo cancelled my flight 5 hours before because of a zorgle, a 90 minute flight", { cancelledThing: "my flight", airlineQuote: "IndiGo", noticeQuote: "5 hours before", durationQuote: "90 minute flight", causeQuote: "because of a zorgle" });
  const a = await say("How much is that", flight, {}, { wants: "explanation", topic: "amount" });
  assert.match(a.reply.text.join(" "), /No compensation is due if/);
  assert.equal(readFacts("आँधी आई थी, फ्लाइट रद्द", { causeQuote: "आँधी आई थी" }).extraordinary, true);
  assert.equal(notice("with 40 minutes left"), "late");
});

test("every reply about where to complain says who sends it, however the question was read", async () => {
  const flight = mine("IndiGo cancelled my flight 5 hours before, a 90 minute flight", { cancelledThing: "my flight", airlineQuote: "IndiGo", noticeQuote: "5 hours before", durationQuote: "90 minute flight" });
  assert.match((await say("So is it filed now?", flight, {}, { wants: "contact" })).reply.text[0], /^No\. Haq has not sent anything.*does not submit complaints for you/);
  for (const wants of ["contact", "next_step"]) assert.match((await say("So where does it go now?", flight, {}, { wants })).reply.text.join(" "), /You send it yourself\. Haq does not\./);
});
