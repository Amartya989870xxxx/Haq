// Run with: node --test lib/conversations.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { createConversationStore } from "./conversation-store.ts";
import { addTurn, changeTurn, listed as rows, makeTitle, newId, parseConversation, previousMessages, removeTurn, renameConversation } from "./conversations.ts";

// A browser whose storage survives "refreshes" (each call to page() is a fresh page load).
function browser() {
  const saved = new Map();
  let activeId = null;
  const device = { full: false };
  const page = () =>
    createConversationStore(
      {
        load: () => [...saved.values()].flatMap((text) => parseConversation(text) ?? []),
        save: (c) => !device.full && !!saved.set(c.id, JSON.stringify(c)),
        remove: (id) => void saved.delete(id),
      },
      { read: () => activeId, save: (id) => void (activeId = id) },
    );
  return { page, saved, device };
}
const answer = { covered: true, owed: "o", steps: ["s"], complaint: "c", source: "x", quotes: {}, follows: true };
function say(store, question, id = newId()) {
  store.update(store.get().activeId, (c) => addTurn(c, { id, question, language: "en", status: "done", answer }));
  return id;
}
const listed = (store) => store.get().all.filter((c) => c.turns.length);
const active = (store) => store.find(store.get().activeId);
const words = (store) => active(store).turns.map((turn) => turn.question);
const FIVE = ["one", "two", "three", "four", "five"];

test("five messages make one conversation, and the title stays the first message", () => {
  const store = browser().page();
  FIVE.forEach((text) => say(store, text));
  assert.equal(listed(store).length, 1);
  assert.deepEqual(words(store), FIVE);
  assert.equal(active(store).title, "one");
  assert.equal(new Set(active(store).turns.map((turn) => turn.id)).size, 5);
});

test("a new conversation is separate, and message six joins the first one", () => {
  const store = browser().page();
  FIVE.forEach((text) => say(store, text));
  const first = store.get().activeId;
  store.startNew();
  assert.equal(store.get().all.length, 2);
  assert.notEqual(store.get().activeId, first);
  say(store, "other");
  store.select(first);
  assert.deepEqual(words(store), FIVE);
  say(store, "six");
  assert.deepEqual(words(store), [...FIVE, "six"]);
  store.select(store.get().all.find((c) => c.id !== first).id);
  assert.deepEqual(words(store), ["other"]);
});

test("identical first messages still make two conversations", () => {
  const store = browser().page();
  say(store, "same");
  store.startNew();
  say(store, "same");
  assert.equal(listed(store).length, 2);
});

test("blank conversations do not pile up and are not saved", () => {
  const { page, saved } = browser();
  const store = page();
  say(store, "one");
  const first = store.get().activeId;
  store.startNew();
  store.startNew();
  assert.equal(store.get().all.length, 2);
  store.select(first);
  assert.equal(store.get().all.length, 1);
  assert.equal(saved.size, 1);
});

test("a refresh restores every conversation and the active one", () => {
  const { page } = browser();
  const before = page();
  say(before, "one");
  const first = before.get().activeId;
  before.startNew();
  say(before, "two");
  before.select(first);
  const after = page();
  assert.equal(after.get().all.length, 2);
  assert.equal(after.get().activeId, first);
  assert.deepEqual(active(after), active(before));
});

test("a refresh keeps an unanswered question for retry, and drops unwritten speech", () => {
  const { page } = browser();
  const before = page();
  say(before, "one");
  before.update(before.get().activeId, (c) => addTurn(c, { id: "q", question: "two", language: "en", status: "answering" }));
  before.update(before.get().activeId, (c) => addTurn(c, { id: "v", question: null, language: "en", status: "transcribing" }));
  const { turns } = active(page());
  assert.deepEqual(turns.map((turn) => [turn.question, turn.status]), [["one", "done"], ["two", "failed"]]);
});

test("a late reply lands in its own conversation after switching", () => {
  const store = browser().page();
  const first = store.get().activeId;
  store.update(first, (c) => addTurn(c, { id: "q", question: "one", language: "en", status: "answering" }));
  store.startNew();
  say(store, "two");
  store.update(first, (c) => changeTurn(c, "q", { status: "done", answer }));
  assert.equal(store.find(first).turns[0].status, "done");
  assert.deepEqual(words(store), ["two"]);
});

test("speech and typing share one conversation, and speech gives the title once written down", () => {
  const store = browser().page();
  const id = store.get().activeId;
  store.update(id, (c) => addTurn(c, { id: "v", question: null, language: "en", status: "transcribing" }));
  assert.equal(active(store).title, null);
  store.update(id, (c) => changeTurn(c, "v", { question: "spoken", status: "done", answer }));
  say(store, "typed");
  assert.deepEqual(words(store), ["spoken", "typed"]);
  assert.equal(active(store).title, "spoken");
  store.update(id, (c) => removeTurn(c, "v"));
  assert.equal(active(store).title, "spoken");
});

test("earlier questions are only those before this message, in the same conversation", () => {
  const store = browser().page();
  say(store, "elsewhere");
  store.startNew();
  say(store, "one");
  say(store, "x".repeat(1001)); // too long for the answer route
  const two = say(store, "two");
  say(store, "three");
  store.update(store.get().activeId, (c) => addTurn(c, { id: "u", question: "rent", language: "en", status: "done", answer: { covered: false } }));
  assert.deepEqual(previousMessages(active(store), two).map((m) => [m.question.length, m.record]), [[3, { quotes: {}, case: 1 }], [1000, { quotes: {}, case: 1 }]]);
  assert.deepEqual(previousMessages(active(store), "u").map((m) => m.question.slice(0, 5)), ["one", "xxxxx", "two", "three"]);
  for (let i = 0; i < 30; i++) say(store, `m${i}`);
  const last = say(store, "last");
  assert.equal(previousMessages(active(store), last).length, 35); // all of them, with the unanswered one
});

test("full storage reports failure but the conversation still works", () => {
  const { page, device } = browser();
  const store = page();
  device.full = true;
  say(store, "one");
  assert.deepEqual(words(store), ["one"]);
  assert.equal(store.save(store.get().activeId), false);
});

test("damaged saved conversations are ignored", () => {
  const turn = { id: "t", question: "q", language: "en", status: "done", answer };
  const good = { id: "c", title: "t", updatedAt: 1, turns: [turn] };
  assert.ok(parseConversation(JSON.stringify(good)));
  for (const bad of [null, "{", "[]", JSON.stringify({ ...good, turns: null }), JSON.stringify({ ...good, turns: [null] }),
    JSON.stringify({ ...good, turns: [{ ...turn, answer: undefined }] }), JSON.stringify({ ...good, turns: [{ ...turn, answer: { covered: true } }] })]) {
    assert.equal(parseConversation(bad), null, String(bad));
  }
});

test("titles are short, on one line, and cut between words", () => {
  assert.equal(makeTitle("  My flight\n was cancelled "), "My flight was cancelled");
  const long = makeTitle("My flight was cancelled just now and I asked the airline and they declined any help or refund.");
  assert.ok(long.length <= 61 && long.endsWith("…"));
  assert.equal(long, "My flight was cancelled just now and I asked the airline and…");
});

test("deleting another conversation leaves the open one alone, also after a refresh", () => {
  const { page, saved } = browser();
  const store = page();
  say(store, "one");
  const first = store.get().activeId;
  store.startNew();
  say(store, "two");
  const second = store.get().activeId;
  store.remove(first);
  assert.equal(store.get().activeId, second);
  assert.deepEqual(words(store), ["two"]);
  assert.deepEqual([...saved.keys()], [second]);
  assert.deepEqual(rows(page().get().all).map((c) => c.title), ["two"]);
});

test("deleting the open conversation leaves a blank one and keeps the rest", () => {
  const { page } = browser();
  const store = page();
  say(store, "one");
  const first = store.get().activeId;
  store.startNew();
  say(store, "two");
  store.remove(store.get().activeId);
  assert.deepEqual(words(store), []);
  assert.deepEqual(store.find(first).turns.map((turn) => turn.question), ["one"]);
  assert.deepEqual(words(page()), []);
  store.remove(first);
  assert.deepEqual(rows(store.get().all), []);
});

test("a late reply cannot bring a deleted conversation back", () => {
  const { page, saved } = browser();
  const store = page();
  const id = store.get().activeId;
  store.update(id, (c) => addTurn(c, { id: "q", question: "one", language: "en", status: "answering" }));
  store.remove(id);
  assert.equal(store.update(id, (c) => changeTurn(c, "q", { status: "done", answer })), false);
  assert.equal(store.find(id), undefined);
  assert.equal(saved.size, 0);
});

test("a new name is saved and changes nothing else", () => {
  const { page } = browser();
  const store = page();
  FIVE.forEach((text) => say(store, text));
  const before = active(store);
  store.startNew();
  say(store, "newer");
  store.update(before.id, (c) => renameConversation(c, "  Kolkata\n flight "));
  assert.deepEqual(store.find(before.id), { ...before, title: "Kolkata flight" });
  assert.deepEqual(rows(store.get().all).map((c) => c.title), ["newer", "Kolkata flight"]);
  const later = page();
  assert.deepEqual(later.find(before.id), { ...before, title: "Kolkata flight" });
  later.select(before.id);
  say(later, "six");
  assert.equal(active(later).title, "Kolkata flight");
  assert.equal(active(later).id, before.id);
  assert.equal(listed(later).length, 2);
});

test("a blank name is ignored, a long one is cut without breaking a character", () => {
  const store = browser().page();
  say(store, "one");
  const c = active(store);
  assert.equal(renameConversation(c, "  \n "), c);
  assert.equal(renameConversation(c, "✈️".repeat(90)).title.length <= 160, true);
  assert.equal(Array.from(renameConversation(c, "😀".repeat(90)).title).length, 80);
});
