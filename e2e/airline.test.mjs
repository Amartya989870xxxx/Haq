// An amount is shown only for an airline in Haq's own list: not for one it does not know, whatever the
// person says about it, and not when no airline was named.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open, sleep } from "./browser.mjs";

const send = "document.querySelector('textarea').closest('form').querySelector('button[type=submit]:enabled')";
const last = "[...document.querySelectorAll('main article')].at(-1)";

for (const [language, width, cannot, claim, noted, which, dontKnow, ticket] of [
  ["English", 320, "I can’t verify whether Zoom Air is an Indian or a foreign airline", "It is an Indian airline", "You said Zoom Air is an Indian airline. I can’t verify that.", "which airline operated the flight", "I don't know", "on your ticket or booking email"],
  ["हिन्दी", 390, "Zoom Air भारतीय एयरलाइन है या विदेशी", "भारतीय एयरलाइन है", "आपने बताया कि Zoom Air भारतीय एयरलाइन है। मैं इसकी पुष्टि नहीं कर सकता।", "फ्लाइट किस एयरलाइन ने चलाई", "पता नहीं", "आपके टिकट या बुकिंग ईमेल पर"],
  ["বাংলা", 1280, "Zoom Air ভারতীয় না বিদেশি এয়ারলাইন", "ভারতীয় এয়ারলাইন", "আপনি জানিয়েছেন Zoom Air ভারতীয় এয়ারলাইন। আমি তা যাচাই করতে পারি না।", "ফ্লাইটটি কোন এয়ারলাইন চালিয়েছিল", "জানি না", "আপনার টিকিট বা বুকিং ইমেলে"],
]) {
  test(`no amount without a listed airline, in ${language} at ${width}px`, async () => {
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
      const has = (text, part) => assert.ok(text.includes(part.normalize("NFC")), `${part}\nnot in\n${text}`);
      const FLIGHT = "my Delhi to Goa flight on 20 December 2026, 3 hours before departure. It was a 2 hour flight.";
      has(await say(`Zoom Air cancelled ${FLIGHT}`), cannot);
      await shot("airline-unknown");
      has(await say(claim), noted);
      await shot("airline-said");
      assert.doesNotMatch(await page.js("document.querySelector('main').innerText"), /₹/, "nowhere, in no letter");

      await page.go("/app");
      await page.js("localStorage.clear(); sessionStorage.clear()");
      await page.go("/app");
      await page.click(button(language));
      has(await say(`The airline cancelled ${FLIGHT}`), which);
      await shot("airline-unnamed");
      has(await say(dontKnow), ticket);
      assert.doesNotMatch(await page.js("document.querySelector('main').innerText"), /₹/);
      has(await say("IndiGo"), "₹7,500");
      await shot("airline-named");
      assert.equal(await page.overflow(), 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}
