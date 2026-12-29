// Where Gmail is switched off, the chat says so and offers no way to connect.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, button, open } from "./browser.mjs";

const NOTICE = "document.querySelector('[data-gmail-off]')";
const TITLE = "Gmail integration — Currently unavailable";
const TEXT = ["Gmail connection is temporarily disabled while we complete account security and privacy safeguards.", "You can still share relevant booking details, cancellation messages, or other evidence directly in your conversation with Haq."];
// The test server has Gmail. The page asks about it only after a language is chosen, so this answer comes first.
const OFF = `(() => { const real = window.fetch; window.fetch = (url, init) => /gmail\\/status/.test(url) ? Promise.resolve(Response.json({ available: false, connected: false })) : real(url, init); })()`;

for (const [width, height] of [[320, 568], [390, 740], [1280, 800]]) {
  test(`the notice at ${width}px`, async () => {
    const page = await open({ width, height });
    try {
      await page.go("/app", button("English"));
      await page.js(OFF);
      await page.click(button("English"));
      await page.until(NOTICE, "the notice");
      const title = `${NOTICE}.querySelector("summary")`;
      assert.equal(await page.js(`${title}.innerText.replace(/\\s+/g, " ").trim()`), TITLE);
      assert.equal(await page.js(`${NOTICE}.open`), false);
      await page.shot(`gmail-off-${width}`);

      await page.click(title);
      assert.deepEqual(await page.js(`[...${NOTICE}.querySelectorAll("p")].map((e) => e.innerText)`), TEXT);
      const inView = (find) => page.js(`(() => { const r = ${find}.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; })()`);
      assert.ok(await inView(NOTICE), "the open notice fits on the screen");
      assert.ok(await inView("document.querySelector('textarea')"), "the message box is still there");
      assert.ok((await page.overflow()) <= 0);
      await page.shot(`gmail-off-open-${width}`);
      await page.click(title);

      await ask(page, "IndiGo cancelled my flight 3 hours before departure. The flight takes 2 hours.");
      assert.ok(await page.js(`!!${NOTICE}`), "it stays during a conversation");
      assert.equal(await page.js(`${NOTICE}.querySelectorAll("a, button, form, input").length`), 0);
      assert.equal(await page.js("document.querySelectorAll('form[action*=gmail], [data-guide=gmail]').length"), 0, "nothing can start a connection");
      await page.shot(`gmail-off-chat-${width}`);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("where Gmail works, there is no notice", async () => {
  const page = await open({ width: 1280 });
  try {
    await page.go("/app", button("English"));
    await page.click(button("English"));
    await ask(page, "IndiGo cancelled my flight 3 hours before departure. The flight takes 2 hours.");
    await page.until("document.querySelector('main article [data-guide=gmail]')", "the Gmail box");
    assert.equal(await page.js(NOTICE), null);
  } finally {
    await page.close();
  }
});
