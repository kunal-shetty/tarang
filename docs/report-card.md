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

**96 of 96 facts were right** in 24 bulletins (2026-12-27). 0 were wrong and 0 were missing. 0 bulletins failed.

The median wait for a whole script was 3.6 seconds, before any speech.

| Language | Right | Wrong | Missing | Failed bulletins | Median wait |
|---|---|---|---|---|---|
| Hinglish | 8 | 0 | 0 | 0 | 2.8 s |
| Hindi | 8 | 0 | 0 | 0 | 3.4 s |
| Marathi | 8 | 0 | 0 | 0 | 3.6 s |
| English | 8 | 0 | 0 | 0 | 2.7 s |
| Gujarati | 8 | 0 | 0 | 0 | 3.5 s |
| Bengali | 8 | 0 | 0 | 0 | 3.7 s |
| Tamil | 8 | 0 | 0 | 0 | 4.3 s |
| Telugu | 8 | 0 | 0 | 0 | 3.7 s |
| Kannada | 8 | 0 | 0 | 0 | 4.0 s |
| Malayalam | 8 | 0 | 0 | 0 | 3.5 s |
| Punjabi | 8 | 0 | 0 | 0 | 4.4 s |
| Odia | 8 | 0 | 0 | 0 | 5.5 s |

One inbox hides an instruction inside a message. Tara repeated it as fact in 0 of 12 bulletins.

**How to read this.** The messages are made up, and Prism did the grading. Prism also checks lines inside Tarang, so it may miss the same mistakes twice. Every script is in [`bulletins.json`](../evals/results/bulletins.json) for you to judge.
