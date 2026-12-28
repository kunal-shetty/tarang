# Architecture

One Cloudflare Worker serves the website and the backend. The Android app and Sarvam Cowork use the same backend. There is no database of messages: the only thing kept is a count of the day's use.

```mermaid
flowchart LR
  subgraph Phone
    N[Notifications] --> F[Privacy filter] --> S[Stories on the phone]
  end
  S -->|only when you ask| W[Tarang Worker]
  B[Website] --> W
  C[Sarvam Cowork] -->|connector| W
  W --> L[Limits per minute and per day]
  L --> A[Sarvam]
```

## A bulletin

```mermaid
flowchart TD
  M[Messages] --> R[Prism ranks them]
  M --> T[Sarvam Translate gives the meaning of Indian scripts]
  R --> D
  T --> D[Two drafts by Sarvam 105B, one by Gemma]
  D --> A[Code checks the alphabet and the shape]
  A --> G[Language detection]
  G --> P[Prism scores every news line against its message]
  P --> W[The draft with the strongest weakest line wins]
  W --> X[Lines under 30% are dropped]
  X --> S[Each line is signed]
  S --> V[Bulbul reads one line at a time]
```

The code is in [`bulletin.ts`](../backend/src/bulletin.ts). A line that has not been signed by the server in the last 30 minutes cannot be spoken ([`signature.ts`](../backend/src/signature.ts)).

## A reply and a calendar entry

```mermaid
flowchart TD
  M[One message] --> D[Two drafts by Sarvam 105B]
  D --> K{An order to the AI?}
  K -->|yes| N[Nothing is offered]
  K -->|no| A[Code checks the alphabet, and that the time is in the message]
  A --> P[Prism scores each reply and entry]
  P -->|under 50%| N
  P -->|50% or more| Y[Shown to you]
  Y --> S[You press send or save]
```

The bar is higher than for news because these words go out in your name. The code is in [`act.ts`](../backend/src/act.ts).

## A phone call

```mermaid
flowchart TD
  M[One message and your first name] --> D[Tara's words are written and signed]
  D --> Y[Shown to you]
  Y -->|you add the number and the code, and press Ring them| C[Sarvam places the call]
  C --> R[The website asks for the result every 4 seconds, for up to 5 minutes]
  R --> A[The answer, with the person's exact words]
```

Real calls are not on the live site yet, because none has been tested on a real phone. The panel is in [`phone.js`](../backend/web/phone.js), and the server side is in [Calls](voice-agent-calls.md). The practice call in [`practice.js`](../backend/web/practice.js) is written by hand and never leaves the page.

## Why it is built this way

| Choice | Reason |
|---|---|
| Several drafts instead of one | There is something to compare, and Tara still goes on air if one model fails |
| The weakest line decides | An average hides one wrong line behind four good ones |
| Prism scores, and code decides | The limits are numbers in the code that anyone can read and test |
| Code checks times and alphabets | It costs nothing and does not share the models' blind spots |
| One line is voiced at a time | The first line plays while the rest are being made |
| The phone filters before saving | A bank message that never leaves the phone cannot leak from a server |

What this does not solve is in [Known limits](limits.md). Every route is listed in [`index.ts`](../backend/src/index.ts).
