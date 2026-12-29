// The guided tour: offered once, usable by mouse and keyboard, and free of any model call.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, button, open, questions, sleep } from "./browser.mjs";

const TITLES = ["Your conversations", "Start a new conversation", "Ask in your own words", "Or just say it", "Choose the answer’s language", "What you’re owed", "Check it yourself", "Where to complain", "Your complaint, written for you", "Save it as a Gmail draft"];
const guide = "document.querySelector('dialog.guide')";
const title = (page) => page.js(`${guide}?.querySelector('h2').innerText ?? null`);

// The lit area is on something real, and the card is fully visible and beside it.
async function checkStep(page, name) {
  await sleep(340);
  const seen = await page.js(`(() => {
    const box = (e) => { const { top, left, right, bottom, width, height } = e.getBoundingClientRect(); return { top, left, right, bottom, width, height }; };
    const card = box(document.querySelector('.guide-card')), light = box(document.querySelector('.guide-light'));
    return { card, light, width: innerWidth, height: innerHeight, cut: document.querySelector('.guide-card').scrollHeight - document.querySelector('.guide-card').clientHeight };
  })()`);
  const { card, light } = seen;
  const where = `${name}: ${JSON.stringify(seen)}`;
  assert.ok(light.width > 40 && light.height > 40, where);
  assert.ok(card.top >= 0 && card.left >= 0 && card.right <= seen.width && card.bottom <= seen.height && seen.cut <= 0, where);
  assert.ok(card.top >= light.bottom || card.bottom <= light.top || card.left >= light.right || card.right <= light.left, where);
}

for (const [width, height] of [[1440, 900], [320, 640], [375, 740], [390, 844]]) {
  test(`all ten steps at ${width}px`, async () => {
    const page = await open({ width, height });
    const phone = width < 768;
    try {
      await page.go("/app");
      await page.click(button("English"));
      await page.until(button("Show me around"), "the invitation");
      await page.shot(`invite-${width}`);
      assert.equal(await page.js(`!!${guide}`), false, "it is offered, never forced");

      const calls = () => page.js("performance.getEntriesByType('resource').filter(({ name }) => /api\\/(answer|transcribe)/.test(name)).length");
      await page.click(button("Show me around"));
      for (const [i, name] of TITLES.entries()) {
        assert.equal(await title(page), name);
        await checkStep(page, name);
        await page.shot(`guide-${width}-${i + 1}`);
        if (i === 6) {
          await page.click(button("Back", guide));
          assert.equal(await title(page), TITLES[5]);
          await page.key("ArrowRight");
          assert.equal(await title(page), name);
          await sleep(340); // the card has stopped moving, so the next click lands on it
        }
        await page.click(button(i === 9 ? "Start using Haq" : "Next", guide));
      }
      assert.equal(await page.js(`!!${guide}`), false);
      assert.equal(await calls(), 0, "the guide asked for an answer");
      assert.deepEqual(await questions(page), [], "the example is gone");

      // Remembered, but it can be replayed over a real conversation, which comes back untouched.
      await page.go("/app");
      await sleep(200);
      assert.equal(await page.js(`!!${button("Show me around")}`), false);
      await ask(page, "The airline cancelled my flight 3 hours before departure");
      await ask(page, "It was a 2 hour flight");
      const place = await page.js("document.querySelector('main').scrollTop");
      if (phone) await page.click(button("Open your conversations"));
      await sleep(phone ? 320 : 0);
      await page.click(button("How to use Haq", phone ? "document.querySelector('dialog.drawer')" : "document"));
      for (let i = 0; i < 6; i++) await page.key("ArrowRight");
      assert.equal(await title(page), TITLES[6]);
      for (let i = 0; i < 8; i++) {
        await page.key("Tab");
        assert.ok(await page.js(`${guide}.contains(document.activeElement) || document.activeElement === document.body`), "Tab left the guide");
      }
      await page.key("Escape");
      assert.equal(await page.js(`!!${guide}`), false);
      assert.equal((await questions(page)).length, 2);
      assert.ok(Math.abs((await page.js("document.querySelector('main').scrollTop")) - place) < 2, "the reading place was lost");
      assert.ok((await page.overflow()) <= 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("turning it down is remembered, and reduced motion is respected", async () => {
  const page = await open({ width: 390, reducedMotion: true });
  try {
    await page.go("/app");
    await page.click(button("English"));
    await page.until(button("No, thanks"));
    await page.click(button("No, thanks"));
    assert.equal(await page.js("JSON.parse(localStorage['haq.preferences']).guided"), true);
    assert.equal(await page.js(`!!${button("Show me around")}`), false);
    await page.click(button("Open your conversations"));
    await page.click(button("How to use Haq", "document.querySelector('dialog.drawer')"));
    assert.equal(await page.js("getComputedStyle(document.querySelector('.guide-light')).transitionProperty"), "none");
    await page.click(button("Skip", guide));
    assert.equal(await page.js(`!!${guide}`), false);
  } finally {
    await page.close();
  }
});
