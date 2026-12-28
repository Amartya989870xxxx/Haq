// Run with: node --test lib/dates.test.mjs
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { indiaToday, readDate, readOnlyDate, sameDate, spanOf } from "./dates.ts";
import { isAbroad, isInIndia } from "./places.ts";
import { FLIGHT_CANCELLATION as RULE, ruleFor } from "./register/rules.ts";

const ON = "2026-12-28";
const value = (text, on = ON) => readDate(text, on)?.value ?? null;

describe("dates in the person's words", () => {
  test("a full date is one day, written day first", () => {
    for (const text of ["20 December 2026", "20th of December, 2026", "December 20, 2026", "20 Dec 2026", "20/12/2026", "20-12-26", "2026-12-20", "20 दिसंबर 2026", "२० दिसंबर २०२६", "২০ ডিসেম্বর ২০২৬", "on 20 december 2026 at 7"]) assert.equal(value(text), "2026-12-20", text);
    assert.equal(value("5/6/2026"), "2026-06-05");
    assert.equal(value("12/25/2026"), "2026-12-25", "there is no 25th month");
  });
  test("without a year, no year is filled in", () => {
    for (const text of ["20 December", "Dec 20th", "20 दिसंबर", "২০ ডিসেম্বর"]) assert.equal(value(text), "--12-20", text);
    assert.equal(spanOf("--12-20"), null);
  });
  test("a month, a year or 'last year' is a range, not a day", () => {
    assert.equal(value("February 2023"), "2023-02-01/2023-02-28");
    assert.equal(value("in 2022"), "2022-01-01/2022-12-31");
    for (const text of ["last year", "पिछले साल", "pichle saal", "গত বছর"]) {
      const [from, to] = spanOf(value(text));
      assert.ok(from < "2025-06-01" && to < ON && to > "2026-01-01", `${text} ${from} ${to}`);
    }
    for (const text of ["4 years ago", "चार साल पहले", "4 saal pehle", "৪ বছর আগে"]) {
      const [from, to] = spanOf(value(text));
      assert.ok(from < "2022-12-28" && to > "2022-12-28" && to < "2024-06-01", text);
    }
  });
  test("'yesterday' depends on the day it was written, and is unknown without it", () => {
    for (const text of ["yesterday", "last night", "গতকাল"]) assert.equal(value(text), "2026-12-27/2026-12-27", text);
    assert.equal(value("कल"), "2026-12-27/2026-12-29", "both yesterday and tomorrow");
    assert.equal(readDate("yesterday"), null);
    assert.equal(value("yesterday", "2023-02-15"), "2023-02-14/2023-02-14");
  });
  test("impossible, double and missing dates are not read", () => {
    for (const text of ["31 February 2026", "45/12/2026", "20 or 21 December 2026 or 22 December 2026", "3 hours before", "may be cancelled", "flight 6E 2023", "₹2,023", ""]) assert.equal(value(text), null, text);
  });
  test("the same day said twice is not a contradiction", () => {
    assert.equal(sameDate("--12-20", "2026-12-20"), "2026-12-20");
    assert.equal(sameDate("2026-12-20", "--12-20"), "2026-12-20");
    assert.equal(sameDate("2026-12-01/2026-12-31", "2026-12-20"), "2026-12-20");
    assert.equal(sameDate("--12-20", "--12-21"), null);
    assert.equal(sameDate("2026-12-20", "2025-12-20"), null);
    assert.equal(sameDate("2022-01-01/2022-12-31", "2026-12-20"), null);
  });
  test("a bare date is read without a model, anything more is not", () => {
    for (const text of ["20 December", "It was on 20/12/2026.", "20 दिसंबर को", "২০ ডিসেম্বর"]) assert.ok(readOnlyDate(text), text);
    for (const text of ["20 December, and they refused", "3 hours", "yes"]) assert.equal(readOnlyDate(text), null, text);
  });
  test("today is the day in India", () => {
    assert.equal(indiaToday(Date.parse("2026-12-31T18:29:00Z")), "2026-12-31");
    assert.equal(indiaToday(Date.parse("2026-12-31T18:30:00Z")), "2027-01-01");
  });
});

describe("which version of the rule", () => {
  // Made-up versions. Only the first one resembles a real one.
  const old = { rule: { ...RULE, version: 1 }, from: "2023-02-15", until: null };
  const next = { rule: { ...RULE, version: 9 }, from: "2027-01-01", until: null };
  const pick = (from, to = from, versions = [next, old], today = "2027-03-01") => {
    const choice = ruleFor(from && [from, to], today, versions);
    return "version" in choice ? `${choice.is} ${choice.version.rule.version}` : `${choice.is} ${choice.starts}`;
  };

  test("the day before and the day a version starts", () => {
    assert.equal(pick("2026-12-31"), "covers 1");
    assert.equal(pick("2027-01-01"), "covers 9");
    assert.equal(pick("2023-02-15"), "covers 1");
    assert.equal(pick("2023-02-14"), "none 2023-02-15");
  });
  test("days on both sides are unclear, never the newer one", () => {
    assert.equal(pick("2026-12-31", "2027-01-01"), "unclear 2027-01-01");
    assert.equal(pick("2023-02-14", "2023-02-15"), "unclear 2023-02-15");
    assert.equal(pick("2023-01-01", "2028-01-01"), "unclear 2023-02-15");
  });
  test("an old event keeps its old rule however late it is reported", () => {
    assert.equal(pick("2026-06-01", "2026-06-01", [old, next], "2030-01-01"), "covers 1");
  });
  test("without a date it is the version in force today, and only as an assumption", () => {
    assert.equal(pick(null), "assumed 9");
    assert.equal(pick(null, null, [old, next], "2026-12-28"), "assumed 1");
    assert.equal(pick(null, null, [next], "2026-12-28"), "none 2027-01-01");
  });
  test("a gap between versions belongs to neither", () => {
    const ended = { ...old, until: "2026-11-30" };
    assert.equal(pick("2026-12-15", "2026-12-15", [ended, next]), "none 2027-01-01");
    assert.equal(pick("2026-11-30", "2026-12-15", [ended, next]), "unclear 2027-01-01");
  });
  test("the real register holds one version, from 15 February 2023", () => {
    assert.deepEqual([ruleFor(["2023-02-15", "2023-02-15"], ON).version.rule === RULE, ruleFor(["2023-02-14", "2023-02-14"], ON)], [true, { is: "none", starts: "2023-02-15" }]);
    assert.equal(ruleFor(["2027-01-01", "2027-01-05"], ON).version.rule, RULE, "nothing about flights changes on 1 January 2027");
  });
});

test("places in India are known in three languages, and others are not guessed", () => {
  for (const place of ["Delhi", "New Delhi (T3)", "Bengaluru", "DEL", "दिल्ली", "मुंबई", "কলকাতা", "গুয়াহাটি", "Goa", "India"]) assert.ok(isInIndia(place), place);
  for (const place of ["Paris", "London", "Dubai", "Goalpara Street, Rome", "Delhigate", "go", "del", "लंदन", "ঢাকা", "Kota Kinabalu"]) assert.ok(!isInIndia(place), place);
  for (const place of ["Paris", "London Heathrow", "Dubai airport", "LHR", "लंदन", "ঢাকা", "Kota Kinabalu"]) assert.ok(isAbroad(place), place);
  for (const place of ["Mohali", "Kota", "Silchar", "Rampur", "London Road, Rampur", "रामपुर", "male passenger", "DEL"]) assert.ok(!isAbroad(place), place);
});
