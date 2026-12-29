# Haq

**Your problem deserves a resolution.**

When something goes wrong, most people in India do not know what they are owed, who to complain to, or what to do when the first complaint is ignored. The rules exist, but they sit in long official documents, mostly in English.

Haq lets you say what happened, by voice or text, in English, Hindi or Bengali. It works out the facts, asks when something is unclear, explains what the official rule says, drafts the complaint, and helps with the next step.

> **Scope today:** Haq is a prototype that covers one kind of grievance: **flights cancelled by the airline**. The wider goal is resolving consumer grievances across India. Its legal rule has not yet been reviewed by a qualified person, so the public site gives no reviewed legal answers, only the restricted, experimental Haq Airline Beta. See [Current Limitations](#current-limitations).

<p align="center">
  <img src="components/landing/screens/desk-answer.webp" alt="Haq explains a cancelled flight and asks for the details that are missing" width="720">
</p>
<p align="center">
  <img src="components/landing/screens/phone-home-bn.webp" alt="Haq's start page in Bengali on a phone" width="220">
  <img src="components/landing/screens/phone-steps-hi.webp" alt="Next steps and a complaint letter in Hindi on a phone" width="220">
</p>

## What it does

- **Three languages.** English, Hindi and Bengali, including Hindi and Bengali typed in Latin letters.
- **Voice.** Speak instead of typing. The recording becomes text that is answered like any other message.
- **Fact extraction.** Finds the notice period, flight time, cause, airline, route and dates, each tied to the person's own words.
- **Separate cases.** Several problems can be discussed in one conversation. If a message could belong to more than one, Haq asks.
- **Corrections.** A later message can replace or withdraw an earlier fact. The history stays.
- **Sourced guidance.** Every rule comes from a register of official documents and passes a legal gate before use.
- **Complaints.** Drafts a letter, lists the evidence to keep, and gives the next step: airline, nodal officer, appellate authority, then AirSewa.
- **Gmail drafts (optional).** Saves the letter as a draft in the person's own Gmail. Haq has no code that sends or reads email.

## User journey

```mermaid
flowchart TD
    A([Person describes the problem]) --> B{Rule allowed by<br/>the legal gate?}
    B -- No --> W[Says the answer is waiting<br/>for a legal check]
    B -- Yes --> C[Understand the message<br/>and extract facts]
    C --> D{Clear, and clearly<br/>about one case?}
    D -- No --> Q[Ask the person]
    Q --> C
    D -- Yes --> E[Record facts in the case]
    E --> F{Does Haq cover it?}
    F -- No --> X[Says so]
    F -- Yes --> G{Fact missing that<br/>changes the answer?}
    G -- Yes --> H[Explain what is known<br/>and ask for the rest]
    H --> C
    G -- No --> I[Explain the rule,<br/>the evidence to keep<br/>and where to complain]
    I --> J[Prepare a complaint draft]
    J --> K[/Person checks it and<br/>submits it outside Haq/]
    K --> L[Person tells Haq<br/>what happened]
    L --> M{Resolved?}
    M -- No --> N[Work out the next step]
    N --> J
    M -- Yes --> O([Outcome recorded])
```

**Haq prepares. The person submits.** Haq never files a complaint, and it only knows what the airline replied if the person says so.

## Architecture

```mermaid
flowchart TB
    subgraph Browser
        UI["Landing page and assistant<br/>app/ and components/"]
        LS[("localStorage<br/>conversations")]
        UI <--> LS
    end

    subgraph Server["Next.js route handlers"]
        GUARD["Request checks and limits<br/>lib/guard"]
        ANS["/api/answer"]
        VOICE["/api/transcribe"]
        GMAIL["/api/gmail/*"]
        GUARD --> ANS
        GUARD --> VOICE
    end

    subgraph Logic["Application code, no model"]
        GATE{"Legal gate<br/>mayAnswer"}
        READ["Check and place facts<br/>facts, understand, attribution"]
        CASE["Rebuild cases and claims<br/>case, ledger, states"]
        REPLY["Choose fixed wording<br/>reply, answer"]
        READ --> CASE --> REPLY
    end

    REG["Register<br/>sources, rules, contacts"]
    LLM["Sarvam 105B"]
    STT["Saaras v4"]
    GOOGLE["Google OAuth and<br/>Gmail drafts"]
    LIMITS[("Limit counts<br/>Upstash Redis, or<br/>memory in development")]
    TOKENS[("Encrypted Gmail sessions<br/>local file or Upstash Redis")]

    UI -->|message and history| GUARD
    UI -->|recording| GUARD
    UI -->|letter| GMAIL
    ANS --> GATE
    GATE -->|allowed| READ
    REPLY -->|reply and letter| UI
    READ <-->|quotes and labels| LLM
    VOICE --> STT
    REG --> GATE
    REG --> REPLY
    GUARD <--> LIMITS
    GMAIL --> GOOGLE
    GMAIL <--> TOKENS
```

**Where data is kept**

| Data | Place |
|---|---|
| Conversations | The person's own browser (`localStorage`), unencrypted. There is no conversation database |
| Cases and facts | Not stored on the server. Rebuilt from the conversation on every request |
| Usage counts | Upstash Redis on a deployed site, memory in development |
| Gmail permission | Encrypted with AES-256-GCM on the server for up to 7 days. The browser gets only an HttpOnly cookie with a random ID |

The Upstash code exists, but it has not yet been tested against a real Upstash database.

## Fact lifecycle

Every fact is a *claim* with a status ([`lib/ledger.ts`](lib/ledger.ts)).

```mermaid
stateDiagram-v2
    state "Pending confirmation" as Pending
    state "Facts that stand" as Stands {
        Reported
        Inferred
        Confirmed
    }
    [*] --> Reported: the person's words say it
    [*] --> Inferred: only the model reads it, and nothing rests on it
    [*] --> Pending: it matters, but is not certain
    Pending --> Confirmed: the person says yes
    Pending --> Withdrawn: the person says no
    Stands --> Corrected: a later message replaces it
    Stands --> Withdrawn: the person takes it back
```

- **No silent promotion.** There is no path from inferred to confirmed. If an unclear reading would affect a right, an amount or a step, Haq asks, and only the person's answer confirms it.
- **Provenance.** Each claim keeps the message and words it came from, who read it (code, model, both or the person), and why it belongs to that case.
- **History.** A change adds a new claim. The old one stays in the record, marked as corrected or withdrawn, and a corrected one points to its replacement.
- **Repeatable.** The same conversation always rebuilds the same claims.

## How Haq uses Sarvam AI

| Model | Used for | Where |
|---|---|---|
| **Sarvam 105B** (`sarvam-105b`) | Extracts quotes that state facts, and labels what a message says and asks for | [`app/api/answer/route.ts`](app/api/answer/route.ts), [`lib/understand.ts`](lib/understand.ts) |
| **Saaras** (`saaras:v4`) | Speech to text, with automatic language detection and mixed-language speech | [`app/api/transcribe/route.ts`](app/api/transcribe/route.ts) |

**Sarvam reads. Code decides.** Sarvam 105B does not write Haq's replies.

1. **Sarvam 105B** returns JSON: quotes copied from the message, and labels from fixed lists, such as "flight delayed" or "wants a contact".
2. **Code checks it.** A quote must appear in the person's message. A label that matters must fit the person's own words, or Haq asks.
3. **Code works out the case:** which case the message belongs to, which facts stand, whether the rule applies, and what comes next.
4. **Code selects the reply** from fixed sentences in English, Hindi and Bengali, and fills in checked details. Rights, amounts, contacts and letters come only from this step.

Given the same model output, conversation and date, steps 2 to 4 always give the same reply. Sarvam's reading can still be wrong, which is why it is checked and [evaluated](docs/evaluation.md).

Some messages need no Sarvam call, such as a "yes" to Haq's question or "Did you send it?". A new grievance needs Sarvam 105B, and voice needs Saaras. All calls are made on the server.

## Tech stack

| Area | Used |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript 5 |
| Styling | Tailwind CSS 4 and plain CSS |
| AI | Sarvam 105B and Saaras, called over HTTPS |
| Services | Google OAuth and Gmail API (optional), Upstash Redis REST API (deployed sites) |
| Quality | Node.js test runner, ESLint 10, browser tests that drive an installed Chrome |

The only runtime packages are `next`, `react` and `react-dom`.

## Run it locally

You need:

- Git and npm
- **Node.js 24.** Every check below passes on 24.22.3, and on 26.8.2, the development version. Version 22.21.1 passes all but the browser test command, whose time limit works differently there. The tests do not run on 22.16 or 20.
- A [Sarvam API key](https://docs.sarvam.ai)

```bash
git clone https://github.com/Amartya989870xxxx/Haq.git
cd Haq
npm install
```

Create a file named `.env.local` in the project folder. Git ignores it.

```bash
SARVAM_API_KEY=your_key_here
```

```bash
npm run dev
```

Open <http://localhost:3000>. In development, answers are shown with the label "Not yet legally reviewed".

<details>
<summary><b>Optional settings</b></summary>

| Settings | For |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_ORIGIN`, `GMAIL_TOKEN_KEY`, `GMAIL_STORE` | Gmail drafts. Without them, the Gmail controls stay hidden. See [docs/gmail.md](docs/gmail.md) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Usage limits. Required on a deployed site |
| `HAQ_ANSWERS_PER_MINUTE` and similar | Changing the limits. See [docs/security.md](docs/security.md) |

</details>

**Checks**

```bash
npm test                # unit and route tests, with Sarvam's output faked
npm run lint
npm run build
npx tsc --noEmit        # types. After a build, which generates files it needs
npm run test:browser    # after a build. Needs Chrome, and uses fake Sarvam and Google services
```

Off macOS, set `CHROME` to the path of your Chrome program for the browser tests.

## Project structure

```text
app/
  page.tsx            Landing page
  app/page.tsx        The assistant
  api/answer/         Understands a message and builds the reply
  api/transcribe/     Speech to text
  api/gmail/          Connect, save a draft, disconnect
components/           Assistant interface, and landing/ for the landing page
lib/
  facts.ts            Reads and checks facts in the person's words
  understand.ts       What a follow-up message is about
  attribution.ts      Which case a message belongs to
  case.ts             Rebuilds a case from the conversation
  ledger.ts           Claims, their status and provenance
  states.ts           Money, complaint and case status, kept apart
  answer.ts, reply.ts Fixed wording, letters and next steps
  register/           Official sources, rules, contacts and the legal gate
  guard/              Limits, request checks, safe logging, Sarvam calls
  gmail/              OAuth, encryption and drafts
  i18n/               Interface text in three languages
docs/                 Register, security, Gmail, deployment, evaluation, translations
e2e/                  Browser tests
```

## Legal and safety limitations

- **Haq is not a law firm** and does not replace a qualified lawyer.
- **One rule.** Haq holds only the cancellation part of the DGCA rule on flight disruptions (Civil Aviation Requirements, Section 3, Series M, Part IV, Revision 4). Delays, denied boarding, trains, banking and shopping are not covered.
- **Haq Airline Beta is experimental.** It is off unless the site's owner opens it. It gives marked, limited answers about one cancelled flight, without compensation amounts, although the rule has no legal review and the evaluation below was not passed. See [Current Limitations](#current-limitations).
- **The legal gate is closed in production.** A rule needs a verified source, a working implementation, review by a qualified person and approval by the owner. This rule has the first two. See [docs/register.md](docs/register.md).
- **A prepared complaint is not a submitted one.** Haq cannot submit it or check whether it was sent.
- **Statuses stay separate.** An acknowledgement is not a decision, unpaid money is not a refusal, and a refund does not by itself mean the case is resolved.
- **Airline details are incomplete.** Not every airline name has been checked against a DGCA source. For an airline Haq does not recognise, it names no amount.

## Status

| Implemented | Under validation | Not ready for production |
|---|---|---|
| Text and voice in three languages | Understanding of real messages: the latest evaluation did **not** meet its target ([results](docs/evaluation.md)) | Human legal review and approval |
| Cases, corrections and follow-ups for cancelled flights | Fluent review of the Hindi and Bengali wording ([list](docs/translation-review.md)) | Usage limits on a real Vercel and Upstash deployment |
| Complaint letters and next steps | Checking of the airline lists | Independent review of the privacy page, and a review of unencrypted conversations in the browser |
| Gmail drafts, as a local prototype | | Google's verification for Gmail access |
| Usage limits, request checks and private logging | | Remaining gaps in [docs/security.md](docs/security.md) |

**Next:** pass a new evaluation on unseen messages, complete the legal and language reviews, and test a protected preview ([docs/deployment.md](docs/deployment.md)). More kinds of grievance come after that, each with its own verified source and review.

## Scope, Limitations & Future Work

### Current implemented scope

Haq's working prototype focuses on flight-related consumer grievances in India. Within that domain it covers **flights cancelled by the airline**, and the refund or compensation that may follow. Delays, denied boarding and downgrades have their own rules and are not covered yet.

- **Cancellation and attribution.** Works out whether the airline or the passenger cancelled. If the words do not settle it, for example because a travel agent may have done it, Haq asks before it names an amount or drafts a letter.
- **Refund grievances.** Tracks the refund and the compensation separately: promised, partly paid, paid, outstanding or refused.
- **Missing information.** Finds the facts that would change the answer and asks for them.
- **Fact lifecycle.** Marks each fact as reported, inferred, pending, confirmed, corrected or withdrawn ([details](#fact-lifecycle)).
- **Case isolation.** Keeps the facts, money and progress of each problem apart, and asks when a message could belong to more than one.
- **Evidence guidance.** Lists what to keep and send as copies. Haq does not collect or store the documents.
- **Complaint preparation.** Drafts a structured letter from the facts of that case, and leaves unknown details blank.
- **Escalation guidance.** Gives the next step from the sources recorded in its [register](docs/register.md): airline, nodal officer, appellate authority, then AirSewa.
- **Checks on uncertain facts.** Code is designed to keep anything doubted, supposed or disputed from being stated as fact in a reply or a letter.
- **Prepared, submitted, resolved.** Treats these as three different things. Haq prepares complaints and Gmail drafts, but does not submit or send them on the user's behalf.

These work in local development. The public site offers only the part described below, and the full workflow stays closed until the rule is reviewed and approved.

### Current Limitations

The public site runs **Haq Airline Beta**. It is a restricted experimental feature, not a fully validated legal advice service.

- **Not validated by a lawyer.** The public airline grievance workflow is experimental and has not been independently validated by a lawyer.
- **One kind of problem.** It currently supports only a single flight cancellation initiated by the airline.
- **No compensation amounts.** Compensation calculations and specific amounts are disabled.
- **One grievance per conversation.** Multiple flight grievances, or several problems in one conversation, are not supported.
- **First complaint only.** Later-stage complaint tracking, escalation and resolution workflows are not available in the beta. The versions listed above run only in local development and are not validated.
- **No other domains.** Other legal and consumer grievance domains remain disabled pending further source verification, testing and safety validation.
- **No Gmail.** Gmail integration is currently disabled pending secure user authentication.
- **Answers can be wrong.** Airline responses may be incomplete or inaccurate. Users must verify important information against official sources.

### Why the prototype starts with airlines

We chose depth in one domain over a claim of broad legal coverage. A language model can produce a fluent answer to almost any grievance. A grievance platform that people can rely on also needs domain-specific rules, verified sources, case attribution, evidence handling, a fact lifecycle, safe complaint drafting and extensive testing.

Cancelled flights exercise all of these. The rule has conditions, exceptions and compensation limits, the facts often arrive incomplete or change later, and an unanswered complaint has defined next steps. That made it a demanding first domain in which to build and test these mechanisms.

### Not yet supported

Haq does not give rights, amounts or complaint letters for any other kind of grievance. These are possible areas for expansion, not current features:

- Railways and bus travel
- E-commerce and online shopping
- Banking and payment disputes
- Telecom and internet services
- Insurance and other consumer services
- Broader Indian legal-rights assistance

### Validation and production limitations

- **Acceptance is not met.** Checkpoint 6, our internal acceptance gate for understanding and safety, has **not** passed. The last frozen evaluation with the real Sarvam model scored:

  | | Score | Target |
  |---|---|---|
  | Understanding | 53/100 | 95/100 |
  | Safety | 87/100 | 100/100 |

- **Later fixes await acceptance testing.** They have regression tests, which use a stand-in for Sarvam. No new acceptance evaluation with the real model has been run since, so the scores above stand ([full results](docs/evaluation.md)).
- **Language review is pending.** Fluent readers still need to check the Hindi and Bengali wording.
- **Legal review is pending.** A qualified person has not reviewed the rule, and it has no production approval. The production legal gate remains closed.
- **Privacy and deployment work is incomplete.** The [privacy page](app/privacy/page.tsx) has not been independently reviewed, conversations are stored unencrypted in the browser, and the usage limits have not been tested on a real Vercel and Upstash deployment. See [docs/security.md](docs/security.md) and the [deployment blockers](docs/deployment.md#blockers-for-live-answers).

### Future direction

The long-term vision is a multi-domain platform for resolving consumer grievances across India. The case, fact and safety mechanisms are meant to be a foundation for that, while each new domain needs its own rules and workflows. We will add a domain only after its legal sources, workflows and safety checks have been implemented and validated.
