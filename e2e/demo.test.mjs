// The public demo and the privacy page: opened directly, on a computer and a phone, and found from the rest of Haq.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open } from "./browser.mjs";

const NOTICE = "Demonstration using fictional cases. Responses are illustrative, have not been independently reviewed by a lawyer and are not legal advice.";
const text = (page) => page.js("document.querySelector('main').innerText");

for (const width of [320, 390, 768, 1440]) {
  test(`the demo and the privacy page at ${width}px`, async () => {
    const page = await open({ width, height: width < 700 ? 844 : 900 });
    try {
      await page.standIn("https://drive.google.com");
      await page.go("/demo");
      assert.ok((await text(page)).includes(NOTICE));
      assert.ok(await page.js(`(() => { const e = document.querySelector('[role=note]').getBoundingClientRect(); return e.bottom <= innerHeight; })()`), "the notice is not on the first screen");
      const frame = await page.js("(() => { const e = document.querySelector('iframe'), r = e.getBoundingClientRect(); return { src: e.src, width: r.width, shape: r.width / r.height }; })()");
      assert.match(frame.src, /^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/preview$/);
      assert.ok(frame.width > width * 0.45 && Math.abs(frame.shape - 16 / 9) < 0.02, JSON.stringify(frame));
      await page.shot(`demo-${width}`);

      for (const [name, language, words] of [["हिन्दी", "hi", "ड्राफ़्ट"], ["বাংলা", "bn", "ড্রাফ্ট"], ["English", "en", "This is only a draft. Haq has not sent it to anyone."]]) {
        await page.click(button(name, "document.querySelector('#cases')"));
        assert.deepEqual(await page.js("[...document.querySelectorAll('[data-case]')].filter((e) => e.offsetParent).map((e) => e.dataset.case)"), [language]);
        assert.ok((await text(page)).includes(words.normalize("NFC")) || (await text(page)).includes(words), language);
        assert.ok((await page.overflow()) <= 0, `${language} scrolls sideways`);
        await page.shot(`demo-${width}-${language}`);
      }
      // Haq's own pages and files, and Google Drive for the video.
      const asked = await page.js("performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => name.includes('/api/') || !(name.startsWith(location.origin + '/') || name.startsWith('https://drive.google.com/')))");
      assert.deepEqual(asked, [], "the demo asked for something else");

      await page.click(button("Privacy"));
      await page.until("location.pathname === '/privacy' && document.querySelector('h1').innerText.includes('your words')");
      await page.go("/privacy");
      assert.ok((await page.overflow()) <= 0);
      await page.shot(`privacy-${width}`);
      await page.click(button("Open Haq"));
      await page.until("location.pathname === '/app'");
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("the demo is one click from the landing page, and from the app on a phone", async () => {
  const wide = await open({ width: 1440, height: 900 });
  try {
    await wide.standIn("https://drive.google.com");
    await wide.go("/");
    await wide.click(button("See the demo"));
    await wide.until("location.pathname === '/demo' && document.querySelector('iframe')");
    assert.deepEqual(wide.problems, []);
  } finally {
    await wide.close();
  }
  const phone = await open({ width: 375 });
  try {
    await phone.standIn("https://drive.google.com");
    for (const path of ["/demo", "/privacy"]) {
      await phone.go("/app", button("English"));
      await phone.click(`document.querySelector('a[href="${path}"]')`);
      await phone.until(`location.pathname === '${path}'`);
    }
    await phone.go("/app", button("English"));
    await phone.click(button("English"));
    await phone.until("document.querySelector('textarea')");
    await phone.click(button("See the demo"));
    await phone.until("location.pathname === '/demo'");
    assert.ok((await phone.overflow()) <= 0);
    assert.deepEqual(phone.problems, []);
  } finally {
    await phone.close();
  }
});
