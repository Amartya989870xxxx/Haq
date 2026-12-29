# Deployment

**Haq is not ready for a public link.** This page lists what blocks one, and what a protected preview may show.

## Blockers

Each needs evidence, not only code. Remove a row only when its "Done when" is true.

| # | Blocker | Done when |
|---|---|---|
| 1 | Upstash and the usage limits have never run on Vercel | On the real deployment: a limit refuses with 429, a second visitor is not affected, and with a wrong Upstash token both routes answer 503 |
| 2 | The production legal gate is closed | A qualified person has signed the current version of the rule, and the owner has approved it (`register.md`). No setting may stand in for this |
| 3 | No privacy notice, and saved conversations have not been reviewed | A notice says what is sent to Sarvam and Google and what stays in the browser. Someone has decided how long conversations stay there, and how to delete them all |
| 4 | The gaps in `security.md` | Each is fixed, or accepted in writing by the owner |
| 5 | Slow reading of deliberately odd text (`security.md`). It must be fixed before the legal gate opens | The slowest history of 60 messages is measured again and no longer holds up the server, and every test for doubted facts still passes |

## What a preview shows

On Vercel the gate is closed in previews too, and `HAQ_UNREVIEWED_RULES` and `HAQ_LIMIT_STORE` do nothing there.

| Part | On a preview | For outside testers |
|---|---|---|
| Landing page, language choice, guided tour with its sample answer | Works. No model is called, and the sample names no amount | Safe |
| Typing a message | Every message gets "This answer is waiting for a legal check". Sarvam is not called | Safe |
| Conversation list: rename, delete, switch | Works, in that browser only | Safe, with invented details only |
| Speaking | Refused without Upstash and a Sarvam key. With both, it is written down, then waits for the legal check like a typed message | Only after blocker 1 is tested. The recording goes to Sarvam, so tell testers first |
| Flight answers, amounts, letters, contacts | Never shown | Restricted: blocker 2 |
| Gmail | Hidden, because its settings are left out | Restricted: Google allows only listed test users, and the preview address changes |

## Making the preview

1. Create a new Vercel project for this folder. Do not connect it to GitHub: a push to `main` would then make a public production deployment.
2. Deploy with `vercel deploy`, never `--prod`. Set no Gmail settings.
3. Turn on Vercel Authentication for all deployments.
4. Open the address in a private window. It must ask for a Vercel sign-in. Do this **before** sending it to anyone.
5. For voice: add `SARVAM_API_KEY`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to the Preview environment only, with low limits (for example `HAQ_VOICE_PER_DAY_EVERYONE=50`). Then test blocker 1.
6. Share with one Vercel shareable link. Anyone who has the link can open the preview. Revoke it after the event.

## Proposed demo mode (not built)

A real message can only get "waiting for a legal check" on a preview, so a visitor cannot see what Haq does. A demo could show it without opening the gate:

- Three fixed, invented cases to pick from, in English, Hindi and Bengali: a cancelled flight, a follow-up asking for the next step, and a message Haq does not cover.
- The answers are written in advance and stored as files, like the tour's sample. Nothing is typed, and no model or rule is called, so it cannot answer about someone's real case.
- A label stays on screen: "Demo with an invented case. Not checked by a lawyer. Not legal advice."
- An invented airline, no amounts, no real contacts, no Gmail button, and no copy button on the letter.
- `mayAnswer` and the answer route do not change. A test checks that the demo never calls them.
