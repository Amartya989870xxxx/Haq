// Run with: node --test lib/demo/demo.test.mjs
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { AIRLINES } from "../register/contacts.ts";
import { FILE, format, record } from "./record.mjs";
import { DEMO_VIDEO_URL, playerOf } from "./video.ts";

const saved = readFileSync(FILE, "utf8");
const cases = JSON.parse(saved);

test("the recording is exactly what Haq's own code answers today", async () => {
  const before = [globalThis.fetch, process.env.SARVAM_API_KEY, process.env.HAQ_UNREVIEWED_RULES];
  assert.equal(format(await record()), saved, "run: node lib/demo/record.mjs, then read what changed");
  assert.deepEqual([globalThis.fetch, process.env.SARVAM_API_KEY, process.env.HAQ_UNREVIEWED_RULES], before, "recording leaves nothing switched on");
});

test("one case in each language, each with a draft, and evidence or a next step", () => {
  assert.deepEqual(cases.map(({ language }) => language), ["en", "hi", "bn"]);
  for (const { turns } of cases) {
    assert.ok(turns.at(-1).letter || turns.at(-2).letter);
    assert.ok(turns.some(({ shows }) => shows === "Evidence" || shows === "The next step"));
    for (const { shows, note } of turns) assert.ok(shows && note);
  }
});

test("it names no amount, and no real airline or contact", () => {
  assert.doesNotMatch(saved, /₹|\bRs\b|\bINR\b|rupee|रुपये|রুপি|টাকা \d/i);
  assert.doesNotMatch(saved, /[\w.]+@[\w.]+|\+?\d[\d -]{8,}\d/, "an email address or a phone number");
  for (const { name } of AIRLINES) assert.ok(!saved.toLowerCase().includes(name.toLowerCase()), name);
});

test("the page has no way to ask Haq or Sarvam anything", () => {
  const files = ["app/demo/page.tsx", "app/privacy/page.tsx", "components/plain-page.tsx", ...readdirSync("components/demo").map((name) => `components/demo/${name}`)];
  for (const file of files) assert.doesNotMatch(readFileSync(file, "utf8"), /fetch\(|\/api\/|process\.env|record\.mjs"|gmail-button|copy-button/i, file);
});

test("the video plays from a shared Google Drive link, and from nowhere else", () => {
  assert.equal(playerOf("https://drive.google.com/file/d/abc_1-2/view?usp=sharing"), "https://drive.google.com/file/d/abc_1-2/preview");
  assert.equal(playerOf(""), null, "the page then says that there is no video yet");
  for (const other of ["https://example.com/file/d/abc/view", "http://drive.google.com/file/d/abc/view", "javascript:alert(1)//drive.google.com/file/d/a/"]) assert.equal(playerOf(other), null, other);
  assert.ok(DEMO_VIDEO_URL === "" || playerOf(DEMO_VIDEO_URL), "the link in video.ts is not one that can be played");
});
