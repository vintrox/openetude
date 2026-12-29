// Plays made-up notes to the app's own listening code (js/audio.js) and checks what it reports: fast passages, very high and very low
// notes, slurred and separate, and two notes at once on a bowed string. Run with:  node tests/listening.js
// No microphone is involved: the sound is worked out here, sample by sample, and time is moved on by hand.
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) failures++; console.log((c ? '  ok   ' : '  FAIL ') + m); };
const SR = 48000, midi = f => 69 + 12 * Math.log2(f / 440), hz = m => 440 * Math.pow(2, (m - 69) / 12);

// notes: [{ m, at, len, vol }] in seconds;   tone: loudness of each overtone;   gap: silence before the next note (0 = slurred)
function signal(notes, tone, seed = 7) {
  let r = seed; const noise = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5) * 0.004, end = Math.max(...notes.map(n => n.at + n.len)) + 0.6, out = new Float32Array(Math.ceil(end * SR));
  for (const n of notes) { const a = Math.floor(n.at * SR), len = Math.floor(n.len * SR), rise = Math.min(0.012, n.len / 6) * SR, fall = Math.min(0.018, n.len / 6) * SR, w = (2 * Math.PI * hz(n.m)) / SR;
    for (let i = 0; i < len + fall && a + i < out.length; i++) { const env = Math.min(1, i / rise) * (i > len ? Math.max(0, 1 - (i - len) / fall) : 1); let v = 0; tone.forEach((h, k) => { if (hz(n.m) * (k + 1) < SR / 2) v += h * Math.sin(w * (k + 1) * i + k); }); out[a + i] += 0.16 * (n.vol || 1) * env * v; } }
  for (let i = 0; i < out.length; i++) out[i] += noise();
  return out;
}
// a plain transform, enough to stand in for the browser's own spectrum
function spectrum(x) { const N = x.length, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[i] * (0.42 - 0.5 * Math.cos((2 * Math.PI * i) / N) + 0.08 * Math.cos((4 * Math.PI * i) / N));
  for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= N; len <<= 1) { const a = (-2 * Math.PI) / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2, tr = re[q] * c - im[q] * s, ti = re[q] * s + im[q] * c; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; } }
  return Float32Array.from({ length: N / 2 }, (_, i) => 20 * Math.log10(Math.hypot(re[i], im[i]) / N + 1e-12)); }

async function listen(sound, { shortest, low, high = 1800, min = 55, chord, reopen, start, during, end: at } = {}) {      // reopen: the microphone is switched off and on then (seconds); at: looks at the listening code at the end
  let now = 0; const timers = [], heard = [], chords = [];
  const part = () => new Proxy(function () {}, { get: (t, k) => (k in t ? t[k] : (t[k] = part())), set: (t, k, v) => ((t[k] = v), true), apply: () => part() });
  function AudioContext() { return { sampleRate: SR, currentTime: 0, destination: {}, resume: () => Promise.resolve(), createGain: part, createBiquadFilter: part, createOscillator: part, createBufferSource: part, createMediaStreamSource: () => ({ connect() {}, disconnect() {} }),
    createAnalyser() { const a = { fftSize: 2048, smoothingTimeConstant: 0, get frequencyBinCount() { return a.fftSize / 2; }, connect() {},
      getFloatTimeDomainData(b) { const end = Math.floor((now / 1000) * SR); for (let i = 0; i < b.length; i++) { const k = end - b.length + i; b[i] = k >= 0 && k < sound.length ? sound[k] : 0; } },
      getFloatFrequencyData(b) { const t = new Float32Array(a.fftSize); a.getFloatTimeDomainData(t); b.set(spectrum(t)); } }; return a; } }; }
  const box = { console, AudioContext, performance: { now: () => now }, navigator: { mediaDevices: { getUserMedia: () => Promise.resolve({ getAudioTracks: () => [], getTracks: () => [] }) } }, setTimeout, clearTimeout,
    setInterval: (f, ms) => (timers.push({ f, ms, next: now + ms }), timers.length), clearInterval: id => { if (timers[id - 1]) timers[id - 1].f = null; } };
  box.window = box; vm.createContext(box); vm.runInContext(read('music.js') + '\n;' + read('audio.js') + '\n;globalThis.S = Sound;', box);
  const S = box.S; S.minFreq = min; S.maxFreq = high; S.chordMode = !!chord;
  S.onNote = (m, cents) => heard.push({ m, cents, t: S.noteStart / 1000, at: now / 1000 }); S.onChord = () => chords.push(S.judgeStop(chord));
  if (start) start(S); await S.startMic(); S.setPace(shortest, low);
  for (const end = (sound.length / SR) * 1000; now < end; now += 1) { if (during && now === Math.round(during[0] * 1000)) during[1](S); if (reopen && now === reopen * 1000) { S.stopMic(); await S.startMic(); S.setPace(shortest, low); timers.forEach(t => (t.next = Math.max(t.next, now))); } for (const t of [...timers]) if (t.f && now >= t.next) { t.next += t.ms; t.f(); } }
  if (at) at(S);
  return chord ? chords : heard;
}
const BOWED = [1, 0.7, 0.5, 0.35, 0.25, 0.2, 0.15, 0.1], BLOWN = [1, 0.35, 0.18, 0.08], BRASSY = [1, 0.9, 0.75, 0.55, 0.4, 0.28, 0.18, 0.1];
const run = (ms, each, gap = 0) => ms.map((m, i) => ({ m, at: 0.3 + i * each, len: each - gap }));
const up = (from, steps) => { const o = [from]; steps.forEach(s => o.push(o[o.length - 1] + s)); return o; }, MAJ = [2, 2, 1, 2, 2, 2, 1];

(async () => {
  console.log('What the app hears');
  const scale = (from, oct) => { const u = up(from, Array(oct).fill(MAJ).flat()); return [...u, ...u.slice(0, -1).reverse()]; };
  // a run is heard if nearly every note is reported, in order, close to when it was played
  async function passage(name, ms, each, tone, o = {}, gap = 0) {
    const notes = run(ms, each, gap), got = await listen(signal(notes, tone), { shortest: each, low: hz(Math.min(...ms)), high: Math.max(1800, hz(Math.max(...ms) + 4)), min: o.min || 55, ...o });
    let hit = 0, late = 0; const used = new Set();
    notes.forEach(n => { const i = got.findIndex((g, k) => !used.has(k) && g.m === n.m && Math.abs(g.t - n.at) < Math.max(0.09, each * 0.6)); if (i >= 0) { used.add(i); hit++; late += got[i].t - n.at; } });
    const extra = got.length - used.size, share = hit / notes.length;
    ok(share >= 0.93 && extra <= Math.ceil(notes.length * 0.07), `${name}: ${hit} of ${notes.length} notes, ${extra} extra, ${Math.round((1000 * late) / (hit || 1))} ms late on average`);
  }
  await passage('violin, three octaves in slurred sixteenths at 92', scale(55, 3), 0.163, BOWED);
  await passage('violin, three octaves in slurred sixteenths at 120', scale(55, 3), 0.125, BOWED);
  await passage('violin, separate sixteenths at 120', scale(55, 3), 0.125, BOWED, {}, 0.02);
  await passage('violin, up to E7', scale(76, 2), 0.16, BOWED);
  await passage('cello, four octaves in sixteenths at 92', scale(36, 4), 0.163, BOWED, { min: 50 });
  await passage('double bass, two octaves in triplets at 100', scale(28, 2), 0.2, BOWED, { min: 36 });
  await passage('flute, three octaves in sixteenths at 92', scale(60, 3), 0.163, BLOWN);
  await passage('trumpet, two octaves tongued at 112', scale(53, 2), 0.134, BRASSY, {}, 0.025);
  await passage('tuba, two octaves in sixteenths at 80', scale(34, 2), 0.1875, BRASSY, { min: 36 });
  await passage('flute, one note double-tongued at 112', Array(16).fill(74), 0.134, BLOWN, {}, 0.03);
  await passage('piano, a quick scale (shorter than the app can take its time over)', scale(60, 2), 0.18, [1, 0.5, 0.3, 0.15]);
  await passage('slow notes, heard the steady way', scale(60, 1), 0.6, BOWED);
  ok((await listen(signal(run([60], 0.8), BOWED), { shortest: 0.8, low: hz(60) })).length === 1, 'one long note is reported once');

  ok((await listen(signal([0, 1, 2, 3].map(k => ({ m: midi(k ? 2400 : 3200), at: 0.3 + k * 0.5, len: 0.045 })), [1]), { shortest: 0.125, low: hz(76), high: 4000 })).length === 0, 'the metronome\'s click is not taken for a very high note');
  const both = (a, b, ca = 0, cb = 0) => signal([{ m: a + ca / 100, at: 0.3, len: 1.4 }, { m: b + cb / 100, at: 0.3, len: 1.4 }], BOWED);
  for (const [name, a, b] of [['third', 72, 76], ['sixth', 62, 71], ['octave', 57, 69], ['fifth', 55, 62], ['tenth', 60, 76], ['third high up', 84, 88], ['third on the cello', 45, 49]]) {
    const r = (await listen(both(a, b), { chord: [hz(a), hz(b)] }))[0];
    ok(r && r.ok && r.cents.every(c => Math.abs(c) <= 6), `two notes, a ${name}: ${r ? (r.ok ? 'heard' : 'refused') + ', ' + r.cents.join(' and ') + ' cents out' : 'nothing heard'}`);
  }
  { const r = (await listen(both(72, 76, 0, -22), { chord: [hz(72), hz(76)] }))[0]; ok(r && Math.abs(r.cents[1] + 22) <= 6 && Math.abs(r.cents[0]) <= 6, `the upper note 22 cents flat is measured: ${r && r.cents}`); }
  { const r = (await listen(both(72, 75), { chord: [hz(72), hz(76)] }))[0]; ok(r && !r.ok, 'a wrong upper note is not accepted'); }
  { const r = (await listen(signal([{ m: 72, at: 0.3, len: 1.4 }], BOWED), { chord: [hz(72), hz(76)] }))[0]; ok(r && !r.ok && r.missing.includes(1), 'one note alone is not accepted as two'); }

  // ---- faint instruments: what the microphone of a phone makes of a piano ----
  // Notes out of a small loudspeaker (little bass, dying away, damped when the key is let go), as loud as `level`, in a room with some noise.
  console.log('\nFaint instruments');
  const rnd = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5; };      // (numbers that don't repeat: noise that does would have a pitch)
  const silence = (sec, noise = 0.0003) => { const r = rnd(3); return Float32Array.from({ length: sec * SR }, () => r() * noise * Math.sqrt(12)); };
  function key(x, { m, at, len, level, ring = 1.6, over }) {      // over: how long the octave above rings on, if it outlasts the note itself
    const A = Math.floor(at * SR), f = hz(m), N = Math.floor((len + 0.4) * SR), y = new Float32Array(N), amp = [1, 0.6, 0.4, 0.25, 0.15, 0.1, 0.06].map((v, k) => { const F = f * (k + 1); return F > SR / 2.2 ? 0 : (v * F * F) / (F * F + 200 * 200); });
    for (let i = 0; i < N; i++) { const t = i / SR, e = Math.min(1, t / 0.004) * (t > len ? Math.exp(-(t - len) / 0.05) : 1); let v = 0; amp.forEach((g, k) => { const out = over && k === 1; if (g) v += g * Math.exp(-t / ((out ? over : ring) / (1 + (out ? 0 : 0.35 * k)))) * Math.sin(2 * Math.PI * f * (k + 1) * t + k); }); y[i] = v * e; }
    let sum = 0; const W = Math.floor(0.09 * SR); for (let i = 0; i < W; i++) sum += y[i] * y[i];
    const g = level / Math.sqrt(sum / W); for (let i = 0; i < N && A + i < x.length; i++) x[A + i] += y[i] * g; return x;
  }
  const keys = (x, ms, at, each, level, o = {}) => { ms.forEach((m, i) => key(x, { m, at: at + i * each, len: each * 0.8, level: Array.isArray(level) ? level[i] : level, ...o })); return x; };
  function click(x, at, f, amp) { const A = Math.floor(at * SR); for (let i = 0; i < 0.07 * SR && A + i < x.length; i++) { const t = i / SR, g = t < 0.003 ? 1e-4 * Math.pow(amp / 1e-4, t / 0.003) : amp * Math.pow(1e-4 / amp, (t - 0.003) / 0.067), p = (f * t) % 1; x[A + i] += g * (p < 0.5 ? 4 * p - 1 : 3 - 4 * p); } return x; }
  const C = [60, 62, 64, 65, 67, 69, 71, 72];
  async function exact(name, x, want, o = {}) { const got = (await listen(x, o)).map(n => n.m); ok(got.join() === want.join(), `${name}: ${got.join() === want.join() ? (want.length ? want.length + ' notes, none extra' : 'nothing') : `heard ${got.join(' ') || 'nothing'} instead of ${want.join(' ') || 'nothing'}`}`); }
  for (const level of [0.05, 0.015, 0.006, 0.002]) await exact(`piano scale, key by key, as faint as ${level}`, keys(silence(9), C, 1, 0.9, level), C);
  const LOW = [48, 43, 45, 40, 41, 36, 43, 48]; await exact('the left hand down to low C, 0.006', keys(silence(9), LOW, 1, 0.9, 0.006), LOW);
  for (const level of [0.05, 0.006]) await exact(`the same key four times, ${level}`, keys(silence(5), [60, 60, 60, 60], 1, 0.8, level), [60, 60, 60, 60]);
  await exact('one long note that dies away', key(silence(8), { m: 57, at: 1, len: 6, level: 0.01, ring: 2.5 }), [57]);
  await exact('one long note whose octave outlasts it', key(silence(8), { m: 48, at: 1, len: 6, level: 0.02, ring: 0.8, over: 4 }), [48]);
  { const loud = [0.03, 0.012, 0.006, 0.02, 0.004, 0.03, 0.012, 0.006, 0.02, 0.004], ms = [...C, 72, 71]; await exact('loud and soft notes mixed', keys(silence(11), ms, 1, 0.9, loud), ms); }
  { const q = [60, 62, 64, 65, 67, 65, 64, 62, 60, 64, 67, 72]; await exact('quick notes, 0.008', keys(silence(4), q, 1, 0.18, 0.008, { ring: 1 }), q, { shortest: 0.18, low: hz(60) }); }
  { const x = keys(silence(8), C, 1, 0.75, 0.006); for (let k = 0; k < 9; k++) click(x, 1 + k * 0.75, k % 4 ? 2400 : 3200, 0.3); await exact('with the click right beside the microphone', x, C); }
  { const x = key(silence(10), { m: 52, at: 1, len: 0.4, level: 0.15 }); const got = (await listen(keys(x, C, 2.5, 0.9, 0.006))).map(n => n.m); ok([[52, ...C], [52, ...C.slice(1)]].some(w => w.join() === got.join()), `a loud voice first, then a faint piano: at most one note is missed (heard ${got.join(' ')})`); }
  // what must not become a note
  for (const noise of [0.0003, 0.003, 0.009]) await exact(`noise in the room, ${noise}`, silence(5, noise), []);
  { const x = silence(6); for (let i = 0; i < x.length; i++) x[i] += 0.003 * (Math.sin((2 * Math.PI * 120 * i) / SR) + Math.sin((2 * Math.PI * 240 * i) / SR)); await exact('the hum of the mains', x, []); }
  { const x = keys(silence(20), C.slice(0, 5), 1, 0.8, 0.08); await exact('a loud piano, and then faint music next door', keys(x, [67, 64, 69, 71, 72, 67, 64, 60, 62, 64, 65, 67, 69, 71], 7, 0.9, 0.002), C.slice(0, 5)); }
  { const x = silence(6); for (let i = 0; i < 4 * SR; i++) { const t = i / SR; let v = 0; [1, 0.7, 0.5, 0.35, 0.2].forEach((h, k) => (v += h * Math.sin(2 * Math.PI * hz(62) * (k + 1) * t))); x[SR + i] += (0.002 + 0.05 * Math.min(1, t / 2.5)) * v * Math.min(1, t / 0.05) * (t > 3.9 ? (4 - t) * 10 : 1); } await exact('a bowed note that grows from nothing is one note', x, [62]); }
  for (const level of [0.05, 0.004]) { const x = silence(7); for (let k = 0; k < 3; k++) [60, 64].forEach(m => key(x, { m, at: 1 + k * 2, len: 1.5, level })); const got = await listen(x, { chord: [hz(60), hz(64)] }); ok(got.length === 3 && got.every(c => c.ok), `two keys together three times, ${level}: ${got.length} heard, ${got.filter(c => c.ok).length} right`); }
  // one note after another without a new stroke, as a bow or a breath makes them: an octave down and up, the second one softer
  const held = (x, m, from, to, level) => { for (let i = Math.floor(from * SR); i < to * SR; i++) { const t = i / SR, e = Math.min(1, (t - from) / 0.03, (to - t) / 0.03); let v = 0; BLOWN.forEach((h, k) => (v += h * Math.sin(2 * Math.PI * hz(m) * (k + 1) * t))); x[i] += level * 1.35 * Math.max(0, e) * v; } return x; };
  for (const [name, a, b] of [['down', 69, 57], ['up', 57, 69]]) await exact(`an octave slurred ${name}, the second note softer`, held(held(silence(5), a, 1, 2.51, 0.08), b, 2.49, 4, 0.035), [a, b]);
  await exact('short notes just loud enough to begin with', C.reduce((x, m, i) => key(x, { m, at: 1 + i * 0.5, len: 0.13, level: 0.011 }), silence(6)), C);
  { const x = silence(8); for (let i = SR; i < 7 * SR; i++) { const t = i / SR - 1; x[i] += 0.0145 * Math.exp(-t / 6) * (1 + 0.35 * Math.sin(2 * Math.PI * 1.3 * t)) * Math.min(1, t / 0.01) * (Math.sin(2 * Math.PI * hz(57) * t) + 0.5 * Math.sin(4 * Math.PI * hz(57) * t)); } await exact('a long note that wavers around the limit', x, [57]); }
  { const x = silence(7); const r = rnd(5); for (let i = 2 * SR; i < 6 * SR; i++) x[i] += r() * 0.004 * Math.sqrt(12); const got = await listen(x, { chord: [hz(60), hz(64)] }); ok(got.length === 0, `on a page that waits for chords, noise that starts suddenly is ${got.length ? `taken for ${got.length} chords` : 'no chord'}`); }
  { const x = keys(silence(12), C.slice(0, 3), 1, 0.9, 0.15); keys(x, C, 4.6, 0.9, 0.002); const with0 = (await listen(x)).length, got = (await listen(x, { reopen: 4 })).map(n => n.m); ok(with0 < 11 && got.join() === [...C.slice(0, 3), ...C].join(), `after switching the microphone off and on it starts afresh: ${got.join(' ')}`); }
  { let up, late; const x = keys(silence(10), C.slice(0, 3), 1, 0.9, 0.004), r = rnd(9); await listen(x, { end: S => (up = S.auto || 1) }); for (let i = 4 * SR; i < 10 * SR; i++) x[i] += r() * 0.004 * Math.sqrt(12); await listen(x, { end: S => (late = S.auto || 1) }); ok(up > 10 && late < 2, `turned up ${up.toFixed(1)} times, and ${late.toFixed(1)} times once the room has become noisy`); }
  { const x = keys(silence(9), C, 1, 0.9, 0.006), got = await listen(x), far = Math.max(...got.map((n, i) => Math.abs(n.t - (1 + i * 0.9)))); ok(got.length === 8 && far < 0.06, `the beginning of faint notes is known to within ${Math.round(far * 1000)} ms`); }
  { let was, now; await listen(keys(silence(6), C.slice(0, 4), 1, 0.9, 0.004), { end: S => { was = S.auto; S.setBoost(3); now = S.auto; } }); ok(was > 10 && now === 1, `when the boost is changed by hand it judges the loudness anew (${was.toFixed(1)}, then ${now})`); }
  // while the app itself plays something, its own sound out of the loudspeaker is no stroke
  { const strokes = [], x = keys(silence(5), [60, 62, 64], 1, 0.9, 0.05); await listen(x, { start: S => { S.onOnset = t => strokes.push(t); }, during: [1.85, S => S._deafen(0.8)] }); ok(strokes.length === 2 && !strokes.some(t => t > 1850 && t < 2650), `strokes are noticed at ${strokes.map(t => (t / 1000).toFixed(2)).join(' and ')} s, not while the app plays`); }
  // the same key quickly again: let go for a moment only
  for (const level of [0.05, 0.006]) for (const gap of [0.06, 0.1]) await exact(`the same key six times, let go for ${gap * 1000} ms, ${level}`, Array(6).fill(0).reduce((x, _, i) => key(x, { m: 64, at: 1 + i * 0.45, len: 0.45 - gap, level }), silence(5)), Array(6).fill(64));
  // The beat detector: behind its filters (as the browser makes them) the click stays below the limit, however much a faint instrument is turned up.
  { const made = []; const code = read('audio.js'), cut = /const cut = (\[\[.*?\]\])\.map/.exec(code), most = /const beats = .*?Math\.min\((\d+), v\)/.exec(code), limit = /level > (0\.\d+) && level > 1\.8/.exec(code);
    if (ok(cut && most && limit, 'the filters and limits of the beat detector are where this test looks for them') || (cut && most && limit)) {
      const biquad = (type, f0) => { const w = (2 * Math.PI * f0) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * (type === 'notch' ? 1.5 : Math.pow(10, 1 / 20))), b = type === 'lowpass' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [1, -2 * c, 1]; return x => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x.map(v => { const y = (b[0] * v + b[1] * x1 + b[2] * x2 + 2 * c * y1 - (1 - al) * y2) / (1 + al); x2 = x1; x1 = v; y2 = y1; y1 = y; return y; }); }; };
      const chain = JSON.parse(cut[1].replace(/'/g, '"')).map(([t, f]) => biquad(t, f)), peak = x => { let y = Float64Array.from(x); chain.forEach(f => (y = f(y))); let m = 0; for (let e = 512; e < y.length; e += 384) { let t = 0; for (let k = e - 512; k < e; k++) t += y[k] * y[k]; m = Math.max(m, Math.sqrt(t / 512)); } return m; };
      const worst = Math.max(...[2400, 3200].map(f => peak(click(silence(1, 0), 0.3, f, 1)))) * +most[1]; ok(worst < +limit[1], `the loudest possible click comes to ${worst.toFixed(3)} at the beat detector (a beat needs ${limit[1]})`);
      const soft = peak(key(silence(1, 0), { m: 60, at: 0.3, len: 0.5, level: 0.012 })) * +most[1]; ok(soft > +limit[1], `a faint note (0.012) comes to ${soft.toFixed(3)} there`); } void made; }
  console.log(failures ? `\n${failures} of ${checks} FAILED` : `\nAll ${checks} listening checks passed`); process.exit(failures ? 1 : 0);
})();
