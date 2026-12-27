// Run with: node --test lib/gmail/gmail.test.mjs
// Google and Redis are faked, and the home folder is a temporary one. No real account is used.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, describe, test } from "node:test";

const HOME = mkdtempSync(join(tmpdir(), "haq-gmail-test-"));
process.env.HOME = HOME;
const FILE = join(HOME, ".haq", "gmail-store.json");
after(() => rmSync(HOME, { recursive: true, force: true }));

const { readConfig, GMAIL_SCOPE } = await import("./config.ts");
const { pkceChallenge, randomId, seal, unseal } = await import("./crypto.ts");
const { buildDraft, SUBJECTS } = await import("./message.ts");
const { AIRLINES } = await import("./recipients.ts");
const { createLocalStore } = await import("./store/local-file.ts");
const { createRedisStore } = await import("./store/redis.ts");
const connect = (await import("../../app/api/gmail/connect/route.ts")).POST;
const callback = (await import("../../app/api/gmail/callback/route.ts")).GET;
const status = (await import("../../app/api/gmail/status/route.ts")).GET;
const drafts = (await import("../../app/api/gmail/drafts/route.ts")).POST;
const disconnect = (await import("../../app/api/gmail/disconnect/route.ts")).POST;

const LOCAL = {
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "CLIENT-SECRET",
  APP_ORIGIN: "http://localhost:3000",
  GMAIL_TOKEN_KEY: Buffer.alloc(32, 7).toString("base64"),
  GMAIL_STORE: "local",
};
const PRODUCTION = {
  ...LOCAL,
  APP_ORIGIN: "https://haq.example",
  GMAIL_STORE: "redis",
  UPSTASH_REDIS_REST_URL: "https://redis.example",
  UPSTASH_REDIS_REST_TOKEN: "REDIS-TOKEN",
};
const SECRETS = ["CLIENT-SECRET", "REFRESH-TOKEN", "ACCESS-TOKEN", "AUTH-CODE", "REDIS-TOKEN"];

let google; // how the fake Google answers
let calls; // every outside request
let logs;
let redis;

function useEnv(env) {
  for (const name of [...Object.keys(PRODUCTION), "VERCEL"]) delete process.env[name];
  Object.assign(process.env, env);
}

beforeEach(() => {
  useEnv(LOCAL);
  rmSync(join(HOME, ".haq"), { recursive: true, force: true });
  google = {
    code: () => Response.json({ access_token: "ACCESS-TOKEN", refresh_token: "REFRESH-TOKEN", scope: GMAIL_SCOPE }),
    refresh: () => Response.json({ access_token: "ACCESS-TOKEN" }),
    revoke: () => new Response("{}"),
    draft: () => Response.json({ id: "draft-1" }),
  };
  calls = [];
  logs = [];
  redis = new Map();
  console.error = (...parts) => logs.push(parts.join(" "));
  globalThis.fetch = async (url, init) => {
    const call = { url: String(url), init, body: init.body };
    calls.push(call);
    if (call.url === "https://oauth2.googleapis.com/token") {
      call.form = Object.fromEntries(init.body);
      return call.form.grant_type === "authorization_code" ? google.code(call) : google.refresh(call);
    }
    if (call.url === "https://oauth2.googleapis.com/revoke") return google.revoke(call);
    if (call.url === "https://gmail.googleapis.com/gmail/v1/users/me/drafts") return google.draft(call);
    if (call.url === "https://redis.example") return Response.json({ result: fakeRedis(JSON.parse(init.body)) });
    throw new Error(`Unexpected outside request: ${call.url}`);
  };
});

function fakeRedis([command, key, value, , ttl]) {
  const found = redis.get(key)?.value ?? null;
  if (command === "SET") redis.set(key, { value, ttl });
  if (command === "DEL" || command === "GETDEL") redis.delete(key);
  return command === "GET" || command === "GETDEL" ? found : "OK";
}

const origin = () => process.env.APP_ORIGIN ?? "http://localhost:3000";
const post = (path, { cookie = "", headers = {}, body } = {}) =>
  new Request(`${origin()}${path}`, { method: "POST", headers: { origin: origin(), cookie, ...headers }, body });
const get = (path, cookie = "") => new Request(`${origin()}${path}`, { headers: { cookie } });
const cookieFrom = (res, name) => res.headers.getSetCookie().map((c) => c.split(";")[0]).find((c) => c.includes(`haq_${name}=`));

async function begin() {
  const res = await connect(post("/api/gmail/connect"));
  const url = new URL(res.headers.get("location"));
  return { res, url, state: url.searchParams.get("state"), flow: cookieFrom(res, "flow") };
}
const finish = (cookie, query) => callback(get(`/api/gmail/callback?${new URLSearchParams(query)}`, cookie));
const result = (res) => new URL(res.headers.get("location")).searchParams.get("gmail");

async function signIn() {
  const { state, flow } = await begin();
  const res = await finish(flow, { state, code: "AUTH-CODE" });
  assert.equal(result(res), "connected");
  return cookieFrom(res, "session");
}
const LETTER = { airline: "akasa", language: "en", complaint: "Dear Sir/Madam,\n\nMy flight was cancelled. ₹7,500" };
const saveDraft = (cookie, change = {}, headers = {}) =>
  drafts(post("/api/gmail/drafts", { cookie, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ ...LETTER, ...change }) }));
const isConnected = async (cookie) => (await (await status(get("/api/gmail/status", cookie))).json()).connected;

function readDraft(call) {
  const mail = Buffer.from(JSON.parse(call.body).message.raw, "base64url").toString();
  const [head, body] = mail.split("\r\n\r\n");
  const header = (name) => head.replace(/\r\n /g, " ").split("\r\n").find((line) => line.startsWith(`${name}: `))?.slice(name.length + 2);
  const decode = (text) => text.replace(/=\?UTF-8\?B\?([^?]*)\?=\s?/g, (_, b) => Buffer.from(b, "base64").toString());
  return { to: header("To"), subject: decode(header("Subject")), body: Buffer.from(body, "base64").toString(), head };
}

describe("encryption", () => {
  const key = Buffer.alloc(32, 1);

  test("returns what was sealed, and never the same text twice", () => {
    const sealed = seal({ refreshToken: "REFRESH-TOKEN" }, key, "a");
    assert.deepEqual(unseal(sealed, key, "a"), { refreshToken: "REFRESH-TOKEN" });
    assert.ok(!sealed.includes("REFRESH"));
    assert.notEqual(sealed, seal({ refreshToken: "REFRESH-TOKEN" }, key, "a"));
  });

  test("refuses another key, another record, and any change", () => {
    const sealed = seal("x", key, "a");
    assert.throws(() => unseal(sealed, Buffer.alloc(32, 2), "a"));
    assert.throws(() => unseal(sealed, key, "b"));
    const parts = sealed.split(".");
    for (const i of [1, 2, 3]) {
      const bytes = Buffer.from(parts[i], "base64url");
      bytes[0] ^= 1;
      assert.throws(() => unseal(parts.with(i, bytes.toString("base64url")).join("."), key, "a"));
    }
    assert.throws(() => unseal([...parts.slice(0, 2), parts[2].slice(0, 6), parts[3]].join("."), key, "a"));
  });
});

describe("local store", () => {
  test("file is private, outside the repository, and holds no readable token", async () => {
    await signIn();
    assert.equal(statSync(FILE).mode & 0o777, 0o600);
    assert.equal(statSync(join(HOME, ".haq")).mode & 0o777, 0o700);
    const text = readFileSync(FILE, "utf8");
    for (const secret of SECRETS) assert.ok(!text.includes(secret));
    assert.deepEqual(readdirSync(join(HOME, ".haq")), ["gmail-store.json"]);
  });

  test("loose file permissions are tightened", async () => {
    const store = createLocalStore();
    await store.put("a", "1", 60);
    chmodSync(FILE, 0o644);
    assert.equal(await store.get("a"), "1");
    assert.equal(statSync(FILE).mode & 0o777, 0o600);
  });

  test("records expire, and single-use records work once", async () => {
    const store = createLocalStore();
    await store.put("old", "1", -1);
    assert.equal(await store.get("old"), null);
    assert.ok(!readFileSync(FILE, "utf8").includes("old"));
    await store.put("once", "1", 60);
    assert.deepEqual((await Promise.all([store.take("once"), store.take("once")])).sort(), ["1", null].sort());
  });

  test("simultaneous changes are all kept", async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => createLocalStore().put(`k${i}`, "1", 60)));
    assert.equal(Object.keys(JSON.parse(readFileSync(FILE, "utf8"))).length, 20);
  });

  test("refuses to run on Vercel", () => {
    process.env.VERCEL = "1";
    assert.throws(() => createLocalStore());
    assert.throws(() => readConfig(process.env), /only works on http:\/\/localhost/);
  });
});

describe("production store (fake Redis)", () => {
  test("whole flow works, with secure cookies, expiry and encrypted values", async () => {
    useEnv(PRODUCTION);
    const { res, url, state, flow } = await begin();
    assert.equal(url.searchParams.get("redirect_uri"), "https://haq.example/api/gmail/callback");
    assert.match(res.headers.getSetCookie()[0], /^__Host-haq_flow=[\w-]{43}; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax; Secure$/);
    const session = cookieFrom(await finish(flow, { state, code: "AUTH-CODE" }), "session");
    assert.equal((await saveDraft(session)).status, 200);
    const [[key, record], ...others] = redis;
    assert.equal(others.length, 0); // the flow record is gone
    assert.match(key, /^haq:gmail:session:/);
    assert.ok(!key.includes(session.split("=")[1])); // only a hash of the ID
    assert.equal(record.ttl, 604800);
    for (const secret of SECRETS) assert.ok(!record.value.includes(secret));
    assert.ok(!existsSync(FILE));
  });

  test("a Redis failure is an error, not a fallback to a file", async () => {
    globalThis.fetch = async () => new Response("no", { status: 500 });
    await assert.rejects(createRedisStore("https://redis.example", "t").get("a"));
    assert.ok(!existsSync(FILE));
  });
});

describe("settings", () => {
  test("unsafe or missing settings are refused, without showing values", () => {
    const bad = [
      { APP_ORIGIN: "http://haq.example" }, { APP_ORIGIN: "http://localhost:3000/" }, { APP_ORIGIN: "http://localhost.evil.example" },
      { APP_ORIGIN: "javascript:alert(1)" }, { GMAIL_TOKEN_KEY: "short-secret" }, { GMAIL_STORE: "memory" },
      { GMAIL_STORE: "redis" }, { APP_ORIGIN: "https://haq.example" }, { GOOGLE_CLIENT_SECRET: "" },
    ];
    for (const change of bad) {
      assert.throws(() => readConfig({ ...LOCAL, ...change }), (err) => !/short-secret|CLIENT-SECRET/.test(err.message));
    }
    assert.throws(() => readConfig({ ...PRODUCTION, UPSTASH_REDIS_REST_URL: "http://redis.example" }));
  });

  test("without settings Gmail is off everywhere", async () => {
    useEnv({});
    assert.deepEqual(await (await status(get("/api/gmail/status"))).json(), { available: false, connected: false });
    assert.equal((await connect(post("/api/gmail/connect"))).status, 404);
    assert.equal((await saveDraft("")).status, 404);
  });
});

describe("OAuth state and PKCE", () => {
  test("S256 matches the example in RFC 7636", () => {
    assert.equal(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  test("the request to Google is exact", async () => {
    const { res, url, state } = await begin();
    assert.equal(res.status, 303);
    assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
    const { code_challenge, ...rest } = Object.fromEntries(url.searchParams);
    assert.deepEqual(rest, {
      state,
      client_id: "client-id", redirect_uri: "http://localhost:3000/api/gmail/callback", response_type: "code",
      scope: GMAIL_SCOPE, access_type: "offline", prompt: "consent", code_challenge_method: "S256",
    });
    assert.match(state, /^[\w-]{43}$/);
    assert.match(code_challenge, /^[\w-]{43}$/);
    assert.notEqual(state, (await begin()).state);
  });

  test("the verifier sent later matches the challenge, and never reaches the browser", async () => {
    const { res, url, state, flow } = await begin();
    await finish(flow, { state, code: "AUTH-CODE" });
    const { form } = calls[0];
    assert.equal(createHash("sha256").update(form.code_verifier).digest("base64url"), url.searchParams.get("code_challenge"));
    assert.equal(form.redirect_uri, "http://localhost:3000/api/gmail/callback");
    assert.ok(!JSON.stringify([...res.headers]).includes(form.code_verifier));
  });

  test("wrong, missing, repeated, foreign and reused state all fail before Google is asked", async () => {
    const other = await begin();
    for (const query of [{ code: "AUTH-CODE" }, { state: randomId(), code: "AUTH-CODE" }, { state: other.state, code: "AUTH-CODE" }]) {
      assert.equal(result(await finish((await begin()).flow, query)), "failed");
    }
    const twice = await begin();
    assert.equal(result(await callback(get(`/api/gmail/callback?state=${twice.state}&state=${twice.state}&code=x`, twice.flow))), "failed");
    const noCookie = await begin();
    assert.equal(result(await finish("", { state: noCookie.state, code: "AUTH-CODE" })), "failed");
    assert.equal(calls.length, 0);

    const once = await begin();
    assert.equal(result(await finish(once.flow, { state: once.state, code: "AUTH-CODE" })), "connected");
    assert.equal(result(await finish(once.flow, { state: once.state, code: "AUTH-CODE" })), "failed");
    assert.equal(calls.length, 1);
  });

  test("sign-in expires after ten minutes", async (t) => {
    const { state, flow } = await begin();
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 601_000 });
    assert.equal(result(await finish(flow, { state, code: "AUTH-CODE" })), "failed");
  });

  test("if Google rejects the verifier, there is no second try without PKCE", async () => {
    google.code = () => Response.json({ error: "invalid_grant", error_description: "Invalid code verifier." }, { status: 400 });
    const { state, flow } = await begin();
    const res = await finish(flow, { state, code: "AUTH-CODE" });
    assert.equal(result(res), "failed");
    assert.equal(calls.length, 1);
    assert.equal(cookieFrom(res, "session"), undefined);
  });

  test("refusing consent, a wrong issuer, and a missing code are handled", async () => {
    const cases = [[{ error: "access_denied" }, "denied"], [{ error: "server_error" }, "failed"], [{ iss: "https://evil.example", code: "x" }, "failed"], [{}, "failed"]];
    for (const [query, expected] of cases) {
      const { state, flow } = await begin();
      assert.equal(result(await finish(flow, { state, ...query })), expected);
    }
    assert.equal(calls.length, 0);
  });

  test("missing or extra permissions, or no refresh token, are refused and revoked", async () => {
    const replies = [{ scope: "" }, { scope: undefined }, { scope: `${GMAIL_SCOPE} https://mail.google.com/` }, { refresh_token: undefined }];
    for (const change of replies) {
      calls = [];
      google.code = () => Response.json({ access_token: "ACCESS-TOKEN", refresh_token: "REFRESH-TOKEN", scope: GMAIL_SCOPE, ...change });
      const { state, flow } = await begin();
      const res = await finish(flow, { state, code: "AUTH-CODE" });
      assert.equal(result(res), "permission");
      assert.equal(cookieFrom(res, "session"), undefined);
      assert.match(calls[1].url, /revoke$/);
    }
  });

  test("the return address ignores the request's own host", async () => {
    const { state, flow } = await begin();
    const res = await callback(new Request(`https://evil.example/api/gmail/callback?state=${state}&code=AUTH-CODE`, { headers: { cookie: flow, "x-forwarded-host": "evil.example" } }));
    assert.equal(res.headers.get("location"), "http://localhost:3000/app?gmail=connected");
    assert.equal(calls[0].form.redirect_uri, "http://localhost:3000/api/gmail/callback");
  });

  test("a planted session ID is replaced, and reconnecting removes the old record", async () => {
    const old = await signIn();
    const { state, flow } = await begin();
    const session = cookieFrom(await finish(`${flow}; ${old}`, { state, code: "AUTH-CODE" }), "session");
    assert.notEqual(session, old);
    assert.equal(await isConnected(old), false);
    assert.equal(await isConnected(session), true);
  });
});

describe("CSRF and Origin", () => {
  test("every POST needs our exact Origin", async () => {
    const cookie = await signIn();
    calls = [];
    const wrong = [{ origin: "https://evil.example" }, { origin: "null" }, { origin: "http://localhost:3001" }, { origin: "https://localhost:3000" }, { origin: "" }, { "sec-fetch-site": "cross-site" }];
    for (const headers of wrong) {
      assert.equal((await connect(post("/api/gmail/connect", { cookie, headers }))).status, 403);
      assert.equal((await saveDraft(cookie, {}, headers)).status, 403);
      assert.equal((await disconnect(post("/api/gmail/disconnect", { cookie, headers }))).status, 403);
    }
    assert.equal(calls.length, 0);
    assert.equal(await isConnected(cookie), true);
  });

  test("drafts accept only JSON, so a plain form cannot be used", async () => {
    assert.equal((await saveDraft(await signIn(), {}, { "content-type": "text/plain" })).status, 415);
  });
});

describe("drafts", () => {
  test("a verified airline fills in To, and the letter is unchanged", async () => {
    const cookie = await signIn();
    calls = [];
    const res = await saveDraft(cookie);
    assert.deepEqual(await res.json(), { to: "nodalofficer@akasaair.com" });
    assert.deepEqual(calls.map((call) => call.url), ["https://oauth2.googleapis.com/token", "https://gmail.googleapis.com/gmail/v1/users/me/drafts"]);
    const mail = readDraft(calls[1]);
    assert.equal(mail.to, "nodalofficer@akasaair.com");
    assert.equal(mail.body.replace(/\r\n/g, "\n"), LETTER.complaint);
  });

  test("an unverified or unlisted airline leaves To empty and says so", async () => {
    const cookie = await signIn();
    for (const airline of ["indigo", "other"]) {
      assert.deepEqual(await (await saveDraft(cookie, { airline })).json(), { to: null });
      assert.equal(readDraft(calls.at(-1)).to, undefined);
    }
  });

  test("an address sent by the page is ignored, and unknown airlines are refused", async () => {
    const cookie = await signIn();
    await saveDraft(cookie, { airline: "other", to: "evil@evil.example", email: "evil@evil.example" });
    assert.ok(!readDraft(calls.at(-1)).head.includes("evil"));
    for (const change of [{ airline: "constructor" }, { airline: "a@b.example" }, { language: "toString" }, { complaint: " " }, { complaint: "x".repeat(6001) }, { complaint: 5 }]) {
      assert.equal((await saveDraft(cookie, change)).status, 400);
    }
  });

  test("Hindi and Bengali subjects and letters survive", async () => {
    for (const language of ["hi", "bn"]) {
      const body = `${SUBJECTS[language]} `.repeat(12);
      const mail = readDraft({ body: JSON.stringify({ message: { raw: buildDraft({ to: null, subject: SUBJECTS[language], body }) } }) });
      assert.equal(mail.subject, SUBJECTS[language]);
      assert.equal(mail.body, body);
      for (const line of mail.head.split("\r\n")) assert.ok(line.length <= 76);
    }
  });

  test("extra headers cannot be smuggled in", () => {
    assert.throws(() => buildDraft({ to: "a@b.example\r\nBcc: c@d.example", subject: "x", body: "x" }));
    assert.throws(() => buildDraft({ to: null, subject: "x\r\nBcc: c@d.example", body: "x" }));
  });

  test("every listed address has a dated source on the airline's own site", () => {
    for (const { id, email, page, checked } of AIRLINES) {
      assert.match(page, /^https:\/\//);
      assert.equal(email === null, checked === null, id);
      if (!email) continue;
      const site = new URL(page).hostname.split(".").slice(-2).join(".");
      assert.ok(email.endsWith(`@${site}`) && email === email.toLowerCase(), id);
    }
  });
});

describe("missing and revoked access", () => {
  test("no session, a made-up ID, or a changed record means connect again", async () => {
    assert.equal((await saveDraft("")).status, 401);
    assert.equal((await saveDraft(`haq_session=${randomId()}`)).status, 401);
    const cookie = await signIn();
    process.env.GMAIL_TOKEN_KEY = Buffer.alloc(32, 9).toString("base64");
    assert.equal((await saveDraft(cookie)).status, 401);
    assert.equal(readFileSync(FILE, "utf8"), "{}");
  });

  test("sessions end after seven days", async (t) => {
    const cookie = await signIn();
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 7 * 86_400_000 + 1000 });
    assert.equal(await isConnected(cookie), false);
  });

  test("invalid_grant and a rejected access token delete the session", async () => {
    const failures = [
      () => (google.refresh = () => Response.json({ error: "invalid_grant" }, { status: 400 })),
      () => (google.draft = () => Response.json({ error: { errors: [{ reason: "authError" }] } }, { status: 401 })),
    ];
    for (const fail of failures) {
      const cookie = await signIn();
      fail();
      const res = await saveDraft(cookie);
      assert.equal(res.status, 401);
      assert.match(res.headers.getSetCookie()[0], /^haq_session=; .*Max-Age=0/);
      assert.equal(await isConnected(cookie), false);
      google.refresh = () => Response.json({ access_token: "ACCESS-TOKEN" });
    }
  });

  test("a temporary Google problem keeps the session", async () => {
    const cookie = await signIn();
    google.draft = () => Response.json({ error: { errors: [{ reason: "accessNotConfigured" }] } }, { status: 403 });
    assert.equal((await saveDraft(cookie)).status, 502);
    assert.equal(await isConnected(cookie), true);
    assert.match(logs.at(-1), /accessNotConfigured/);
  });

  test("a replacement token from Google is stored", async () => {
    const cookie = await signIn();
    google.refresh = () => Response.json({ access_token: "ACCESS-TOKEN", refresh_token: "NEW-TOKEN" });
    await saveDraft(cookie);
    await saveDraft(cookie);
    assert.deepEqual(calls.filter((c) => c.form?.refresh_token).map((c) => c.form.refresh_token), ["REFRESH-TOKEN", "NEW-TOKEN"]);
  });

  test("disconnect revokes at Google and always deletes our copy", async () => {
    const answers = [
      [() => new Response("{}"), true],
      [() => Response.json({ error: "invalid_token" }, { status: 400 }), true],
      [() => new Response("", { status: 503 }), false],
      [() => { throw new Error("offline"); }, false],
    ];
    for (const [answer, revoked] of answers) {
      const cookie = await signIn();
      google.revoke = answer;
      const res = await disconnect(post("/api/gmail/disconnect", { cookie }));
      assert.deepEqual(await res.json(), { revoked });
      assert.equal(await isConnected(cookie), false);
      assert.equal(readFileSync(FILE, "utf8"), "{}");
    }
  });
});

describe("safety", () => {
  test("no secret is ever logged, even when everything fails", async () => {
    const cookie = await signIn();
    const leaky = () => Response.json({ error: "REFRESH-TOKEN ACCESS-TOKEN", error_description: "AUTH-CODE CLIENT-SECRET" }, { status: 400 });
    Object.assign(google, { code: leaky, refresh: leaky });
    await saveDraft(cookie);
    const { state, flow } = await begin();
    await finish(flow, { state, code: "AUTH-CODE" });
    assert.equal(logs.length, 2);
    for (const secret of SECRETS) assert.ok(!logs.join().includes(secret));
  });

  test("no code can send or read email", () => {
    const root = new URL("../../", import.meta.url).pathname;
    const files = ["app", "components", "lib"].flatMap((dir) =>
      readdirSync(join(root, dir), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(root, dir, f)));
    assert.ok(files.length > 30);
    const addresses = files.flatMap((f) => readFileSync(f, "utf8").match(/https:\/\/(gmail|www)\.googleapis\.com[^"\s]*/g) ?? []);
    assert.deepEqual(addresses.sort(), ["https://gmail.googleapis.com/gmail/v1/users/me/drafts", GMAIL_SCOPE]);
    for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), /(drafts|messages)\/send|smtp/i, f);
  });
});
