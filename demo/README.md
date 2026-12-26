# The demo video

Three minutes, 1080p at 60 frames a second, made from the real website and real recordings.

| Step | Command, in `demo` | What it does | Credits |
|---|---|---|---|
| 1 | `npm install` | Gets the browser driver | None |
| 2 | `node --env-file=../backend/.env record.mjs` | Records lines of the guide that are missing from `voice` | About ₹2 for 1,000 characters |
| 3 | `node capture.mjs` | Photographs the live website, replaying saved answers | None |
| 4 | `python sound.py` | Lays out the voices and music, and times the film | None |
| 5 | `node render.mjs` | Draws and encodes the video on the graphics card | None |

After a change to the website, only steps 3 to 5 are needed. `SITE=http://localhost:5173 node capture.mjs` photographs your own copy. You need Chrome, ffmpeg, an NVIDIA card, and Python with numpy.

The result is `build/tarang-demo.mp4`. The website serves a smaller copy, `backend/public/demo.mp4`. Cloudflare takes files up to 25 MB.

## What is real

- Tara's bulletins, the request and the to-do list are saved answers from the live website. They are shown whole, except that waiting time is shortened.
- The guide is read by Sarvam's Bulbul. The person asking for family news is a Bulbul voice too.
- Cards marked "example", and the app list in the Android part, are drawings.
- English captions under Tara's lines were written by hand.

The fonts are [Baloo 2](https://github.com/EkType/Baloo2) and [Figtree](https://github.com/erikdkennedy/figtree), under the SIL Open Font License. The music is synthesised by `sound.py`.
