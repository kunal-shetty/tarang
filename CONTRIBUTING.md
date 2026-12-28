# Working on Tarang

## Set up

```sh
npm run setup
cp backend/.env.example backend/.env
npm run dev:mock   # a pretend Sarvam: no key, no credits
```

The [developer guide](docs/development.md) covers the Android app and using a real key.

## Before you push

```sh
npm run check      # secrets, formatting, lint and types
npm test           # backend tests and the offline eval
npm run test:browser   # if you changed the website; needs Chrome
```

For the app, run `./gradlew testDebugUnitTest lintDebug` in `android`. GitHub runs the backend checks and the app's tests on every push.

Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Without writing code

Speak one of Tara's languages? [Check how she sounds](docs/language-review.md). Know someone who has never seen her? [Run a ten-minute test](docs/user-testing.md).

## Rules

- Every name and message in the repo is made up. Never add a real one.
- Never log message text. Logs hold counts, timings and error codes.
- Tests must not call Sarvam. Use `mockSarvam` in `backend/test/helpers.ts`.
- If you change how a bulletin is written or checked, run one with `npm run eval:live -- --only hindi:evening` and read it.
- Start commit messages with `feat:`, `fix:`, `docs:`, `test:` or `chore:`.
