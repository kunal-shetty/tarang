# Keeping Tarang running

For whoever looks after the live site.

## Is it up?

`npm run check:live` tests the live site without using credits. [GitHub runs it](../.github/workflows/live.yml) every three hours and marks the run as failed if something is down.

Errors are in the Cloudflare dashboard, under the Worker's logs. They hold codes, never message text.

## What the errors mean

| Code in the logs | Meaning | What to do |
|---|---|---|
| `credits_exhausted`, or status 402 | Sarvam credits have run out | Add credits. The saved bulletin keeps playing |
| Status 401 or 403 | The Sarvam key is wrong or was cancelled | Replace the key, as below |
| Status 429 | Sarvam is busy | Wait. Visitors are told to try again |
| `session_not_deleted` | A to-do session is still at Sarvam | Delete it in Cowork |
| `unhandled` | A mistake in our code | Look at `path` and `name`, then fix it or go back |

"Tara has finished for today" is not a fault. It is the [daily limit](../backend/src/budget.ts).

## Go back after a bad deploy

1. In the Cloudflare dashboard, open the Worker's deployments and choose the last good version. This is the quickest way.
2. Undo the change in Git with `git revert`, then run `npm run deploy`, so that the code and the site match again.
3. Run `npm run check:live`.

## A key has leaked

1. Make a new key in [Sarvam's dashboard](https://indus.sarvam.ai/key-management) and cancel the old one.
2. Change `SARVAM_API_KEY` in the Worker's secrets and in your own `backend/.env`. The voice agent has its own key, `SARVAM_AGENT_KEY`.
3. Run `npm run check:live`, then give Tara one message on the site.

Lines are signed with this key too, so bulletins opened before the change must be played again. Removing a key from Git does not make it safe. Always cancel it.

## Spending too fast

Lower the numbers in [`budget.ts`](../backend/src/budget.ts) and deploy. A limit of 0 turns one feature off.

## Release the app

1. Raise `versionCode` and `versionName` in `android/app/build.gradle` and add to the [changelog](../CHANGELOG.md).
2. Build with the same signing key as before, or phones will refuse the update.
3. Name the file `tarang.apk`, because the download links expect it, and attach it to a new GitHub release.
