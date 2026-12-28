// PRODUCTION. Redis removes each record itself when its time is up.
import { redisCommand } from "../../redis.ts";
import type { GmailStore } from "./types.ts";

export function createRedisStore(url: string, token: string): GmailStore {
  const command = (...parts: (string | number)[]) => redisCommand(url, token, parts);
  const name = (key: string) => `haq:gmail:${key}`;

  return {
    put: async (key, value, ttlSeconds) => void (await command("SET", name(key), value, "EX", ttlSeconds)),
    get: async (key) => (await command("GET", name(key))) as string | null,
    take: async (key) => (await command("GETDEL", name(key))) as string | null,
    delete: async (key) => void (await command("DEL", name(key))),
  };
}
