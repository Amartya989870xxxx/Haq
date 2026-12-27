import { bn } from "./bn";
import { en, type Text } from "./en";
import { hi } from "./hi";

export type Language = "en" | "hi" | "bn";
export type ErrorKey = keyof Text["errors"];
export type { Text };

export const TEXT: Record<Language, Text> = { en, hi, bn };
export const LANGUAGES: { code: Language; name: string; start: string; free: string }[] = [
  { code: "bn", name: "বাংলা", start: "বাংলায় এগিয়ে যান", free: "অ্যাকাউন্ট লাগবে না" },
  { code: "hi", name: "हिन्दी", start: "हिन्दी में आगे बढ़ें", free: "अकाउंट की ज़रूरत नहीं" },
  { code: "en", name: "English", start: "Continue in English", free: "No account needed" },
];

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "hi" || value === "bn";
}

// "hi-IN" -> "hi". Languages without fixed answer wording get English.
export function fromSpeechCode(code: string | null): Language {
  const language = code?.split("-")[0];
  return isLanguage(language) ? language : "en";
}

// Typed text has no detected language, so use its script. Latin letters are ambiguous.
export function fromScript(text: string): Language | null {
  if (/[\u0980-\u09ff]/.test(text)) return "bn";
  if (/[\u0900-\u097f]/.test(text)) return "hi";
  return null;
}
