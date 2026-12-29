# Deployment

**Only the demonstration is ready for a public link.** Live legal answers are not, and the legal gate keeps them closed. This page says what the public site is, how to publish and check it, and what still blocks live answers.

## The public demo

One Vercel project, connected to the `main` branch, with **no environment variables**. It needs no Sarvam, Google or Upstash secret, no database and no other host.

| Page | What a visitor gets |
|---|---|
| `/` | The landing page. It calls Haq a prototype and links to the demo. Phones get the splash, then `/app` |
| `/demo` | The video, and three prerecorded cases in English, Hindi and Bengali. A static page |
| `/privacy` | What the code does with a person's words. A static page |
| `/app` | The real app with live answers closed. Every message gets "This answer is waiting for a legal check", with a link to the demo |

**How the cases are made.** `lib/demo/record.mjs` sends invented messages through Haq's own answer route on a developer's computer and saves the replies in `lib/demo/cases.json`. Sarvam is not called: what it would pick out of each message is written by hand in that file, and the page says so. The airline is invented, so Haq names no amount and no contact. `lib/demo/demo.test.mjs` records again and fails if the saved replies are no longer what the code answers.

**What `/demo` never does.** It calls no Haq route, no rule and no model, and it reads no setting. The letters have no copy or Gmail button. `mayAnswer` and the answer route do not know that the demo exists.

**The video** is played by Google Drive. Its link is `DEMO_VIDEO_URL` in `lib/demo/video.ts`. The file must stay shared as "Anyone with the link". If the link is empty, the page says that the video is not there yet.

### Publishing it

1. Push the reviewed commit to `main`. From step 2 on, every push to `main` changes the public site.
2. In Vercel, import the GitHub repository as a new project. Keep the detected Next.js settings and the root folder. **Add no environment variables**, and do not paste in `.env.local`.
3. Share the production address shown under Domains. Addresses of single deployments may ask for a Vercel sign-in.

### Checking it

In a private window, on the production address:

1. `/demo` and `/privacy` open directly, also on a phone. The video plays without a Google sign-in, and all three cases open.
2. In the browser's network list, `/demo` makes no request to `/api/` or to Sarvam.
3. In `/app`, "IndiGo cancelled my flight 3 hours before departure" gets "This answer is waiting for a legal check", and nothing about what is owed.
4. Speaking gives an error message, and Gmail is shown as currently unavailable, with no way to connect.

### Known limits

- Without a speech service, the microphone button is there, but a recording only gets the message that voice is unavailable.
- If voice, Gmail or live answers are ever switched on, read `/privacy` and the landing page's FAQ again first.
- Google Drive can limit how often a file is played. The page also links to the video itself.
- The Hindi and Bengali wording has not been checked by a fluent reader.

## Blockers for live answers

Each needs evidence, not only code. Remove a row only when its "Done when" is true.

| # | Blocker | Done when |
|---|---|---|
| 1 | Upstash and the usage limits have never run on Vercel | On the real deployment: a limit refuses with 429, a second visitor is not affected, and with a wrong Upstash token both routes answer 503 |
| 2 | The production legal gate is closed | A qualified person has signed the current version of the rule, and the owner has approved it (`register.md`). No setting may stand in for this |
| 3 | The privacy page has not been reviewed, and neither have saved conversations | Someone qualified has checked `/privacy` against the code. Someone has decided how long conversations stay there, and how to delete them all |
| 4 | The gaps in `security.md` | Each is fixed, or accepted in writing by the owner |

**Haq Airline Beta is an exception the owner can choose, not a way past this list.** `HAQ_AIRLINE_BETA=on` opens limited, marked, experimental answers with blockers 2 and 3 still open. See `register.md`. It sends typed messages to Sarvam and uses the limits `HAQ_ANSWERS_PER_MINUTE`, `HAQ_ANSWERS_PER_DAY` and `HAQ_ANSWERS_PER_DAY_EVERYONE`. A setting counts only from the next deployment. To close the beta, remove it and deploy again.

## What works without the legal gate

This is the same on the public site and in previews. On Vercel the gate is closed in both, and `HAQ_UNREVIEWED_RULES` and `HAQ_LIMIT_STORE` do nothing there.

| Part | On Vercel | For outside testers |
|---|---|---|
| Landing page, language choice, guided tour with its sample answer | Works. No model is called, and the sample names no amount | Safe |
| Typing a message | Every message gets "This answer is waiting for a legal check". Sarvam is not called | Safe |
| Conversation list: rename, delete, switch | Works, in that browser only | Safe, with invented details only |
| Speaking | Refused without Upstash and a Sarvam key. With both, it is written down, then waits for the legal check like a typed message | Only after blocker 1 is tested. The recording goes to Sarvam, so tell testers first |
| Flight answers, amounts, letters, contacts | Never shown | Restricted: blocker 2 |
| Gmail | Hidden, because its settings are left out | Restricted: Google allows only listed test users, and the preview address changes |

## A protected preview

Only for testing voice and the usage limits (blocker 1). The public demo does not need it.

1. Create a separate Vercel project for this folder. Do not connect it to GitHub, so that its secrets never reach the public site.
2. Deploy with `vercel deploy`, never `--prod`. Set no Gmail settings.
3. Turn on Vercel Authentication for all deployments.
4. Open the address in a private window. It must ask for a Vercel sign-in. Do this **before** sending it to anyone.
5. For voice: add `SARVAM_API_KEY`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to the Preview environment only, with low limits (for example `HAQ_VOICE_PER_DAY_EVERYONE=50`). Then test blocker 1.
6. Share with one Vercel shareable link. Anyone who has the link can open the preview. Revoke it after the event.
