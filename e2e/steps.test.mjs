// "5 steps from what happened to a plan": the step follows the page, both ways, and each number leads to its step.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { open, sleep } from "./browser.mjs";

// Which step is shown: by the numbers, and by the card, which have to agree. `top`: where the pinned part stands.
const SEEN = `(() => {
  const at = (all, is) => [...document.querySelectorAll(all)].flatMap((e, i) => (is(e) ? [i + 1] : []));
  const ruler = at(".ruler a", (e) => e.getAttribute("aria-current") === "step");
  const cards = at(".step-card", (e) => e.dataset.state === "now");
  return { ruler, cards, top: Math.round(document.querySelector(".steps-stage").getBoundingClientRect().top), next: Math.round(document.querySelector("#coverage").getBoundingClientRect().top) };
})()`;
async function step(page) {
  const seen = await page.js(SEEN);
  assert.equal(seen.ruler.length, 1, "one step at a time");
  assert.deepEqual(seen.cards, seen.ruler, "the card and the number differ");
  return { ...seen, is: seen.ruler[0] };
}
const goTo = (page, plus) => page.js(`scrollTo({ top: document.querySelector(".steps").getBoundingClientRect().top + scrollY + ${plus}, behavior: "instant" })`).then(() => sleep(200));
const number = (n) => `document.querySelectorAll(".ruler a")[${n - 1}]`;
async function settle(page) {
  for (let last = null, still = 0; still < 4; await sleep(50)) {
    const now = await page.js("scrollY");
    still = now === last ? still + 1 : 0;
    last = now;
  }
}
async function pick(page, n) {
  await page.click(number(n));
  await settle(page);
  const seen = await step(page);
  assert.deepEqual([seen.is, seen.top], [n, 0], `number ${n}: its step, with the section still in place`);
}
// Scrolls until the section is behind (or before) the window, and gives each step in the order it was shown.
async function through(page, move, isOver) {
  const shown = [];
  for (let i = 0; i < 120; i++) {
    const seen = await step(page);
    if (seen.is !== shown.at(-1)) shown.push(seen.is);
    if (isOver(seen)) return shown;
    await move();
  }
  assert.fail(`stuck at step ${shown.at(-1)}`);
}
const left = ({ next }) => next <= 0;
const before = ({ top }) => top > 0;

describe("the five steps", { concurrency: 2 }, () => {
  for (const [name, width, height, finger] of [["a computer", 1440, 900], ["a low window", 1280, 560], ["a tablet, upright", 820, 1180, true], ["a small tablet", 768, 1024, true]]) {
    test(`on ${name}`, async () => {
      const page = await open({ width, height });
      try {
        if (finger) await page.touch();
        await page.go("/");
        const by = height * (finger ? 0.25 : 0.4); // less than one step takes, so none may be passed over
        const move = (far) => () => (finger ? page.swipe(far) : page.wheel(far));
        await goTo(page, -150);
        assert.equal((await step(page)).is, 1);
        assert.deepEqual(await through(page, move(by), left), [1, 2, 3, 4, 5], "down, out into the next section");
        assert.deepEqual(await through(page, move(-by), before), [5, 4, 3, 2, 1], "and back up");

        await goTo(page, 20);
        for (const n of finger ? [2, 4, 5, 1, 3] : [2, 3, 4, 5, 1, 4, 2, 5, 3]) await pick(page, n); // all five, and jumps
        // After a click, scrolling goes on from there, in both directions.
        assert.deepEqual(await through(page, move(by), left), [3, 4, 5]);
        await goTo(page, 20);
        await pick(page, 4);
        assert.deepEqual(await through(page, move(-by), before), [4, 3, 2, 1]);
        assert.deepEqual(page.problems, []);
      } finally {
        await page.close();
      }
    });
  }

  test("each step has the same share of the way", async () => {
    const page = await open({ width: 1440, height: 900 });
    try {
      await page.go("/");
      const way = await page.js(`document.querySelector(".steps").offsetHeight - document.querySelector(".steps-stage").offsetHeight`);
      for (let i = 0; i < 5; i++) for (const part of [0.04, 0.5, 0.96]) {
        await goTo(page, (way * (i + part)) / 5);
        assert.equal((await step(page)).is, i + 1, `${part} of step ${i + 1}`);
      }
    } finally {
      await page.close();
    }
  });

  test("with the keyboard, a link to a step, the way back from the app, and reduced motion", async () => {
    const page = await open({ width: 1440, height: 900, reducedMotion: true });
    try {
      await page.go("/#step-3");
      await page.until(`document.querySelector(".ruler a:nth-child(3)[aria-current]")`);
      await page.js(`${number(5)}.focus()`);
      await page.key("Enter");
      await settle(page);
      assert.equal((await step(page)).is, 5);
      await page.js(`document.querySelector(".dock-open").click()`);
      await page.until("location.pathname === '/app'");
      await page.js("history.back()");
      await page.until("location.pathname === '/' && document.querySelector('.ruler')");
      await sleep(500);
      await goTo(page, 20);
      await pick(page, 2);
      assert.deepEqual(await through(page, () => page.wheel(200), left), [2, 3, 4, 5]);
    } finally {
      await page.close();
    }
  });
});
