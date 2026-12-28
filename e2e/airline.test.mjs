// An airline Haq does not know is not called foreign. Haq asks, and the answer decides.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open, sleep } from "./browser.mjs";

const send = "document.querySelector('textarea').closest('form').querySelector('button[type=submit]:enabled')";
const last = "[...document.querySelectorAll('main article')].at(-1)";

for (const [language, width, asks, yes, basis] of [["English", 320, "whether Zoom Air is an Indian airline", "yes", "You said Zoom Air is an Indian airline"], ["हिन्दी", 390, "Zoom Air भारतीय एयरलाइन है या नहीं", "हाँ", "आपने बताया कि Zoom Air भारतीय"], ["বাংলা", 1280, "Zoom Air ভারতীয় এয়ারলাইন কি না", "হ্যাঁ", "আপনি জানিয়েছেন Zoom Air ভারতীয়"]]) {
  test(`an unknown airline in ${language} at ${width}px`, async () => {
    const page = await open({ width });
    const say = async (text) => {
      const before = await page.js("document.querySelectorAll('main article').length");
      await page.js("document.querySelector('textarea').focus()");
      await page.write(text);
      await page.until(send);
      await page.click(send);
      await page.until(`document.querySelectorAll('main article').length === ${before + 1} && !document.querySelector('span.opacity-0')`, `an answer to "${text}"`);
      return (await page.js(`${last}.innerText`)).normalize("NFC");
    };
    const shot = async (name) => {
      await sleep(700);
      await page.js(`${last}.scrollIntoView({ block: "start" })`);
      await page.shot(`${name}-${width}`);
    };
    try {
      await page.go("/app");
      await page.click(button(language));
      const first = await say("Zoom Air cancelled my Delhi to Goa flight on 20 December 2026, 3 hours before departure. It was a 2 hour flight.");
      assert.ok(first.includes(asks.normalize("NFC")), first);
      assert.doesNotMatch(first, /₹/);
      await shot("airline-unknown");
      const second = await say(yes);
      assert.ok(second.includes(basis.normalize("NFC")) && second.includes("₹7,500"), second);
      await shot("airline-said");
      assert.equal(await page.overflow(), 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}
