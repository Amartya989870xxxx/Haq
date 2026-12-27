// PRODUCTION. Upstash Redis over its HTTPS API: no package, no open connections and no local
// files, so it suits Vercel functions. Redis removes each record itself when its time is up.
import type { GmailStore } from "./types.ts";

export function createRedisStore(url: string, token: string): GmailStore {
  async function command(...parts: (string | number)[]): Promise<unknown> {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(parts),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Redis answered ${res.status}`);
    const data = await res.json();
    if (data.error) throw new Error("Redis refused the command");
    return data.result ?? null;
  }
  const name = (key: string) => `haq:gmail:${key}`;

  return {
    put: async (key, value, ttlSeconds) => void (await command("SET", name(key), value, "EX", ttlSeconds)),
    get: async (key) => (await command("GET", name(key))) as string | null,
    take: async (key) => (await command("GETDEL", name(key))) as string | null,
    delete: async (key) => void (await command("DEL", name(key))),
  };
}
