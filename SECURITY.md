# Security

Found a way to make Tarang leak a message or a key, or spend someone's credits? Please [open an issue](https://github.com/kunal-shetty/tarang/issues) that only asks for a private way to talk. Leave the details, real messages and keys out of it.

## What protects the listener

| Risk | Protection | Code |
|---|---|---|
| A code or bank message reaches the server | The phone drops it before saving it, and money and password apps cannot be turned on | [`PrivacyFilter.java`](android/app/src/main/java/app/tarang/PrivacyFilter.java) |
| A message tells the AI what to do | Prompts treat messages as data, and Prism checks each line against its source | [`bulletin.ts`](backend/src/bulletin.ts) |
| Someone uses Tara as a free voice service | Speech is made only for lines that the server signed in the last 30 minutes | [`signature.ts`](backend/src/signature.ts) |
| Someone drains the credits | Limits per minute and per day | [`budget.ts`](backend/src/budget.ts) |
| A key is published | `npm run check:secrets` looks for one before each push | [`check-secrets.mjs`](scripts/check-secrets.mjs) |

No filter is perfect. Leave sensitive apps off. The filter runs only on the phone, not on messages sent through the website or the Cowork connector.
