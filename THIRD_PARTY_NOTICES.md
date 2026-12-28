# Third-party notices

Tarang's own code is under the [LICENSE](LICENSE). These parts belong to other people and keep their own licences.

## Fonts, in the website and the app

| Font | Copyright | Licence |
|---|---|---|
| [Khand](https://fonts.google.com/specimen/Khand) | 2014 Indian Type Foundry | [SIL OFL 1.1](android/app/src/main/assets/licenses/khand.txt) |
| [Rozha One](https://fonts.google.com/specimen/Rozha+One) | 2014 Indian Type Foundry | [SIL OFL 1.1](android/app/src/main/assets/licenses/rozha-one.txt) |
| [Tiro Devanagari Hindi](https://fonts.google.com/specimen/Tiro+Devanagari+Hindi) | 2020 The Indigo Project Authors | [SIL OFL 1.1](android/app/src/main/assets/licenses/tiro-devanagari-hindi.txt) |

## The website

| Package | Use | Licence |
|---|---|---|
| [Mediabunny](https://github.com/Vanilagy/mediabunny) | Makes the clip to share | MPL-2.0 |
| [@sarvam/voice-agents-sdk](https://www.npmjs.com/package/@sarvam/voice-agents-sdk) | Talk to Tara live | MIT |

## The Android app

| Library | Use | Licence |
|---|---|---|
| [Vosk](https://github.com/alphacep/vosk-api) and its [Indian English model](https://alphacephei.com/vosk/models) | Hears "Tara" on the phone, offline | Apache-2.0 |
| [JNA](https://github.com/java-native-access/jna), used by Vosk | Connects Java to Vosk | Apache-2.0 or LGPL-2.1 |
| [AndroidX and Media3](https://github.com/androidx) | Screens and playback | Apache-2.0 |
| [Material Components](https://github.com/material-components/material-components-android) | Buttons and sheets | Apache-2.0 |
| [OkHttp](https://github.com/square/okhttp) | Talks to the backend | Apache-2.0 |

Tools used only to build and test are listed in [`backend/package.json`](backend/package.json) and [`android/app/build.gradle`](android/app/build.gradle). Tarang uses Sarvam's services under Sarvam's own terms.
