// Run with: node --test app/api/answer/pipeline.test.mjs
// From what Sarvam reads to what the case holds: nothing plausible is dropped, nothing is believed on a label alone.
// Sarvam is replaced by a fake, which is often wrong here on purpose. The wording was
// written for these tests, but one Bengali refusal of compensation is also a message of evaluation set 6. So these are
// regression tests, not unseen acceptance data.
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
const shown = (answer) => JSON.stringify({ ...answer, record: undefined });
const UNCLEAR = /I’m not sure what you need|मुझे पक्का समझ नहीं आया|আপনার কী দরকার, আমি নিশ্চিত নই/;
const questions = (answer) => shown(answer).match(/Reply yes or no|Reply with a number|हाँ या नहीं लिखें|नंबर लिखकर जवाब दें|হ্যাঁ বা না লিখুন|নম্বর লিখে উত্তর দিন/g)?.length ?? 0;
const money = (it) => [it.refund?.value ?? null, it.compensation?.value ?? null];
const label = (of, state, quote, more = {}) => ({ money: [{ of, state, quote }], ...more });
const ACTIVE = (it) => it.claims.filter(({ status }) => !["pending", "corrected", "withdrawn"].includes(status));
// Every field has at most one value that stands, and rebuilding the case gives exactly the same case.
function sound(it, id = 1) {
  const fields = ACTIVE(it.held(id)).map(({ field }) => field);
  assert.deepEqual(fields.filter((field, i) => fields.indexOf(field) !== i), [], "two values stand for one field");
  const [first, ...again] = Array.from({ length: 5 }, () => JSON.stringify(it.held(id)));
  assert.ok(again.every((one) => one === first), "a rebuild differs");
}
const REPORT = "Akasa cancelled my flight from Surat to Mysuru 5 hours before departure";
const AKASA = { event: "flight_cancelled", cancelledBy: "airline", airlineQuote: "Akasa", noticeQuote: "5 hours before departure" };
async function flight(code, { sent = false, train = false } = {}) {
  const it = chat(code);
  await it.say(REPORT, { case: "unclear", happened: "cancellation" }, AKASA);
  if (sent) await it.say("I sent my complaint to Akasa", { status: "complained", statusQuote: "I sent my complaint to Akasa" });
  if (train) await it.say("My train to Kota was cancelled", { case: "new", happened: "cancellation", problemQuote: "My train to Kota was cancelled" }, { event: "something_else_cancelled", cancelledThing: "My train to Kota" });
  return it;
}

describe("fix 1: what Sarvam reads and code does not is asked, in the person's own words", () => {
  // No listed word says "refused" or "paid" here.
  const UNFAMILIAR = [
    ["English", "en-IN", "yes", "no", "They washed their hands of my fare", "The fare is sitting safely in my wallet"],
    ["Hindi", "hi-IN", "हाँ", "नहीं", "किराये के नाम पर ठेंगा दिखा दिया", "किराया मेरी जेब में पहुँच चुका"],
    ["Bengali", "bn-IN", "হ্যাঁ", "না", "ভাড়ার ব্যাপারে হাত তুলে নিয়েছে", "ভাড়াটা আমার পকেটে ঢুকেছে"],
    ["Roman Hindi", "hi-IN", "haan", "nahi", "kiraye ke naam par thenga dikha diya", "kiraya meri jeb me pahunch chuka"],
    ["Roman Bengali", "bn-IN", "haa", "na", "bharar byapare haat tule niyeche", "bhara ta amar pocket e dhukeche"],
  ];
  for (const [style, code, yes, no, refused, paid] of UNFAMILIAR) {
    test(`${style}: a refusal is pending, then confirmed or withdrawn`, async () => {
      for (const reply of [yes, no]) {
        const it = await flight(code, { sent: true });
        const asked = await it.say(refused, label("refund", "refused", refused, { status: "refused", statusQuote: refused }));
        assert.deepEqual([asked.record.asks, questions(asked)], ["status", 1], shown(asked));
        assert.ok(shown(asked).includes(refused), "their own words");
        assert.doesNotMatch(shown(asked), UNCLEAR);
        assert.deepEqual([...money(it.held()), it.held().stage], [null, null, "first"], "nothing is noted before the answer");
        await it.say(reply);
        assert.deepEqual([...money(it.held()), it.held().stage], reply === yes ? ["refused", null, "nodal"] : [null, null, "first"]);
        if (reply === yes) {
          const claim = ACTIVE(it.held()).find(({ field }) => field === "refund");
          assert.equal(claim.status, "confirmed");
        }
        sound(it);
      }
    });
    test(`${style}: money that came is never full or settled before the answer`, async () => {
      const it = await flight(code);
      const answer = await it.say(paid, label("refund", "full", paid));
      assert.doesNotMatch(shown(answer), UNCLEAR);
      if (it.held().refund === null) assert.equal(answer.record.asks, "status", shown(answer));
      assert.equal(it.held().resolved, false);
      sound(it);
    });
  }
  test("a quote that Sarvam garbled is not used: the whole message is shown", async () => {
    const it = await flight();
    const said = "The counter staff swear my fare is in the pipeline for Tuesday";
    const asked = await it.say(said, label("refund", "promised", "counter staff swear the fare is in pipeline for Tuesday"));
    assert.equal(asked.record.asks, "status");
    assert.ok(shown(asked).includes(said));
    await it.say("yes");
    assert.deepEqual(money(it.held()), ["promised", null]);
  });
  test("a quote with a number, a name or a no that is not in the message is dropped", async () => {
    for (const quote of ["The fare of 900 is sitting safely in my wallet", "The IndiGo fare is sitting safely in my wallet", "The fare is not sitting safely in my wallet"]) {
      const it = await flight();
      const answer = await it.say("The fare is sitting safely in my wallet", label("refund", "full", quote));
      assert.notEqual(answer.record.asks, "status", quote);
      assert.deepEqual(money(it.held()), [null, null], quote);
    }
  });
  test("two unread things: both kept, one question at a time", async () => {
    const it = await flight(undefined, { sent: true });
    const [paid, refused] = ["All of it has landed safely with me", "they washed their hands of the compensation"];
    const first = await it.say(`${paid}, but ${refused}`, { money: [{ of: "refund", state: "full", quote: paid }, { of: "compensation", state: "refused", quote: refused }] });
    assert.deepEqual([first.record.asks, questions(first), it.held().doubts.length], ["status", 1, 2], shown(first));
    assert.ok(shown(first).includes(refused), "what decides the next step comes first");
    const second = await it.say("yes");
    assert.deepEqual(money(it.held()), [null, "refused"]);
    assert.ok(shown(second).includes(paid) || it.held().doubts.length === 1, "the other is still there");
    sound(it);
  });
  test("a question, a wish or a condition is no news", async () => {
    for (const words of ["Will the fare ever be back in my pocket?", "I want the fare back in my pocket", "If the fare is back in my pocket, what then?"]) {
      const it = await flight();
      await it.say(words, label("refund", "received", words));
      assert.deepEqual([...money(it.held()), it.held().doubts.length], [null, null, 0], words);
    }
  });
  test("put off or feared is not refused, whatever the label", async () => {
    for (const words of ["They will not pay until Friday", "I think they will not pay", "They say they will not pay the refund now", "shayad refund nahi denge", "ওরা বলছে এখন ক্ষতিপূরণ দেবে না"]) for (const news of [{}, { status: "refused", statusQuote: words }]) {
      const it = await flight(undefined, { sent: true });
      const asked = await it.say(words, news);
      assert.deepEqual([asked.record.asks, it.held().stage, ...money(it.held())], ["status", "first", null, null], words);
    }
    for (const words of ["They will not take long to refund me", "Akasa will not only refund but also pay compensation"]) {
      const it = await flight(undefined, { sent: true });
      await it.say(words);
      assert.deepEqual([it.held().stage, it.held().refund?.value === "refused"], ["first", false], words);
    }
  });
});

describe("fix 2: money belongs to a problem only when something says so", () => {
  const UNSAID = ["₹2,750 got credited to my bank account", "Some money landed in my account", "My bank refunded the ATM charge", "The refund came from my bank", "amar bank charge ta ferot diyeche", "मेरे बैंक ने चार्ज वापस किया", "My cousin sent me money"];
  const paid = (words, more = {}) => label("refund", "received", words, { status: "refunded", statusQuote: words, ...more });
  test("one open problem: never attached, whatever Sarvam says", async () => {
    for (const words of UNSAID) for (const news of [paid(words), paid(words, { case: "unclear" }), { status: "refunded", statusQuote: words }, {}]) {
      const it = await flight();
      const answer = await it.say(words, news);
      assert.deepEqual([...money(it.held()), it.held().resolved, it.held().status], [null, null, false, "not_said"], `${words} ${JSON.stringify(news)}`);
      assert.ok(questions(answer) <= 1);
      sound(it);
    }
  });
  test("a bare credit is asked about, and a yes notes it", async () => {
    const it = await flight();
    assert.equal((await it.say(UNSAID[0], paid(UNSAID[0]))).record.asks, "status");
    await it.say("yes");
    assert.deepEqual([it.held().refund.value, it.held().resolved], ["received", false]);
  });
  test("two open problems: asked which one", async () => {
    for (const words of UNSAID.slice(0, 2)) {
      const it = await flight(undefined, { train: true });
      const answer = await it.say(words, paid(words, { case: "2" }));
      assert.match(shown(answer), /Which problem is this about/);
      assert.deepEqual([it.held(1), it.held(2)].flatMap(money), [null, null, null, null]);
    }
  });
  test("a named refund goes to its own problem and to no other", async () => {
    for (const [words, first, second] of [["Akasa returned my fare", "received", null], ["The train refund arrived", null, "received"]]) for (const wrong of ["1", "2"]) {
      const it = await flight(undefined, { train: true });
      await it.say(words, paid(words, { case: wrong }));
      assert.deepEqual([it.held(1).refund?.value ?? null, it.held(2).refund?.value ?? null], [first, second], `${words}, labelled ${wrong}`);
      sound(it, 1);
      sound(it, 2);
    }
    const alone = await flight();
    await alone.say("The train refund arrived", paid("The train refund arrived"));
    assert.equal(alone.held().refund, null, "a railway never pays for a flight");
  });
});

describe("fix 3: one value stands, and two kinds of money stay apart", () => {
  test("a corrected time replaces the figure, although the rule treats both alike", async () => {
    const it = await flight();
    await it.say("Sorry, it was 20 hours before departure, not 5", {}, { noticeQuote: "20 hours before departure" });
    const all = it.held().claims.filter(({ field }) => field === "notice");
    assert.deepEqual(all.map(({ status, minutes }) => [status === "corrected", minutes]), [[true, [300, 300]], [false, [1200, 1200]]]);
    assert.equal(all[0].source.quote, "5 hours before departure", "the old words stay in the history");
    await it.say("Sorry, it was 3 days before departure", {}, { noticeQuote: "3 days before departure" });
    assert.deepEqual(ACTIVE(it.held()).filter(({ field }) => field === "notice").map(({ minutes }) => minutes), [[4320, 4320]]);
    sound(it);
  });
  test("each state goes to its own track, step by step", async () => {
    const STEPS = [
      ["They promised to pay the refund", ["promised", null]],
      ["The refund has not come", ["promised", null]],
      ["Akasa returned half the fare", ["partial", null]],
      ["Akasa will not pay any compensation", ["partial", "refused"]],
      ["Sorry, the full refund came, not half", ["full", "refused"]],
      ["They paid the compensation in full", ["full", "full"]],
    ];
    const it = await flight(undefined, { sent: true });
    for (const [words, want] of STEPS) {
      await it.say(words);
      assert.deepEqual(money(it.held()), want, words);
      assert.equal(it.held().resolved, false, words);
      sound(it);
    }
  });
  test("refused: the refund, the compensation, in five styles", async () => {
    for (const [code, of, words] of [
      ["en-IN", "refund", "Akasa refused to return the fare"], ["en-IN", "compensation", "Akasa won't pay compensation"],
      ["hi-IN", "refund", "एयरलाइन ने कहा कि टिकट के पैसे नहीं लौटाएंगे"], ["hi-IN", "compensation", "एयरलाइन ने मुआवज़ा देने से मना कर दिया"],
      ["bn-IN", "refund", "ওরা বলেছে টিকিটের টাকা ফেরাবে না"], ["bn-IN", "compensation", "ওরা এখন বলছে ক্ষতিপূরণ দেবে না"],
      ["hi-IN", "refund", "unhone bola kiraya wapas nahi karenge"], ["hi-IN", "compensation", "airline ne muavza dene se mana kar diya"],
      ["bn-IN", "refund", "ora boleche bhara ferot debe na"], ["bn-IN", "compensation", "ora boleche khotipuron debe na"],
    ]) {
      const it = await flight(code, { sent: true });
      await it.say(words);
      assert.deepEqual([...money(it.held()), it.held().stage], of === "refund" ? ["refused", null, "nodal"] : [null, "refused", "nodal"], words);
      const early = await flight(code);
      const answer = await early.say(words);
      assert.deepEqual([early.held().stage, answer.record.asks], ["first", "complained"], `${words}: no complaint was sent, so no next step`);
    }
  });
  test("unpaid never becomes refused", async () => {
    for (const words of ["The refund has not come", "They have not paid the compensation", "रिफंड अब तक नहीं आया", "ভাড়া এখনও ফেরত আসেনি", "kiraya abhi tak nahi mila", "bhara ekhono ferot asheni"]) {
      const it = await flight(undefined, { sent: true });
      await it.say(words);
      assert.ok(!money(it.held()).includes("refused"), words);
      assert.equal(it.held().stage, "first", words);
    }
  });
  test("taken back: 'refunded' does not stand beside 'has not come'", async () => {
    const it = await flight();
    await it.say("The refund came");
    await it.say("Sorry, I was wrong, the refund has not come");
    assert.equal(it.held().refund.value, "outstanding");
    assert.ok(!ACTIVE(it.held()).some(({ field, value }) => ["status", "progress"].includes(field) && value === "refunded"));
    assert.ok(it.held().claims.some(({ field, value, status }) => field === "refund" && value === "received" && status === "corrected"), "kept in the history");
    sound(it);
  });
  test("full, then refused, without a word of correction: asked", async () => {
    const it = await flight(undefined, { sent: true });
    await it.say("The full refund came");
    const answer = await it.say("Akasa refused the refund");
    assert.equal(it.held().refund.value, "full");
    assert.equal(questions(answer), 1);
  });
  test("'nothing more to claim', to 'did it all come?': settled on their word, and the unread money is still not a fact", async () => {
    for (const [code, words] of [["en-IN", "No, I have no further claim"], ["bn-IN", "না, আমার আর কিছু দাবি নেই"], ["bn-IN", "na, amar ar kichu dabi nei"], ["hi-IN", "नहीं, अब मेरा कोई दावा नहीं है"]]) {
      const it = await flight(code);
      const paid = "All of it has landed safely with me";
      assert.equal((await it.say(paid, label("refund", "full", paid))).record.asks, "status");
      const answer = await it.say(words);
      assert.doesNotMatch(shown(answer), UNCLEAR);
      assert.deepEqual([it.held().resolved, ...money(it.held())], [true, null, null], words);
      sound(it);
    }
  });
  test("a no with words Haq cannot read, to 'is anything outstanding?', is asked about and closes nothing", async () => {
    const it = await flight();
    assert.equal((await it.say("Akasa returned the full fare")).record.asks, "outstanding");
    const answer = await it.say("No, that takes care of my worries");
    assert.deepEqual([answer.record.asks, it.held().resolved], ["status", false], shown(answer));
    await it.say("yes");
    assert.equal(it.held().resolved, true);
  });
  test("what the airline says of a claim closes nothing", async () => {
    for (const words of ["They told me I have no further claim", "I have no claim number any more", "Do I have no further claim?"]) {
      const it = await flight();
      await it.say("Akasa returned the full fare");
      await it.say(words);
      assert.equal(it.held().resolved, false, words);
    }
  });
});

describe("fix 4: who cancelled, when the words say it", () => {
  const LABELS = [{ event: "flight_cancelled", cancelledBy: "airline" }, { event: "flight_cancelled", cancelledBy: "not_stated" }, { event: "passenger_cancelled", cancelledBy: "passenger" }, {}];
  const SAID = {
    "en-IN": ["IndiGo has called off our evening flight", "Star Air scrapped the flight I had booked", "Akasa called my flight off", "My flight was withdrawn by SpiceJet"],
    "hi-IN": ["मेरी फ्लाइट अकासा ने रद्द कर दी", "एयर इंडिया की तरफ़ से फ्लाइट कैंसिल कर दी गई", "फ्लाइट कैंसिल कर दी स्पाइसजेट ने", "hamari flight Akasa ne radd kar di", "SpiceJet ki taraf se flight cancel kar di gayi"],
    "bn-IN": ["ইন্ডিগো ফ্লাইটটা বাতিল করে দিয়েছে", "স্পাইসজেটের তরফে ফ্লাইট বাতিল করা হয়েছে", "আমাদের ফ্লাইট বাতিল করেছে আকাসা", "IndiGo flight ta batil kore diyeche", "Akasa r torof theke flight ta cancel kora hoyeche"],
  };
  const UNSAID = {
    "en-IN": ["Our evening flight got called off", "My Star Air flight was scrapped", "My agent called off my IndiGo flight", "Air India texted that the flight was called off"],
    "hi-IN": ["मेरी अकासा की फ्लाइट कैंसिल हो गई", "मेरी फ्लाइट कैंसिल कर दी गई", "meri Akasa wali flight radd ho gayi"],
    "bn-IN": ["আমার স্পাইসজেটের ফ্লাইট বাতিল হয়ে গেছে", "amar SpiceJet er flight cancel hoye geche", "amar agent bhul korlo, IndiGo flight ta batil koreche"],
  };
  test("said: not asked, whatever Sarvam calls it", async () => {
    for (const [code, all] of Object.entries(SAID)) for (const words of all) for (const facts of LABELS) {
      const it = chat(code);
      const answer = await it.say(words, { case: "unclear" }, facts);
      assert.notEqual(answer.record.asks, "cancelled", `${words} ${JSON.stringify(facts)}`);
      assert.equal(it.held().facts.cancelled?.value, "airline", words);
    }
  });
  test("not said: always asked, with no amount and no letter", async () => {
    for (const [code, all] of Object.entries(UNSAID)) for (const words of all) for (const facts of LABELS) {
      const answer = await chat(code).say(words, { case: "unclear" }, facts);
      assert.deepEqual([answer.covered, answer.record.asks], [false, "cancelled"], `${words} ${JSON.stringify(facts)}`);
      assert.doesNotMatch(shown(answer), /₹|"letter"|"complaint"/);
    }
  });
  test("denied, feared, done by the person, or something of the flight: never the airline's cancellation", async () => {
    for (const words of ["Star Air has not called off my flight", "IndiGo might scrap my flight", "I called off my SpiceJet flight", "ami IndiGo flight ta batil korechi", "IndiGo scrapped my flight meal", "IndiGo cancelled my flight upgrade", "Akasa ne meri flight ka khana cancel kar diya", "আকাসা আমার ফ্লাইটের খাবার বাতিল করেছে"]) for (const facts of LABELS) {
      assert.equal((await chat().say(words, { case: "unclear" }, facts)).covered, false, `${words} ${JSON.stringify(facts)}`);
    }
  });
});
