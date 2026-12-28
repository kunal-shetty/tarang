# Privacy

The full version is on [the website](https://tarang.kunalshetty567.workers.dev/privacy). In short:

| What | Where it goes | How long it is kept |
|---|---|---|
| Notifications from apps you turn on | They stay on your phone until you ask for a bulletin, a reply or a list. Then they go to Tarang's server and on to Sarvam | On the phone, about a day. On Tarang's server, not at all |
| Codes, passwords and payments | Nowhere. The phone drops what looks like one before saving it | Never saved |
| Photos and recordings | To Tarang's server and on to Sarvam | Not stored by Tarang |
| To-do lists | A short agent session at Sarvam | Tarang asks for it to be deleted when the list is ready |
| Calls, once they are set up: the phone number, your first name, Tara's words and the answer | Through Tarang's server to Sarvam, which places the call. The number goes only after you press "Ring them" | Not stored or logged by Tarang. Sarvam keeps its own records |
| Your name and daily time in the app | Nowhere | On the phone |
| Server logs | Cloudflare | Counts, timings and error codes. Never message text |

No filter is perfect, so leave sensitive apps off. The filter runs only on the phone, not on the website or in Cowork. Sarvam handles what it receives under its own terms.

The code that decides: [`PrivacyFilter.java`](android/app/src/main/java/app/tarang/PrivacyFilter.java) on the phone and [`index.ts`](backend/src/index.ts) on the server.
