// Renaming, deleting and switching conversations, in the sidebar and in the phone drawer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, button, open, questions, sleep } from "./browser.mjs";

const A = ["The airline cancelled my flight 3 hours before departure", "It was a 2 hour flight"];
const B = ["The airline cancelled my flight 5 days before departure"];

for (const width of [1280, 320, 375, 390]) {
  test(`rename and delete at ${width}px`, async () => {
    const page = await open({ width });
    const phone = width < 768;
    const list = phone ? "document.querySelector('dialog.drawer')" : "document.querySelector('aside')";
    const rows = () => page.js(`[...${list}.querySelectorAll('li > button:first-child')].map((e) => e.innerText)`);
    const current = () => page.js(`${list}.querySelector('[aria-current]')?.innerText`);
    const saved = () => page.js("Object.keys(localStorage).filter((k) => k.startsWith('haq.conversation.')).map((k) => JSON.parse(localStorage[k])).sort((a, b) => a.updatedAt - b.updatedAt)");
    const focused = () => page.js("document.activeElement.getAttribute('aria-label') ?? document.activeElement.innerText");
    const show = async () => {
      if (!phone || (await page.js(`${list}.open`))) return;
      await page.click(button("Open your conversations"));
      await sleep(320);
    };
    const hide = async () => {
      if (phone && (await page.js(`${list}.open`))) await page.key("Escape");
      await sleep(320);
    };
    const menu = async (title, item) => {
      await page.click(button(`Options: ${title}`, list));
      await page.until("document.querySelector('[role=menu]:popover-open')", "the menu");
      if (item) await page.click(`[...document.querySelectorAll('[role=menu]:popover-open button')].find((e) => e.innerText.trim() === "${item}")`);
    };
    try {
      await page.go("/app");
      await page.click(button("English"));
      for (const text of A) await ask(page, text);
      await show();
      await page.click(button("New conversation", list));
      await sleep(320);
      await ask(page, B[0]);
      await show();
      assert.deepEqual(await rows(), [B[0], A[0]]);
      const before = await saved();

      // The menu works with the keyboard and stays on screen.
      await menu(A[0]);
      assert.equal(await focused(), "Rename");
      await page.key("ArrowDown");
      assert.equal(await focused(), "Delete");
      await page.shot(`menu-${width}`);
      const box = await page.js("(() => { const r = document.querySelector('[role=menu]:popover-open').getBoundingClientRect(); return [r.left >= 0, r.top >= 0, r.right <= innerWidth, r.bottom <= innerHeight]; })()");
      assert.deepEqual(box, [true, true, true, true]);
      await page.key("Escape");
      assert.equal(await page.js("!!document.querySelector('[role=menu]:popover-open')"), false);
      if (phone) assert.equal(await page.js(`${list}.open`), true, "Escape closes the menu, not the drawer");

      // Cancelling changes nothing. Saving changes the name and nothing else.
      await menu(A[0], "Rename");
      await page.write("Not this");
      await page.key("Escape");
      assert.deepEqual(await rows(), [B[0], A[0]]);
      assert.equal(await focused(), `Options: ${A[0]}`);
      await menu(A[0], "Rename");
      await page.write("Kolkata trip");
      await page.shot(`rename-${width}`);
      await page.key("Enter");
      assert.deepEqual(await rows(), [B[0], "Kolkata trip"]);
      assert.equal(await current(), B[0]);
      assert.deepEqual(await saved(), [{ ...before[0], title: "Kolkata trip" }, before[1]]);

      // Switching to the renamed one shows its messages, and a new message joins it.
      await page.click(button("Kolkata trip", list));
      await sleep(350);
      assert.deepEqual(await questions(page), A);
      await ask(page, "Can I get a refund?");
      await show();
      assert.deepEqual(await rows(), ["Kolkata trip", B[0]]);
      await hide();
      await page.go("/app");
      await sleep(200);
      assert.deepEqual(await questions(page), [...A, "Can I get a refund?"]);

      // Deleting asks first, and removes only the chosen one.
      await show();
      await menu(B[0], "Delete");
      assert.equal(await focused(), "Keep it");
      assert.match(await page.js(`${list}.querySelector('[role=group]').innerText`), /cannot be brought back/);
      await page.shot(`delete-${width}`);
      await page.click(button("Keep it", list));
      assert.equal((await rows()).length, 2);
      await menu(B[0], "Delete");
      await page.click(button("Delete", `${list}.querySelector('[role=group]')`));
      assert.deepEqual(await rows(), ["Kolkata trip"]);
      assert.deepEqual(await questions(page), [...A, "Can I get a refund?"]);

      // Deleting the open one leaves a blank page that works.
      await menu("Kolkata trip", "Delete");
      await page.click(button("Delete", `${list}.querySelector('[role=group]')`));
      assert.deepEqual([await rows(), await questions(page), await saved()], [[], [], []]);
      await hide();
      await ask(page, B[0]);
      assert.equal((await saved()).length, 1);

      assert.ok((await page.overflow()) <= 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}
