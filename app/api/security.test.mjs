// Limits, origins, sizes, failures and logs of the answer and voice routes, as on a real site.
// Sarvam and Upstash are replaced by fakes. One test uses a real Redis when this computer has one.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { LIMITS, memoryCounter, openCounter, redisCounter, rulesFor, SCRIPT, takePlace, visitorOf } from "../../lib/guard/limits.ts";
import { isDirectCall, isSameOrigin, readBody } from "../../lib/guard/request.ts";
import { POST as answer } from "./answer/route.ts";
import { POST as transcribe } from "./transcribe/route.ts";

const REDIS = "https://redis.example";
const SECRET = "मेरा नाम गोपनीय SECRET-GRIEVANCE 9876543210";
const LOCAL = { NODE_ENV: "production", HAQ_UNREVIEWED_RULES: "local", SARVAM_API_KEY: "KEY-VALUE", UPSTASH_REDIS_REST_URL: REDIS, UPSTASH_REDIS_REST_TOKEN: "TOKEN-VALUE" };
const VERCEL = { ...LOCAL, VERCEL: "1" };
const NAMES = [...Object.keys(VERCEL), "HAQ_LIMIT_STORE", ...Object.values(LIMITS).flatMap((kind) => Object.values(kind).map(([name]) => name))];
const real = { fetch: globalThis.fetch, error: console.error, env: { ...process.env } };

let logs, sarvam, redis, counts, sarvamCalls, redisCalls;
const setEnv = (env) => {
  for (const name of NAMES) delete process.env[name];
  Object.assign(process.env, env);
};

// Does what SCRIPT does. The test with a real Redis checks that the two agree.
function fakeRedis([command, script, count, ...rest]) {
  assert.deepEqual([command, script], ["EVAL", SCRIPT]);
  const rules = rest.slice(0, count).map((key, i) => ({ key, limit: rest[count + i * 2], seconds: rest[count + i * 2 + 1] }));
  const full = rules.findIndex(({ key, limit }) => (counts.get(key) ?? 0) >= limit);
  if (full >= 0) return [full + 1, 42];
  for (const { key } of rules) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [0, 0];
}

const FACTS = { cancelledBy: "airline", event: "flight_cancelled" };
beforeEach(() => {
  setEnv(VERCEL);
  logs = [];
  counts = new Map();
  globalThis.haqLimits = undefined;
  sarvamCalls = redisCalls = 0;
  redis = (command) => Response.json({ result: fakeRedis(command) });
  sarvam = (url) => Response.json(url.includes("speech") ? { transcript: SECRET, language_code: "hi-IN" } : { choices: [{ message: { content: JSON.stringify(FACTS) } }] });
  console.error = (...parts) => logs.push(parts.map((part) => (part instanceof Error ? `${part.stack}` : String(part))).join(" "));
  globalThis.fetch = async (url, init) => {
    if (String(url) === REDIS) return redisCalls++, redis(JSON.parse(init.body));
    assert.match(String(url), /^https:\/\/api\.sarvam\.ai\//);
    return sarvamCalls++, sarvam(String(url), init);
  };
});
afterEach(() => {
  globalThis.fetch = real.fetch;
  console.error = real.error;
  setEnv(Object.fromEntries(NAMES.filter((name) => name in real.env).map((name) => [name, real.env[name]])));
});

const HOST = "haq.example";
const from = (host, more = {}) => ({ host, origin: `${host.startsWith("localhost") ? "http" : "https"}://${host}`, "sec-fetch-site": "same-origin", "x-forwarded-for": "203.0.113.7", ...more });
function recording(size = 1000) {
  const body = new FormData();
  body.append("audio", new Blob([new Uint8Array(size)], { type: "audio/webm;codecs=opus" }), "question");
  return body;
}
const speak = (headers = {}, body = recording()) => transcribe(new Request(`https://${HOST}/api/transcribe`, { method: "POST", headers: from(HOST, headers), body }));
// The production gate answers "waiting" on a real site, so the answer route is tested as a
// production build at localhost, where the unreviewed rule can be tried.
const send = (input, headers = {}) => {
  delete process.env.VERCEL;
  return answer(new Request("http://localhost:3000/api/answer", { method: "POST", headers: from("localhost:3000", headers), body: typeof input === "string" ? input : JSON.stringify(input) }));
};
const ask = (headers) => send({ question: `IndiGo cancelled my flight. ${SECRET}` }, headers);
const read = async (res) => [res.status, (await res.json()).error ?? null];

describe("usage limits", () => {
  test("one visitor gets 10 answers a minute and 5 recordings, and then Sarvam is not called", async () => {
    for (const [use, limit] of [[ask, 10], [speak, 5]]) {
      sarvamCalls = 0;
      for (let i = 0; i < limit; i++) assert.equal((await use()).status, 200, `${i}`);
      const before = sarvamCalls;
      const res = await use();
      assert.equal(res.headers.get("retry-after"), "42");
      assert.deepEqual(await read(res), [429, "too_fast"]);
      assert.equal(sarvamCalls, before);
      setEnv(VERCEL);
    }
  });

  test("the approved numbers", () => {
    const limits = (kind) => rulesFor(kind, "v", {}).map(({ limit, seconds }) => [limit, seconds]);
    assert.deepEqual(limits("answer"), [[100, 86400], [2000, 86400], [10, 60]]);
    assert.deepEqual(limits("voice"), [[40, 86400], [500, 86400], [5, 60]]);
  });

  test("a full day and a full site are told apart, and visitors do not share a count", async () => {
    process.env.HAQ_VOICE_PER_DAY = "1";
    process.env.HAQ_VOICE_PER_DAY_EVERYONE = "2";
    assert.equal((await speak()).status, 200);
    assert.deepEqual(await read(await speak()), [429, "used_up"]);
    assert.equal((await speak({ "x-forwarded-for": "203.0.113.8" })).status, 200, "the refused request took no place");
    assert.deepEqual(await read(await speak({ "x-forwarded-for": "203.0.113.9" })), [503, "unavailable"]);
    assert.equal(sarvamCalls, 2);
  });

  test("0 turns voice off, and a mistyped limit does too", async () => {
    for (const value of ["0", "ten", "-1", "1e9", "5.5"]) {
      process.env.HAQ_VOICE_PER_DAY_EVERYONE = value;
      assert.deepEqual(await read(await speak()), [503, "unavailable"], value);
    }
    assert.equal(sarvamCalls, 0);
  });

  test("a message that is refused as invalid, or that waits for legal review, takes no place", async () => {
    assert.equal((await send({ question: "" })).status, 400);
    process.env.VERCEL = "1";
    const res = await answer(new Request(`https://${HOST}/api/answer`, { method: "POST", headers: from(HOST), body: JSON.stringify({ question: "IndiGo cancelled my flight" }) }));
    assert.deepEqual(await res.json(), { covered: false, waiting: true }, "the production gate is as it was");
    assert.deepEqual([sarvamCalls, redisCalls], [0, 0]);
  });

  test("counts in memory end when their time is up", async () => {
    const rules = [{ key: "k", limit: 1, seconds: 0.03 }];
    assert.equal((await memoryCounter(rules)).blocked, 0);
    assert.equal((await memoryCounter(rules)).blocked, 1);
    await new Promise((done) => setTimeout(done, 45));
    assert.equal((await memoryCounter(rules)).blocked, 0);
  });
});

describe("who a visitor is", () => {
  const visitor = (address, env = VERCEL) => visitorOf(new Request("https://haq.example", { headers: address === null ? {} : { "x-forwarded-for": address } }), env);

  test("the address is hashed, and one home on IPv6 is one visitor", () => {
    assert.notEqual(visitor("203.0.113.7"), visitor("203.0.113.8"));
    assert.equal(visitor("203.0.113.7"), visitor("::ffff:203.0.113.7"));
    assert.equal(visitor("2001:db8:1:2::1"), visitor("2001:db8:1:2:ffff:1:2:3"));
    assert.equal(visitor("2001:db8::1"), visitor("2001:0db8:0:0:9::"));
    assert.notEqual(visitor("2001:db8:1:2::1"), visitor("2001:db8:1:3::1"));
    assert.notEqual(visitor("203.0.113.7"), visitor("203.0.113.7", { ...VERCEL, UPSTASH_REDIS_REST_TOKEN: "other" }));
    assert.doesNotMatch(JSON.stringify(rulesFor("answer", visitor("203.0.113.7"), {})), /203|113/);
  });

  test("a missing, odd or forged address never brings a fresh count", () => {
    for (const odd of [null, "", "nonsense", "1.2.3.4, 5.6.7.8", "[::1]", "fe80::1%eth0"]) assert.equal(visitor(odd), "unknown", String(odd));
    assert.equal(visitor("203.0.113.7", LOCAL), "unknown", "only Vercel is believed");
  });
});

describe("without Redis", () => {
  const broken = {
    "not reachable": () => { throw new TypeError(`fetch failed ${SECRET}`); },
    "too slow": () => { throw new DOMException("The operation timed out", "TimeoutError"); },
    "an error status": () => new Response(SECRET, { status: 500 }),
    "a refused command": () => Response.json({ error: `NOSCRIPT ${SECRET}` }),
    "not JSON": () => new Response(`<html>${SECRET}`),
    "no result": () => Response.json({ result: null }),
    "an odd result": () => Response.json({ result: ["0", "0"] }),
    "a rule that does not exist": () => Response.json({ result: [9, 1] }),
  };
  for (const [name, reply] of Object.entries(broken)) {
    test(`${name}: nobody is served, and nothing is spent`, async () => {
      redis = reply;
      assert.deepEqual(await read(await speak()), [503, "unavailable"]);
      assert.deepEqual(await read(await ask()), [503, "unavailable"]);
      assert.deepEqual([sarvamCalls, redisCalls], [0, 2]);
      assert.equal(logs.length, 2);
      assert.doesNotMatch(logs.join("\n"), /SECRET|गोपनीय|TOKEN-VALUE/);
    });
  }

  test("missing or unsafe settings do not fall back to memory", async () => {
    for (const change of [{ UPSTASH_REDIS_REST_URL: "" }, { UPSTASH_REDIS_REST_TOKEN: "" }, { UPSTASH_REDIS_REST_URL: "http://redis.example" }]) {
      setEnv({ ...VERCEL, ...change });
      assert.deepEqual(await read(await speak()), [503, "unavailable"]);
    }
    assert.deepEqual([sarvamCalls, redisCalls], [0, 0]);
  });

  test("memory is only for this computer", () => {
    const bare = { NODE_ENV: "production", HAQ_LIMIT_STORE: "memory" };
    assert.equal(openCounter("localhost:3000", bare), memoryCounter);
    assert.equal(openCounter("haq.example", { NODE_ENV: "development" }), memoryCounter);
    for (const [host, env] of [["haq.example", bare], [null, bare], ["localhost.evil.example", bare], ["localhost:3000", { ...bare, VERCEL: "1" }], ["localhost:3000", { ...bare, HAQ_LIMIT_STORE: "" }], ["localhost:3000", { NODE_ENV: "development", VERCEL: "1" }]]) {
      assert.throws(() => openCounter(host, env), /needed to count usage/, `${host}`);
    }
  });
});

// The script itself, in a real Redis.
const REDIS_SERVER = ["/opt/homebrew/bin/redis-server", "/usr/local/bin/redis-server", "/usr/bin/redis-server"].find((path) => process.getBuiltinModule("fs").existsSync(path));
test("in a real Redis, requests that arrive together cannot pass a limit", { skip: REDIS_SERVER ? false : "redis-server is not installed" }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "haq-redis-"));
  const socket = join(dir, "s");
  const server = spawn(REDIS_SERVER, ["--port", "0", "--unixsocket", socket, "--save", "", "--appendonly", "no", "--dir", dir], { stdio: "ignore" });
  const command = (parts) =>
    new Promise((done, fail) => {
      const link = connect(socket, () => link.write(`*${parts.length}\r\n${parts.map((part) => `$${Buffer.byteLength(String(part))}\r\n${part}\r\n`).join("")}`));
      link.on("error", fail);
      link.on("data", (data) => {
        link.end();
        const text = String(data);
        if (text.startsWith("-")) return fail(new Error(text));
        const numbers = [...text.matchAll(/:(-?\d+)/g)].map(([, n]) => Number(n));
        done(text.startsWith("*") ? numbers : (numbers[0] ?? text));
      });
    });
  try {
    for (let i = 0; i < 100 && !(await command(["PING"]).catch(() => null)); i++) await new Promise((done) => setTimeout(done, 50));
    redis = async (parts) => Response.json({ result: await command(parts) });
    const count = redisCounter(REDIS, "t");
    const rules = [{ key: "day", limit: 100, seconds: 86400 }, { key: "all", limit: 7, seconds: 86400 }, { key: "minute", limit: 10, seconds: 60 }];
    const taken = await Promise.all(Array.from({ length: 60 }, () => count(rules)));
    assert.equal(taken.filter(({ blocked }) => blocked === 0).length, 7);
    assert.equal(taken.filter(({ blocked }) => blocked === 2).length, 53);
    assert.ok(taken.every(({ blocked, wait }) => !blocked || (wait > 86000 && wait <= 86400)));
    for (const [key, seconds] of [["day", 86400], ["all", 86400], ["minute", 60]]) {
      assert.match(await command(["GET", key]), /\r\n7\r\n/, `${key}: the refused ones are not counted`);
      const left = await command(["TTL", key]);
      assert.ok(left > seconds - 20 && left <= seconds, `${key} ends by itself`);
    }
    await command(["PERSIST", "minute"]);
    assert.deepEqual(await count([{ key: "minute", limit: 10, seconds: 60 }]), { blocked: 0, wait: 0 });
    assert.ok((await command(["TTL", "minute"])) > 0, "a count without an end gets one");
    assert.equal((await count([{ key: "off", limit: 0, seconds: 60 }])).blocked, 1, "0 lets nobody in");
  } finally {
    server.kill();
    await new Promise((done) => server.once("exit", done));
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("where a request comes from", () => {
  test("other sites, sandboxed pages and programs without an origin are refused before anything else", async () => {
    const other = [{ origin: "https://evil.example", "sec-fetch-site": "cross-site" }, { origin: "https://evil.example" }, { origin: "null" }, { origin: "https://haq.example.evil.example" }, { origin: "https://sub.haq.example", "sec-fetch-site": "same-site" }, { "sec-fetch-site": "cross-site" }, { origin: "https://haq.example:444" }, { origin: "file://haq.example" }];
    for (const headers of other) assert.deepEqual(await read(await speak(headers)), [403, "forbidden"], JSON.stringify(headers));
    const bare = new Request(`https://${HOST}/api/transcribe`, { method: "POST", headers: { host: HOST }, body: recording() });
    assert.equal((await transcribe(bare)).status, 403);
    assert.equal((await transcribe(new Request(`https://${HOST}/api/transcribe`, { method: "POST", body: recording() }))).status, 403, "no host either");
    assert.equal((await ask({ origin: "https://evil.example" })).status, 403);
    assert.deepEqual([sarvamCalls, redisCalls], [0, 0]);
  });

  test("Haq's own page passes, with or without Sec-Fetch-Site", () => {
    const request = (headers) => new Request("https://haq.example", { headers });
    assert.ok(isSameOrigin(request(from(HOST))));
    assert.ok(isSameOrigin(request({ host: "192.168.1.5:3000", origin: "http://192.168.1.5:3000" })));
  });

  test("only a function called directly, outside a real site, is excused", () => {
    const bare = new Request("https://haq.example");
    assert.equal(isDirectCall(bare, {}), true);
    for (const env of [{ NODE_ENV: "production" }, { VERCEL: "1" }]) assert.equal(isDirectCall(bare, env), false);
    assert.equal(isDirectCall(new Request("https://haq.example", { headers: { host: HOST } }), {}), false);
  });
});

describe("size", () => {
  test("too much is refused, also when Content-Length lies or is missing", async () => {
    // Sent as plain bytes: Node's own form stream complains when it is stopped half-way.
    assert.deepEqual(await read(await speak({ "content-type": "multipart/form-data; boundary=x" }, new Uint8Array(2 * 1024 * 1024 + 1))), [413, "too_large"]);
    assert.deepEqual(await read(await send({ question: "x", history: "y".repeat(1024 * 1024) })), [413, "too_large"]);
    let made = 0;
    const endless = new ReadableStream({ pull: (stream) => (made++, stream.enqueue(new Uint8Array(1024))) });
    assert.equal(await readBody({ headers: new Headers({ "content-length": "5" }), body: endless }, 10_000), null);
    assert.ok(made < 20, `stopped after ${made} parts`);
    assert.equal(sarvamCalls, 0);
  });

  test("a body arrives whole, up to the limit", async () => {
    const text = "হক ".repeat(5000);
    const request = () => new Request("https://haq.example", { method: "POST", body: text });
    assert.equal(new TextDecoder().decode(await readBody(request(), Buffer.byteLength(text))), text);
    assert.equal(await readBody(request(), Buffer.byteLength(text) - 1), null);
    assert.equal((await readBody(new Request("https://haq.example", { method: "POST" }), 5)).length, 0);
  });

  test("a full conversation of the longest Hindi messages still fits, one more is refused", async () => {
    const question = "क".repeat(1000);
    const quotes = Object.fromEntries(["cancelQuote", "causeQuote"].map((key) => [key, question]));
    const history = Array.from({ length: 61 }, (_, i) => ({ id: `e${i}`, question, record: { quotes, case: 1, on: "2026-12-28" } }));
    assert.equal((await send({ question: "IndiGo cancelled my flight", history: history.slice(1) })).status, 200);
    assert.deepEqual(await read(await send({ question: "IndiGo cancelled my flight", history })), [400, "bad_request"]);
  });

  test("what cannot be read is refused without a call", async () => {
    for (const body of ["", "{", "null", "[]", '"text"', `{"question":"${"a".repeat(1001)}"}`, '{"question":5}']) assert.deepEqual(await read(await send(body)), [400, "bad_request"], body.slice(0, 20));
    assert.deepEqual(await read(await speak({}, "not a form")), [400, "bad_request"]);
    assert.deepEqual(await read(await speak({}, recording(0))), [400, "bad_request"]);
    assert.equal(sarvamCalls, 0);
  });
});

describe("when Sarvam fails", () => {
  const says = (status, code, headers) => () => Response.json({ error: { message: `${SECRET} KEY-VALUE`, code } }, { status, headers });
  // [Sarvam's reply, what the page is told, calls for one first message]
  const cases = {
    "no credits": [says(402, "insufficient_quota_error"), [503, "unavailable"], 1],
    "a used-up budget": [says(429, "seat_budget_exhausted_error"), [503, "unavailable"], 1],
    "a refused key": [says(403, "invalid_api_key_error"), [503, "unavailable"], 1],
    "a request it does not accept": [says(400, "invalid_request_error"), [502, "failed"], 1],
    "too many calls": [says(429, "rate_limit_exceeded_error"), [502, "failed"], 2],
    "too many calls, with a long wait": [says(429, "rate_limit_exceeded_error", { "Retry-After": "30" }), [502, "failed"], 1],
    "a fault of its own": [says(500, "internal_server_error"), [502, "failed"], 2],
    "a page instead of JSON": [() => new Response(`<html>${SECRET}`), [502, "failed"], 2],
    "no connection": [() => { throw new TypeError(`fetch failed ${SECRET}`); }, [502, "failed"], 2],
    "no reply in time": [() => { throw new DOMException(SECRET, "TimeoutError"); }, [502, "failed"], 2],
  };
  for (const [name, [reply, told, calls]] of Object.entries(cases)) {
    test(name, async () => {
      sarvam = reply;
      assert.deepEqual(await read(await speak()), told);
      assert.equal(sarvamCalls, 1, "a recording is never sent twice");
      sarvamCalls = 0;
      assert.deepEqual(await read(await ask()), told);
      assert.equal(sarvamCalls, calls);
      assert.doesNotMatch(logs.join("\n"), /SECRET|गोपनीय|9876543210|KEY-VALUE|html/);
      assert.ok(logs.length > 0 && logs.every((line) => /^Haq (answer|transcribe): Sarvam [a-z]+( \(\d{3}\))?$/.test(line)), logs.join("\n"));
    });
  }

  test("a missing key is reported in the log, not to the visitor", async () => {
    delete process.env.SARVAM_API_KEY;
    const res = await speak();
    assert.deepEqual(await read(res), [503, "unavailable"]);
    assert.deepEqual(logs, ["Haq transcribe: SARVAM_API_KEY is not set"]);
  });
});

describe("privacy", () => {
  test("nothing is logged when all is well, and no answer may be cached", async () => {
    for (const res of [await speak(), await ask()]) assert.deepEqual([res.status, res.headers.get("cache-control")], [200, "no-store"]);
    assert.deepEqual(logs, []);
  });

  test("a reply that quotes the person does not reach the log", async () => {
    const reply = (content) => () => Response.json({ choices: [{ message: { content } }] });
    for (const content of [`{"cancelledBy": ${SECRET}}`, SECRET, `{"other": "${SECRET}"}`]) {
      sarvam = reply(content);
      await ask();
    }
    assert.equal(logs.length, 6);
    assert.ok(logs.every((line) => /^Haq answer: (SyntaxError|Sarvam unreadable)$/.test(line)), logs.join("\n"));
  });

  test("an unexpected error is caught, and only its kind is logged", async () => {
    const request = new Request(`https://${HOST}/api/transcribe`, { method: "POST", headers: from(HOST), body: recording() });
    Object.defineProperty(request, "body", { get: () => { throw new RangeError(SECRET); } });
    const res = await transcribe(request);
    assert.deepEqual([...(await read(res)), res.headers.get("cache-control")], [500, "failed", "no-store"]);
    assert.deepEqual(logs, ["Haq transcribe: RangeError"]);
  });

  test("Redis gets a hash and numbers, and none of the person's words", async () => {
    let sent = "";
    redis = (command) => ((sent += JSON.stringify(command)), Response.json({ result: fakeRedis(command) }));
    await speak();
    await ask();
    assert.doesNotMatch(sent, /SECRET|गोपनीय|203\.0\.113/);
  });

  test("the places that may log are known", async () => {
    const { readdirSync, readFileSync } = process.getBuiltinModule("fs");
    const files = ["app", "lib", "components"].flatMap((dir) => readdirSync(dir, { recursive: true }).map((name) => join(dir, name))).filter((name) => /\.tsx?$/.test(name));
    assert.deepEqual(files.filter((name) => /console\.\w+\(/.test(readFileSync(name, "utf8"))).sort(), ["lib/gmail/config.ts", "lib/gmail/session.ts", "lib/guard/log.ts"]);
  });
});

test("takePlace leaves other scripts alone but never a real site", async () => {
  assert.equal(await takePlace("answer", new Request("https://haq.example"), {}), null);
  assert.equal((await takePlace("answer", new Request("https://haq.example"), { NODE_ENV: "production" })).status, 503);
});
