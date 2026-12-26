# The demo video

98 seconds, 1080p at 60 frames a second. Every frame is drawn by code, and every cut lands on a 120 BPM beat.

| Step | Command, in `demo` | What it does |
|---|---|---|
| 1 | `npm install` | Gets the browser driver |
| 2 | `python sound.py` | Makes the music and effects, and sets them under Tara's voice |
| 3 | `node render.mjs still 12,47.2` | Draws single moments in `build`, to check them |
| 4 | `node render.mjs` | Draws and encodes the whole video on the graphics card |

None of this uses credits, because the voices are saved in `voice`. Only `record.mjs` calls Sarvam, and it never records the same thing twice. You need Chrome, ffmpeg, an NVIDIA card, and Python with numpy.

- `film.js` is the film. `seek(t)` draws the moment `t`.
- `cues.json` says when each recording plays.
- `app` holds screenshots of the Android app.

The result is `build/tarang-demo.mp4`. The website serves a smaller copy, `backend/public/demo.mp4`. Cloudflare takes files up to 25 MB.

## What is real

- Tara's lines are parts of real bulletins, in the voice that Tarang plays. The answer to "sirf family ki khabar sunao" came from the live website, shortened to the news line.
- The to-do list is one the live website made.
- The person asking is a Bulbul voice. The English under Tara's lines is a short translation written by hand.
- The drafts, the lines marked "example", the reminder and the notice are drawings.

The fonts are [Baloo 2](https://github.com/EkType/Baloo2) and [Figtree](https://github.com/erikdkennedy/figtree), under the SIL Open Font License.
