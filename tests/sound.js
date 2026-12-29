// Checks what the app tells an iPhone or iPad about its sound (js/audio.js). Run with:  node tests/sound.js
// Safari silences a page on a phone that is switched to silent unless the page says 'playback', and switches the microphone off if the
// page says so while listening. Here a stand-in browser writes down, in order, what it was told and when the microphone was asked for.
const fs = require('fs'), path = require('path'), vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'audio.js'), 'utf8') + '\n;globalThis.Sound = Sound;';
let failures = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) failures++; };
// session: 'yes' | 'none' (a browser without it) | 'refuses'.   mic: 'yes' | 'no' (not allowed) | 'gone' (the chosen one is unplugged)
function load({ session = 'yes', mic = 'yes', fallback = true } = {}) {
  const told = [];
  const part = () => new Proxy(function () {}, { get: (t, k) => (k in t ? t[k] : k === 'length' ? 0 : (t[k] = part())), set: (t, k, v) => ((t[k] = v), true), apply: () => part() });
  function AudioContext() { told.push('sound'); return { sampleRate: 48000, currentTime: 0, destination: {}, resume: () => Promise.resolve(), createAnalyser: () => ({ frequencyBinCount: 8, connect() {} }),
    createGain: part, createBiquadFilter: part, createOscillator: part, createBufferSource: part, createPeriodicWave: part, createMediaStreamSource: () => { told.push('listening'); return { connect() {}, disconnect() {} }; } }; }
  const no = name => Promise.reject(Object.assign(new Error(name), { name }));
  const navigator = { mediaDevices: { getUserMedia: o => { told.push('microphone'); return mic === 'no' ? no('NotAllowedError') : mic === 'gone' && (o.audio.deviceId || !fallback) ? no('OverconstrainedError') : Promise.resolve({ getAudioTracks: () => [], getTracks: () => [{ stop() { told.push('microphone off'); } }] }); } } };
  if (session !== 'none') navigator.audioSession = Object.defineProperty({}, 'type', { set(v) { if (session === 'refuses') throw new Error('no'); told.push(v); } });
  const box = { console, navigator, AudioContext, performance, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, M: { freq: () => 440 } };
  box.window = box; vm.createContext(box); vm.runInContext(code, box);
  return { S: box.Sound, told };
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
  console.log(failures ? `\n${failures} FAILED` : '\nAll sound checks passed'); process.exit(failures ? 1 : 0);
})();
