"""Lays the recorded voices end to end, writes the timeline the film follows (build/film.json),
and synthesises quiet original music underneath (build/sound.wav). Needs numpy and ffmpeg."""
import json, os, subprocess, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np

os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('build', exist_ok=True)
SR = 48000

# Each scene: its name, then what is heard. A number is a pause in seconds.
SCENES = [
    ('scroll', [.5, 'guide-scroll', 2.4]),
    ('meet', [1.1, 'guide-meet', .5]),
    ('try', [.4, 'guide-try', .9]),
    ('bulletin', [1.5] + [x for i in range(6) for x in (f'hinglish-{i}', .4)]),
    ('check', [.4, 'guide-check', .7]),
    ('ask', [.4, 'guide-ask', .7, 'request', 1.3, 'asked-0', .35, 'asked-1', .35, 'asked-2', .5]),
    ('todo', [.4, 'guide-todo', 2.6]),
    ('tell', [.4, 'guide-tell', .7]),
    ('languages', [.4, 'guide-languages', .4, 'tamil-0', .5]),
    ('voice', [.4, 'guide-voice', .8]),
    ('android', [.4, 'guide-android', .6]),
    ('widget', [.3, 'guide-widget', .9]),
    ('sarvam', [.4, 'guide-sarvam', 1.2]),
    ('end', [.7, 'guide-end', 2.6]),
]

def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'voice/{name}.mp3', '-f', 'f32le', '-ac', '1',
                          '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').astype(float)
    loud = np.abs(x) > .02
    x = x[max(0, loud.argmax() - 1500):len(x) - max(0, loud[::-1].argmax() - 4000)]  # Trim silence.
    level = np.sqrt((x[np.abs(x) > .02] ** 2).mean())
    return x * .13 / level

names = [p for _, parts in SCENES for p in parts if isinstance(p, str)]
with ThreadPoolExecutor(4) as pool:
    clips = dict(zip(names, pool.map(load, names)))

scenes, cues, t = [], [], 0.
for name, parts in SCENES:
    start = t
    for part in parts:
        if isinstance(part, str):
            x = clips[part]; w = SR // 60
            env = np.array([np.sqrt((x[k:k + w] ** 2).mean()) for k in range(0, len(x) - w, w)])
            env = np.convolve(env / np.percentile(env, 95), [.25, .5, .25], 'same')
            cues.append(dict(name=part, scene=name, at=round(t, 3), end=round(t + len(x) / SR, 3),
                             env=[round(float(min(1, v)), 2) for v in env]))
            t += len(x) / SR
        else:
            t += part
    scenes.append(dict(name=name, a=round(start, 3), z=round(t, 3)))
json.dump(dict(scenes=scenes, cues=cues, length=round(t, 3)), open('build/film.json', 'w'))
for s in scenes:
    print(f"{s['a']:7.2f} {s['z'] - s['a']:6.2f}  {s['name']}")
print(f'{t:7.2f}         total')

# ---- the music
N = int(SR * t); rng = np.random.default_rng(7); at = {s['name']: s['a'] for s in scenes}
mix = np.zeros((N, 2)); fx = np.zeros((N, 2)); speech = np.zeros(N); duck = np.ones(N)
T = lambda d: np.arange(int(SR * d)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def put(bus, when, x, gain=1., pan=0.):
    i = int(when * SR)
    if 0 <= i < N:
        x = x[:N - i] * gain
        bus[i:i + len(x), 0] += x * np.cos((pan + 1) * np.pi / 4) * 1.414
        bus[i:i + len(x), 1] += x * np.sin((pan + 1) * np.pi / 4) * 1.414

def filt(x, lo=0, hi=None):
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); m = np.ones_like(f)
    if hi: m /= np.sqrt(1 + (f / hi) ** 6)
    if lo: m /= np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** 6)
    return np.fft.irfft(F * m, len(x))

fade = lambda x, a=.003, r=.02: x * np.minimum(1, np.arange(len(x)) / (a * SR + 1)) * np.minimum(1, np.arange(len(x))[::-1] / (r * SR + 1))
def marimba(m, d=.6):
    s = T(d); f = hz(m)
    return fade(np.sin(2 * np.pi * f * s) * np.exp(-7 * s) + .3 * np.sin(8 * np.pi * f * s) * np.exp(-22 * s), .001, .05)
def bell(m, d=1.2):
    s = T(d); f = hz(m)
    return fade(sum(a * np.sin(2 * np.pi * f * k * s) * np.exp(-q * s) for k, a, q in ((1, 1, 3.4), (2, .4, 5), (2.99, .2, 8))), .001, .1)
def pad(notes, d):
    s = T(d); x = sum(2 * ((hz(m) * 2 ** (c / 12) * s + rng.random()) % 1) - 1 for m in notes for c in (-.08, .08))
    return fade(filt(x / len(notes), 120, 1100), .4, .5)
def bass(m, d):
    s = T(d); f = hz(m)
    return fade(np.tanh(1.5 * np.sin(2 * np.pi * f * s) + .5 * np.sin(4 * np.pi * f * s)) * np.exp(-1.8 * s), .004, .03)
s = T(.3); kick = fade(np.sin(2 * np.pi * (48 * s + 4 * (1 - np.exp(-26 * s)))) * np.exp(-10 * s), .0005, .02)
s = T(.06); hat = filt(rng.standard_normal(len(s)), 7000) * np.exp(-70 * s) * .4
def whoosh(d=.5):
    s = T(d); return filt(rng.standard_normal(len(s)), 500, 6000) * np.sin(np.pi * s / d) ** 2 * .35
def pop(f=600):
    s = T(.1); return fade(np.sin(2 * np.pi * (f * s + 6 * f * s * s)) * np.exp(-28 * s), .001, .01)

for i, m in enumerate((81, 86)):
    put(fx, .9 + i * .1, bell(m, .6), .22)
for i in range(1, 44):
    put(fx, 2.45 + 3.04 * (1 - (1 - i / 44) ** .62), bell((74, 79, 81, 86, 88, 91)[i % 6], .4), .05, ((i * 7) % 11 / 5.5 - 1) * .8)
put(mix, 0, pad((38, 50, 57, 62), at['meet'] + .3), .35)

CHORDS = [((57, 62, 66, 69), 38), ((54, 59, 62, 66), 35), ((55, 59, 62, 67), 43), ((57, 61, 64, 69), 33)]
HOOKS = [[(0, 78), (.75, 81), (1.5, 78)], [(0, 74), (.5, 78), (1.5, 74)], [(0, 79), (.75, 81), (1.25, 79)], [(0, 76), (.5, 81), (1.5, 81)]]
quiet = [(at['bulletin'], at['check'])]  # Leave the radio almost alone while she reads.
bar, when = 0, at['meet'] + .1
while when < t - 3:
    notes, root = CHORDS[bar % 4]; soft = any(a <= when < z for a, z in quiet)
    put(mix, when, pad(notes, 2.3), .2)
    for s0, o in ((0, 0), (.75, 0), (1.5, 7)):
        put(mix, when + s0, bass(root + o, .32), .3 if soft else .45)
    if not soft:
        for q in range(4):
            put(mix, when + q * .5, kick, .55 if q % 2 == 0 else .25); put(mix, when + q * .5 + .25, hat, .3, .2)
        for s0, m in HOOKS[bar % 4]:
            put(mix, when + s0, marimba(m), .3, -.15); put(mix, when + s0 + .375, marimba(m), .08, .6)
    bar += 1; when += 2
put(mix, when, pad((38, 50, 57, 62, 66), t - when), .4)
for i, m in enumerate((74, 78, 81, 86)):
    put(fx, when + i * .09, bell(m, 2), .16, -.3 + .2 * i)
for scene in scenes[1:]:
    put(fx, scene['a'] - .25, whoosh(), .7)
for cue in cues:
    i = int(cue['at'] * SR); x = clips[cue['name']]; speech[i:i + len(x)] += x[:N - i]
    duck[max(0, i - int(.15 * SR)):i + len(x) + int(.2 * SR)] = .34
    if cue['name'].startswith(('hinglish', 'asked')):
        put(fx, cue['at'] - .12, pop(), .22)
k = int(.2 * SR); c = np.cumsum(np.concatenate([np.ones(k), duck])); duck = (c[k:] - c[:-k]) / k
out = (np.tanh(mix * .5) * .42 + fx * .5) * duck[:, None] + speech[:, None]
end = int(1.2 * SR); out[-end:] *= np.linspace(1, 0, end)[:, None]
out *= .95 / np.abs(out).max()
with wave.open('build/raw.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype('<i2').tobytes())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', 'build/raw.wav', '-af', 'loudnorm=I=-15:TP=-1.2:LRA=9',
                '-ar', str(SR), 'build/sound.wav'], check=True)
