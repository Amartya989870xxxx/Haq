// Haq Airline Beta: the notice, and the mark on each answer. The test server has no beta setting, so
// the page is told that it is open. What a beta reply may say is tested in app/api/answer/beta.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, button, open } from "./browser.mjs";

const NOTICE = "document.querySelector('[data-beta]')";
const TITLE = "Haq Airline Beta — Experimental Feature";
const TEXT = "Haq's airline grievance assistant is currently under development. Its responses may contain incomplete or inaccurate information and should not be treated as verified legal advice. Please verify important information with official sources before taking action.";
const OPEN = `(() => { const real = window.fetch; window.fetch = async (url, init) => {
  if (String(url).endsWith("/api/beta")) return Response.json({ airline: true });
  if (!String(url).endsWith("/api/answer")) return real(url, init);
  return Response.json({ ...(await (await real(url, init)).json()), beta: true });
}; })()`;

for (const [width, height] of [[320, 568], [390, 740], [1280, 800]]) {
  test(`the beta notice and label at ${width}px`, async () => {
    const page = await open({ width, height });
    try {
      await page.go("/app", button("English"));
      await page.js(OPEN);
      await page.click(button("English"));
      await page.until(NOTICE, "the notice");
      assert.deepEqual((await page.js(`[...${NOTICE}.querySelectorAll("p")].map((e) => e.innerText)`)).slice(0, 2), [TITLE, TEXT]);
      assert.equal(await page.js("/Live answers are not open/.test(document.body.innerText)"), false);
      await page.shot(`beta-${width}`);
      await ask(page, "IndiGo cancelled my flight 3 hours before departure. The flight takes 2 hours.");
      assert.match(await page.js("document.querySelector('[data-beta-label]').innerText"), /^Beta response\s+Experimental and not legally reviewed/);
      assert.ok(await page.js(`!!${NOTICE}`), "the notice stays in the conversation");
      assert.ok((await page.overflow()) <= 0);
      await page.shot(`beta-chat-${width}`);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("where the beta is closed, there is no notice and no label", async () => {
  const page = await open({ width: 1280 });
  try {
    await page.go("/app", button("English"));
    await page.click(button("English"));
    await ask(page, "IndiGo cancelled my flight 3 hours before departure. The flight takes 2 hours.");
    assert.equal(await page.js("document.querySelectorAll('[data-beta], [data-beta-label]').length"), 0);
  } finally {
    await page.close();
  }
});
