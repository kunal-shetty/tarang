# Report card

Made by `npm run report` from the files in [`evals/results`](../evals/results). Do not edit it by hand.

## The rules that guard a bulletin

**250 of 250 checks passed.** These run Tarang's own code on fixed examples, with no AI and no credits. They show that the safety rules hold, not how good the writing is.

| Check | Passed |
|---|---|
| A line in the right language is accepted | 12 of 12 |
| A line in another alphabet is refused | 126 of 126 |
| Indian-script messages are sent for translation, English ones are not | 11 of 11 |
| Every story keeps exactly one place in the script | 30 of 30 |
| A line Prism doubts never goes on air | 30 of 30 |
| Malformed stories are refused | 9 of 9 |
| A task from a message that does not exist is dropped | 8 of 8 |
| A signed line can be spoken, in every language | 12 of 12 |
| A changed line cannot be spoken, in any language | 12 of 12 |

## Real bulletins

Not measured yet. `npm run eval:live` makes 24 bulletins, one for each language and made-up inbox, and counts which facts survive. It spends Sarvam credits.
