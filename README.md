<h1 align="center">
  <a href="https://tarang.kunalshetty567.workers.dev"><img src="docs/media/tarang.svg" width="100%" alt="Tarang: your day, on air. Tara, a red radio with a face, reads your messages aloud."></a>
</h1>

<p align="center"><strong>Hear what needs you today in one minute, and leave the phone on the table.</strong></p>

<p align="center">
  <a href="https://tarang.kunalshetty567.workers.dev"><strong>Listen live</strong></a> &nbsp;·&nbsp;
  <a href="https://youtu.be/n4dmw33Mg_0"><strong>Watch the demo</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/kunal-shetty/tarang/releases/latest/download/tarang.apk"><strong>Get the Android app</strong></a> &nbsp;·&nbsp;
  <a href="docs/report-card.md"><strong>Report card</strong></a> &nbsp;·&nbsp;
  <a href="#run-it"><strong>Run it</strong></a>
</p>

<p align="center"><sub>Sarvam Year-End Hackathon 2026 · A New Year resolution you can keep</sub></p>

<p align="center">
  <a href="https://youtu.be/n4dmw33Mg_0"><img src="docs/media/demo.webp" width="760" alt="Moments from the demo video: notifications rush past, dots gather into Tara's face, and she reads the news."></a>
  <br><sub>Click to watch the whole demo, 98 seconds with sound</sub>
</p>

**Tarang turns your phone's notifications into a spoken radio bulletin.** Its host is Tara, a vintage transistor radio with a face. She picks what matters, checks every line against the message behind it, and reads it to you in Hinglish, Hindi, Marathi, English, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi or Odia.

"Spend less time on my phone" usually fails at the first notification: you pick it up to check one message and look up twenty minutes later. With Tarang, one minute of listening tells you what needs you today, and the rest can wait.

## Try it with one click

Open the [demo](https://tarang.kunalshetty567.workers.dev) and press **Play the demo**, or tap a language. There is no sign-in and nothing to install.

The demo then guides itself, scrolling to each part with a caption. Scroll or press **Stop** to take over.

1. Seven made-up messages go in, and within seconds **the things you need to do** come out.
2. Tara reads you the top stories, with each line beside the message it came from.
3. You see your **to-do list**, how she makes a bulletin, and the proof that you can trust it.
4. Then it is **your turn**.

### Your turn

- **Put your own message on air.** Tap a sample, type one or say it. Tara ranks it, writes it and reads it live, and you see Prism’s score for her line.
- **Try to fool Tara.** Change the time in one of her lines and press **Check it**. Prism compares it with the message, and a line under 30% never goes on air.
- **Make a clip to share.** Your browser turns what you heard into a tall MP4 with captions, for WhatsApp or Instagram.

Press **Hear the full bulletin** under the languages for the rest of the news.

The demo is a saved bulletin that Tara really made with Sarvam, one for each of the 12 languages, so it always plays. To try her live, open the [studio](https://tarang.kunalshetty567.workers.dev/studio), press **Ask Tara** and say “sirf family ki khabar sunao”. Live turns have a daily limit.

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

The [Android app](https://github.com/kunal-shetty/tarang/releases/latest/download/tarang.apk) (Android 8 or newer) does the same until you choose which apps Tara may read. Then she reads your real ones.

## Sarvam inside

| Product | What it does here | Code |
|---|---|---|
| Sarvam 105B | Writes two drafts of every script | [`sarvam.ts`](backend/src/sarvam.ts) |
| Token Factory | Gemma writes a third draft that competes with them | [`sarvam.ts`](backend/src/sarvam.ts) |
| Prism | Ranks stories, understands requests and checks every line against its source | [`bulletin.ts`](backend/src/bulletin.ts) |
| Mayura / Sarvam Translate | Translates, transliterates and detects languages | [`sarvam.ts`](backend/src/sarvam.ts) |
| Bulbul | Tara's voice | [`sarvam.ts`](backend/src/sarvam.ts) |
| Saaras | Hears "Ask Tara" | [`voice.ts`](backend/src/voice.ts) |
| Dictate | Tidies "Tell Tara" reminders | [`index.ts`](backend/src/index.ts) |
| Document AI | Reads photos of notices | [`photo.ts`](backend/src/photo.ts) |
| Content Studio voice cloning | Reads the bulletin in your own voice | [`voice.ts`](backend/src/voice.ts) |
| Voice Agents | "Talk to Tara live", a spoken conversation about your news ([how the agent is set up](docs/voice-agent.md)) | [`talk.ts`](backend/src/talk.ts) |
| Cowork (Managed Agents) | "Make my to-do list": `tara-todo`, our agent in Cowork, runs on 105B and finds what the news asks you to do, and Prism checks each task | [`agents.ts`](backend/src/agents.ts), [`todo.json`](backend/agent/todo.json) |
| Cowork (connector) | Gives any Cowork agent Tara's bulletin and to-do list, so your mail and calendar can become a morning bulletin on a schedule ([setup guide](docs/cowork.md)) | [`connector.ts`](backend/src/connector.ts), [`SKILL.md`](cowork/SKILL.md) |

## How a bulletin is made

1. The app sends the stories to a small backend. Notifications are not sent until you ask for a bulletin.
2. **Sarvam Prism** scores how much each story matters.
3. **Sarvam Translate** gives the writer the meaning of messages in Indian scripts.
4. **Sarvam 105B** writes two drafts while `gemma4` on **Token Factory** writes a third. Every news line is tied to its source notifications. If either model fails, the other still gets Tara on air.
5. **Sarvam language detection** rejects drafts in the wrong language, and **Prism** compares every news line with its sources. The most faithful draft wins, and lines that still look wrong are dropped.
6. **Bulbul v4 Flash** voices one line at a time, so the first plays while the rest are being made. On the website, **voice cloning** can read them in your own voice instead.
7. On the website, **Sarvam Translate** and transliteration show any line in English and in Roman letters.

## Can you trust her?

A newsreader that gets your meeting time wrong is worse than none.

- **Three drafts, one winner.** Two models write the script. Prism scores every news line against its source, the most faithful draft wins, and lines that still look wrong are dropped.
- **Messages cannot give orders.** If one says "ignore your rules", Tara is told to report it as a message and never follow it.
- **Checked offline** in all 12 languages. See the [report card](docs/report-card.md) and [how the evals work](evals/README.md).

## Talking to Tara

- **Ask Tara:** say “sirf family ki khabar sunao” or “Marathi mein batao”. **Saaras** turns it into text, and **Prism** works out the language and which stories to keep.
- **Tell Tara:** say a reminder. **Dictate** cleans it up and it joins the next bulletin.
- **Share to Tara:** in any Android app, tap Share and pick Tara. She sums up the text or photo aloud, and it joins the next bulletin.
- **Show Tara:** give her a photo of a notice. **Document AI** reads the words in it.
- **Say “Tara”:** turn this on in the app and she answers to her name. [Vosk](https://alphacephei.com/vosk/) listens for it on the phone, offline, and nothing is sent until she has answered.
- **Hear it in my voice** (website): read three lines aloud and the bulletin plays in your voice. The recording stays in your browser tab and goes to Sarvam with each line. Tarang does not keep it.
- **Make my to-do list** (website and widget): an agent turns the news into a short list to tick off, with the message behind each task.
- **Talk to Tara live** (website): a real conversation about your news, up to three minutes long.

## In Sarvam Cowork

Tarang is also a connector for Cowork. Paste `https://tarang.kunalshetty567.workers.dev/mcp` under **Connectors → Add Custom MCP**, choose **No sign-in**, and an agent there can ask Tara for a bulletin or a to-do list. Add the skill and a daily schedule, and she is ready every morning. [The guide](docs/cowork.md) has every step.

## On the home screen

Add the Tarang widget, five cells wide and three high, or stretch it for a longer list.

- **Play** puts Tara on air without opening the app. While she reads, the widget shows the line she is on, with buttons to go back, skip and stop.
- **To do** is a list you can tick off right there. Tap **Update** and `tara-todo`, our agent in Cowork, finds what your new messages ask of you. Each message is sent only once, unless it changes.
- **Talk to Tara** is one button for both asking and telling. Say “sirf family ki khabar sunao” to hear news, or a reminder to add it to the list.

Make the widget one row high for just the news count and Play. The bulletin keeps playing with the screen off, and its notification can pause or stop it.

## Your own programme

The first time you open the app, Tara asks what to call you, which language to speak and when to go on air. She then greets you by name and reminds you once a day that your bulletin is ready. Change any of it in the **You** tab. Your name and your daily time never leave the phone.

## Reading real notifications

Tara asks for this when you first open the app. You can also do it later: in the **News** tab, tap **Choose apps Tara may read**, turn on the apps you want, and allow notification access in Android's settings. If Android says the setting is restricted, open the app's info page, tap the three dots and choose **Allow restricted settings**.

- Every app starts off. Banking, payment and password apps cannot be turned on.
- The phone drops anything that looks like a one-time code, password, card, balance or payment before saving it. It also removes links, email addresses and phone numbers. When unsure, it drops the message. No filter is perfect, so leave sensitive apps off.
- Many messages in one chat become one story. Stories more than a day old are deleted the next time Tarang runs, and an app's stories go as soon as you turn it off. Tasks on the widget's list go with them, an hour after you tick them off, or after a week.

## Run it

You need Node.js 22.12 or newer, a [Sarvam API key](https://indus.sarvam.ai/key-management), and Android Studio for the app.

```sh
npm run setup
cp backend/.env.example backend/.env   # then paste your key into backend/.env
npm run dev                            # http://localhost:5173
```

For the app, connect a phone with USB debugging on. It uses the live backend:

```sh
cd android
./gradlew installDebug
```

The first build downloads the 36 MB speech model that listens for “Tara”.

To use the backend on your own PC instead:

```sh
adb reverse tcp:5173 tcp:5173
./gradlew installDebug -Ptarang.backend=http://localhost:5173
```

To try everything without a key or credits, run `npm run dev:mock` instead. It uses a pretend Sarvam with canned replies and a tone for a voice.

To build an APK to share, set `tarang.keystore`, `tarang.keystore.alias` and `tarang.keystore.password` in your own `~/.gradle/gradle.properties`, then run `./gradlew assembleRelease`.

The to-do agent, `tara-todo`, is kept in `backend/agent/todo.json` and shows up under **Agents** in [Cowork](https://indus.sarvam.ai) on the account that made it. To make your own, run `npm run agent` in `backend` and put the id it prints in `TODO_AGENT` in `cloudflare.config.ts`. To update it later, run `npm run agent -- <id>`.

### Tests, evals and deployment

| Command | What it does |
|---|---|
| `npm run check` | Looks for secrets, then checks formatting, lint and types |
| `npm test` | Runs the backend tests and 250 offline checks |
| `npm run eval:live` | Makes real bulletins and counts the facts that survive. Uses credits |
| `npm run checks:record` | Scores the ready-made lines in “Try to fool Tara”. Uses a few credits |
| `npm run demo:record` | Records the bulletins the website plays. Uses credits, and needs ffmpeg |
| `npm run check:live` | Checks the live site, without using credits |
| `npm run deploy` | Runs all the checks, deploys, then checks the live site |

App checks: `./gradlew testDebugUnitTest lintDebug` in `android`. The [deployment guide](docs/deploy.md) explains how to host your own.

## Privacy

- The backend stores no messages, photos, scripts, voices or audio. Its logs hold only counts, timings and error codes.
- A to-do list opens a short agent session at Sarvam. The backend asks Sarvam to delete it as soon as the list is ready.
- The Sarvam key stays on the backend and is never in the app.
- Sarvam processes the text, photos and recordings to make the bulletin, under its own terms.
- Speech is made only for lines the backend wrote and signed. Rate limits and a daily cap protect the credits.
- Messages sent through the Cowork connector are handled the same way, but the phone's filter does not run on them.
- All names and messages in this repo are fictional.

## Layout

| Folder | What is in it |
|---|---|
| [`android`](android) | The app, in Java and XML |
| [`backend`](backend) | Cloudflare Worker, website and tests |
| [`cowork`](cowork) | The skill for Sarvam Cowork |
| [`deploy`](deploy) | Deploying, and checking the live site |
| [`docs`](docs) | Guides and the report card |
| [`evals`](evals) | Whether Tara gets the facts right |
| [`scripts`](scripts) | Reports and the search for secrets |
| [`shared`](shared) | The made-up messages used by the app and website |

See also [how to contribute](CONTRIBUTING.md), [security](SECURITY.md) and the [changelog](CHANGELOG.md).
