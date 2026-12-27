// LOCAL DEVELOPMENT ONLY. One encrypted file in the home folder, outside the repository.
// Vercel does not keep files between requests, so this refuses to run there.
import { randomUUID } from "node:crypto";
import { chmod, lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { GmailStore } from "./types.ts";

type Records = Record<string, { value: string; expiresAt: number }>;

// Each route can load its own copy of this module, so the queue is shared through globalThis.
const shared = globalThis as typeof globalThis & { haqGmailQueue?: Promise<unknown> };

export function createLocalStore(): GmailStore {
  if (process.env.VERCEL) throw new Error("The local Gmail store cannot run on Vercel");
  const dir = join(homedir(), ".haq");
  const file = join(dir, "gmail-store.json");

  async function read(): Promise<Records> {
    try {
      const info = await lstat(file);
      if (!info.isFile()) throw new Error("The Gmail store is not a regular file");
      if (info.mode & 0o077) await chmod(file, 0o600);
      return JSON.parse(await readFile(file, "utf8"));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw err;
    }
  }

  async function write(records: Records) {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    await chmod(dir, 0o700);
    const temporary = join(dir, `gmail-store.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(records), { mode: 0o600, flag: "wx" });
      await rename(temporary, file); // Replaces the file in one step, so it is never half written.
    } finally {
      await rm(temporary, { force: true });
    }
  }

  // One change at a time. Expired records are removed from the file on every use.
  function run<T>(job: (records: Records) => T): Promise<T> {
    const next = (shared.haqGmailQueue ?? Promise.resolve()).catch(() => {}).then(async () => {
      const records = await read();
      const before = JSON.stringify(records);
      for (const key of Object.keys(records)) if (records[key].expiresAt <= Date.now()) delete records[key];
      const result = job(records);
      if (JSON.stringify(records) !== before) await write(records);
      return result;
    });
    shared.haqGmailQueue = next;
    return next;
  }

  return {
    put: (key, value, ttlSeconds) =>
      run((records) => {
        records[key] = { value, expiresAt: Date.now() + ttlSeconds * 1000 };
      }),
    get: (key) => run((records) => records[key]?.value ?? null),
    take: (key) =>
      run((records) => {
        const value = records[key]?.value ?? null;
        delete records[key];
        return value;
      }),
    delete: (key) =>
      run((records) => {
        delete records[key];
      }),
  };
}
