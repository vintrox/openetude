// Checks what the app tells an iPhone or iPad about its sound (js/audio.js). Run with:  node tests/sound.js
// Safari silences a page on a phone that is switched to silent unless the page says 'playback', and switches the microphone off if the
// page says so while listening. Here a stand-in browser writes down, in order, what it was told and when the microphone was asked for.
const fs = require('fs'), path = require('path'), vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'audio.js'), 'utf8') + '\n;globalThis.Sound = Sound;';
let failures = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) failures++; };
// session: 'yes' | 'none' (a browser without it) | 'refuses'.   mic: 'yes' | 'no' (not allowed) | 'gone' (the chosen one is unplugged)
function load({ session = 'yes', mic = 'yes', fallback = true, more = {} } = {}) {
  const told = [], asked = [], made = [];
  const part = () => new Proxy(function () {}, { get: (t, k) => (k in t ? t[k] : k === 'length' ? 0 : (t[k] = part())), set: (t, k, v) => ((t[k] = v), true), apply: () => part() });
  function AudioContext() { told.push('sound'); return { sampleRate: 48000, currentTime: 0, destination: {}, resume: () => Promise.resolve(), createAnalyser: () => ({ frequencyBinCount: 8, connect() {} }),
    createGain: part, createBiquadFilter: part, createOscillator: part, createBufferSource: () => { const p = part(); made.push(p); return p; }, decodeAudioData: b => Promise.resolve({ duration: 3, from: b, getChannelData: () => [] }), createBuffer: () => ({ getChannelData: () => [] }), createPeriodicWave: part, createMediaStreamSource: () => { told.push('listening'); return { connect() {}, disconnect() {} }; } }; }
  const no = name => Promise.reject(Object.assign(new Error(name), { name }));
  const navigator = { mediaDevices: { getUserMedia: o => { told.push('microphone'); return mic === 'no' ? no('NotAllowedError') : mic === 'gone' && (o.audio.deviceId || !fallback) ? no('OverconstrainedError') : Promise.resolve({ getAudioTracks: () => [], getTracks: () => [{ stop() { told.push('microphone off'); } }] }); } } };
  if (session !== 'none') navigator.audioSession = Object.defineProperty({}, 'type', { set(v) { if (session === 'refuses') throw new Error('no'); told.push(v); } });
  const box = { console, navigator, AudioContext, performance, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, M: { freq: () => 440 }, fetch: u => { asked.push(u); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(u) }); }, ...more };
  box.window = box; vm.createContext(box); vm.runInContext(code, box);
  return { S: box.Sound, told, asked, made };
}
(async () => {
  console.log('Sound on iPhones and iPads');
  let { S, told } = load();
  S.play([60]);
  ok(told.join() === 'playback,sound', 'the page says that it plays media before the first sound: ' + told);
  await S.startMic(); told.splice(0, 2);
  ok(told.join() === 'auto,microphone,listening', 'it stops saying so before it asks for the microphone: ' + told);
  told.length = 0; S.play([60]);
  ok(!told.includes('playback'), 'a sound played while listening leaves that alone');
  S.stopMic();
  ok(told.join() === 'microphone off,playback', 'it says so again once the microphone is off: ' + told);

  ({ S, told } = load()); await S.startMic();
  ok(!told.includes('playback') && told.includes('listening'), 'a microphone turned on before any sound was played is not cut off: ' + told);

  for (const [mic, id, fallback, name] of [['no', undefined, true, 'a microphone that is not allowed'], ['gone', 'x', false, 'no microphone at all']]) {
    ({ S, told } = load({ mic, fallback })); let err = null; await S.startMic(id).catch(e => (err = e));
    ok(err && told[told.length - 1] === 'playback', name + ': sounds still play afterwards: ' + told);
  }
  ({ S, told } = load({ mic: 'gone' })); await S.startMic('x');
  ok(told.join() === 'auto,microphone,microphone,auto,sound,listening', 'an unplugged microphone: the usual one is used: ' + told);

  for (const session of ['none', 'refuses']) {
    ({ S, told } = load({ session })); let err = null;
    try { S.play([60]); await S.startMic(); S.stopMic(); } catch (e) { err = e; }
    ok(!err && told.includes('sound') && told.includes('listening'), (session === 'none' ? 'a browser without this setting' : 'a browser that refuses it') + ' works as before' + (err ? ': ' + err.stack : ''));
  }

  console.log('Recordings of the instruments');
  const dir = path.join(__dirname, '..', 'samples'), credits = fs.readFileSync(path.join(dir, 'CREDITS.txt'), 'utf8'), range = vm.runInNewContext('(' + /const SAMPLE_RANGE = (\{.*?\});/.exec(code)[1] + ')');
  const want = { drum: [1, 2, 3] }; for (const k of Object.keys(range)) want[k] = Array.from({ length: range[k][1] - range[k][0] + 3 }, (_, i) => range[k][0] - 1 + i).filter(m => m % 3 === 0);
  const have = fs.readdirSync(dir).filter(f => fs.statSync(path.join(dir, f)).isDirectory()).sort(); let bytes = 0;
  ok(have.join() === Object.keys(want).sort().join(), 'a folder for each of the ' + have.length + ' instruments, and no other');
  // an MP3 says in its first frame how it was made: [seconds, mono at 44100?]
  const mp3 = b => { let i = b.toString('latin1', 0, 3) === 'ID3' ? 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9]) : 0; while (i < b.length - 4 && !(b[i] === 0xff && (b[i + 1] & 0xfe) === 0xfa)) i++; return [(b.length - i) * 8 / (1000 * [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320][b[i + 2] >> 4]), (b[i + 2] >> 2 & 3) === 0 && b[i + 3] >> 6 === 3]; };
  for (const k of have) {
    const files = fs.readdirSync(path.join(dir, k)), odd = files.filter(f => { const b = fs.readFileSync(path.join(dir, k, f)), [sec, plain] = mp3(b); bytes += b.length; return !plain || !(sec > (k === 'drum' ? 0.3 : k === 'mallets' || k === 'guitar' ? 1.2 : 2.9) && sec < 7.5); });
    ok(files.sort().join() === (want[k] || []).map(m => m + '.mp3').sort().join(), `${k}: all ${files.length} notes that js/audio.js asks for are there, and no other`);
    ok(!odd.length && new RegExp(`^(?=\\S).*\\b${k}\\b`, 'm').test(credits), `${k}: long enough, and credited` + (odd.length ? ': not ' + odd : ''));
  }
  ok(bytes < 12e6, `they take ${(bytes / 1e6).toFixed(1)} MB in all`);
  const more = { INSTRUMENTS: { has: id => id in range || id === 'percussion', of: id => ({ voice: id === 'eguitar' ? 'electric' : id === 'percussion' ? 'drum' : 'piano' }) } }, settle = () => new Promise(r => setTimeout(r, 20));
  let g = load({ more }); const last = () => { const b = g.made[g.made.length - 1].buffer; return b && b.from && b.from.replace(/\?v=\d+$/, ''); };
  g.S.useSamples('eguitar'); await settle(); g.S.instrument = 'electric'; g.S.play([52]);
  ok(last() === 'samples/eguitar/51.mp3', 'the electric guitar plays its own recording: ' + last());
  g = load({ more }); g.S.useSamples('percussion'); await settle(); g.S.instrument = 'drum';
  const hits = [0.15, 0.42, 0.7].map(vol => { g.S.playLine([{ midi: 60, at: 0, len: 1, vol, by: 'drum' }], 60); return last(); });
  ok(hits.join() === [1, 2, 3].map(n => `samples/drum/${n}.mp3`).join(), 'the snare drum is struck softly, middling and hard: ' + hits);
  g = load({ more }); ok(await g.S.ready([{ by: 'horn', midi: [60, 64] }, { by: 'drum', midi: 60 }]) && ['horn/60', 'horn/63', 'drum/2'].every(f => g.asked.some(a => a.startsWith(`samples/${f}.mp3?v=`))) && !g.asked.some(f => /piano/.test(f)), 'a phrase fetches just what it needs: ' + g.asked.length + ' files');
  g = load({ more: { ...more, fetch: () => Promise.reject(new Error('offline')) } }); g.S.useSamples('percussion'); await settle(); g.S.playLine([{ midi: 60, at: 0, len: 1, by: 'drum' }], 60);
  ok(g.made.length === 1 && !last() && await g.S.ready([{ by: 'drum', midi: 60 }]) && !(await g.S.ready([{ by: 'horn', midi: 60 }])), 'without a connection the snare drum is modelled, and a horn is not played by something else');
  console.log(failures ? `\n${failures} FAILED` : '\nAll sound checks passed'); process.exit(failures ? 1 : 0);
})();
