// Run with: node --test lib/register/register.test.mjs
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { afterEach, describe, test } from "node:test";
import { POST } from "../../app/api/answer/route.ts";
import { sourceLink } from "../answer-parts.ts";
import { recipientFor } from "../gmail/recipients.ts";
import { AIRLINES, contactFor } from "./contacts.ts";
import { FLIGHT_CANCELLATION as RULE, mayAnswer, statusOf } from "./rules.ts";
import { SOURCES } from "./sources.ts";

const DATE = /^\d{4}-\d\d-\d\d$/;
const today = new Date(Date.now() + 14 * 3600_000).toISOString().slice(0, 10); // the latest "today" anywhere on earth
const signed = { name: "A Person", role: "Advocate", on: "2027-01-05", version: RULE.version };
const local = { NODE_ENV: "development" };
const production = { NODE_ENV: "production" };

describe("sources", () => {
  test("every source has its title, issuer, official link, version and dates in order", () => {
    for (const [id, source] of Object.entries(SOURCES)) {
      for (const field of ["title", "authority", "version", "citation"]) assert.ok(source[field].trim(), `${id} ${field}`);
      assert.match(new URL(source.url).hostname, /\.gov\.in$|\.rbi\.org\.in$/, id);
      for (const field of ["publishedOn", "effectiveFrom", "retrievedOn"]) assert.match(source[field], DATE, `${id} ${field}`);
      assert.ok(source.publishedOn <= source.effectiveFrom && source.retrievedOn <= today, id);
      if (source.effectiveUntil) assert.ok(source.effectiveUntil > source.effectiveFrom, id);
      assert.equal(sourceLink(`${source.citation}, paragraph 1`), source.url);
    }
    assert.equal(sourceLink("Some other document"), null);
  });
});

describe("the cancellation rule", () => {
  test("has paragraphs, conditions, exceptions, known limits and tests that exist", () => {
    for (const list of [Object.values(RULE.paragraphs), RULE.conditions, RULE.exceptions, RULE.notCovered, RULE.tests]) assert.ok(list.length);
    for (const file of RULE.tests) assert.ok(existsSync(new URL(`../../${file}`, import.meta.url)), file);
  });

  test("has the amounts in paragraph 3.3.2", () => {
    assert.deepEqual(RULE.compensation, [{ upToMinutes: 60, rupees: "5,000" }, { upToMinutes: 120, rupees: "7,500" }, { upToMinutes: Infinity, rupees: "10,000" }]);
  });

  // This must fail on the day someone signs. Change it then, together with the signature.
  test("is still waiting for legal review and production approval", () => {
    assert.deepEqual(statusOf(RULE), { sourceVerified: true, interpretationImplemented: true, legalReviewCompleted: false, productionApproved: false });
  });
});

describe("who may use a rule", () => {
  test("the four statuses are separate", () => {
    const names = ["sourceVerified", "interpretationImplemented", "legalReviewCompleted", "productionApproved"];
    const none = { ...RULE, interpretationImplemented: null };
    const unread = { ...SOURCES[RULE.source], verified: null };
    const only = (rule, source) => names.filter((name) => statusOf(rule, source)[name]);
    assert.deepEqual(only(none), ["sourceVerified"]);
    assert.deepEqual(only(RULE, unread), ["interpretationImplemented"]);
    assert.deepEqual(only({ ...none, legalReview: signed }, unread), ["legalReviewCompleted"]);
    assert.deepEqual(only({ ...none, productionApproval: signed }, unread), ["productionApproved"]);
  });

  test("production needs all four", () => {
    const ready = { ...RULE, legalReview: signed, productionApproval: signed };
    for (const env of [production, { ...production, VERCEL: "1" }]) {
      assert.equal(mayAnswer(ready, env), true);
      assert.equal(mayAnswer(RULE, env), false);
      assert.equal(mayAnswer({ ...ready, legalReview: null }, env), false);
      assert.equal(mayAnswer({ ...ready, productionApproval: null }, env), false);
      assert.equal(mayAnswer({ ...ready, interpretationImplemented: null }, env), false);
      assert.equal(mayAnswer(ready, env, null, { ...SOURCES[RULE.source], verified: null }), false);
    }
  });

  test("a signature needs a name, a role and a date, and is only for the version that was read", () => {
    for (const change of [{ name: " " }, { role: "" }, { on: "soon" }, { version: RULE.version + 1 }]) {
      assert.equal(statusOf({ ...RULE, legalReview: { ...signed, ...change } }).legalReviewCompleted, false, JSON.stringify(change));
    }
    assert.equal(mayAnswer({ ...RULE, version: RULE.version + 1, legalReview: signed, productionApproval: signed }, production), false);
  });

  test("an unreviewed rule works only in development, and never on Vercel", () => {
    assert.equal(mayAnswer(RULE, local), true);
    assert.equal(mayAnswer(RULE, { ...production, HAQ_UNREVIEWED_RULES: "local" }), true);
    for (const env of [{}, production, { ...production, HAQ_UNREVIEWED_RULES: "true" }, { ...local, VERCEL: "1" }, { HAQ_UNREVIEWED_RULES: "local", VERCEL: "1" }]) {
      assert.equal(mayAnswer(RULE, env), false, JSON.stringify(env));
    }
    assert.equal(mayAnswer({ ...RULE, interpretationImplemented: null }, local), false);
    const setting = { ...production, HAQ_UNREVIEWED_RULES: "local" };
    for (const host of ["localhost", "localhost:3100", "127.0.0.1:3000"]) assert.equal(mayAnswer(RULE, setting, host), true, host);
    for (const host of ["haq.vercel.app", "haq.example", "localhost.evil.example", "evil.example:3000", ""]) assert.equal(mayAnswer(RULE, setting, host), false, host);
  });
});

describe("the answer route while the rule is unreviewed", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  test("in production it says nothing about rights, and spends no Sarvam credit", async () => {
    process.env.SARVAM_API_KEY = "test-key";
    delete process.env.HAQ_UNREVIEWED_RULES;
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      throw new Error("not expected");
    };
    for (const languageCode of ["en-IN", "hi-IN", "bn-IN"]) {
      const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question: "The airline cancelled my flight 3 hours before departure", languageCode }) }));
      assert.deepEqual(await res.json(), { covered: false, waiting: true });
    }
    // Nothing the page sends can open the gate.
    const forged = { reviewed: true, waiting: false, covered: true, HAQ_UNREVIEWED_RULES: "local", NODE_ENV: "development", legalReview: signed, productionApproval: signed };
    const history = [{ id: "a", question: "The airline cancelled my flight", record: { quotes: { cancelledBy: "airline" }, case: 1 } }];
    const res = await POST(new Request("http://localhost/api/answer?HAQ_UNREVIEWED_RULES=local", { method: "POST", body: JSON.stringify({ question: "How much?", history, languageCode: "en-IN", ...forged }) }));
    assert.deepEqual(await res.json(), { covered: false, waiting: true });
    assert.equal(calls, 0);
  });
});

describe("airline contacts", () => {
  const site = (host) => host.split(".").slice(-2).join(".");

  test("everything was read on the airline's own site, and has a date", () => {
    for (const { id, first, page, later, checked } of AIRLINES) {
      const own = site(new URL(page).hostname);
      assert.match(checked, DATE, id);
      assert.ok(checked <= today, id);
      const pages = [page, ...(first.by === "website" ? [first.url] : []), ...(later ? [later.page] : [])];
      for (const url of pages) assert.ok(url.startsWith("https://") && site(new URL(url).hostname) === own, url);
      const emails = [...(first.by === "email" ? [first.email] : []), ...(later ? [later.nodal, later.appellate] : [])];
      for (const email of emails) assert.ok(email.endsWith(`@${own}`) && email === email.toLowerCase(), email);
    }
  });

  test("the first contact for each airline is the first step on its page", () => {
    assert.deepEqual(Object.fromEntries(AIRLINES.map(({ id }) => [id, recipientFor(id)])), {
      indigo: "customer.experience@goindigo.in",
      "air-india": null,
      "air-india-express": null,
      akasa: null,
      spicejet: "custrelations@spicejet.com",
      "star-air": "customercare@starair.in",
      fly91: "support@fly91.in",
    });
    for (const id of ["other", "", "constructor"]) assert.equal(recipientFor(id), null);
  });

  test("phone numbers are exactly those on each airline's page, and never an officer's as a first step", () => {
    assert.deepEqual(Object.fromEntries(AIRLINES.map(({ id, phone }) => [id, phone && [phone.kind, ...phone.numbers]])), {
      indigo: ["complaints", "0124-4973838", "0124-6173838"],
      "air-india": null,
      "air-india-express": ["whatsapp", "+91 63600 12345"],
      akasa: ["general", "+91 9606 11 21 31"],
      spicejet: null, // the only number on its page belongs to the officers
      "star-air": ["general", "+91 22 50799555"],
      fly91: ["general", "8668919191"],
    });
  });

  test("each step has its own contact, and an unknown one is null", () => {
    for (const { id, later } of AIRLINES) {
      assert.equal(contactFor(id, "nodal")?.email ?? null, later?.nodal ?? null, id);
      assert.equal(contactFor(id, "appellate")?.email ?? null, later?.appellate ?? null, id);
      assert.equal(recipientFor(id, "nodal"), later?.nodal ?? null, id);
      const officers = { indigo: ["0124-4973838", "0124-6173838"], spicejet: ["+91 124-3913939"], "star-air": ["080-3542 9000"] };
      for (const stage of ["nodal", "appellate"]) assert.deepEqual(contactFor(id, stage)?.phone?.numbers ?? [], officers[id] ?? [], id);
      assert.equal(contactFor(id, "airsewa").website, "https://airsewa.gov.in");
    }
    for (const id of ["emirates", "", "constructor", null]) for (const stage of ["first", "nodal", "appellate"]) assert.equal(contactFor(id, stage), null);
  });

  test("an officer for later steps is never the first contact", () => {
    for (const { id, later } of AIRLINES) {
      const first = recipientFor(id);
      assert.doesNotMatch(first ?? "", /nodal|appellate/);
      if (later) assert.ok(first !== later.nodal && first !== later.appellate, id);
    }
  });
});
