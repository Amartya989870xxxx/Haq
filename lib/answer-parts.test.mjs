// Run with: node --test lib/answer-parts.test.mjs
// Uses the real answer engine with a fake Sarvam, so a wording change there is noticed here.
import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../app/api/answer/route.ts";
import { countWords, firstWords, sourceLink, splitOwed } from "./answer-parts.ts";

process.env.SARVAM_API_KEY = "test-key";
process.env.HAQ_UNREVIEWED_RULES = "local";

async function answer(question, quotes, languageCode) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify({ event: "flight_cancelled", cancelledBy: "airline", ...quotes }) } }] });
  try {
    const res = await POST(new Request("http://test", { method: "POST", body: JSON.stringify({ question, languageCode }) }));
    return await res.json();
  } finally {
    globalThis.fetch = realFetch;
  }
}

for (const code of ["en-IN", "hi-IN", "bn-IN"]) {
  test(`${code}: missing information is found and no text is lost`, async () => {
    const { owed, source } = await answer("The airline cancelled my flight", {}, code);
    const { explanation, missing } = splitOwed(owed);
    assert.ok(missing);
    assert.equal([...explanation, missing].join(" "), owed);
    assert.ok(sourceLink(source));
  });

  test(`${code}: a complete answer has no missing part and keeps the cap whole`, async () => {
    const quotes = { noticeQuote: "2 hours before", durationQuote: "90 minute flight", flightDateQuote: "20 December 2026" };
    const { owed } = await answer("90 minute flight on 20 December 2026 cancelled by IndiGo 2 hours before", quotes, code);
    const { explanation, missing } = splitOwed(owed);
    assert.equal(missing, null);
    assert.equal(explanation.join(" "), owed);
    assert.ok(explanation.some((s) => s.includes("₹7,500") && s.includes("whichever is less")));
  });
}

test("words are revealed in order and end with the exact text", () => {
  const text = "ক্ষতিপূরণ: ₹7,500, অথবা  বুক করা";
  for (let i = 0; i <= countWords(text); i++) assert.ok(text.startsWith(firstWords(text, i)));
  assert.equal(firstWords(text, countWords(text)), text);
  assert.equal(firstWords(text, -3), "");
});
