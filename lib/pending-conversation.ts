// Remembers where the person was while they are at Google. The conversation itself is already
// saved (see conversation-store.ts). This never holds a token, and is deleted on return.
const KEY = "haq.pendingConversation";
const MAX_AGE_MS = 15 * 60 * 1000;

export type Pending = { conversationId: string; turnId: string; airline: string; draft: string };

export function savePending(pending: Pending): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...pending, savedAt: Date.now() }));
    return true;
  } catch {
    return false; // The caller must not leave the page.
  }
}

export function readPending(): Pending | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (!saved || Date.now() - saved.savedAt > MAX_AGE_MS || typeof saved.conversationId !== "string") return null;
    return { conversationId: saved.conversationId, turnId: String(saved.turnId), airline: String(saved.airline), draft: String(saved.draft) };
  } catch {
    return null;
  }
}

export function clearPending() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so nothing was saved.
  }
}
