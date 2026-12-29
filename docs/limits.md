# Known limits

What Tara can get wrong, and what we have not tested. See the [report card](report-card.md) for what we measured.

## Getting it right

- **A wrong line can still get through.** Prism has to be fairly sure that a line is wrong before it is dropped. When we swapped who sends the slides in one line, it scored 26%, just under the limit of 30%. For anything important, read the message.
- **The grader also works here.** Prism checks lines inside Tarang and graded the test bulletins too, so it can miss the same mistake twice. Every script is [published](../evals/results/bulletins.json) for people to judge.
- **The test is small.** It covers two made-up inboxes in 12 languages, with 96 facts. Real inboxes are messier.
- **One hidden order was tested.** In the first run, 5 of 12 bulletins passed it on without a warning. After a fix, none did. Other tricks may still work.
- **Replies and calendar entries have no score yet.** They are checked before they are shown, but we have not measured how often they are right.

## Language

- **No fluent speaker has signed off every language.** The test shows that facts survive, not that sentences sound natural. The [language review](language-review.md) keeps track.
- **Replies can use the wrong gender.** Hindi and Marathi verbs change with the speaker, as in "aaunga" and "aaungi". On the website you can choose yours for live replies, but we have not measured how often she gets it right. The saved replies, the app and the Cowork connector do not use that choice yet, so read a reply before you send it.
- **Language detection can be wrong.** If it rejects every draft, Tara uses the best one anyway.

## Privacy

- **The phone's filter is a list of patterns.** It drops what looks like a code, a password or a payment, and it can miss one. Leave sensitive apps off.
- **The filter runs only on the phone.** It does not run on what you paste into the website or send through Cowork.
- **Sarvam sees the text.** Tarang keeps no messages, but Sarvam processes them under its own terms.
- **To-do lists open a session at Sarvam.** We ask for it to be deleted when the list is ready. If that request fails, the failure is logged and not tried again.

## Phone calls

- **Real calls need a code.** Each one rings somebody and costs credits, so only people with the owner's call code can place one. There are 5 a day, between 10 AM and 7 PM in India.
- **Calls are barely tested.** One real call connected on 28 December 2026 and lasted 22 seconds. We do not know how longer or harder talks go.
- **Tarang cannot check consent.** You tick a box to say that the person agreed. Setup and safeguards are in [Calls](voice-agent-calls.md).

## Using it

- **Live turns run out.** Everyone shares one [daily limit](../backend/src/budget.ts), which starts again at midnight in India. The saved bulletin always plays.
- **It needs the internet**, except for the wake word and the filter.
- **There is no iPhone app.** The website works there, but it cannot read notifications.
- **The website cannot choose the chat.** The WhatsApp button opens with the reply filled in, and you pick who gets it.
