// Loaded into the test server only. Stands in for Sarvam and Google, so browser tests cost nothing
// and touch no real account. Any other outside address is blocked.
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url ?? input);
  if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url)) return realFetch(input, init);
  if (url.includes("speech-to-text")) return Response.json({ transcript: "My flight was cancelled", language_code: "en-IN" });
  if (url.includes("sarvam")) {
    const [system, user] = JSON.parse(init.body).messages;
    const reply = system.content.includes('"happened"')
      ? { case: "1", problemQuote: null, happened: "not_said", wants: "nothing_specific", status: "not_said", statusQuote: null }
      : {
          cancelledBy: /cancel/i.test(user.content) ? "airline" : null,
          noticeQuote: user.content.match(/\d+ (hours|days) before/)?.[0] ?? null,
          durationQuote: user.content.match(/\d+ (minute|hour) flight/)?.[0] ?? null,
        };
    return Response.json({ choices: [{ message: { content: JSON.stringify(reply) } }] });
  }
  throw new Error(`blocked in tests: ${url}`);
};
