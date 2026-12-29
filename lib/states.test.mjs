// Run with: node --test lib/states.test.mjs
// Every step the money and the complaint can take, and every step they must not take.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { acknowledge, failsStep, furthestFailed, hasCome, isAwaiting, nextMoney, noComplaint, respond, send, stageOf, unsend, wasSent } from "./states.ts";

const MONEY = ["outstanding", "promised", "partial", "received", "full", "refused"];
const RESPONSES = ["decided", "offered", "refused", "no_reply", "unsolved"];

describe("money", () => {
  // What comes of each state (row) when each is said next (column). "?" is a question to the person.
  const TABLE = {
    outstanding: { outstanding: "same", promised: "promised", partial: "partial", received: "received", full: "full", refused: "refused" },
    promised: { outstanding: "same", promised: "same", partial: "partial", received: "received", full: "full", refused: "refused" },
    partial: { outstanding: "same", promised: "same", partial: "same", received: "same", full: "full", refused: "same" },
    received: { outstanding: "conflict", promised: "same", partial: "partial", received: "same", full: "full", refused: "conflict" },
    full: { outstanding: "conflict", promised: "same", partial: "conflict", received: "same", full: "same", refused: "conflict" },
    refused: { outstanding: "same", promised: "promised", partial: "partial", received: "received", full: "full", refused: "same" },
  };
  for (const now of MONEY) for (const said of MONEY) test(`${now}, then ${said}`, () => {
    assert.equal(nextMoney(now, said), TABLE[now][said]);
    // The person's own correction always counts.
    assert.equal(nextMoney(now, said, true), now === said ? "same" : said);
  });
  test("the first thing said is taken as it is", () => MONEY.forEach((said) => assert.equal(nextMoney(undefined, said), said)));
  test("not paid, or promised, never turns into a refusal", () => {
    for (const now of [undefined, ...MONEY]) for (const said of ["outstanding", "promised"]) if (now !== "refused") assert.notEqual(nextMoney(now, said), "refused");
  });
  test("what is missing beside money that came is the rest", () => assert.deepEqual([nextMoney("received", "outstanding", false, true), nextMoney("full", "partial", false, true)], ["same", "same"]));
  test("only money that is there has come", () => assert.deepEqual(MONEY.filter(hasCome), ["partial", "received", "full"]));
});

describe("the complaint", () => {
  const STAGES = ["first", "nodal", "appellate", "airsewa"];
  test("nothing sent: no answer of any kind opens a step", () => {
    for (const response of RESPONSES) for (const at of [-1, 0, 1, 2, 3]) {
      const it = respond(noComplaint(), response, at);
      assert.deepEqual([stageOf(it), wasSent(it), furthestFailed(it)], ["first", false, -1], `${response} ${at}`);
    }
  });
  test("a receipt does not stand for a complaint nobody told Haq about", () => assert.equal(wasSent(acknowledge(noComplaint())), false));
  test("sent, a receipt, a decision and an offer all stay at the same step", () => {
    for (const change of [(it) => it, acknowledge, (it) => respond(it, "decided"), (it) => respond(it, "offered")]) {
      const it = change(send(noComplaint()));
      assert.deepEqual([stageOf(it), isAwaiting(it)], ["first", true]);
    }
  });
  test("only a refusal, silence or an answer that did not help opens the next step, one at a time", () => {
    assert.deepEqual(RESPONSES.filter(failsStep), ["refused", "no_reply", "unsolved"]);
    for (const response of RESPONSES.filter(failsStep)) {
      let it = noComplaint();
      for (const [at, stage] of STAGES.entries()) {
        assert.equal(stageOf(it), stage, "before it is sent");
        it = send(it, at);
        assert.equal(stageOf(it), stage, "sent, and not answered");
        it = respond(it, response, at);
      }
      assert.equal(stageOf(it), "airsewa", "there is no step after the last");
    }
  });
  test("an answer to a step that was never written to changes nothing", () => {
    const it = send(noComplaint(), 0);
    assert.deepEqual(respond(it, "refused", 1), it);
  });
  test("an offer, or a decision nobody has described, does not take back that a step failed", () => {
    for (const later of ["offered", "decided"]) assert.equal(stageOf(respond(respond(send(noComplaint()), "refused"), later)), "nodal");
  });
  test("\"I have not sent it\" takes back the sending, unless it was already answered", () => {
    const taken = unsend(send(noComplaint()));
    assert.deepEqual([wasSent(taken), taken.isDenied], [false, true]);
    const answered = respond(send(noComplaint()), "refused");
    assert.deepEqual(unsend(answered), answered);
    assert.equal(send(taken).isDenied, false, "and it can still be sent");
  });
  test("nothing here changes the state it was given", () => {
    const it = send(noComplaint());
    const before = JSON.stringify(it);
    for (const change of [(one) => send(one, 1), acknowledge, (one) => respond(one, "refused"), unsend]) change(it);
    assert.equal(JSON.stringify(it), before);
  });
});
