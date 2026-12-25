# Tarang

**Your day, on air.** Tara, a vintage transistor radio with a face, turns your phone's notifications into a one-minute spoken bulletin in Hinglish and 11 languages: Hindi, Marathi, English, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi and Odia.

Built for the Sarvam Year-End Hackathon, December 2026. In progress: today the app and the website play a live sample bulletin made from fictional notifications. Reading real notifications, the home-screen widget and voice requests come next.

## How a bulletin is made

1. The app sends the stories to a small backend. Nothing is sent until you tap play.
2. **Sarvam Prism** scores how much each story matters.
3. **Sarvam 105B** writes the script. Every headline must name its source notification, or the line is dropped. If 105B is unavailable, `gemma4` on **Token Factory** writes it.
4. **Sarvam language detection** checks that the script is in the chosen language.
5. **Bulbul v4 Flash** voices one line at a time, so the first plays while the rest are being made.
6. On the website, **Sarvam Translate** and transliteration show any line in English and in Roman letters.

## Run it

You need Node.js 22.12 or newer, a [Sarvam API key](https://indus.sarvam.ai/key-management), and Android Studio for the app.

```sh
cd backend
npm install
cp .env.example .env   # then paste your key into .env
npm run dev            # http://localhost:5173
```

For the app, connect a phone with USB debugging on:

```sh
adb reverse tcp:5173 tcp:5173
cd android
./gradlew installDebug
```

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
