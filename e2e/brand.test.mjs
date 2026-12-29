// The logo and name at the top of the assistant lead to the landing page, and nothing is lost on the way.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, button, open, questions, sleep } from "./browser.mjs";

const QUESTION = "The airline cancelled my flight 3 hours before departure";
const BRAND = `[...document.querySelectorAll('a[href="/"]')].find((e) => e.offsetParent !== null)`;
const LANDED = "location.pathname === '/' && document.querySelector('.landing') && getComputedStyle(document.querySelector('.landing')).display !== 'none'";

async function start(page) {
  await page.go("/app", button("English"));
  await page.click(button("English"));
  await page.until("document.querySelector('textarea')");
}

for (const width of [320, 390, 768, 1440]) {
  test(`the brand leads to the landing page at ${width}px, with a conversation open`, async () => {
    const page = await open({ width, height: 800 });
    try {
      await start(page);
      await ask(page, QUESTION);
      assert.equal(await page.js(`${BRAND}.innerText.trim()`), "Haq");
      assert.equal(await page.js(`getComputedStyle(${BRAND}).cursor`), "pointer");
      assert.ok(await page.js(`${BRAND}.getBoundingClientRect().height >= 44`));
      await page.shot(`brand-app-${width}`);
      for (const part of ["logo", "name"]) {
        // The logo is the picture itself. The name is the text after it.
        await page.click(part === "logo" ? `${BRAND}.querySelector('svg')` : `(() => { const r = document.createRange(); r.selectNodeContents(${BRAND}.lastChild); return { getBoundingClientRect: () => r.getBoundingClientRect(), scrollIntoView() {} }; })()`);
        await page.until(LANDED, `the landing page, from the ${part}`);
        await sleep(2000); // longer than the splash
        assert.equal(await page.js("location.pathname"), "/", "the landing page must stay");
        assert.ok((await page.overflow()) <= 0, "it scrolls sideways");
        await page.shot(`brand-landing-${width}`);
        if (part === "logo") await page.click(button("Open Haq"));
        else await page.js("history.back()");
        await page.until("location.pathname === '/app' && document.querySelector('main article')", "the conversation again");
        assert.deepEqual(await questions(page), [QUESTION]);
      }
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("the brand in the phone's conversation list, and after the splash", async () => {
  const page = await open({ width: 390 });
  try {
    await page.go("/", "document.querySelector('.splash')");
    await page.until(button("English"), "the app, after the splash");
    await page.click(button("English"));
    await page.click(button("Open your conversations"));
    await page.click("document.querySelector('dialog[open] a[href=\"/\"]')");
    await page.until(LANDED, "the landing page");
    await sleep(2000);
    assert.equal(await page.js("location.pathname"), "/");
    await page.js("history.back()");
    await page.until("location.pathname === '/app'");
    await sleep(300);
    assert.equal(await page.js("!!document.querySelector('dialog[open]')"), false, "the list must not be open again");
    assert.deepEqual(page.problems, []);
  } finally {
    await page.close();
  }
});

test("the sidebar button still only hides the sidebar, and the brand works from the header", async () => {
  const page = await open({ width: 1280 });
  try {
    await start(page);
    await page.click(button("Hide"));
    await sleep(400);
    assert.equal(await page.js("location.pathname"), "/app");
    assert.equal(await page.js("document.querySelector('aside').inert"), true);
    await page.js(`document.querySelector('header a[href="/"]').focus()`);
    await page.key("Enter");
    await page.until(LANDED, "the landing page, from the keyboard");
  } finally {
    await page.close();
  }
});

test("leaving while recording lets go of the microphone and sends nothing", async () => {
  const page = await open({ width: 390 });
  try {
    await start(page);
    await page.js(`(() => {
      window.sent = 0; window.tracks = [];
      const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices), get = window.fetch;
      navigator.mediaDevices.getUserMedia = async (what) => { const stream = await ask(what); window.tracks.push(...stream.getTracks()); return stream; };
      window.fetch = (...all) => { if (String(all[0]).includes("transcribe")) window.sent++; return get(...all); };
    })()`);
    await page.click(button("Tap and speak"));
    await page.until("window.tracks[0]?.readyState === 'live'", "the recording to start");
    await sleep(1200);
    await page.click(BRAND);
    await page.until(LANDED, "the landing page");
    await page.until("window.tracks.every((track) => track.readyState === 'ended')", "the microphone to be released");
    await sleep(500);
    assert.equal(await page.js("window.sent"), 0);
    await page.js("history.back()");
    await page.until(`location.pathname === '/app' && ${button("Tap and speak")}`, "a microphone button that is ready again");
    assert.deepEqual(page.problems, []);
  } finally {
    await page.close();
  }
});
