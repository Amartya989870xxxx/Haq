// Follow-ups get a short card, and nothing the person said is lost when something fails.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open, questions, sleep } from "./browser.mjs";

const FIRST = "IndiGo cancelled my flight 3 hours before departure. It was a 2 hour flight.";
const send = "document.querySelector('textarea').closest('form').querySelector('button[type=submit]:enabled')"; // Gmail has a form too
const card = "[...document.querySelectorAll('main article')].at(-1)";

async function say(page, text) {
  await page.js("document.querySelector('textarea').focus()");
  await page.write(text);
  await page.until(send, "the send button");
  const before = await page.js("document.querySelectorAll('main article').length");
  await page.click(send);
  return (count = before + 1) => page.until(`document.querySelectorAll('main article').length === ${count} && !document.querySelector('span.opacity-0')`, `an answer to "${text}"`);
}

for (const [language, width, ask, yes, officer] of [["English", 320, "Give me the number", "yes", "IndiGo: Nodal Officer"], ["हिन्दी", 390, "शिकायत का नंबर दीजिए", "हाँ", "IndiGo: नोडल ऑफिसर"], ["বাংলা", 1280, "অভিযোগের নম্বর দিন", "হ্যাঁ", "IndiGo: নোডাল অফিসার"]]) {
  test(`follow-up replies in ${language} at ${width}px`, async () => {
    const page = await open({ width });
    const text = () => page.js(`${card}.innerText`);
    const shot = async (name) => {
      await sleep(700);
      await page.js(`${card}.scrollIntoView({ block: "start" })`);
      await page.shot(`${name}-${width}`);
    };
    try {
      await page.go("/app");
      await page.click(button(language));
      await (await say(page, FIRST))();
      await (await say(page, ask))();
      assert.match(await text(), /customer\.experience@goindigo\.in[\s\S]*0124-4973838[\s\S]*2026-12-28/);
      assert.doesNotMatch(await text(), /₹|nodalofficer|appellate/);
      assert.deepEqual(await page.js(`[...${card}.querySelectorAll("a[href^='tel:']")].map((a) => a.getAttribute("href"))`), ["tel:01244973838", "tel:01246173838"]);
      await shot("contact");

      // A refusal leads to a question, and a yes to the next step with its own letter.
      await (await say(page, "They refused"))();
      assert.doesNotMatch(await text(), /@/);
      await (await say(page, yes))();
      assert.ok((await text()).includes(officer));
      assert.match(await text(), /nodalofficer@goindigo\.in/);
      await page.until(`${card}.querySelector("[data-guide=gmail] select")`, "the Gmail box");
      assert.equal(await page.js(`${card}.querySelector("[data-guide=gmail] select").value`), "indigo");
      assert.match(await page.js(`${card}.querySelector("[data-guide=gmail]").innerText`), /nodalofficer@goindigo\.in/);
      await shot("nodal");

      // The conversation is the same after the page is opened again.
      const before = await questions(page);
      await page.go("/app", card);
      assert.deepEqual(await questions(page), before);
      assert.match(await text(), /nodalofficer@goindigo\.in/);
      assert.equal(await page.overflow(), 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("a message that failed stays, says so, and can still be sent after others", async () => {
  const page = await open({ width: 390 });
  const alert = "document.querySelector('main [role=alert]')";
  try {
    await page.go("/app");
    await page.click(button("English"));
    await (await say(page, FIRST))();
    await say(page, "The busy line at the airport");
    await page.until(alert, "the failure");
    assert.match(await page.js(`${alert}.innerText`), /Your message is saved, but it is not part of your case yet\.[\s\S]*Try again/);
    await sleep(700);
    await page.shot("failed-390");
    await (await say(page, "The letter please"))();
    assert.ok(await page.js(`!!${alert}`), "it is still there");
    await page.click(button("Try again", alert));
    await page.until(`!${alert} && document.querySelectorAll('main article').length === 3`, "the answer at last");
    assert.deepEqual(await questions(page), [FIRST, "The busy line at the airport", "The letter please"]);
  } finally {
    await page.close();
  }
});

test("a recording that did not get through can be sent again without speaking again", async () => {
  const page = await open({ width: 390 });
  const alert = "document.querySelector('[role=alert]')";
  try {
    await page.go("/app");
    await page.click(button("English"));
    await page.click(button("Tap and speak"));
    await page.until(button("Finish speaking"), "the recording");
    await sleep(1000);
    await page.click(button("Finish speaking"));
    await page.until(`${alert}?.innerText.includes("Your recording is still here")`, "the failure");
    await sleep(700);
    await page.shot("recording-390");
    await page.click(button("Try again", alert));
    await page.until("document.querySelector('main article')", "the answer");
    assert.deepEqual(await questions(page), ["The airline cancelled my flight"]);
    assert.equal(await page.js(`!!${alert}`), false);
  } finally {
    await page.close();
  }
});
