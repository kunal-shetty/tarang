# Developing Tarang

## Run it

You need Node.js 24 (22.19 or newer also works), a [Sarvam API key](https://indus.sarvam.ai/key-management), and Android Studio for the app.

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

## Tests, evals and deployment

| Command | What it does |
|---|---|
| `npm run check` | Looks for secrets, then checks formatting, lint and types |
| `npm test` | Runs the backend tests and 250 offline checks |
| `npm run test:browser` | Uses the website in Chrome, on a phone and a laptop screen. Needs no key. Add `-- --screenshots` to retake [the pictures](screenshots) |
| `npm run eval:live` | Makes real bulletins and counts the facts that survive. Uses credits |
| `npm run checks:record` | Scores the ready-made lines in “Try to fool Tara”. Uses a few credits |
| `npm run actions:record` | Writes the replies and calendar entries of the sample messages. Uses a few credits |
| `npm run demo:record` | Records the bulletins the website plays. Uses credits, and needs ffmpeg |
| `npm run check:live` | Checks the live site, without using credits |
| `npm run deploy` | Runs all the checks, deploys, then checks the live site |

App checks: `./gradlew testDebugUnitTest lintDebug` in `android`. The [deployment guide](deploy.md) explains how to host your own.

## How a bulletin is made

1. The app sends the stories to a small backend. Notifications are not sent until you ask for a bulletin.
2. **Sarvam Prism** scores how much each story matters.
3. **Sarvam Translate** gives the writer the meaning of messages in Indian scripts.
4. **Sarvam 105B** writes two drafts while `gemma4` on **Token Factory** writes a third. Every news line is tied to its source notifications. If either model fails, the other still gets Tara on air.
5. **Sarvam language detection** rejects drafts in the wrong language, and **Prism** compares every news line with its sources. The most faithful draft wins, and lines that still look wrong are dropped.
6. **Bulbul v4 Flash** voices one line at a time, so the first plays while the rest are being made. On the website, **voice cloning** can read them in your own voice instead.
7. On the website, **Sarvam Translate** and transliteration show any line in English and in Roman letters.

## Layout

| Folder | What is in it |
|---|---|
| [`android`](../android) | The app, in Java and XML |
| [`backend`](../backend) | Cloudflare Worker, website and tests |
| [`cowork`](../cowork) | The skill for Sarvam Cowork |
| [`deploy`](../deploy) | Deploying, and checking the live site |
| [`docs`](../docs) | Guides and the report card |
| [`evals`](../evals) | Whether Tara gets the facts right |
| [`scripts`](../scripts) | Reports and the search for secrets |
| [`shared`](../shared) | The made-up messages used by the app and website |

See also the [architecture](architecture.md), [known limits](limits.md), [how to contribute](../CONTRIBUTING.md), [security](../SECURITY.md) and the [changelog](../CHANGELOG.md).
