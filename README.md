# Tarang

**Your day, on air.** Tara, a vintage transistor radio with a face, turns your phone's notifications into a one-minute spoken bulletin in Hinglish and 11 languages: Hindi, Marathi, English, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi and Odia.

**Listen now: https://tarang.kunalshetty567.workers.dev** (press play; nothing to install)

Built for the Sarvam Year-End Hackathon, December 2026. In progress: the website plays live bulletins from fictional notifications. The app does the same until you choose which apps Tara may read, then she reads your real ones. The home-screen widget comes next.

## How a bulletin is made

1. The app sends the stories to a small backend. Notifications are not sent until you ask for a bulletin.
2. **Sarvam Prism** scores how much each story matters.
3. **Sarvam Translate** gives the writer the meaning of messages in Indian scripts.
4. **Sarvam 105B** writes three drafts at once. Every news line is tied to its source notifications. If 105B is unavailable, `gemma4` on **Token Factory** writes one.
5. **Sarvam language detection** rejects drafts in the wrong language, and **Prism** compares every news line with its sources. The most faithful draft wins, and lines that still look wrong are dropped.
6. **Bulbul v4 Flash** voices one line at a time, so the first plays while the rest are being made.
7. On the website, **Sarvam Translate** and transliteration show any line in English and in Roman letters.

## Talking to Tara

- **Ask Tara:** say “sirf family ki khabar sunao” or “Marathi mein batao”. **Saaras** turns it into text, and **Prism** works out the language and which stories to keep.
- **Tell Tara:** say a reminder. **Dictate** cleans it up and it joins the next bulletin.
- **Share to Tara:** in any Android app, tap Share and pick Tara. She sums up the text or photo aloud, and it joins the next bulletin.
- **Show Tara:** give her a photo of a notice. **Document AI** reads the words in it.
- **Say “Tara”:** turn this on in the app and she answers to her name. [Vosk](https://alphacephei.com/vosk/) listens for it on the phone, offline, and nothing is sent until she has answered.

## Reading real notifications

In the app, tap **Choose apps Tara may read**, turn on the apps you want, and allow notification access in Android's settings. If Android says the setting is restricted, open the app's info page, tap the three dots and choose **Allow restricted settings**.

- Every app starts off. Banking, payment and password apps cannot be turned on.
- The phone drops anything that looks like a one-time code, password, card, balance or payment before saving it. It also removes links, email addresses and phone numbers. When unsure, it drops the message. No filter is perfect, so leave sensitive apps off.
- Many messages in one chat become one story. Stories more than a day old are deleted the next time Tarang runs, and an app's stories go as soon as you turn it off.

## Run it

You need Node.js 22.12 or newer, a [Sarvam API key](https://indus.sarvam.ai/key-management), and Android Studio for the app.

```sh
cd backend
npm install
cp .env.example .env   # then paste your key into .env
npm run dev            # http://localhost:5173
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

To try everything without a key or credits, run `npm run dev:fake` in `backend`. It uses a pretend Sarvam with canned replies and a tone for a voice.

Backend checks: `npm run check` and `npm test`. App checks: `./gradlew testDebugUnitTest lintDebug`.

## Privacy

- The backend stores no messages, photos, scripts or audio. Its logs hold only counts, timings and error codes.
- The Sarvam key stays on the backend and is never in the app.
- Sarvam processes the text, photos and recordings to make the bulletin, under its own terms.
- Speech is made only for lines the backend wrote and signed. Rate limits and a daily cap protect the credits.
- All names and messages in this repo are fictional.

## Layout

- `android/`: the app, in Java and XML
- `backend/`: Cloudflare Worker and website
- `shared/`: the fictional notifications used by both
