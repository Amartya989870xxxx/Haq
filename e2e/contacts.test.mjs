// Where the letter goes for each airline, and that the answer says it is unreviewed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { button, open, sleep } from "./browser.mjs";

const box = `document.querySelector("main article [data-guide=gmail]")`;
const choose = (page, id) =>
  page.js(`(() => { const s = ${box}.querySelector("select"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, ${JSON.stringify(id)}); s.dispatchEvent(new Event("change", { bubbles: true })); })()`);

for (const [language, width] of [["English", 390], ["हिन्दी", 390], ["বাংলা", 1280]]) {
  test(`complaint contacts in ${language} at ${width}px`, async () => {
    const page = await open({ width });
    try {
      await page.go("/app");
      await page.click(button(language));
      await page.js("document.querySelector('textarea').focus()");
      await page.write("The airline cancelled my flight 3 hours before departure. It was a 2 hour flight.");
      await page.until("document.querySelector('form button[type=submit]:enabled')");
      await page.click("document.querySelector('form button[type=submit]:enabled')");
      await page.until("document.querySelector('main article') && !document.querySelector('span.opacity-0')", "the answer");
      await page.until(`${box}?.querySelector("select")`, "the Gmail box");
      const links = () => page.js(`[...${box}.querySelectorAll("a")].map((a) => a.href)`);

      await choose(page, "indigo");
      await page.until(`${box}.innerText.includes("customer.experience@goindigo.in")`);
      assert.ok(await page.js(`!!${box}.querySelector("form")`), "a draft is offered");

      await choose(page, "air-india");
      await page.until(`${box}.innerText.includes("Air India")&&!${box}.innerText.includes("@")`);
      assert.deepEqual(await links(), ["https://www.airindia.com/in/en/contact-us/grievance-resolution.html", "https://www.airindia.com/in/en/contact-us/customer-support-portal.html"]);
      assert.equal(await page.js(`!!${box}.querySelector("form")`), false, "no draft without a right place to send it");
      await sleep(700); // the answer finishes fading in
      await page.js(`${box}.scrollIntoView({ block: "center" })`);
      await page.shot(`contacts-${width}-${language}`);

      const footer = `document.querySelector("main article [data-guide=source]")`;
      assert.match(await page.js(`${footer}.innerText`), /Not yet legally reviewed|कानूनी जाँच अभी नहीं|আইনি যাচাই এখনও হয়নি/);
      await page.js(`${footer}.scrollIntoView({ block: "center" })`);
      await page.shot(`review-${width}-${language}`);
      assert.equal(await page.overflow(), 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}
