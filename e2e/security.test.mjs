// The security headers and checks on the real server, and that they break nothing in the page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE, ask, button, open, sleep } from "./browser.mjs";

test("every page and route has the security headers", async () => {
  for (const path of ["/", "/app", "/api/gmail/status", "/nothing-here"]) {
    const { headers } = await fetch(BASE + path);
    const policy = headers.get("content-security-policy") ?? "";
    for (const part of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "connect-src 'self'"]) assert.ok(policy.includes(part), `${path}: ${part}`);
    assert.doesNotMatch(policy, /unsafe-eval|ws:|\*/, path);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("x-frame-options"), "DENY");
    assert.match(headers.get("permissions-policy"), /microphone=\(self\), camera=\(\)/);
    assert.ok(headers.get("strict-transport-security") && headers.get("referrer-policy"));
    assert.equal(headers.get("x-powered-by"), null);
  }
});

test("other sites and oversized requests are refused by the running server", async () => {
  const post = (path, headers, body) => fetch(BASE + path, { method: "POST", headers, body });
  const question = JSON.stringify({ question: "IndiGo cancelled my flight" });
  for (const path of ["/api/answer", "/api/transcribe"]) {
    for (const headers of [{}, { origin: "https://evil.example" }, { origin: BASE, "sec-fetch-site": "cross-site" }]) assert.equal((await post(path, headers, question)).status, 403, path);
  }
  const ok = await post("/api/answer", { origin: BASE }, question);
  assert.deepEqual([ok.status, ok.headers.get("cache-control")], [200, "no-store"]);
  assert.equal((await post("/api/answer", { origin: BASE }, "x".repeat(1024 * 1024 + 1))).status, 413);
  const body = new FormData();
  body.append("audio", new Blob([new Uint8Array(2 * 1024 * 1024)], { type: "audio/webm" }), "question");
  assert.equal((await post("/api/transcribe", { origin: BASE }, body)).status, 413);
});

// Replaces the server's reply inside the page, so no limit has to be used up.
const refuse = (status, error) => `(() => { window.realFetch ??= window.fetch; window.fetch = async (url, init) => /answer|transcribe/.test(url) ? new Response(${JSON.stringify(JSON.stringify({ error }))}, { status: ${status} }) : window.realFetch(url, init); })()`;
const main = "document.querySelector('main').innerText";

for (const [language, width, says] of [
  ["English", 320, ["You are sending messages quickly.", "You have reached today’s limit for questions.", "Haq cannot answer new questions right now.", "Wait a minute and try again."]],
  ["हिन्दी", 390, ["आप बहुत जल्दी-जल्दी संदेश भेज रहे हैं।", "आज के लिए सवालों की सीमा पूरी हो गई है।", "हक़ अभी नए सवालों के जवाब नहीं दे सकता।", "एक मिनट रुककर फिर कोशिश करें।"]],
  ["বাংলা", 1280, ["আপনি খুব তাড়াতাড়ি বার্তা পাঠাচ্ছেন।", "আজকের মতো প্রশ্নের সীমা শেষ হয়েছে।", "হক এখন নতুন প্রশ্নের উত্তর দিতে পারছে না।", "এক মিনিট পরে আবার চেষ্টা করুন।"]],
]) {
  test(`a refused message says why and is kept, in ${language} at ${width}px`, async () => {
    const page = await open({ width });
    try {
      await page.go("/app");
      await page.js("localStorage.clear()");
      await page.go("/app");
      await page.click(button(language));
      await page.until("document.querySelector('textarea')");
      for (const [i, [status, code]] of [[429, "too_fast"], [429, "used_up"], [503, "unavailable"], [502, "failed"]].entries()) {
        await page.js(refuse(status, code));
        await page.js("document.querySelector('textarea').focus()");
        await page.write(`IndiGo cancelled my flight ${i}`);
        await sleep(80);
        await page.key("Enter");
        await page.until(`${main}.includes(${JSON.stringify(says[i])})`, `${code}\n${says[i]}`);
        assert.ok((await page.js(main)).includes(`IndiGo cancelled my flight ${i}`), "their words stay");
        if (i === 0) await page.shot(`limit-${width}`);
      }
      assert.ok((await page.overflow()) <= 0);
      assert.deepEqual(page.problems, []);
    } finally {
      await page.close();
    }
  });
}

test("the microphone works, a failed recording is not sent again by itself, and a limit offers typing", async () => {
  const page = await open({ width: 390 });
  try {
    await page.go("/app");
    await page.click(button("English"));
    await page.until("document.querySelector('textarea')");
    // Answered inside the page: the fake server fails only one recording, which another test needs.
    const replies = [[502, { error: "failed" }], [200, { transcript: "The airline cancelled my flight", languageCode: "en-IN" }], [429, { error: "used_up" }]];
    await page.js(`(() => { const real = window.fetch, replies = ${JSON.stringify(replies)}; window.sent = 0; window.fetch = async (url, init) => { if (!/transcribe/.test(url)) return real(url, init); const [status, body] = replies[window.sent++]; return Response.json(body, { status }); }; })()`);
    const record = async () => {
      await page.click(button("Speak") + " ?? " + button("Tap and speak"));
      await sleep(1300);
      await page.click(button("Finish speaking"));
    };
    await record();
    await page.until("document.body.innerText.includes('Your words could not be written down just now')");
    await sleep(1800);
    assert.equal(await page.js("window.sent"), 1);
    await page.click(button("Try again"));
    await page.until("document.querySelectorAll('main article').length === 1", "the answer to the recording");
    await record();
    await page.until("document.body.innerText.includes('You have reached today’s limit for voice. You can still type your question.')");
    await page.shot("limit-voice");
    assert.deepEqual(page.problems, []);
  } finally {
    await page.close();
  }
});

test("Connect Gmail still reaches Google's sign-in, and coming back works", async () => {
  const page = await open({ width: 390 });
  try {
    await page.standIn("https://accounts.google.com");
    await page.go("/app");
    await page.click(button("English"));
    await page.until("document.querySelector('textarea')");
    await ask(page, "IndiGo cancelled my flight on 20 December 2026 3 hours before departure. It was a 2 hour flight");
    await page.until("document.querySelector('form[action=\"/api/gmail/connect\"]')", "the Gmail form");
    await page.click("document.querySelector('form[action=\"/api/gmail/connect\"] button')");
    await page.until("document.title === 'stand-in'", "Google's address to open");
    const address = new URL(page.outside[0]);
    assert.equal(address.pathname, "/o/oauth2/v2/auth");
    assert.equal(address.searchParams.get("scope"), "https://www.googleapis.com/auth/gmail.compose");
    assert.equal(address.searchParams.get("code_challenge_method"), "S256");
    assert.deepEqual(page.problems, []);
    await page.go("/api/gmail/callback?error=access_denied&state=" + address.searchParams.get("state"));
    assert.equal(await page.js("location.pathname"), "/app");
    assert.deepEqual(page.problems, []);
  } finally {
    await page.close();
  }
});
