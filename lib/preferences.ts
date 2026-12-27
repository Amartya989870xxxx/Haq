import { useSyncExternalStore } from "react";
import { isLanguage, type Language } from "./i18n";

// The only things Haq keeps, and only on this device.
export type Preferences = {
  ui: Language | null; // null until the person has chosen
  answer: Language | "same"; // separate from the app language
  guided: boolean; // has taken or turned down the guide
};

const KEY = "haq.preferences";
const DEFAULTS: Preferences = { ui: null, answer: "same", guided: false };
const listeners = new Set<() => void>();
let current: Preferences | undefined;

function read(): Preferences {
  if (current) return current;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    current = {
      ui: isLanguage(saved.ui) ? saved.ui : null,
      answer: isLanguage(saved.answer) ? saved.answer : "same",
      guided: saved.guided === true,
    };
  } catch {
    current = DEFAULTS;
  }
  return current;
}

export function savePreferences(change: Partial<Preferences>) {
  current = { ...read(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private browsing can block storage. The choice still works until the page closes.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

// Returns null while the page is still loading and the saved choice is unknown.
export function usePreferences() {
  return useSyncExternalStore<Preferences | null>(subscribe, read, () => null);
}
