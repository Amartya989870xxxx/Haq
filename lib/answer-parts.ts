// Splits the finished answer for display. The words are never changed or dropped.
import { SOURCES } from "./register/sources.ts";

// How the answer engine starts its "I need to know" sentence in each language.
export const NEED_PREFIXES = [
  "To be exact, I need to know:",
  "सही जवाब के लिए मुझे यह जानना है:",
  "ঠিক উত্তর দিতে আমার জানা দরকার:",
].map((prefix) => prefix.normalize("NFC"));

export function splitOwed(owed: string) {
  const sentences = owed.replace(/([.।])\s+/g, "$1\n").split("\n");
  const isNeed = (sentence: string) => NEED_PREFIXES.some((prefix) => sentence.normalize("NFC").startsWith(prefix));
  return {
    explanation: sentences.filter((sentence) => !isNeed(sentence)),
    missing: sentences.find(isNeed) ?? null,
  };
}

// The part of `text` covered by its first `count` words, always cut at a space so that
// Hindi and Bengali letter clusters are never broken.
export function firstWords(text: string, count: number) {
  return (text.match(/\S+\s*/g) ?? []).slice(0, Math.max(0, count)).join("");
}

export function countWords(text: string) {
  return text.match(/\S+/g)?.length ?? 0;
}

// The official document that an answer names, or null when it is not in the register.
export function sourceLink(source: string) {
  return Object.values(SOURCES).find(({ citation }) => source.startsWith(citation))?.url ?? null;
}
