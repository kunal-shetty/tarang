"""The soundtrack: original music at 120 BPM and effects, all synthesised here, under Tara's real voice.
Reads cues.json, writes build/sound.wav and build/voice.json (how loud she is, for her mouth)."""
import json, os, subprocess, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np
os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs('build', exist_ok=True)
SR, DUR = 48000, 98.0
N = int(SR * DUR); rng = np.random.default_rng(7)
bus = {k: np.zeros((N, 2)) for k in ('drum', 'bass', 'mus', 'lead', 'fx', 'voice')}
T = lambda d: np.arange(int(SR * d)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def put(b, t, x, g=1, pan=0):
    i = int(t * SR)
    if i >= N or i < 0: return
    x = x[:N - i]; l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    bus[b][i:i + len(x), 0] += x * g * l * 1.414; bus[b][i:i + len(x), 1] += x * g * r * 1.414
def filt(x, lo=0, hi=None):  # FFT band filter with soft edges
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); m = np.ones_like(f)
    if hi: m /= np.sqrt(1 + (f / hi) ** 6)
    if lo: m *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 6)
    return np.fft.irfft(F * m, len(x))
noise = lambda d: rng.standard_normal(int(SR * d))
fade = lambda x, a=.003, r=.01: x * np.minimum(1, np.arange(len(x)) / (a * SR + 1)) * np.minimum(1, np.arange(len(x))[::-1] / (r * SR + 1))

# ---- drums
t = T(.34); kick = np.tanh(1.8 * np.sin(2 * np.pi * (48 * t + 105 / 26 * (1 - np.exp(-26 * t)))) * np.exp(-9 * t)); kick[:200] += noise(1)[:200] * .12 * np.linspace(1, 0, 200); kick = fade(kick, .0005, .02)
t = T(.28); clap = filt(noise(.28), 900, 7500) * sum(np.where(t >= d, np.exp(-(t - d) * (95 if d < .02 else 20)), 0) for d in (0, .01, .022)) * .5
t = T(.07); hat = filt(noise(.07), 7500) * np.exp(-70 * t) * .5
t = T(.26); ohat = fade(filt(noise(.26), 6800) * np.exp(-14 * t) * .42)
t = T(.06); shk = filt(noise(.06), 5000, 11000) * np.sin(np.pi * t / .06) ** 2 * .3
t = T(.3); snapf = (filt(noise(.3), 1500, 5200) * np.exp(-55 * t) * 1.2 + np.sin(2 * np.pi * 2300 * t) * np.exp(-80 * t) * .6)
def tom(f, d=.3): t = T(d); return np.sin(2 * np.pi * (f * t + f * .03 * (1 - np.exp(-30 * t)))) * np.exp(-9 * t)
# ---- tonal
def marimba(m, d=.55):
    t = T(d); f = hz(m); return fade((np.sin(2 * np.pi * f * t) * np.exp(-7 * t) + .35 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-22 * t) + .12 * np.sin(2 * np.pi * 9.2 * f * t) * np.exp(-50 * t)), .001, .05)
def bell(m, d=1.4):
    t = T(d); f = hz(m); return fade(sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-q * t) for k, a, q in ((1, 1, 3.4), (2.0, .4, 5), (2.99, .25, 8), (5.4, .1, 13))), .001, .1)
def saw(f, d, det=(-.07, 0, .07)):
    t = T(d); o = np.zeros_like(t)
    for c in det:
        g = f * 2 ** (c / 12); o += 2 * ((g * t + rng.random()) % 1) - 1
    return o / len(det)
def bassn(m, d):
    t = T(d); f = hz(m); x = np.tanh(1.6 * (np.sin(2 * np.pi * f * t) + .45 * np.sin(4 * np.pi * f * t) + .2 * np.sin(6 * np.pi * f * t) * np.exp(-9 * t))); return fade(x * np.exp(-1.6 * t), .004, .03)
def stab(ms, d, hi=3200): x = sum(saw(hz(m), d) for m in ms) / len(ms); return fade(filt(x, 160, hi) * np.exp(-5 * T(d)), .004, .05)
def pad(ms, d, hi=1500): x = sum(saw(hz(m), d, (-.1, .04, .11)) for m in ms) / len(ms); return fade(filt(x, 120, hi), .3, .4)
# ---- effects
def whoosh(d=.5, a=500, b=5000, up=True):
    t = T(d); n = noise(d); lo, hi = filt(n, 150, a), filt(n, a, b); k = t / d if up else 1 - t / d
    return (lo * (1 - k) + hi * k) * np.sin(np.pi * np.clip(t / d, 0, 1) ** (1.6 if up else .6)) ** 2 * .6
def pop(f=520, d=.11): t = T(d); return fade(np.sin(2 * np.pi * (f * t + f * 2.2 * t * t / d * .5)) * np.exp(-26 * t), .001, .01)
def paper(i): t = T(.16); return filt(noise(.16), 700 + 90 * i, 6500) * np.exp(-32 * t) * .9 + np.pad(tom(95, .1) * .7, (0, len(t) - int(SR * .1)))
def riser(d): t = T(d); k = t / d; return filt(noise(d), 600, 9000) * k ** 2.4 * .5 + np.sin(2 * np.pi * (180 * t + 900 * t ** 3 / (3 * d * d))) * k ** 2 * .22
def boom(d=1.1): t = T(d); return np.tanh(2 * np.sin(2 * np.pi * (38 * t + 5 * (1 - np.exp(-12 * t)))) * np.exp(-3.6 * t)) + filt(noise(d), 60, 900) * np.exp(-9 * t) * .5
def ding(t0, g=.3): put('fx', t0, bell(88, .9), g, -.1); put('fx', t0 + .08, bell(93, 1.2), g, .15)
def tick(t0,g=.4,hi=True): put('fx',t0,filt(noise(.03),2500 if hi else 1500,9000)*np.exp(-160*T(.03)),g,.25 if hi else -.25)
def click(t0,g=.35): put('fx',t0,pop(900,.05),g); tick(t0,g)

CUES = json.load(open('cues.json'))
def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'voice/{name}.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').astype(float); return x * .15 / np.sqrt((x[np.abs(x) > .02] ** 2).mean())
with ThreadPoolExecutor(4) as pool: clips = dict(zip(CUES, pool.map(load, CUES)))
speech = np.zeros(N); duck = np.ones(N); js = []
for n, at in CUES.items():
    x = clips[n]; i = int(at * SR); speech[i:i + len(x)] += x[:N - i]; duck[max(0, i - int(.12 * SR)):i + len(x) + int(.05 * SR)] = .36
    w = SR // 60; e = np.array([np.sqrt((x[k:k + w] ** 2).mean()) for k in range(0, len(x) - w, w)]); e = np.convolve(e / np.percentile(e, 95), [.25, .5, .25], 'same')
    js.append(dict(name=n, at=at, env=[round(float(min(1, v)), 2) for v in e]))
json.dump(js, open('build/voice.json', 'w'))
k = int(.12 * SR); c = np.cumsum(np.concatenate([np.ones(k), duck])); duck = (c[k:] - c[:-k]) / k
def buz(t0): t = T(.22); put('fx', t0, fade(np.sin(2 * np.pi * 155 * t) * (.6 + .4 * np.sign(np.sin(2 * np.pi * 31 * t))), .005, .04), .28)
def ping(t0, m, g=.16, pan=0): put('fx', t0, bell(m, .5), g, pan)
def slam(t0, g=1): put('fx', t0 - .28, whoosh(.34, 600, 8000), .75 * g); put('fx', t0, boom(1), .75 * g); put('fx', t0, snapf, .7 * g)
CH = [((57, 62, 66, 69), 38), ((54, 59, 62, 66), 35), ((55, 59, 62, 67), 43), ((57, 61, 64, 69), 33)]
HK = [[(0, 78), (.5, 81), (.75, 83), (1.25, 81), (1.5, 78)], [(0, 74), (.5, 78), (1, 76), (1.5, 74)], [(0, 79), (.5, 83), (.75, 81), (1.25, 79)], [(0, 76), (.5, 81), (1, 85), (1.5, 81)]]
def groove(a, b, lvl):
    for bar in range(int(round((b - a) / 2))):
        t0 = a + bar * 2; i = int(round((t0 - 14) / 2)) % 4; ch, root = CH[i]
        for q in range(4):
            if lvl > 1 or q % 2 == 0: put('drum', t0 + q * .5, kick, .9)
            if q % 2: put('drum', t0 + q * .5, clap, .55); put('drum', t0 + q * .5, snapf, .2, .2)
            if lvl > 2: put('drum', t0 + q * .5 + .25, ohat, .5, .2)
        for s in range(16): put('drum', t0 + s * .125 + (.02 if s % 2 else 0), hat if s % 2 == 0 else shk, .26, -.25 if s % 2 else .25)
        if lvl > 1 and bar % 4 == 3:
            for s in range(4): put('drum', t0 + 1.5 + s * .125, tom(150 - 22 * s), .45, s / 3 - .5)
        for s, o, d in ((0, 0, .34), (.75, 0, .2), (1, 7, .2), (1.5, 12, .3)): put('bass', t0 + s, bassn(root + o, d), .6)
        for s in (.25, .75, 1.25, 1.75): put('mus', t0 + s, stab(ch, .28, 2800 if lvl < 3 else 4200), .32, .2 if s % .5 else -.2)
        put('mus', t0, pad(ch, 2.15, 1300), .16)
        for s, m in HK[i]: put('lead', t0 + s, marimba(m), .26 if lvl > 1 else .15, -.12); put('lead', t0 + s + .375, marimba(m), .07, .6)
# 0 one message, then the tunnel
put('mus', 0, pad((38, 50, 57, 62), 4.6, 700), .5); put('fx', .1, boom(1.3), .5); put('fx', .5, whoosh(.5), .3); buz(1); ping(1, 81); ping(1.1, 86)
for i in range(1, 60):
    a = 4 + 3.4 * (1 - (1 - i / 60) ** .6); ping(a, (74, 79, 81, 86, 88, 91)[i % 6], .05 + .05 * (i < 9), ((i * 7) % 11 / 5.5 - 1) * .9)
    if i % 5 == 0: buz(a); put('fx', a, whoosh(.3), .3, (-1) ** i * .8)
for q in range(8): put('drum', 4 + q * .5, filt(kick, 0, 260), .8); tick(4.25 + q * .5, .4, q % 2 == 0)
put('mus', 4, pad((36, 48, 51, 55), 4.8, 800), .6); put('fx', 4.6, riser(2.9), .9); slam(7.5); put('fx', 8.4, whoosh(.6, 400, 8000), .9)
# 9 the turn, the dots, the name
put('mus', 9, pad((43, 50, 57, 62), 2.4, 1300), .55); put('fx', 10, boom(.9), .6)
put('fx', 11, riser(2.9), .9); t = T(2.6); put('fx', 11, fade(filt(noise(2.6), 900, 6000) * np.exp(-.5 * t) * .3 + np.sin(2 * np.pi * np.cumsum(600 + 500 * np.sin(2 * np.pi * 1.3 * t)) / SR) * .1, .1, .3), .35)
for i in range(24): put('fx', 11.1 + i * .05, pop(500 + rng.integers(900), .05), .16, rng.uniform(-.8, .8))
for k_ in range(8): put('drum', 13 + k_ * .125, clap, .12 + .06 * k_)
put('fx', 14, boom(1.8), 1.1); put('fx', 14, snapf, 1.1); put('mus', 14, stab((62, 66, 69, 74), 1.2, 5000), .7)
for i in range(6): put('fx', 14.5 + i * .06, pop(420 + 70 * i, .07), .35)
groove(14, 22, 2); groove(22, 42, 1); groove(42, 50, 2); groove(50, 60, 1); groove(60, 70, 3); groove(70, 76, 1); groove(76, 84, 2); groove(84, 90, 3)
for a in (17.6, 22, 26, 31, 35.5, 42, 49, 60, 65, 67, 69, 75.5, 78.5): slam(a, .8)
for a in (19.5,): click(a, .8); ding(a + .05, .25)
for a in (28.1, 33.2, 38.6): put('fx', a, pop(700), .4); ping(a, 88, .14)
for i in range(3): put('fx', 42.4 + i * .5, whoosh(.25), .5); put('fx', 42.5 + i * .5, tom(110 + 30 * i), .8)
put('fx', 44.4, riser(1.5), .5); ping(46, 93, .25); ping(46.1, 98, .2)
t = T(.9); put('fx', 47, filt(noise(.9), 2500, 12000) * np.exp(-7 * t) * (.6 + .4 * np.sign(np.sin(2 * np.pi * 37 * t))), .9); put('fx', 47, boom(1.2), 1); put('fx', 47, snapf, 1)
for i in range(6): put('fx', 52.6 + i * .08, whoosh(.3, 400, 4000, False), .35, (-1) ** i * .6); put('fx', 52.95 + i * .08, tom(130 - 8 * i), .35)
for i in range(4): put('fx', 60.4 + i * .25, whoosh(.2), .4); click(62 + i * .5, .5); ping(62 + i * .5, (81, 83, 86, 90)[i], .22)
put('fx', 63.5, boom(1), .6)
for i in range(12): put('fx', 69.2 + i * .05, pop(400 + 50 * i, .06), .25, (i / 6 - 1) * .7)
for a in (80, 81.5, 83): put('fx', a, boom(.6), .7); put('fx', a, snapf, .6)
for i in range(11): a = 84.5 + i * .25; put('drum', a, kick, .7); put('fx', a, marimba(74 + (0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24)[i], .3), .4); put('fx', a, pop(500 + 60 * i, .06), .3)
put('fx', 87.3, riser(2.6), .9)
# 90 goodbye
put('fx', 90, boom(1.6), 1); put('mus', 90, pad((43, 50, 55, 59, 62), 2.2, 1500), .55); put('fx', 91, boom(1), .7); put('fx', 91, riser(1), .5)
put('drum', 92, kick, 1.1); put('fx', 92, snapf, 1); put('fx', 92, boom(2), 1); put('mus', 92, stab((62, 66, 69, 74, 78), 1.6, 5500), .8); put('mus', 92, pad((38, 50, 57, 62, 66), 6, 1900), .55); put('bass', 92, bassn(38, 2), .7)
for i, m in enumerate((74, 78, 81, 86, 90)): put('lead', 92.1 + .08 * i, bell(m, 2), .18, -.4 + .2 * i)
ping(95, 86, .2); ping(95.1, 93, .2)
def verb(x, d=1.4, g=.18):
    n = int(SR * d); tt = np.arange(n) / SR; L = N + n; o = np.zeros_like(x)
    for c in (0, 1):
        ir = filt(rng.standard_normal(n), 300, 6500) * np.exp(-5.2 * tt); ir /= np.sqrt((ir ** 2).sum()); o[:, c] = np.fft.irfft(np.fft.rfft(x[:, c], L) * np.fft.rfft(ir, L), L)[:N]
    return o * g
m = bus['drum'] * .7 + bus['bass'] * .6 + bus['mus'] * .8 + bus['lead'] * .85 + bus['fx'] * .6
m += verb(bus['lead'] * .8 + bus['fx'] * .45 + bus['mus'] * .35); m = np.tanh(m * 1.05) * .62 * duck[:, None]
m = np.tanh((m + (speech / np.abs(speech).max() * .9)[:, None]) * 1.1); e = int(.8 * SR); m[-e:] *= np.linspace(1, 0, e)[:, None]; m /= np.abs(m).max() * 1.05
with wave.open('build/raw.wav', 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((m * 32767).astype('<i2').tobytes())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'build/raw.wav', '-af', 'loudnorm=I=-14:TP=-1.2:LRA=9', '-ar', str(SR), 'build/sound.wav'], check=True)
