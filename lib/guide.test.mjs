// Run with: node --test lib/guide.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import { POST } from "../app/api/answer/route.ts";
import { guideSteps, moveGuide, placeCard, spotlight } from "./guide.ts";
import { bn } from "./i18n/bn.ts";
import { en } from "./i18n/en.ts";
import { hi } from "./i18n/hi.ts";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test("the guide has ten steps, or nine where Gmail is not set up", () => {
  assert.equal(guideSteps(true).length, 10);
  assert.equal(guideSteps(true).at(-1).key, "gmail");
  assert.equal(guideSteps(false).length, 9);
  assert.ok(guideSteps(false).every(({ key }) => key !== "gmail"));
});

test("next goes through every step once and then ends; back stops at the first", () => {
  const seen = [];
  for (let at = 0; at !== null; at = moveGuide(at, 1, 10)) seen.push(at);
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(moveGuide(3, -1, 10), 2);
  assert.equal(moveGuide(0, -1, 10), 0);
});

test("every step is written in all three languages", () => {
  for (const text of [en, hi, bn]) {
    for (const { key } of guideSteps(true)) assert.ok(text.guide.steps[key].title && text.guide.steps[key].text, key);
  }
});

test("the card is always fully on screen and never covers a small target", () => {
  for (const view of [{ width: 320, height: 568 }, { width: 375, height: 740 }, { width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const card = { width: Math.min(368, view.width - 24), height: 240 };
    for (let top = 0; top <= view.height - 44; top += 20) {
      for (const left of [0, view.width / 2, view.width - 44]) {
        const spot = spotlight({ top, left, width: 44, height: 44 }, { top: 0, left: 0, ...view }, view, card);
        const at = placeCard(spot, card, view);
        assert.ok(at.top >= 12 && at.left >= 12, JSON.stringify({ view, spot, at }));
        assert.ok(at.top + card.height <= view.height - 12 && at.left + card.width <= view.width - 12, JSON.stringify({ view, spot, at }));
        const apart = at.top >= spot.top + 44 || at.top + card.height <= spot.top || at.left >= spot.left + 44 || at.left + card.width <= spot.left;
        if (view.height > 600) assert.ok(apart, JSON.stringify({ view, spot, at }));
      }
    }
  }
});

test("a long answer on a small phone is cut short to make room for the card", () => {
  const view = { width: 320, height: 568 };
  const card = { width: 296, height: 290 };
  const spot = spotlight({ top: 80, left: 16, width: 288, height: 900 }, { top: 64, left: 0, width: 320, height: 300 }, view, card);
  assert.ok(spot.height >= 56);
  assert.ok(placeCard(spot, card, view).top >= spot.top + spot.height);
});

test("a full-height sidebar is lit whole, with the card beside it", () => {
  const view = { width: 1440, height: 900 };
  const spot = spotlight({ top: 0, left: 0, width: 288, height: 900 }, { top: 0, left: 0, ...view }, view, { width: 368, height: 240 });
  assert.equal(spot.height, 900);
  assert.ok(placeCard(spot, { width: 368, height: 240 }, view).left > 288);
});

// The guide shows a sample answer without asking the server. It must stay what the engine says.
test("the sample answers are exactly what the answer engine gives", async () => {
  process.env.SARVAM_API_KEY = "test-key";
  const samples = JSON.parse(readFileSync(new URL("./guide-sample.json", import.meta.url), "utf8"));
  for (const [language, text] of Object.entries({ en, hi, bn })) {
    const { question, answer } = samples[language];
    assert.equal(question, text.examples[0]);
    globalThis.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify(answer.quotes) } }] });
    const res = await POST(new Request("http://test/api/answer", { method: "POST", body: JSON.stringify({ question, languageCode: `${language}-IN` }) }));
    assert.deepEqual(await res.json(), answer);
  }
});
