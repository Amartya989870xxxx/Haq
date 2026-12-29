# Security

What protects the answer and voice routes, and what does not yet. Code: `lib/guard/`, `lib/redis.ts`, `next.config.ts`. Gmail is in `gmail.md`.

## Usage limits

| Setting | Default | Counts |
|---|---|---|
| `HAQ_ANSWERS_PER_MINUTE` | 10 | Messages, per visitor |
| `HAQ_ANSWERS_PER_DAY` | 100 | Messages, per visitor |
| `HAQ_ANSWERS_PER_DAY_EVERYONE` | 2000 | Messages, everyone together |
| `HAQ_VOICE_PER_MINUTE` | 5 | Recordings, per visitor |
| `HAQ_VOICE_PER_DAY` | 40 | Recordings, per visitor |
| `HAQ_VOICE_PER_DAY_EVERYONE` | 500 | Recordings, everyone together |

- `0` turns a feature off. A value that is not a whole number stops the feature too.
- A "day" is 24 hours from the first use, not a calendar day.
- A place is taken before Sarvam is called and is not given back if the call fails. A refused request takes no place.
- All three counts are checked and raised in one Redis script, so requests that arrive together cannot pass a limit.
- A visitor is an internet address (IPv4, or a /64 block of IPv6). Redis holds only a keyed hash of it, for at most 24 hours.

**On a real site these are required:** `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. If they are missing, wrong or not answering within 3 seconds, both routes answer 503 and Sarvam is not called. Nothing falls back to memory.

`npm run dev` counts in memory. To try a production build on your own computer, set `HAQ_LIMIT_STORE=memory`. It works only at a localhost address, and never on Vercel.

**Only Vercel is supported.** Vercel replaces `x-forwarded-for` with the real address. On another host the header could be forged, so it is ignored and all visitors share one count.

## Spending

One answer makes 1 to 3 Sarvam calls, and at most 6 if a try has to be repeated. A message about several problems is read part by part: up to 6 calls for three parts, and 12 if each has to be repeated. More than three parts make none, and Haq asks for one message each. A recording makes 1.

| Sarvam says | Haq |
|---|---|
| 402, or budget used up; 401 or 403 | Stops. 503, "cannot answer new questions right now" |
| 429, 5xx, no reply, an unreadable reply | Answers: one more try, after 1.5 seconds or the time Sarvam asks for. If that is over 5 seconds, stops. Voice: no second try |
| Any other refusal | Stops |

The page never tries again by itself. The person's text or recording stays, with a button.

These limits cap the number of calls. Also set a budget or alert in the Sarvam dashboard.

## Requests

- **Origin:** a POST must come from a page on the same address (`Origin` and `Sec-Fetch-Site`). This stops other websites using a visitor's browser. It does not stop a program, which can write any header. The limits do that.
- **Size:** 1 MB for a message with its history, 2 MB for a recording, 64 KB for a Gmail draft. Reading stops at the limit, whatever `Content-Length` says.
- **History:** at most 60 earlier messages of 1,000 characters. Only fixed fields are accepted, and the rights are worked out again from the person's words. Of these, Sarvam gets a shortened summary.

## Logs

Only a fixed text or the name of an error's class is logged, for example `Haq answer: Sarvam busy (429)`. Messages, transcripts, letters, recordings, Sarvam's replies, addresses and keys are never logged. Use `logProblem` in `lib/guard/log.ts`, and never `console.error(err)`: error texts can quote what the person wrote.

## Headers

Set for every page in `next.config.ts`: Content-Security-Policy, no framing, no MIME guessing, HSTS, and a Permissions-Policy that allows only the microphone.

Three choices are deliberate. `frame-src` allows only `drive.google.com`, for the video on `/demo`; opening that page connects the browser to Google. `form-action` allows `accounts.google.com`, because "Connect Gmail" is a form that ends there. `script-src` allows inline scripts, because the pages are built in advance; the policy therefore limits where an injected script could send data, but would not stop it running.

## Known gaps

What blocks a public link is in `deployment.md`.

- Visitors behind one address share its limits. Many Indian mobile networks put many people behind one address, so real people may be refused. Watch the 429 rate and raise the limits if needed.
- Someone with many addresses can use up the daily total for everyone. Bot protection at the host is the next step if that happens.
- The Gmail routes have no usage limits.
- Some deliberately odd text is slow to read. A message of 1,000 characters made only of repeated digits and commas takes about 47 ms in `readDoer` (`lib/facts.ts`), where it took about 1 ms before doubt was checked. A history of 60 such messages took 3.8 seconds on a developer's computer, which would keep one server busy. Ordinary messages are not noticeably affected. In production this code is not reached while the legal gate is closed. **Fix it before the gate opens**, without weakening the check for doubt.
- Redis was tested with a real Redis on a developer's computer and a stand-in for Upstash's HTTPS API, not with an Upstash database.
- Conversations are kept unencrypted in the person's own browser. Anyone using that browser can read them.
- The person's message is sent to Sarvam. `/privacy` says so. Nobody has reviewed that page independently.
