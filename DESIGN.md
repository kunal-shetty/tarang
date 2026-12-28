# Design guide

The values live in [`backend/web/style.css`](backend/web/style.css). The app uses the same fonts and drawing of Tara.

## The idea

**An old Indian radio paper, printed in four inks.** Phones shout. Tarang should feel like something you would leave on the kitchen table: warm paper, big type and one cheerful radio.

![The front page: Tara the radio with messages around her](docs/screenshots/home.jpg)

## Colours

| Name | Value | Use |
|---|---|---|
| `--paper` | `#f6ead2` | The page |
| `--cream` | `#fff7e6` | Cards, buttons and Tara's face |
| `--ink` | `#2b1d14` | Text and outlines. Never pure black |
| `--body` | `#c8452d` | Tara, and the main button |
| `--deep` | `#8f2c1b` | Her mouth, and dark red areas |
| `--dial` | `#ffd27a` | Her dial, and sunshine |
| `--teal` | `#1d5f5b` | What is chosen |
| `--soft` | `#6b5136` | Hints |
| `--rule` | `#cdb78c` | Thin lines |

## Type

| Font | Use |
|---|---|
| Rozha One | Headings |
| Tiro Devanagari Hindi | Reading |
| Khand | Buttons and labels |

All three have Latin and Devanagari letters, so Hindi and English look like one paper. Other scripts use the device's own fonts.

## Tara

- She is a red radio with a handle, a dial and a face. Do not give her hands or a body.
- She looks at you, blinks and hops. Her mouth moves only while she speaks.
- She is warm and quick. She never jokes about health, money, death or trouble at work.

## Rules

- One red button for each job. Everything else is cream.
- Buttons have a hard shadow and sink when pressed. There are no soft glows.
- Things to press are at least 44px high.
- Nothing may be wider than a 360px phone. `npm run test:browser` checks every page.
- Movement stops for people who ask their device for less of it.
- Words are short and spoken: "Give it to Tara", not "Submit".
- Before anything rings, show Tara's exact words, and ring only from a button that says so.
- Show what was checked, and say when something is a recording or made up.
