// Run with: node --test lib/ledger.test.mjs
// What each claim is worth: reported, inferred, pending, confirmed, corrected or withdrawn.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { claimsOf, isUsable, matters, standing } from "./ledger.ts";

const source = (entry, quote = "words") => ({ entry, message: `the ${quote} of ${entry}`, quote, at: [4, 9] });
const step = (entry, field, to, more = {}) => ({ field, from: null, to, why: "first", basis: "stated", source: source(entry), ...more });
const claims = (...trail) => claimsOf({ id: 1, trail, evidence: { a: { by: "report", quote: null }, b: { by: "name", quote: "Akasa" } } });

describe("claims", () => {
  test("each status, and whether anything may rest on it", () => {
    for (const [change, status, reader, usable] of [
      [{}, "reported", "code", true], [{ basis: "extracted" }, "reported", "both", true], [{ basis: "inferred" }, "inferred", "sarvam", false], [{ byModel: true }, "inferred", "sarvam", false],
      [{ why: "pending", basis: "unclear" }, "pending", "code", false], [{ why: "pending", basis: "inferred" }, "pending", "sarvam", false], [{ why: "confirmed", basis: "confirmed" }, "confirmed", "person", true], [{ why: "answered" }, "confirmed", "code", true], [{ why: "denied" }, "withdrawn", "code", false],
    ]) {
      const [claim] = claims(step("a", "refund", "received", change));
      assert.deepEqual([claim.status, claim.reader, isUsable(claim)], [status, reader, usable], JSON.stringify(change));
    }
  });
  test("an inferred detail that decides nothing may be used, one that matters may not", () => {
    for (const [field, usable] of [["airline", true], ["flightNumber", true], ["cancelled", false], ["refund", false], ["compensation", false], ["complained", false], ["outcome", false], ["resolved", false]]) {
      assert.equal(matters(field), !usable, field);
      assert.equal(isUsable(claims(step("a", field, "x", { basis: "inferred" }))[0]), usable, field);
    }
  });
  test("inferred stays inferred, however often the person says something else", () => {
    const all = claims(step("a", "refund", "received", { basis: "inferred" }), step("b", "airline", "akasa"));
    assert.equal(all[0].status, "inferred");
    assert.equal(isUsable(standing(all, "refund")), false);
  });
  test("a correction keeps the old value, and says what replaced it", () => {
    const all = claims(step("a", "notice", "14-days"), step("b", "notice", "late", { from: "14-days", why: "corrected" }));
    assert.deepEqual(all.map(({ value, previous, status }) => [value, previous, status]), [["14-days", null, "corrected"], ["late", "14-days", "reported"]]);
    assert.equal(all[0].replacedBy, all[1].id);
    assert.equal(standing(all, "notice"), all[1]);
  });
  test("a yes settles the question, a no withdraws it", () => {
    const question = step("a", "refund", "received", { why: "pending", basis: "inferred" });
    const yes = claims(question, step("b", "refund", "received", { why: "confirmed", basis: "confirmed", about: source("a") }));
    assert.deepEqual([yes[0].status, yes[1].status, yes[1].how.entry], ["corrected", "confirmed", "a"]);
    const no = claims(question, step("b", "refund", null, { from: "received", why: "denied", basis: "confirmed", about: source("a") }));
    assert.deepEqual([no[0].status, standing(no, "refund")], ["withdrawn", null]);
  });
  test("each has the message, the words, their place and how the problem was chosen", () => {
    const [, claim] = claims(step("a", "refund", "outstanding"), step("b", "refund", "received"));
    assert.deepEqual([claim.source.entry, claim.source.quote, claim.source.message.slice(...claim.source.at), claim.evidence], ["b", "words", "words", { by: "name", quote: "Akasa" }]);
    assert.deepEqual(claims(step("z", "refund", "received"))[0].evidence, { by: "earlier", quote: null }, "an old record says that nobody wrote it down");
  });
  test("the same messages always give the same claims, and no two have one name", () => {
    const trail = [step("a", "refund", "partial"), step("a", "refund", "full"), step("b", "event", "cancelled")];
    assert.deepEqual(claims(...trail), claims(...structuredClone(trail)));
    assert.equal(new Set(claims(...trail).map(({ id }) => id)).size, 3);
  });
});
