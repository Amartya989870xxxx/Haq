// When two messages disagree, Haq asks, and the answer still counts after the page is reloaded.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, button, open, sleep } from "./browser.mjs";

test("Haq asks which fact is right, and a thank you gets a short reply", async () => {
  const page = await open({ width: 390 });
  // A question from Haq is a plain box, not a full answer, so the shared helper cannot wait for it.
  const say = async (text, reply) => {
    await page.js("document.querySelector('textarea').focus()");
    await page.write(text);
    await sleep(60);
    await page.click(button("Get my answer"));
    await page.until(`document.querySelector('main').innerText.includes(${JSON.stringify(reply)})`, reply);
  };
  const all = () => page.js("document.querySelector('main').innerText");
  try {
    await page.go("/app");
    await page.click(button("English"));
    await ask(page, "My IndiGo flight was cancelled 3 hours before departure. It was a 2 hour flight");
    assert.match(await all(), /₹7,500/);
    await say("They cancelled it 5 days before departure", "Reply yes or no");
    await sleep(700);
    await page.shot("clarify-390");
    await page.go("/app");
    await say("yes", "I changed “3 hours before” to “5 days before”, as you said.");
    await say("Thanks!", "You’re welcome");
  } finally {
    await page.close();
  }
});
