// The curved picture walls beside the headline: they arrive late and from below, bend, never end,
// show no seam, and stay out of the way.
import assert from "node:assert/strict";
import { test } from "node:test";
import { open, sleep } from "./browser.mjs";

// The slices of every strip that face the viewer, as they stand on the screen.
const STRIPS = `[...document.querySelectorAll('.strip')].filter((e) => getComputedStyle(e).display !== 'none').map((strip) => {
  const drum = strip.querySelector('.strip-drum');
  const angle = (e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.atan2(m.m23, m.m22) * 180 / Math.PI; };
  const turned = angle(drum) + angle(strip.querySelector('.strip-rise'));
  const style = getComputedStyle(drum);
  return {
    side: strip.closest('.wall').dataset.side, timing: style.animationTimingFunction, count: style.animationIterationCount, time: style.animationDuration, turned,
    slices: [...drum.children].map((e, k) => ({ angle: k * 6 - 42 + turned, ...e.getBoundingClientRect().toJSON() })).filter(({ angle }) => Math.abs(angle) < 60),
  };
})`;
const freeze = (name, time) => `document.querySelectorAll('.${name}').forEach((e) => { const a = e.getAnimations().find((x) => x.timeline === document.timeline); if (!a) return; a.pause(); a.currentTime = ${time}; })`;
// How far round, counted from the seam. The right side starts part of the way through a turn.
const turn = (at, plus = 0) => freeze("strip-drum", `a.effect.getTiming().delay + a.effect.getTiming().duration * ${at} + ${plus}`);
const inView = ({ slices }, height) => slices.filter(({ top, bottom }) => bottom > 0 && top < height);

for (const [width, height, count] of [[1280, 800, 6], [1440, 900, 6], [1920, 1080, 6], [1024, 1366, 4], [768, 1024, 2]]) {
  test(`the hero at ${width}x${height}`, async () => {
    const page = await open({ width, height });
    try {
      await page.go("/");
      const tall = await page.js("document.querySelector('.hero').getBoundingClientRect().height");

      // Arrival: nothing for two seconds, then from below.
      await page.js(freeze("strip-rise", 1950));
      let strips = await page.js(STRIPS);
      assert.equal(strips.length, count);
      assert.ok(strips.every((strip) => inView(strip, tall).length === 0), "a wall shows too early");
      await page.js(freeze("strip-rise", 2450));
      strips = await page.js(STRIPS);
      for (const strip of strips) for (const { top } of inView(strip, tall)) assert.ok(top > 0, "a wall does not come from below");
      await page.js(freeze("strip-rise", 6000));

      // Curved: the inner edge bends, and the slices face many directions.
      strips = await page.js(STRIPS);
      for (const [i, strip] of strips.entries()) {
        const seen = inView(strip, tall);
        assert.ok(seen.length >= 7, `only ${seen.length} slices`);
        const inner = seen.map(({ left, right }) => (strip.side === "left" ? right : width - left));
        const middle = inner[Math.round(seen.length / 2)];
        if (i % 3 || count === 4) assert.ok(Math.max(inner[0], inner.at(-1)) - middle > width * 0.005, `strip ${i} looks flat: ${inner.map(Math.round)}`);
        assert.deepEqual([strip.timing, strip.count], ["linear", "infinite"]);
      }
      assert.equal(new Set(strips.map(({ time }) => time)).size, count, "two strips move at the same speed");

      // Endless: at every moment each strip reaches past both ends, with no space between slices.
      for (const at of [0, 0.13, 0.31, 0.5, 0.77, 0.999]) {
        await page.js(turn(at + 1));
        for (const { side, slices } of await page.js(STRIPS)) {
          assert.ok(slices[0].top <= 0 && slices.at(-1).bottom >= tall, `a ${side} strip ends in view at ${at}: ${slices[0].top}, ${slices.at(-1).bottom}`);
          slices.slice(1).forEach((slice, i) => assert.ok(slice.top <= slices[i].bottom, "a space between slices"));
        }
      }

      // Seamless: going from the last instant of the loop to the first changes less than one
      // ordinary frame of movement does.
      await page.js("document.querySelectorAll('.rings-scene, .wave').forEach((e) => e.remove())");
      await sleep(1500);
      const frame = async (at, plus) => {
        await page.js(turn(at, plus));
        await sleep(300);
        return page.capture();
      };
      const start = await frame(1);
      const difference = await page.difference(start, await frame(1.9999999));
      const ordinary = await page.difference(start, await frame(1, 1000 / 60));
      assert.ok(difference < ordinary, `the loop jumps: ${difference}, and an ordinary frame ${ordinary}`);

      // Left goes up, right goes down, without being asked.
      await page.js("document.querySelectorAll('.strip-drum').forEach((e) => e.getAnimations()[0]?.play())");
      const before = await page.js(STRIPS);
      await sleep(700);
      (await page.js(STRIPS)).forEach(({ side, turned }, i) => {
        const moved = turned - before[i].turned;
        assert.ok(side === "left" ? moved < -0.2 : moved > 0.2, `${side} moved ${moved}`);
      });

      // The words and buttons never meet the pictures.
      const words = await page.js("[...document.querySelectorAll('.hero-centre > *')].map((e) => e.getBoundingClientRect().toJSON())");
      for (const { side, slices } of await page.js(STRIPS))
        for (const slice of slices)
          for (const word of words)
            if (slice.top < word.bottom && slice.bottom > word.top) {
              const gap = side === "left" ? word.left - slice.right : slice.left - word.right;
              assert.ok(gap >= 6, `text touches the ${side} pictures: ${gap}`);
            }
      const [bottom, dock] = await page.js("[document.querySelector('.hero-pause').getBoundingClientRect().bottom, document.querySelector('.dock').getBoundingClientRect().top]");
      if (tall >= height) assert.ok(bottom <= dock, "the dock covers the centre");
      assert.ok((await page.overflow()) <= 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("the pictures can be paused with the keyboard, and rest when out of view", async () => {
  const page = await open({ width: 1440, height: 900 });
  const states = () => page.js("[...new Set([...document.querySelectorAll('.strip-drum')].map((e) => getComputedStyle(e).animationPlayState))]");
  try {
    await page.go("/");
    await sleep(1200);
    assert.deepEqual(await states(), ["running"]);
    await page.js("document.querySelector('.hero-pause input').focus()");
    await page.key(" ", 32);
    assert.deepEqual(await states(), ["paused"]);
    assert.equal(await page.js("document.querySelector('.hero-pause').innerText.trim()"), "Play the pictures");
    await page.click("document.querySelector('.hero-pause')");
    assert.deepEqual(await states(), ["running"]);
    await page.js("scrollTo({ top: 5000, behavior: 'instant' })");
    await sleep(300);
    assert.equal(await page.js("document.querySelector('.strip-drum').checkVisibility({ contentVisibilityAuto: true })"), false);
  } finally {
    await page.close();
  }
});

test("with reduced motion everything is in place and still", async () => {
  const page = await open({ width: 1440, height: 900, reducedMotion: true });
  try {
    await page.go("/");
    assert.equal(await page.js("document.querySelector('.landing').getAnimations({ subtree: true }).length"), 0);
    assert.equal(await page.js("getComputedStyle(document.querySelector('.hero-pause')).display"), "none");
    assert.ok((await page.js(STRIPS)).every((strip) => inView(strip, 900).length >= 7), "the walls are missing");
    await sleep(500);
    const before = await page.capture();
    await sleep(700);
    assert.equal(await page.difference(before, await page.capture()), 0);
    await page.shot("hero-still-1440");
  } finally {
    await page.close();
  }
});

test("the five steps follow the page, and their numbers are links", async () => {
  const page = await open({ width: 1440, height: 900 });
  const now = () => page.js("[...document.querySelectorAll('.step-card')].findIndex((e) => e.dataset.state === 'now') + 1");
  try {
    await page.go("/");
    for (const step of [1, 2, 3, 4, 5]) {
      await page.js(`(() => { const r = document.querySelector('#step-${step}').getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height / 2 - innerHeight / 2, behavior: 'instant' }); })()`);
      await page.until(`document.querySelector('.ruler [aria-current]')?.innerText.includes('${step}')`, `step ${step}`);
      assert.equal(await now(), step);
      assert.ok(await page.js("(() => { const c = document.querySelector('.step-card').getBoundingClientRect(); return c.top > 0 && c.bottom <= document.querySelector('.dock').getBoundingClientRect().top; })()"), "the card is cut off");
    }
    await page.click("document.querySelector('.ruler a[href=\"#step-2\"]')");
    await page.until("document.querySelector('.ruler [aria-current]').innerText.includes('2')", "the link to step 2");
  } finally {
    await page.close();
  }
});
