import type { Answer } from "../components/answer-view";
import type { Language } from "./i18n";

// One message from the person, with Haq's reply to it.
export type Turn = {
  id: string;
  question: string | null; // null while speech is being written down
  language: Language;
  status: "transcribing" | "answering" | "done" | "failed";
  failure?: "answerFailed" | "offline";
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
// The answer route accepts no more than these.
const MAX_PREVIOUS = 20;
const MAX_LENGTH = 1000;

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

// What the person said earlier in this conversation, oldest first, with what Haq found in it.
// Messages that Haq could not answer are left out: they were about something else, or failed.
export function previousMessages(conversation: Conversation, turnId: string) {
  const at = conversation.turns.findIndex((turn) => turn.id === turnId);
  return conversation.turns
    .slice(0, Math.max(0, at))
    .flatMap(({ question, answer }) =>
      question && question.length <= MAX_LENGTH && answer?.covered ? [{ question, quotes: answer.quotes, follows: answer.follows }] : [],
    )
    .slice(-MAX_PREVIOUS);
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
  const answer = turn.answer;
  if (answer?.covered !== true) return answer?.covered === false;
  if (typeof answer.quotes !== "object" || !answer.quotes || typeof answer.follows !== "boolean") return false;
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
