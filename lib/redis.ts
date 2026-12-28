// Server only. Upstash Redis over its HTTPS API: no package and no open connections, so it suits
// Vercel functions. Any failure is an error. Nothing here falls back to something else.
import { SafeError } from "./guard/log.ts";

export async function redisCommand(url: string, token: string, parts: (string | number)[], timeoutMs = 10_000): Promise<unknown> {
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(parts),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new SafeError(`Redis answered ${res.status}`);
  const data = await res.json();
  if (data.error) throw new SafeError("Redis refused the command");
  return data.result ?? null;
}
