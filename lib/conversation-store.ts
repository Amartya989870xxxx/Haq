import { useSyncExternalStore } from "react";
import { newConversation, parseConversation, settle, type Conversation, type ConversationStorage } from "./conversations.ts";

// Each conversation has its own record, so two open tabs cannot overwrite each other's.
const PREFIX = "haq.conversation.";
const ACTIVE = "haq.activeConversation";

const browserStorage: ConversationStorage = {
  load() {
    try {
      return Object.keys(localStorage)
        .filter((key) => key.startsWith(PREFIX))
        .flatMap((key) => parseConversation(localStorage.getItem(key)) ?? []);
    } catch {
      return [];
    }
  },
  save(conversation) {
    try {
      localStorage.setItem(PREFIX + conversation.id, JSON.stringify(conversation));
      return true;
    } catch {
      return false; // Blocked or full. The conversation still works until the page closes.
    }
  },
  remove(id) {
    try {
      localStorage.removeItem(PREFIX + id);
    } catch {
      // Storage is blocked, so it was never saved.
    }
  },
};

// This tab's conversation comes first, then the one last used on this device.
function readActive() {
  try {
    return sessionStorage.getItem(ACTIVE) ?? localStorage.getItem(ACTIVE);
  } catch {
    return null;
  }
}

function saveActive(id: string) {
  try {
    sessionStorage.setItem(ACTIVE, id);
    localStorage.setItem(ACTIVE, id);
  } catch {
    // After a refresh the page opens on a new conversation instead.
  }
}

// `active` can be an empty new conversation. Only conversations with a message are saved.
export type ConversationState = { all: Conversation[]; activeId: string };

export function createConversationStore(storage: ConversationStorage, active: { read: () => string | null; save: (id: string) => void }) {
  const listeners = new Set<() => void>();
  let state: ConversationState | undefined;

  function set(next: ConversationState) {
    state = next;
    listeners.forEach((notify) => notify());
  }

  function get(): ConversationState {
    if (state) return state;
    const saved = storage.load().map(settle);
    const last = saved.find(({ id }) => id === active.read());
    const current = last ?? newConversation();
    state = { all: last ? saved : [current, ...saved], activeId: current.id };
    return state;
  }

  const find = (id: string) => get().all.find((conversation) => conversation.id === id);

  // Leaving an empty conversation removes it, so the list never fills with blank ones.
  function open(conversation: Conversation) {
    const others = get().all.filter(({ id, turns }) => id !== conversation.id && turns.length > 0);
    active.save(conversation.id);
    set({ all: [conversation, ...others], activeId: conversation.id });
  }

  // Deleting the open conversation leaves a blank one. A reply still on its way is then ignored.
  function forget(id: string) {
    const { all, activeId } = get();
    const others = all.filter((conversation) => conversation.id !== id);
    if (id !== activeId) return set({ all: others, activeId });
    const blank = newConversation();
    active.save(blank.id);
    set({ all: [blank, ...others], activeId: blank.id });
  }

  return {
    get,
    find,
    forget, // another tab deleted it
    remove(id: string) {
      storage.remove(id);
      forget(id);
    },
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
      };
    },
    startNew: () => open(newConversation()),
    select(id: string) {
      const conversation = find(id);
      if (conversation) open(conversation);
    },
    // Changes one conversation by ID, whichever one is on screen. False when it was not saved.
    update(id: string, change: (conversation: Conversation) => Conversation): boolean {
      const before = find(id);
      if (!before) return false;
      const after = change(before);
      const { all, activeId } = get();
      set({ all: all.map((conversation) => (conversation.id === id ? after : conversation)), activeId });
      if (id === activeId) active.save(id);
      return after.title !== null && storage.save(after);
    },
    save(id: string) {
      const conversation = find(id);
      return !!conversation && conversation.title !== null && storage.save(conversation);
    },
    // Another tab saved this conversation.
    receive(conversation: Conversation) {
      const { all, activeId } = get();
      set({ all: [conversation, ...all.filter(({ id }) => id !== conversation.id)], activeId });
    },
  };
}

export const conversations = createConversationStore(browserStorage, { read: readActive, save: saveActive });

function subscribe(notify: () => void) {
  const unsubscribe = conversations.subscribe(notify);
  const onStorage = ({ key, newValue }: StorageEvent) => {
    if (!key?.startsWith(PREFIX)) return;
    const changed = parseConversation(newValue);
    if (changed) conversations.receive(changed);
    else if (newValue === null) conversations.forget(key.slice(PREFIX.length));
  };
  window.addEventListener("storage", onStorage);
  return () => {
    unsubscribe();
    window.removeEventListener("storage", onStorage);
  };
}

// Used only in the part of the page that never runs on the server.
export function useConversations() {
  return useSyncExternalStore(subscribe, conversations.get, conversations.get);
}
