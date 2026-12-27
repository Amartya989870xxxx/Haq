// Which screen gets the landing page, which gets the splash, and where each one leads.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open, sleep } from "./browser.mjs";

const shown = (selector) => `getComputedStyle(document.querySelector('${selector}')).display !== 'none'`;

for (const width of [320, 375, 390]) {
  test(`a ${width}px phone gets the splash, then the app`, async () => {
    const page = await open({ width });
    try {
      await page.go("/", "document.querySelector('.splash')");
      assert.equal(await page.js(shown(".splash")), true);
      assert.equal(await page.js(shown(".landing")), false);
      await sleep(700);
      await page.shot(`splash-${width}`);
      assert.equal(await page.js("performance.getEntriesByType('resource').filter(({ name }) => /_next\\/image|\\.(webp|jpe?g)/.test(name)).length"), 0, "landing photos were downloaded");
      await page.until("location.pathname === '/app'", "the app to open");
      await page.until(button("English"), "the language choice");
      await page.click(button("English"));
      await page.until("document.querySelector('textarea')");
      await page.shot(`home-${width}`);
      assert.ok((await page.overflow()) <= 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

for (const width of [768, 1024, 1440, 1920]) {
  test(`the landing page at ${width}px`, async () => {
    const page = await open({ width, height: 900 });
    try {
      await page.go("/");
      assert.equal(await page.js(shown(".splash")), false);
      assert.match(await page.js("document.querySelector('h1').innerText"), /Know your rights\.\s+Know your next step\./);
      assert.ok((await page.overflow()) <= 0, "it scrolls sideways");
      const anchors = await page.js("[...document.querySelectorAll('.landing a[href^=\"#\"]')].filter((a) => !document.querySelector(a.getAttribute('href'))).length");
      assert.equal(anchors, 0, "a link leads nowhere");
      assert.equal(await page.js("[...document.querySelectorAll('.board tbody tr[data-ready]')].length"), 1, "only flights are available");
      assert.equal(await page.js("[...document.querySelectorAll('.landing button')].length"), 0);
      const covered = await page.js("(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(), photo = box('.why-second'), words = box('.why-words'); return photo.width > 0 && photo.right > words.left; })()");
      assert.equal(covered, false, "a photo covers the words beside it");
      await sleep(1800);
      assert.equal(await page.js("location.pathname"), "/", "the landing page must stay");
      await page.click(button("Get help with Haq"));
      await page.until("location.pathname === '/app'");
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}
