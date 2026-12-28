# Gmail drafts

Haq can save a complaint as a **draft** in the person's own Gmail. It never sends or reads email. The person checks the draft, edits it and sends it in Gmail.

**Status: local prototype. A successful local sign-in does not make this ready for production.** See "Before production".

## Settings

Put these in `.env.local` (ignored by Git). Restart `npm run dev` after changing them. Without them, every Gmail control stays hidden.

```
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
APP_ORIGIN=http://localhost:3000
GMAIL_TOKEN_KEY=
GMAIL_STORE=local
```

- `GMAIL_TOKEN_KEY` comes from `openssl rand -base64 32`. Use a different one in each environment. Changing it disconnects everyone.
- `APP_ORIGIN` has no path and no final slash. The callback is always `APP_ORIGIN` + `/api/gmail/callback`, and Google must have exactly the same address.
- Production uses `GMAIL_STORE=redis`, an https `APP_ORIGIN`, `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

If Gmail stays hidden with the settings in place, the server log says which one is wrong, without showing its value.

## Storage

| | Local | Production |
|---|---|---|
| Code | `lib/gmail/store/local-file.ts` | `lib/gmail/store/redis.ts` |
| Place | `~/.haq/gmail-store.json` (file 0600, folder 0700) | Upstash Redis over https |
| Runs on Vercel | Refuses | Yes |

There is no fallback between them. In both, records are encrypted with AES-256-GCM before they are stored, record names contain only a hash of the session ID, and sessions end after 7 days. The browser gets a random ID in an HttpOnly cookie and never a token.

Locally, the key and the file are on the same computer. Encryption protects a copied file, not a computer someone else controls. To reset, press "Disconnect Gmail" or delete `~/.haq`.

## Sign-in

Authorization code flow with a single-use `state` and PKCE S256. The verifier is always sent. If Google rejects it, sign-in fails; nothing retries without it.

To check that the real Google enforces PKCE, stop `npm run dev` and run:

```
node --env-file=.env.local scripts/check-pkce.mjs
```

It sends a wrong verifier on purpose. `PASS` means Google refused it.

## Recipient addresses

"To" is only ever the first complaint step in `lib/register/contacts.ts` (see `register.md`). Some airlines take first complaints only on their website. For them, and for airlines not listed, "To" stays empty. For the first group the page links to the airline's support page instead of offering a draft.

## Before production

- `gmail.compose` is a **restricted** Google scope. A public app needs Google's OAuth verification for restricted scopes.
- Google can also require a **security assessment** when restricted data is stored on or passes through a server. Haq's server stores the permission and passes the letter on, so expect this, and allow time and cost for it.
- The scope also allows sending. Google's consent screen says so, although Haq has no code that sends.
- While the Google project is in **Testing**, only listed test users (up to 100) can connect, and access ends after 7 days.
- Verification needs a public privacy policy and a verified domain. Haq has neither yet.
- The Redis store has been tested only against a fake. Test it against a real database first.
- The Gmail routes have no usage limits. The answer and voice routes do (see `security.md`).
- Use a separate OAuth client for production, on one fixed domain. Preview deployments have changing addresses and will not work.

## Tests

```
node --test lib/gmail/gmail.test.mjs
```

Google and Redis are faked there. After changing a route, also check that `npm run build` marks every `/api/gmail/*` route with `ƒ`. A `○` means its answer was fixed at build time, and sign-in would break.
