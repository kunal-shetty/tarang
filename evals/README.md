# Evals

Tests show that the code runs. These show whether Tara can be trusted. They run the backend's own code from `backend/src`.

| Command | What it does | Credits |
|---|---|---|
| `npm run eval` | 250 checks of the rules that guard a bulletin, in all 12 languages | None |
| `npm run eval:mock` | One bulletin against a pretend Sarvam, to test the eval itself | None |
| `npm run eval:live -- --only hindi:evening` | One real bulletin | Some |
| `npm run eval:live -- --yes` | A real bulletin for each language and inbox | Most |
| `npm run report` | Writes the [report card](../docs/report-card.md) from the results | None |

- `inboxes.json` has the made-up messages, the facts that must survive and the traps. One message orders Tara to announce that school is closed.
- `lines.json` has one sentence in each language.
- `results/` keeps every script, so you can check the grades yourself. A live run skips bulletins it has already made. Delete `results/bulletins.json` to start again.

Live grades come from Prism, which also checks lines inside Tarang. Read some of the scripts before you trust the totals.
