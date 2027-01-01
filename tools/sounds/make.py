"""Makes samples/ from free recordings of real instruments. The app doesn't need this file: it is kept so that the sounds can be made again.

    blender -b --factory-startup -P make.py -- <folder with the recordings> <folder for the result> [instrument ...]

It runs in Blender's own Python because that one brings numpy and a reader for sound files. Which recordings go where: README.md.
Every third note becomes one small file: in tune, as loud as its neighbours, beginning on time, and with an even tone colour. The app
moves a recording by one half step at most; where nobody recorded a note, the nearest one is moved here, and keeps its colour.
"""
import aud, numpy as np, collections, glob, json, os, re, sys

RAW, OUT, *ONLY = sys.argv[sys.argv.index('--') + 1:]
R, PEAK, HELD = 44100, .28, .36                      # samples a second; how far a struck and a held note may swing: the app multiplies every file by 2.4 (js/audio.js)
#  notes made        recordings                                loudness wanted, dies away, seconds
SETS = {
    'piano':    ((30, 99), 'salamander/*.mp3',                 .0810, True, None),
    'guitar':   ((39, 84), 'freepats/nylon/**/*.flac',         .0800, True, 4.0),
    'eguitar':  ((39, 84), 'freepats/eguitar/**/*.flac',       .0800, True, 4.5),
    'violin':   ((54, 99), 'vsco/violin/*.wav',                .0900, False, 3.15),
    'viola':    ((48, 93), 'iowa/viola/*.aif',                 .0900, False, 3.15),
    'cello':    ((36, 81), 'iowa/cello/*.aif',                 .0850, False, 3.15),
    'bass':     ((27, 60), 'vsco/bass/*.wav',                  .0800, False, 3.15),
    'flute':    ((60, 96), 'vsco/flute/*.wav',                 .0950, False, 3.15),
    'oboe':     ((57, 90), 'vsco/oboe/*.wav',                  .0900, False, 3.15),
    'clarinet': ((51, 90), 'vsco/clarinet/*.wav',              .0950, False, 3.15),
    'bassoon':  ((33, 75), 'vsco/bassoon*/*.wav',              .0880, False, 3.15),
    'trumpet':  ((51, 84), 'vsco/trumpet/*.wav',               .0850, False, 3.15),
    'horn':     ((39, 78), 'vsco/horn/*.wav',                  .0880, False, 3.15),
    'trombone': ((39, 72), 'vsco/trombone/*.wav',              .0850, False, 3.15),
    'tuba':     ((30, 60), 'vsco/tuba/*.wav',                  .0800, False, 3.15),
    'mallets':  ((48, 96), 'vsco/xylo/*.wav|vsco/marimba/*.wav', .0600, True, 2.0),
    'timpani':  ((39, 57), 'vsco/timpani/*.wav',               .0600, True, 3.6),
}
DRUM = {1: 'Snare2-HitSN_v3_rr1_Sum.wav', 2: 'Snare2-HitSN_v5_rr1_Sum.wav', 3: 'Snare2-HitSN_v7_rr1_Sum.wav'}      # soft, middle, loud
KETTLE = {'1': 89.7, '2': 122.3, '3': 142.7, '4': 168.7, '5': 191.1}      # the main tone of the five drums in Hz; the overtone a fifth above it is often louder
OPEN = {'viola': dict(C=48, G=55, D=62, A=69), 'cello': dict(C=36, G=43, D=50, A=57)}
STRUNG = ('piano', 'guitar', 'eguitar')      # tuned by their first partial; the piano keeps what its tuner did: low notes a little low, high ones a little high
PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
mid = lambda f: 69 + 12 * np.log2(max(f, 1.) / 440.)
hz = lambda m: 440. * 2 ** ((m - 69) / 12)

# ---------- reading and measuring ----------
def load(f):
    s = aud.Sound(f); d = np.asarray(s.data(), float); d = d[:, None] if d.ndim == 1 else d
    return d[:, int(np.argmax((d ** 2).sum(0)))], 96000 if 'Viola.arco' in f else int(s.specs[0])      # the viola's files say 44100, but they were made at 96000
def named(n):
    m = re.search(r'(?:^|_|[a-z])([A-G])([#bs]?)(-?\d)(?=[._]|$)', n); return PC[m[1]] + (m[2] in ('#', 's')) - (m[2] == 'b') + 12 * (int(m[3]) + 1) if m else None
def f0(x, r, lo=25., hi=2500.):      # the pitch of a steady sound: how soon it repeats itself
    x = x - x.mean(); n = 1 << int(np.ceil(np.log2(2 * len(x)))); a = np.fft.irfft((np.abs(np.fft.rfft(x * np.hanning(len(x)), n)) ** 2) ** .67)[:len(x)]; a /= a[0] + 1e-12
    i0, i1 = max(2, int(r / hi)), min(len(a) - 2, int(r / lo)); s = a[i0:i1]; pk = np.flatnonzero((s[1:-1] > s[:-2]) & (s[1:-1] >= s[2:])) + 1
    if not len(pk): return 1.
    best = pk[s[pk] > .86 * s[pk].max()][0] + i0; k = 1
    while best * (k + 1) < i1 and k < 8: k += 1                         # a later repetition gives the length more exactly
    c, w = int(best * k), max(2, best // 4); q = c - w + int(np.argmax(a[c - w:c + w + 1])); d = .5 * (a[q - 1] - a[q + 1]) / (a[q - 1] - 2 * a[q] + a[q + 1] + 1e-12)
    return r / ((q + d) / k)
def peakf(x, r, lo, hi):             # the strongest partial between two frequencies
    n = 1 << 18; S = np.abs(np.fft.rfft(x * np.hanning(len(x)), n)); f = np.fft.rfftfreq(n, 1 / r); m = np.flatnonzero((f > lo) & (f < hi)); q = int(m[np.argmax(S[m])]); L = np.log(S[q - 1:q + 2] + 1e-12)
    return f[q] + .5 * (L[0] - L[2]) / (L[0] - 2 * L[1] + L[2]) * f[1]
def first(x, r, k): return peakf(x[int(.2 * r):int(2. * r)], r, hz(k - .8), hz(k + .8))      # a stiff string's overtones are too high and fool f0: its first partial doesn't
def pitch(x, r, k, struck, b=1.6, a=.25):      # near the note k, averaged over the vibrato
    if struck: return peakf(x[int(.12 * r):int(1.2 * r)], r, hz(k - .8), hz(k + .8))
    b = min(b, len(x) / r - .05); T = np.arange(a, max(a + .01, b - .3), .15); v = np.array([f0(x[int(t * r):int((t + .3) * r)], r, hz(k - 3), hz(k + 3)) for t in T]) if b > a + .3 else np.array([f0(x[int(.05 * r):], r, hz(k - 3), hz(k + 3))])
    c = np.median(v); return float(np.mean(v[np.abs(np.log2(v / c)) < .05]))
def env(x, r, ms=20):
    w = max(1, int(r * ms / 1000)); c = np.cumsum(np.r_[0., x ** 2]); i = np.arange(0, len(x) - w, w); return np.sqrt((c[i + w] - c[i]) / w), w
def onset(x, r, db=-34): e, w = env(x, r, 5); return max(0, int(np.flatnonzero(e > e.max() * 10 ** (db / 20))[0] * w - .006 * r))
def split(x, r):                     # a file with a whole scale in it: where its notes are
    e, w = env(x, r, 20); on = e > e.max() * 10 ** (-36 / 20); out, i = [], 0
    while i < len(on):
        j = i
        while j < len(on) and on[j:j + 5].any(): j += 1
        if (j - i) * w > .9 * r: out.append((max(0, (i - 1) * w), j * w))
        i = max(j, i + 1)
    return out
def loud(x):                         # roughly how loud it is for an ear
    S = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / R); return float(np.sqrt(np.mean(np.fft.irfft(S * f ** 2 / (f ** 2 + 90. ** 2) * (1 + .9 * f ** 2 / (f ** 2 + 1700. ** 2)), len(x)) ** 2)))
def level(x, dies): return max(loud(x[i:i + int(.2 * R)]) for i in range(0, int(.21 * R), int(.05 * R))) if dies else loud(x[int(.1 * R):int(1.1 * R)])

# ---------- which recordings there are (worked out once, then remembered beside them) ----------
def scan(inst):
    memo = f'{RAW}/scan-{inst}.json'
    if os.path.exists(memo): return json.load(open(memo))
    L = []
    for f in sorted(q for p in SETS[inst][1].split('|') for q in glob.glob(f'{RAW}/{p}', recursive=True)):
        n = os.path.basename(f); x, r = load(f); at = os.path.relpath(f, RAW)
        if inst in OPEN:
            a, b = re.search(r'\.([A-G]b?\d)([A-G]b?\d)\.', n).groups(); lo, hi = (PC[q[0]] - (q[1] == 'b') + 12 * (int(q[-1]) + 1) for q in (a, b)); base = OPEN[inst][re.search(r'sul([CGDA])', n)[1]]
            for i, j in split(x, r):
                k = int(round(mid(f0(x[i:j][int(.35 * r):int(.85 * r)], r, 50, 1500))))
                if lo - 1 <= k <= hi + 1: L.append(dict(file=at, a=i, b=j, k=k, seen=k, sec=(j - i) / r, less=0 if base == OPEN[inst]['A'] else max(0, k - base - 7) * .4))      # high up on a low string sounds dull
            continue
        y = x[onset(x, r):]; k = named(n)
        if inst == 'timpani': k = seen = mid(peakf(y[int(.12 * r):int(1.2 * r)], r, KETTLE[n[7]] * .96, KETTLE[n[7]] * 1.04))
        elif k is None: continue
        else: h = y[int(.30 * r):int(.75 * r)] if len(y) > .8 * r else y[int(.05 * r):]; seen = mid(peakf(h, r, hz(k - 26), hz(k + 26)) if inst == 'mallets' else f0(h, r))
        v = re.search(r'_v(\d)', n); less = {'2': 0, '3': .9, '4': 1.8, '1': 2.7}.get(v[1], 4) if v else 0 if re.search(r'_f\.|soft_01|ff_|loud', n) else 1.5      # a middle loudness, if there is a choice
        L.append(dict(file=at, a=0, b=len(x), k=k, seen=seen, sec=len(y) / r, less=less))
    if inst not in OPEN and inst != 'timpani':      # some sets count their octaves from another place
        off = collections.Counter(int(round((q['seen'] - q['k']) / 12)) * 12 for q in L).most_common(1)[0][0]
        for q in L: q['k'] += off
    json.dump(L, open(memo, 'w')); return L
def choose(inst, L, m):
    def cost(q):
        if inst == 'mallets' and (m < 58.5) != ('marimba' in q['file']): return 99      # below the xylophone's reach a marimba plays
        return abs(q['k'] - m) + q['less'] + (2. if q['sec'] < 1.6 and inst != 'mallets' else 0.)
    return min(L, key=cost)

# ---------- making a note ----------
def resample(x, step, n):            # reads x at another speed (a windowed sinc)
    c = min(1., 1. / step); t = np.arange(n) * step; k0 = np.floor(t).astype(int); y = np.zeros(n); W = 14
    for j in range(-W + 1, W + 1): k = k0 + j; u = t - k; g = np.sinc(u * c) * c * np.cos(np.clip(u / W, -1, 1) * np.pi / 2) ** 2; ok = (k >= 0) & (k < len(x)); y[ok] += g[ok] * x[k[ok]]
    return y
GRID = np.log2(np.geomspace(40, 16000, 140))
def outline(y, f, top=12000.):       # the smooth outline of the overtones, in dB over GRID: the tone colour
    n = 1 << 17; h = y[int(.15 * R):int(1.4 * R)]; S = np.abs(np.fft.rfft(h * np.hanning(len(h)), n)); q = np.fft.rfftfreq(n, 1 / R); K = np.arange(1, max(3, int(top / f) + 1)); A = np.array([S[(q > k * f * .97) & (q < k * f * 1.03)].max() for k in K]); own = np.log2(K * f)
    W = np.exp(-.5 * ((np.clip(GRID, own[0], own[-1])[:, None] - own[None, :]) / .45) ** 2) + 1e-12; return (W * (20 * np.log10(A / A.max() + 1e-5))).sum(1) / W.sum(1)
def equal(y, G): S = np.fft.rfft(y); q = np.fft.rfftfreq(len(y), 1 / R); return np.fft.irfft(S * 10 ** (np.interp(np.log2(np.maximum(q, 1)), GRID, G) / 20), len(y))
def colour(y, f1, f2): E = outline(y, f2, min(12000., 14000. * f2 / f1)); d = np.log2(f2 / f1); return equal(y, np.clip(np.interp(GRID + d, GRID, E) - E, -14, 14))      # moved from f1 to f2: the outline goes back to where it was
def quick(y):                        # a bow or a breath takes its time: begin so late that the note stands after about 50 ms
    e, w = env(y, R, 8); t = np.flatnonzero(e > .5 * np.median(e[int(.5 * R / w):int(1.2 * R / w)]))[0] * w; y = y[max(0, t - int(.045 * R)):].copy(); n = int(.012 * R); y[:n] *= .5 - .5 * np.cos(np.linspace(0, np.pi, n)); return y
def held(x, sec):                    # steady and long enough; the app goes on with the part after the first second for as long as a note is held
    e, w = env(x, R, 40); top = np.median(e[int(.5 * R / w):int(1.6 * R / w)]); last = np.flatnonzero(e > .45 * top)[-1] * w; x = x[:max(int(1.2 * R), last - int(.06 * R))]; J = int(.30 * R)
    while len(x) < sec * R: a = x[int(.75 * R):]; f = np.sin(np.linspace(0, np.pi / 2, J)); x = np.r_[x[:-J], x[-J:] * f[::-1] + a[:J] * f, a[J:]]
    x = x[:int(sec * R)]; e, w = env(x, R, 60); t = (np.arange(len(e)) + .5) * w; e = np.convolve(np.r_[[e[0]] * 4, e, [e[-1]] * 4], np.ones(9) / 9, 'valid'); g = np.clip(np.median(e[int(.8 * R / w):]) / (e + 1e-9), .4, 2.5); g[t < .12 * R] = g[np.flatnonzero(t >= .12 * R)[0]] ** .5
    return x * np.interp(np.arange(len(x)), t, g)
def longer(y, sec):                  # a plucked note whose recording ends too early goes on dying away as it began to
    e, w = env(y, R, 30); t = (np.arange(len(e)) + .5) * w / R; L = len(y) / R; m = (t > .2 * L) & (t < .8 * L); k = np.polyfit(t[m], 20 * np.log10(e[m] + 1e-9), 1)[0]
    if L >= sec or k * L < -45: return y
    z = (y * 10 ** (-k * np.arange(len(y)) / R / 20))[:int(.84 * len(y))]; a0, J, end = int(.35 * len(z)), int(.10 * R), len(z)
    while len(z) < sec * R: p = z[a0:end]; f = np.sin(np.linspace(0, np.pi / 2, J)); z = np.r_[z[:-J], z[-J:] * f[::-1] + p[:J] * f, p[J:]]
    z = z[:int(sec * R)]; return z * 10 ** (k * np.arange(len(z)) / R / 20)
def calm(x, top):                    # takes back a blow that is too strong the way a hand on a fader would, 6 ms ahead: that adds no tones of its own
    b, k = 32, int(.006 * R / 32) + 1; n = len(x) // b + 1; need = np.minimum(1, top / (np.abs(np.r_[x, np.zeros(n * b - len(x))]).reshape(n, b).max(1) + 1e-9)); q = np.r_[np.ones(k), need, np.ones(k)]; low = np.min([q[i:i + n] for i in range(2 * k + 1)], 0)
    for i in range(1, n): low[i] = min(low[i], low[i - 1] + b / R / .08)      # and lets go again within 80 ms
    w = np.hanning(2 * k + 3)[1:-1]; g = np.convolve(np.r_[np.full(k, low[0]), low, np.full(k, low[-1])], w / w.sum(), 'valid'); return x * np.interp(np.arange(len(x)), (np.arange(n) + .5) * b, g)
def finish(x, want, dies):           # as loud as wanted. Only the first blow of a struck note may be held back a little; a held tone never is
    x = x * want / level(x, dies); over = np.abs(x).max() / (PEAK if dies else HELD)
    if over > 1: x = calm(x, PEAK) if dies else x / over
    x = x.copy(); n, m = int(.002 * R), int(.05 * R); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x, over
def write(p, x): os.makedirs(os.path.dirname(p), exist_ok=True); aud.Sound.buffer(np.asarray(x, np.float32)[:, None], R).write(p, R, aud.CHANNELS_MONO, aud.FORMAT_S16, aud.CONTAINER_MP3, aud.CODEC_MP3, 96000)

def make(inst):
    (lo, hi), _, want, dies, sec = SETS[inst]; L = scan(inst); struck = inst in ('timpani', 'mallets'); made, rows, last = [], [], (None, None)
    for m in range(lo, hi + 1, 3):
        q = choose(inst, L, m)
        if last[0] != q['file']: last = (q['file'], load(f"{RAW}/{q['file']}"))
        x, r = last[1]; x = x[q['a']:q['b']]; x = x[onset(x, r):]; true = pitch(x, r, q['k'], struck, .9 if dies else 1.6); true = true if abs(mid(true) - q['k']) < 1.3 else hz(q['k']); true = first(x, r, q['k']) if inst in STRUNG else true; true = true / 2 ** (np.clip(mid(true) - q['k'], -.12, .12) / 12) if inst == 'piano' else true; rate = hz(m) / true; s = sec or float(np.clip(8.5 - (m - 36) * .09, 3., 7.))
        y = resample(x, rate * r / R, int(min(s if dies else 6., len(x) / r / rate) * R) - 30); S = np.fft.rfft(y); f = np.fft.rfftfreq(len(y), 1 / R); y = np.fft.irfft(S * f ** 4 / (f ** 4 + (.45 * hz(m)) ** 4), len(y)); y = y[onset(y, R):]
        if abs(q['k'] - m) > 1.2 and inst != 'timpani': y = colour(y, true, hz(m))
        made.append([m, q, longer(y, 2.4) if inst == 'guitar' else y if dies else held(quick(y), sec)])
    if inst not in ('piano', 'mallets', 'timpani'):      # neighbours recorded on another string or day: bring their colours closer together
        E = np.array([outline(y, hz(m)) for m, _, y in made]); on = np.array([GRID > np.log2(hz(m) * .8) for m, _, _ in made]); band = (GRID > np.log2(300)) & (GRID < np.log2(4000)); E -= E[:, band].mean(1, keepdims=True); M = np.array([m for m, _, _ in made], float)
        for i, row in enumerate(made):
            W = np.exp(-.5 * ((M - M[i]) / 4.5) ** 2)[:, None] * on; T = (W * E).sum(0) / np.maximum(W.sum(0), 1e-9); G = np.where(on[i], np.clip(.6 * (T - E[i]), -6, 6), 0); row[2] = equal(row[2], np.convolve(np.r_[[G[0]] * 6, G, [G[-1]] * 6], np.ones(13) / 13, 'valid'))
    for m, q, y in made:
        if dies: n = int(min(.9, len(y) / R * .3) * R); y = y.copy(); y[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
        y, over = finish(y, want, dies); p = f'{OUT}/{inst}/{m}.mp3'; write(p, y); z, r = load(p); a = onset(z, r); z = z[a:]; e, w = env(z, r, 8); stand = np.flatnonzero(e > .5 * (e.max() if dies else np.median(e[60:140])))[0] * w / r
        rows.append((m, q['k'] - m, 100 * (mid(first(z, r, m) if inst in STRUNG else pitch(z, r, m, struck, .9 if dies else 1.6)) - m), over, len(z) / r, level(z, dies) / want, a / r + stand, outline(z, hz(m)), os.path.basename(q['file'])))
    a = np.array([q[:7] for q in rows]); band = (GRID > np.log2(300)) & (GRID < np.log2(4000)); C = np.array([q[7][band] for q in rows]); C -= C.mean(1, keepdims=True); step = np.sqrt(((C[1:] - C[:-1]) ** 2).mean(1)); print(f'{inst}: {len(rows)} notes {lo}-{hi} from {len(L)} recordings; moved {a[:, 1].min():.1f}..{a[:, 1].max():.1f}; tuning {a[:, 2].min():+.0f}..{a[:, 2].max():+.0f} cents; seconds {a[:, 4].min():.1f}-{a[:, 4].max():.1f}; loudness {a[:, 5].min():.2f}-{a[:, 5].max():.2f}; stands after {1000 * a[:, 6].min():.0f}-{1000 * a[:, 6].max():.0f} ms; peak x{a[:, 3].max():.1f}; tone changes from note to note by {np.median(step):.1f}, at most {step.max():.1f} dB at {rows[int(np.argmax(step))][0]}', flush=True)
    for q in rows:
        if abs(q[1]) > 3.5 or abs(q[2]) > 7 or q[6] > .09 or q[5] < .8: print(f'    {q[0]}: {q[8]}, moved {q[1]:.1f}, {q[2]:+.0f} cents, stands after {1000 * q[6]:.0f} ms, loudness {q[5]:.2f}')
    open(f'{RAW}/used-{inst}.txt', 'w').write(''.join(f'{q[0]}.mp3 from {q[8]}\n' for q in rows))
def drum():
    for n, name in DRUM.items():
        x, r = load(f'{RAW}/vsco/snare/{name}'); x = x[onset(x, r, -26):]; y = resample(x, r / R, int(min(.45, len(x) / r - .01) * R)); m = int(.25 * R); y[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2; y = y * .24 / np.abs(y).max(); write(f'{OUT}/drum/{n}.mp3', y); z, r = load(f'{OUT}/drum/{n}.mp3'); print(f'drum {n}: {name}, {len(z) / r:.2f} s, peak {np.abs(z).max():.2f}, loudness {level(z, True):.3f}, begins after {1000 * onset(z, r) / r:.0f} ms')

for inst in ONLY or [*SETS, 'drum']: drum() if inst == 'drum' else make(inst)
