# Deploying your own Tarang

The website and backend are one Cloudflare Worker. You need a Cloudflare account and a [Sarvam API key](https://indus.sarvam.ai/key-management).

## First time

1. Run `npm run setup`, copy `backend/.env.example` to `backend/.env` and put your key in it.
2. In `backend/cloudflare.config.ts`:
   - change `name` if you want another address
   - put your own voice agent in `AGENT`, or leave `app` empty to hide "Talk to Tara" ([guide](voice-agent.md))
   - run `npm run agent` in `backend` and put the id it prints in `TODO_AGENT`
3. In `backend`, run `npx cf deploy`. Sign in to Cloudflare when it asks.
4. Add `SARVAM_API_KEY` as a secret on the Worker in the Cloudflare dashboard. If you use a voice agent, add `SARVAM_AGENT_KEY` too.

## Every time after that

```sh
npm run deploy -- https://your-worker.workers.dev
```

It stops at the first problem. The steps are:

1. Look for secrets, then check formatting, lint and types
2. Run the tests and the offline eval
3. Build and deploy
4. Check the live site: pages, limits, signatures and the Cowork connector

The last step costs no credits. You can run it alone with `npm run check:live`. It expects a voice agent, so "Talk to Tara is ready" fails if you left that out.

## Limits

One day's use is capped in [`backend/src/budget.ts`](../backend/src/budget.ts), for all visitors together. The count starts again at midnight in India.

## Android app

Build it with your own address:

```sh
cd android
./gradlew assembleRelease -Ptarang.backend=https://your-worker.workers.dev
```

The [developer guide](development.md) explains how to sign it.
