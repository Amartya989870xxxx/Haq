// Run with: npm run build && npm run test:browser
// Starts the production build with fake Sarvam and Google, a temporary home folder and no real keys.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = process.env.PORT ?? "3100";
const url = `http://localhost:${PORT}`;
const home = mkdtempSync(join(tmpdir(), "haq-e2e-"));
const env = {
  ...process.env,
  HOME: home,
  HAQ_TEST_URL: url,
  APP_ORIGIN: url,
  SARVAM_API_KEY: "fake",
  HAQ_UNREVIEWED_RULES: "local", // a production build refuses rules nobody has signed off
  HAQ_LIMIT_STORE: "memory", // and refuses to work without Redis
  HAQ_ANSWERS_PER_MINUTE: "1000", // all the tests are one visitor
  HAQ_ANSWERS_PER_DAY: "1000",
  GOOGLE_CLIENT_ID: "fake",
  GOOGLE_CLIENT_SECRET: "fake",
  GMAIL_STORE: "local",
  GMAIL_TOKEN_KEY: randomBytes(32).toString("base64"),
};
const here = import.meta.dirname;
const server = spawn(process.execPath, ["--import", join(here, "fake-services.mjs"), "node_modules/next/dist/bin/next", "start", "-p", PORT], { env, stdio: ["ignore", "ignore", "inherit"] });
let code = 1;
try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error("the server did not start");
    if (await fetch(`${url}/app`).then((res) => res.ok, () => false)) break;
    if (i > 60) throw new Error("the server is too slow to start");
    await new Promise((done) => setTimeout(done, 250));
  }
  const files = readdirSync(here).filter((name) => name.endsWith(".test.mjs")).map((name) => join(here, name));
  const tests = spawn(process.execPath, ["--test", "--test-timeout=60000", ...files], { env: { ...env, HOME: process.env.HOME }, stdio: "inherit" });
  code = await new Promise((done) => tests.on("exit", done));
} finally {
  server.kill();
  rmSync(home, { recursive: true, force: true });
}
process.exit(code ?? 1);
