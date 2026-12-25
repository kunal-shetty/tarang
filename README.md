# Tarang

**Your day, on air.** Tara, a vintage transistor radio with a face, turns your phone's notifications into a one-minute spoken bulletin in Hinglish and 11 languages: Hindi, Marathi, English, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi and Odia.

**Listen now: https://tarang.kunalshetty567.workers.dev** (press play; nothing to install)

Built for the Sarvam Year-End Hackathon, December 2026. In progress: today the app and the website play a live sample bulletin made from fictional notifications. You can also ask Tara for certain news, or tell her a reminder. Reading real notifications and the home-screen widget come next.

## How a bulletin is made

1. The app sends the stories to a small backend. Nothing is sent until you tap play.
2. **Sarvam Prism** scores how much each story matters.
3. **Sarvam Translate** gives the writer the meaning of messages in Indian scripts.
4. **Sarvam 105B** writes three drafts at once. Every news line is tied to its source notifications. If 105B is unavailable, `gemma4` on **Token Factory** writes one.
5. **Sarvam language detection** rejects drafts in the wrong language, and **Prism** compares every news line with its sources. The most faithful draft wins, and lines that still look wrong are dropped.
6. **Bulbul v4 Flash** voices one line at a time, so the first plays while the rest are being made.
7. On the website, **Sarvam Translate** and transliteration show any line in English and in Roman letters.

## Talking to Tara

- **Ask Tara:** say “sirf family ki khabar sunao” or “Marathi mein batao”. **Saaras** turns it into text, and **Prism** works out the language and which stories to keep.
- **Tell Tara:** say a reminder. **Dictate** cleans it up and it joins the next bulletin.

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

To use the backend on your own PC instead:

```sh
adb reverse tcp:5173 tcp:5173
./gradlew installDebug -Ptarang.backend=http://localhost:5173
```

To try everything without a key or credits, run `npm run dev:fake` in `backend`. It uses a pretend Sarvam with canned replies and a tone for a voice.

Backend checks: `npm run check` and `npm test`.

## Privacy

- The backend stores no messages, scripts or audio. Its logs hold only counts, timings and error codes.
- The Sarvam key stays on the backend and is never in the app.
- Sarvam processes the text to write and voice the bulletin, under its own terms.
- Speech is made only for lines the backend wrote and signed. Rate limits and a daily cap protect the credits.
- All names and messages in this repo are fictional.

## Layout

- `android/`: the app, in Java and XML
- `backend/`: Cloudflare Worker and website
- `shared/`: the fictional notifications used by both
