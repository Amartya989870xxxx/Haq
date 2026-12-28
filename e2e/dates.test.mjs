// The date Haq asks for ends up in the letter, and a flight outside India gets no claim.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open, sleep } from "./browser.mjs";

const send = "document.querySelector('textarea').closest('form').querySelector('button[type=submit]:enabled')";
const last = "[...document.querySelectorAll('main article')].at(-1)";
async function say(page, text) {
  const before = await page.js("document.querySelectorAll('main article').length");
  await page.js("document.querySelector('textarea').focus()");
  await page.write(text);
  await page.until(send);
  await page.click(send);
  await page.until(`document.querySelectorAll('main article').length === ${before + 1} && !document.querySelector('span.opacity-0')`, `an answer to "${text}"`);
}

for (const [language, width, needs, blank] of [["English", 320, "the date of the flight", "[date]"], ["हिन्दी", 390, "फ्लाइट की तारीख", "[तारीख]"], ["বাংলা", 1280, "ফ্লাইটের তারিখ", "[তারিখ]"]]) {
  test(`the flight date in ${language} at ${width}px`, async () => {
    const page = await open({ width });
    const shot = async (name) => {
      await sleep(700);
      await page.js(`${last}.scrollIntoView({ block: "start" })`);
      await page.shot(`${name}-${width}`);
    };
    try {
      await page.go("/app");
      await page.click(button(language));
      await say(page, "IndiGo cancelled my flight 3 hours before departure. It was a 2 hour flight.");
      const answer = await page.js(`${last}.innerText`);
      assert.ok(answer.includes(needs) && answer.includes(blank), answer);
      await shot("needs-date");
      await say(page, "20 December 2026");
      const letter = await page.js(`${last}.innerText`);
      assert.ok(letter.includes("20 December 2026") && !letter.includes(blank), letter);
      await shot("dated");
      // Another airline's flight is not joined to this one. Haq asks, and "2" is a new problem.
      await page.js("document.querySelector('textarea').focus()");
      await page.write("Air France cancelled my Paris to London flight 3 hours before departure");
      await page.until(send);
      await page.click(send);
      await page.until("document.querySelector('main').innerText.includes('1: “IndiGo cancelled')", "the question about which problem");
      await say(page, "2");
      assert.doesNotMatch(await page.js(`${last}.innerText`), /₹/);
      await shot("outside");
      assert.equal(await page.overflow(), 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}
