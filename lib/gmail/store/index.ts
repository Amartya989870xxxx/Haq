import type { GmailConfig } from "../config.ts";
import { createLocalStore } from "./local-file.ts";
import { createRedisStore } from "./redis.ts";
import type { GmailStore } from "./types.ts";

// GMAIL_STORE decides. There is no fallback from one to the other.
export function openStore({ store }: GmailConfig): GmailStore {
  return store.kind === "local" ? createLocalStore() : createRedisStore(store.url, store.token);
}
