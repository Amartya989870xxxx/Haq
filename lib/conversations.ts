import type { Answer } from "../components/answer-view";
import { casesOf, isAsked, isQuotes, isRecord, MAX_ENTRIES, MAX_LENGTH, type CaseRecord, type Entry } from "./case-record.ts";
import { readDetails } from "./details.ts";
import type { Language } from "./i18n";
import type { Failure } from "./problem.ts";
import { STAGES } from "./register/contacts.ts";
import type { Reply } from "./reply.ts";

// One message from the person, with Haq's reply to it.
export type Turn = {
  id: string;
  question: string | null; // null while speech is being written down
  language: Language;
  status: "transcribing" | "answering" | "done" | "failed";
  failure?: Failure<"answer"> | "offline";
  answer?: Answer;
};

export type Conversation = {
  id: string;
  title: string | null; // null until the first message; after that only the person changes it
  updatedAt: number;
  turns: Turn[];
};

// Where conversations are kept. Today it is this browser. An account version can replace it
// without changing the page.
export type ConversationStorage = {
  load(): Conversation[];
  save(conversation: Conversation): boolean; // false when it could not be kept
  remove(id: string): void;
};

const TITLE_LENGTH = 60;
export const MAX_NAME = 80; // for a name the person types
const RECENT = 12; // the newest messages go along before older ordinary ones

// crypto.randomUUID is missing on plain http, such as a phone opening the dev server.
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function newConversation(): Conversation {
  return { id: newId(), title: null, updatedAt: Date.now(), turns: [] };
}

// Rows for the list, newest first. The blank page before anything is asked is not worth a row,
// unless there are others to leave it for.
export function listed(conversations: Conversation[]) {
  if (conversations.length === 1 && conversations[0].turns.length === 0) return [];
  return [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function makeTitle(question: string) {
  const text = question.replace(/\s+/g, " ").trim();
  if (text.length <= TITLE_LENGTH) return text;
  const cut = text.slice(0, TITLE_LENGTH + 1);
  const space = cut.lastIndexOf(" ");
  return `${space > 0 ? cut.slice(0, space) : Array.from(cut).slice(0, -1).join("")}…`;
}

// A new name changes nothing else, not even the place in the list. A blank name is ignored.
export function renameConversation(conversation: Conversation, name: string): Conversation {
  const text = Array.from(name.replace(/\s+/g, " ").trim()).slice(0, MAX_NAME).join("");
  return text && conversation.title !== null ? { ...conversation, title: text } : conversation;
}

function withTurns(conversation: Conversation, turns: Turn[]): Conversation {
  const first = turns.find((turn) => turn.question)?.question;
  return { ...conversation, turns, title: conversation.title ?? (first ? makeTitle(first) : null), updatedAt: Date.now() };
}

export function addTurn(conversation: Conversation, turn: Turn) {
  return withTurns(conversation, [...conversation.turns, turn]);
}

export function changeTurn(conversation: Conversation, turnId: string, change: Partial<Turn>) {
  return withTurns(conversation, conversation.turns.map((turn) => (turn.id === turnId ? { ...turn, ...change } : turn)));
}

export function removeTurn(conversation: Conversation, turnId: string) {
  return withTurns(conversation, conversation.turns.filter((turn) => turn.id !== turnId));
}

// Everything the person said earlier in this conversation, oldest first, including what Haq could
// not read or answer. Answers saved before problems were numbered are numbered here.
function earlierEntries(turns: Turn[]): Entry[] {
  const recovered = new Map(turns.flatMap(({ answer }) => (answer?.recovered ? [[answer.recovered.id, answer.recovered.record] as const] : [])));
  let last = 0;
  return turns.flatMap(({ id, question, answer }) => {
    if (!question?.trim()) return [];
    let record: CaseRecord | null = answer?.record ?? recovered.get(id) ?? null;
    if (!record && answer?.covered && answer.quotes) record = { quotes: answer.quotes, case: answer.follows && last ? last : last + 1 };
    last = Math.max(last, ...casesOf(record));
    return [{ id, question: question.slice(0, MAX_LENGTH), record }];
  });
}

// A new problem in a message that is tried again must not get a number already used further down.
export function takenCases(conversation: Conversation, turnId: string) {
  const at = conversation.turns.findIndex((turn) => turn.id === turnId);
  const later = new Set(conversation.turns.slice(at + 1).map(({ id }) => id));
  return Math.max(0, ...earlierEntries(conversation.turns).map(({ id, record }) => (later.has(id) ? Math.max(0, ...casesOf(record)) : 0)));
}

// A long conversation is sent in part. What opened each problem, where each fact, booking detail
// and complaint step was first and last mentioned, and every reply to a question from Haq come before ordinary messages, so the
// original grievance and its corrections never drop out.
export function previousMessages(conversation: Conversation, turnId: string): Entry[] {
  const at = conversation.turns.findIndex((turn) => turn.id === turnId);
  const entries = earlierEntries(conversation.turns.slice(0, Math.max(0, at)));
  if (entries.length <= MAX_ENTRIES) return entries;

  const first = new Map<string, number>();
  const last = new Map<string, number>();
  const replies: number[] = [];
  entries.forEach((entry, i) => {
    if (!entry.record && i === 0) replies.push(i); // perhaps the grievance itself
    // Each part of a message about several problems counts for its own.
    for (const { text: question, ...record } of entry.record?.parts ?? [{ text: entry.question, ...entry.record! }]) {
      if (!record.case) continue;
      const { status = "not_said", reached = "not_said" } = record.understanding ?? {};
      const said = [
        ...Object.keys(record.quotes).filter((key) => record.quotes[key]),
        ...Object.keys(readDetails(question)),
        ...[status, reached].filter((word) => word !== "not_said"),
      ];
      if (record.asks && record.asks !== "date") replies.push(i, i + 1); // a date is kept as a fact below
      if (entry.record!.settles) for (let at = i; at === i || isAsked(entries[at]?.record); at--) replies.push(at);
      else if (!Object.keys(record.quotes).length) replies.push(i); // a plain yes or no
      for (const key of [record.case, ...(record.also ?? [])].flatMap((id) => ["", ...said].map((name) => `${id} ${name}`))) {
        if (!first.has(key)) first.set(key, i);
        if (said.length) last.set(key, i);
      }
    }
  });
  // A message moved to another problem means nothing without the one that moved it, or the other way round.
  const moves = entries.flatMap(({ record }, i) => (record?.moves ? [i, entries.findIndex(({ id }) => id === record.moves!.entry)] : [])).filter((i) => i >= 0);
  const needed = new Set([...replies, ...first.values(), ...last.values()]);
  const opened = new Set([...first].filter(([key]) => key.endsWith(" ")).map(([, i]) => i));
  const importance = entries.map((_, i) => (opened.has(i) || moves.includes(i) ? 3 : needed.has(i) ? 2 : i >= entries.length - RECENT ? 1 : 0));
  const kept = new Set(entries.map((_, i) => i).sort((a, b) => importance[b] - importance[a] || b - a).slice(0, MAX_ENTRIES));
  // Cut between a question from Haq and its answer, the answer means nothing.
  return entries.filter(({ record }, i) => kept.has(i) && !(record?.settles && !kept.has(i - 1)) && !(record?.moves && !entries.some(({ id }, at) => id === record.moves!.entry && kept.has(at))));
}

// Closing the page stops work in progress. A question can be tried again; unwritten speech is gone.
export function settle(conversation: Conversation): Conversation {
  const turns = conversation.turns.flatMap((turn): Turn[] => {
    if (turn.question === null) return [];
    return [turn.status === "answering" ? { ...turn, status: "failed", failure: "answerFailed" } : turn];
  });
  return { ...conversation, turns };
}

function isTurn(value: unknown): value is Turn {
  const turn = value as Turn | null;
  if (typeof turn?.id !== "string" || !["en", "hi", "bn"].includes(turn.language)) return false;
  if (turn.status === "transcribing") return turn.question === null;
  if (typeof turn.question !== "string") return false;
  if (turn.status !== "done") return turn.status === "answering" || turn.status === "failed";
  return isAnswer(turn.answer);
}

const isTexts = (value: unknown) => Array.isArray(value) && value.every((text) => typeof text === "string");
const isStage = (value: unknown) => STAGES.includes(value as never);
const isAirline = (value: unknown) => value === null || typeof value === "string";

function isReply(value: unknown) {
  const reply = value as Reply | null;
  if (!reply || !isTexts(reply.text) || (reply.steps !== undefined && !isTexts(reply.steps))) return false;
  if (reply.source !== undefined && typeof reply.source !== "string") return false;
  if (reply.contact !== undefined && !(isStage(reply.contact?.stage) && isAirline(reply.contact.airline))) return false;
  return reply.letter === undefined || (typeof reply.letter?.text === "string" && isStage(reply.letter.stage) && isAirline(reply.letter.airline));
}

export function isAnswer(value: unknown): value is Answer {
  const answer = value as Answer | null | undefined;
  if (answer?.record !== undefined && !isRecord(answer.record)) return false;
  if (answer?.recovered !== undefined && !(typeof answer.recovered?.id === "string" && isRecord(answer.recovered.record))) return false;
  if (answer?.covered !== true) return answer?.covered === false && (answer.message === undefined || typeof answer.message === "string") && (answer.reply === undefined || isReply(answer.reply));
  if (!answer.record && !(isQuotes(answer.quotes) && typeof answer.follows === "boolean")) return false;
  return [answer.owed, answer.complaint, answer.source, ...(Array.isArray(answer.steps) ? answer.steps : [null])].every((text) => typeof text === "string");
}

// Saved text can be damaged or from another version. Anything unexpected is ignored.
export function parseConversation(text: string | null): Conversation | null {
  try {
    const saved = JSON.parse(text ?? "null") as Conversation | null;
    if (typeof saved?.id !== "string" || typeof saved.title !== "string" || typeof saved.updatedAt !== "number") return null;
    if (!Array.isArray(saved.turns) || !saved.turns.every(isTurn)) return null;
    return { id: saved.id, title: saved.title, updatedAt: saved.updatedAt, turns: saved.turns };
  } catch {
    return null;
  }
}
