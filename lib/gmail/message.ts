// Builds the email for a draft. Server only.
import type { Language } from "../i18n/index.ts";

export const SUBJECTS: Record<Language, string> = {
  en: "Complaint about a cancelled flight",
  hi: "रद्द फ्लाइट के बारे में शिकायत",
  bn: "বাতিল ফ্লাইট নিয়ে অভিযোগ",
};

// Header text outside plain English must be split into short encoded words, on lines of at most 76 letters (RFC 2047).
function encodeHeader(text: string) {
  if (/^[\x20-\x7e]*$/.test(text)) return text;
  const words: string[] = [];
  let word = "";
  for (const letter of text) {
    if (Buffer.byteLength(word + letter) > 39) {
      words.push(word);
      word = "";
    }
    word += letter;
  }
  return [...words, word].map((part) => `=?UTF-8?B?${Buffer.from(part).toString("base64")}?=`).join("\r\n ");
}

// `to` is null when there is no verified address. The person fills it in inside Gmail.
export function buildDraft({ to, subject, body }: { to: string | null; subject: string; body: string }) {
  if (to !== null && !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(to)) throw new Error("Unsafe recipient address");
  if (/[\r\n]/.test(subject)) throw new Error("Unsafe subject");
  const text = Buffer.from(body.replace(/\r?\n/g, "\r\n")).toString("base64").replace(/.{76}/g, "$&\r\n");
  const lines = [
    ...(to === null ? [] : [`To: ${to}`]),
    `Subject: ${encodeHeader(subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    text,
  ];
  return Buffer.from(lines.join("\r\n")).toString("base64url");
}
