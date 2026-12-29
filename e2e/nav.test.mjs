// The same navigation on the landing, demo and privacy pages, and links from each page to every other.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open, sleep } from "./browser.mjs";

const LABELS = ["What is Haq?", "How it works", "Features", "FAQ", "Demo", "Privacy"];
const SHOWN = "[...document.querySelectorAll('.dock')].find((e) => e.getClientRects().length)";
const at = (path) => `location.pathname === '${path}' && ${SHOWN}`;

for (const width of [320, 390, 768, 1024, 1440]) {
  const small = width <= 960;
  test(`the navigation at ${width}px`, async () => {
    const page = await open({ width, height: 844 });
    const inDock = (label) => `[...${SHOWN}.querySelectorAll('nav a')].find((e) => e.getClientRects().length && e.innerText.trim() === ${JSON.stringify(label)})`;
    const menuOpen = () => page.js(`${SHOWN}.querySelector('details').open`);
    async function follow(label) {
      if (small) await page.click(`${SHOWN}.querySelector('summary')`);
      await page.click(inDock(label));
    }
    try {
      await page.standIn("https://drive.google.com");
      for (const path of ["/demo", "/privacy"]) {
        await page.go(path);
        if (small) {
          await page.click(`${SHOWN}.querySelector('summary')`);
          await page.shot(`menu-${path.slice(1)}-${width}`);
        }
        assert.deepEqual(await page.js(`[...${SHOWN}.querySelectorAll('nav a')].filter((e) => e.getClientRects().length).map((e) => e.innerText.trim())`), LABELS);
        assert.equal(await page.js(`[...${SHOWN}.querySelectorAll('nav [aria-current=page]')].every((e) => e.pathname === '${path}')`), true);
        assert.equal(await page.js(`[${SHOWN}, ...${SHOWN}.querySelectorAll('a, summary')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })`), true, "a link is cut off");
        assert.ok((await page.overflow()) <= 0);
        if (small) {
          await page.key("Escape");
          assert.equal(await menuOpen(), false, "Escape closes the menu");
          await page.click(`${SHOWN}.querySelector('summary')`);
          await page.click("document.querySelector('main h1')");
          assert.equal(await menuOpen(), false, "a click elsewhere closes the menu");
        } else await page.shot(`nav-${path.slice(1)}-${width}`);
      }

      for (const [label, id] of [["How it works", "how"], ["Features", "features"], ["FAQ", "faq"], ["What is Haq?", "about"]]) {
        const from = id === "features" || id === "about" ? "/privacy" : "/demo";
        await follow(from === "/demo" ? "Demo" : "Privacy");
        await page.until(at(from));
        await follow(label);
        await page.until(`${at("/")} && location.hash === '#${id}'`, `${label} from ${from}`);
        const top = `document.getElementById('${id}').getBoundingClientRect().top`;
        await page.until(`Math.abs(${top}) < innerHeight / 3`, `${label} to be in view`);
        await sleep(1700); // longer than the splash
        assert.equal(await page.js("location.pathname"), "/");
        assert.ok(Math.abs(await page.js(top)) < 844 / 3, `${label} did not stay in view`);
        if (small) assert.equal(await menuOpen(), false, "the menu closes by itself");
      }

      await follow("Demo");
      await page.until(`${at("/demo")} && document.querySelector('iframe').src.startsWith('https://drive.google.com/')`);
      await page.click(button("Haq, home", SHOWN));
      await page.until(at("/"));
      await sleep(2000); // the dock slides in
      await page.click(button("Open Haq", SHOWN));
      await page.until(`location.pathname === '/app' && ${button("English")}`);
      await page.click("document.querySelector('main h1 a')");
      await page.until(at("/"), "the landing page, from the language choice");
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("a phone that opens a link to a part of the landing page gets that part, not the splash", async () => {
  const page = await open({ width: 390 });
  try {
    await page.go("/#faq");
    await sleep(2200);
    assert.equal(await page.js("location.pathname + location.hash"), "/#faq");
    assert.equal(await page.js("!!document.querySelector('.splash')"), false);
    assert.deepEqual(page.problems, []);
  } finally {
    await page.close();
  }
});

test("the demo video does not go on behind another page", async () => {
  const page = await open({ width: 1280 });
  try {
    await page.standIn("https://drive.google.com");
    await page.go("/demo");
    await page.js("void (window.player = document.querySelector('iframe'))");
    await page.click(button("Privacy"));
    await page.until(at("/privacy"));
    await page.until("!window.player.isConnected", "the playing video to be put away");
    await page.js("history.back()");
    await page.until(`${at("/demo")} && document.querySelector('iframe').getClientRects().length`, "a fresh video");
    assert.deepEqual(page.problems, []);
  } finally {
    await page.close();
  }
});
