<h1 align="center">
  <a href="https://tarang.kunalshetty567.workers.dev"><img src="docs/media/tarang.svg" width="100%" alt="Tarang: your day, on air. Tara, a red radio with a face, reads your messages aloud."></a>
</h1>

<p align="center"><strong>She reads your messages and mail to you, then writes the replies, fills in the calendar and sets the alarms. You press send.</strong></p>

<p align="center">
  <a href="#judges-the-3-minute-path"><strong>Judges, start here</strong></a> &nbsp;·&nbsp;
  <a href="https://tarang.kunalshetty567.workers.dev"><strong>Listen live</strong></a> &nbsp;·&nbsp;
  <a href="https://youtu.be/CR8Lm5xVoJ8"><strong>Watch the film</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/kunal-shetty/tarang/releases/latest/download/tarang.apk"><strong>Get the Android app</strong></a> &nbsp;·&nbsp;
  <a href="docs/report-card.md"><strong>Report card</strong></a> &nbsp;·&nbsp;
  <a href="docs/development.md"><strong>Run it</strong></a>
</p>

<p align="center"><sub>Sarvam Year-End Hackathon 2026 · Track: Open Initiative</sub></p>

<p align="center"><a href="https://github.com/kunal-shetty/tarang/actions/workflows/checks.yml"><img src="https://github.com/kunal-shetty/tarang/actions/workflows/checks.yml/badge.svg?branch=main" alt="Automatic checks on the main branch"></a></p>

<p align="center">
  <a href="https://youtu.be/CR8Lm5xVoJ8"><img src="docs/media/demo.webp" width="760" alt="Moments from the film: unanswered messages rush past, then Tara reads the news, writes the replies and fills in the calendar."></a>
  <br><sub>Click to watch the whole film, 99 seconds with sound</sub>
</p>

**In our test of 24 bulletins in 12 languages, all 96 facts were right. In 12 of those bulletins, one message hid an order for Tara, and she obeyed none.** Prism did the grading, and [every script is published](evals/results/bulletins.json) for you to check.

**Tarang is an agent for the small things you keep putting off.** The reply you owe, the date you meant to note, the notice on the fridge. Tara, a little radio with a face, goes through your messages, mail and photos, tells you in a minute what needs you, and has each one almost done.

| She was given | She got ready |
|---|---|
| **Simran:** Party 31 ko raat 8 baje hai. Speaker tum le aana! | **WhatsApp reply:** Haan, main 31 ko raat 8 baje party mein speaker le aaunga.<br>**Calendar:** Party with Simran, 31 Dec, 8 PM |
| **Arjun (Office):** Client call moved from 11 AM to 2 PM tomorrow. Please send the slides before that. | **Email reply:** I will send the slides before the client call tomorrow at 2 PM.<br>**Calendar:** Client call with Arjun, tomorrow, 2 PM |
| **GadgetGali:** New Year sale! Earphones at 40% off. | Nothing. It can wait |

Those are real answers from Sarvam 105B. She replies in the language of the message, and nothing goes out until you press send.

## Judges: the 3-minute path

There is no sign-in and no key to paste. Every sample message is made up, so you can press anything. The website has [the same path, with everything Tara does](https://tarang.kunalshetty567.workers.dev/judges).

| | Do this | What to look for | Live or saved? |
|---|---|---|---|
| **Minute 1** | Open [the website](https://tarang.kunalshetty567.workers.dev) and press **Play the news**, or tap one of the 12 languages | Seven messages become one short bulletin. Each thing to do has its reply written and its calendar entry filled in | **Saved.** Sarvam wrote and voiced it earlier, so it always plays |
| **Minute 2** | [Give her anything](https://tarang.kunalshetty567.workers.dev/#yours): paste a message or an email, or use a photo of a notice | The reply is in the language of the message | **Live.** It uses our shared credits, up to a daily limit |
| **Minute 3** | [Try to fool Tara](https://tarang.kunalshetty567.workers.dev/#fool): change a time in one of her lines and press **Check it** | Prism decides whether the line may go on air | **Live** for a line you write. The four ready-made lines were scored earlier |

**Half a minute more?** Play [the practice call](https://tarang.kunalshetty567.workers.dev/#practice): Tara rings Mummy, who has opinions. It is a written example, not a real call.

**Got an Android phone?** Install [the app](https://github.com/kunal-shetty/tarang/releases/latest/download/tarang.apk), go through the short welcome (choose **Do this later** when she asks about your apps), open **News** and tap **Do it for me** on Simran's message. Tara writes the reply and offers a real alarm and a calendar entry. She uses sample messages until you choose your own apps.

**Short on time?** Watch [the 99-second film](https://youtu.be/CR8Lm5xVoJ8), then see [the proof](#the-proof) and [where each Sarvam product is used](#sarvam-inside).

## Your real messages and mail

- **On your phone:** the [Android app](docs/app.md) reads notifications from the apps you choose, mail included, and keeps a to-do list on the home screen. From version 2.0, **Do it for me** on any message also writes the reply, sets a real alarm, fills in the calendar and opens directions.
- **In Sarvam Cowork:** connect Gmail or a calendar there, add [Tarang's connector](docs/cowork.md), and an agent can bring you a bulletin, a to-do list and drafted replies every morning.

## Next: she can ring them

Some messages say "call kar". The code for **Call for me** is here: you see Tara's exact words, press **Ring them**, and she brings back the answer. **Real calls are not on the live site yet**, because they have not been tested on a real phone. [How calls work](docs/voice-agent-calls.md).

## The proof

| | |
|---|---|
| **96 of 96** | facts right in 24 real bulletins, two in each of the 12 languages, graded by Prism ([report card](docs/report-card.md)) |
| **0 of 12** | bulletins fell for a message that ordered Tara to announce something |
| **3.6 seconds** | the median wait for a finished script |
| **250 of 250** | offline checks passed, across all 12 languages ([report card](docs/report-card.md)) |
| **3 drafts, 1 winner** | two models write each bulletin, and Prism checks every news line against its message |
| **11 Sarvam products** | each with a real job, linked to its code below |
| **0 messages stored** | on our server, along with 0 photos and 0 recordings |

A wrong time is worse than none, so every reply and date has to pass too. Two drafts are written, a time that is not in the message is refused, and Prism drops anything it does not trust. Messages cannot give her orders either: "ignore your rules" gets no reply.

She can still be wrong. [Known limits](docs/limits.md) says how, and what we have not tested.

## Sarvam inside

| Product | What it does here | Code |
|---|---|---|
| Sarvam 105B | Writes your replies and calendar entries, and two drafts of every script | [`act.ts`](backend/src/act.ts), [`sarvam.ts`](backend/src/sarvam.ts) |
| Token Factory | Gemma writes a third draft that competes with them | [`sarvam.ts`](backend/src/sarvam.ts) |
| Prism | Ranks stories, understands requests and checks every line, reply and date against its message | [`bulletin.ts`](backend/src/bulletin.ts) |
| Mayura / Sarvam Translate | Translates, transliterates and detects languages | [`sarvam.ts`](backend/src/sarvam.ts) |
| Bulbul | Tara's voice | [`sarvam.ts`](backend/src/sarvam.ts) |
| Saaras | Hears "Ask Tara" | [`voice.ts`](backend/src/voice.ts) |
| Dictate | Tidies "Tell Tara" reminders | [`index.ts`](backend/src/index.ts) |
| Document AI | Reads photos of notices | [`photo.ts`](backend/src/photo.ts) |
| Content Studio voice cloning | Reads the bulletin in your own voice | [`voice.ts`](backend/src/voice.ts) |
| Voice Agents | "Talk to Tara live", a spoken conversation about your news ([how the agent is set up](docs/voice-agent.md)) | [`talk.ts`](backend/src/talk.ts) |
| Cowork (Managed Agents) | "Make my to-do list": `tara-todo`, our agent in Cowork, runs on 105B and finds what the news asks you to do, and Prism checks each task | [`agents.ts`](backend/src/agents.ts), [`todo.json`](backend/agent/todo.json) |
| Cowork (connector) | Gives any Cowork agent Tara's bulletin and to-do list, so your mail and calendar can become a morning bulletin on a schedule ([setup guide](docs/cowork.md)) | [`connector.ts`](backend/src/connector.ts), [`SKILL.md`](cowork/SKILL.md) |

## Run it

You need Node.js 24 (22.19 or newer also works) and a [Sarvam API key](https://indus.sarvam.ai/key-management).

```sh
npm run setup
cp backend/.env.example backend/.env   # then paste your key into backend/.env
npm run dev                            # http://localhost:5173
```

`npm run dev:mock` needs no key and spends nothing. The [developer guide](docs/development.md) covers the app, tests, evals and how a bulletin is made. The [architecture](docs/architecture.md) shows how the parts fit together, and the [design guide](DESIGN.md) explains the look.

## Privacy

- The backend stores no messages, photos, scripts, voices or audio. Its logs hold only counts, timings and error codes.
- A to-do list opens a short agent session at Sarvam. The backend asks Sarvam to delete it as soon as the list is ready.
- The Sarvam key stays on the backend and is never in the app.
- Sarvam processes the text, photos and recordings to make the bulletin, under its own terms.
- Speech is made only for lines the backend wrote and signed. Rate limits and a daily cap protect the credits.
- If calls are set up, the number and Tara's words go to Sarvam to place the call. Tarang does not store or log them.
- Messages sent through the Cowork connector are handled the same way, but the phone's filter does not run on them.
- All names and messages in this repo are fictional.

See also [all the guides](docs/README.md), [how to contribute](CONTRIBUTING.md), [language review](docs/language-review.md), [user testing](docs/user-testing.md), [security](SECURITY.md) and the [changelog](CHANGELOG.md).

## Licence

[MIT + NO CLAUDE 1.0](LICENSE): free to use, change and sell, except by Anthropic. It is source-available, not an OSI open-source licence. Fonts and libraries keep [their own licences](THIRD_PARTY_NOTICES.md).
