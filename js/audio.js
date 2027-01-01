// Microphone listening + a small synth.
//  - Single notes: YIN pitch detection on the waveform.
//  - Full chords: a high-resolution spectrum folded into the 12 pitch classes ("chroma").
const Sound = (() => {
  let ctx, stream, analyser, chordAn, buf, fbuf, timer, running = false, pausedUntil = 0;
  const api = { onNote: null, onLive: null, onChord: null, chordMode: false };
  // An iPhone or iPad silences a web page's sound when it is switched to silent, unless the page says that it plays media, as a video
  // does. While the microphone is on it must not say so (Safari would switch the microphone off), so then Safari decides for itself.
  let sessionType = 'playback';
  const session = (type = sessionType) => { sessionType = type; try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* the browser goes on as before */ } };
  const ac = () => { if (!ctx) { session(); ctx = new (window.AudioContext || window.webkitAudioContext)(); } return ctx; };
  function nodes() {
    const c = ac();
    if (!analyser) {
      analyser = c.createAnalyser(); analyser.fftSize = 4096;
      buf = new Float32Array(analyser.fftSize);
      chordAn = c.createAnalyser(); chordAn.fftSize = 16384; chordAn.smoothingTimeConstant = 0;
      fbuf = new Float32Array(chordAn.frequencyBinCount);
    }
    return c;
  }

  // ---- YIN pitch detector: returns frequency in Hz, or null if no clear pitch ----
  function detect(b, sr, fmin = 50, fmax = 2000) {
    const tauMax = Math.min(Math.floor(sr / fmin), Math.floor(b.length / 2) - 1);
    const tauMin = Math.max(2, Math.floor(sr / fmax));
    const W = b.length - tauMax;
    const c = new Float32Array(tauMax + 1);
    c[0] = 1;
    let run = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let i = 0; i < W; i++) { const x = b[i] - b[i + tau]; s += x * x; }
      run += s;
      c[tau] = run ? s * tau / run : 1;
    }
    let tau = -1;
    for (let t = tauMin; t < tauMax; t++) {
      if (c[t] < 0.15) {
        while (t + 1 < tauMax && c[t + 1] < c[t]) t++;
        tau = t; break;
      }
    }
    if (tau < 0) {
      let best = tauMin;
      for (let t = tauMin; t < tauMax; t++) if (c[t] < c[best]) best = t;
      if (c[best] > 0.3) return null;
      tau = best;
    }
    const a = c[tau - 1], m = c[tau], z = c[tau + 1];
    const den = a - 2 * m + z;
    const shift = den ? (a - z) / (2 * den) : 0;
    return sr / (tau + shift);
  }

  // ---- Chord analysis: spectral peaks -> energy per pitch class (C=0 … B=11) ----
  function chroma() {
    chordAn.getFloatFrequencyData(fbuf);
    const binHz = ctx.sampleRate / chordAn.fftSize;
    const lo = Math.max(2, Math.floor(70 / binHz)), hi = Math.min(fbuf.length - 2, Math.ceil(1400 / binHz));
    const c = new Array(12).fill(0);
    let max = -Infinity;
    for (let i = lo; i <= hi; i++) if (fbuf[i] > max) max = fbuf[i];
    if (!(max > -85)) return c;
    for (let i = lo; i <= hi; i++) {
      const b = fbuf[i];
      if (b > max - 32 && b > fbuf[i - 1] && b >= fbuf[i + 1]) {
        const a = fbuf[i - 1], z = fbuf[i + 1], d = 0.5 * (a - z) / (a - 2 * b + z);
        const n = 69 + 12 * Math.log2(((i + d) * binHz) / 440), m = Math.round(n);
        if (Math.abs(n - m) > 0.38) continue;           // between two notes: noise or a badly out-of-tune string
        c[((m % 12) + 12) % 12] += Math.pow(10, (b - max) / 20);
      }
    }
    return c;
  }
  // Compare a chroma reading with the pitch classes a chord should contain.
  // Overtones of the right notes (a 5th and a major 3rd above each) are discounted before calling something "extra".
  api.judge = (c, expected) => {
    const mx = Math.max(...c) || 1, n = c.map(v => v / mx), exp = new Set(expected);
    // How much of pitch class p could be nothing more than overtones of the other chord notes?
    const leak = p => {
      let l = 0;
      exp.forEach(e => {
        const iv = (p - e + 12) % 12;
        if (iv === 7) l = Math.max(l, 0.2 * n[e]);       // 3rd harmonic lands a 5th up
        if (iv === 4) l = Math.max(l, 0.1 * n[e]);       // 5th harmonic lands a major 3rd up
      });
      return l;
    };
    const missing = [...exp].filter(p => n[p] < 0.12 || n[p] < 1.25 * leak(p));
    const present = [...exp].filter(p => !missing.includes(p)).map(p => n[p]);
    const bar = Math.max(0.3, 0.5 * (present.length ? Math.min(...present) : 1));
    const extra = [];
    for (let p = 0; p < 12; p++) if (!exp.has(p) && n[p] - leak(p) >= bar) extra.push(p);
    return { ok: !missing.length && !extra.length, missing, extra, levels: n };
  };

  // ---- two notes at once on a bowed string ----
  // Overtones are far stronger here than on a piano, so the notes themselves are looked for, at the pitches they should have.
  //   want: [frequency, …] low to high  ->  { ok, missing: [index], extra: [frequency], cents: [how far each note is from its pitch] }
  api.judgeStop = want => {
    const binHz = ctx.sampleRate / chordAn.fftSize, n = fbuf.length, lo = Math.max(2, Math.floor((want[0] * 0.8) / binHz)), hi = Math.min(n - 2, Math.ceil((want[want.length - 1] * 1.25) / binHz)), peaks = [];
    chordAn.getFloatFrequencyData(fbuf);
    let max = -Infinity; for (let i = lo; i <= hi; i++) if (fbuf[i] > max) max = fbuf[i];
    if (!(max > -85)) return { ok: false, missing: want.map((_, i) => i), extra: [], cents: want.map(() => null) };
    for (let i = lo; i <= hi; i++) { const b = fbuf[i]; if (b > max - 30 && b > fbuf[i - 1] && b >= fbuf[i + 1]) { const a = fbuf[i - 1], z = fbuf[i + 1], d = 0.5 * (a - z) / (a - 2 * b + z); peaks.push({ f: (i + d) * binHz, db: b }); } }
    const off = (f, g) => 1200 * Math.log2(f / g), near = f => peaks.filter(p => Math.abs(off(p.f, f)) < 60).sort((a, b) => b.db - a.db)[0], found = want.map(near);
    // anything loud that is neither one of the two notes nor an overtone of one of them is a wrong note
    const extra = peaks.filter(p => p.db > max - 12 && !want.some(f => [1, 2, 3, 4].some(k => Math.abs(off(p.f, f * k)) < 60))).map(p => p.f), missing = found.map((p, i) => (p ? -1 : i)).filter(i => i >= 0);
    return { ok: !missing.length && !extra.length, missing, extra, cents: found.map((p, i) => (p ? Math.round(off(p.f, want[i])) : null)) };
  };

  // ---- event state machines ----
  // Fast passages: a short stretch of sound looked at often, instead of a long one looked at now and then. agile = { win: samples, low: Hz } or null.
  let agile = null, startT = 0;
  // shortest: seconds the shortest note lasts;  low: the lowest note expected, in Hz. Slower music keeps the steadier, longer view.
  api.setPace = (shortest, low) => {
    const sr = ctx ? ctx.sampleRate : 48000, was = !!agile;
    const bottom = Math.max(30, (low || 100) * 0.92);
    agile = shortest && shortest < 0.22 ? { win: Math.min(4096, Math.max(1024, 256 * Math.ceil((2.4 * sr) / bottom / 256))), low: bottom } : null;
    if (running && was !== !!agile) { clearInterval(timer); timer = setInterval(tick, agile ? 15 : 45); }
  };
  api.agile = () => agile;
  // ---- how loud the instrument arrives ----
  // Microphones differ a lot. An iPhone gives a web page the sound of its microphone as it is, not turned up, and then a piano beside it can be
  // fainter than the limits below, which were made for a computer. So the app finds out for itself how loud the instrument arrives, from the last
  // two notes, and multiplies what it measures by that (api.auto). The limits then mean the same on every device; the sound is not changed.
  //   A faint sound counts as a note only if it stands well above the room's own noise, has just begun, and holds one clear pitch. The room can
  //   never be turned up past the limits itself, and for half a minute after a loud note faint ones are turned up a little only: they may come from
  //   next door. Every time the microphone is opened, all of this starts afresh.
  const AIM = 0.1, MOST = 16, FAINT = 0.0012;                // how loud a note should come out; the most it is turned up; fainter than this is nothing
  // The beat detector is turned up less: on a phone the click sounds right beside the microphone, and what is left of it behind the filters mustn't
  // become a beat that somebody played.
  const beats = (v = api.auto) => Math.min(4, v);
  let room = 0.0005, came = [], loudest = { v: 0, t: 0 }, past = [], roseAt = -1e9, openedAt = 0, lastTick = 0, pitched = true, top = 0;
  let under = false, ringing = 0;                            // the last note has sunk below the limit; for how long something faint has been ringing (chords)
  api.auto = 1;
  const afresh = () => { came = []; loudest = { v: 0, t: 0 }; past = []; roseAt = -1e9; api.auto = 1; room = 0.01; openedAt = lastTick = performance.now(); under = false; ringing = 0; };
  function setAuto() {
    const v = Math.max(1, Math.min(MOST, AIM / Math.max(...came), 2 * Math.max(1, AIM / loudest.v), 0.005 / room)), k = v / api.auto, kb = beats(v) / beats();
    if (Math.abs(k - 1) < 0.1) return;
    api.auto = v; minRms *= k; cMin *= k; top *= k; hist = hist.map(x => x * kb);      // what was measured before, in the new measure
  }
  function arrived(level, now, raw = level) {                // a note came in this loud (before anything is turned up); raw: how loud it is now
    past = [{ t: now, raw }]; roseAt = -1e9;                 // it has been counted: its dying away is no new note
    came.push(level); if (came.length > 2) came.shift();
    if (level >= loudest.v || now - loudest.t > 30000) loudest = { v: level, t: now };
    setAuto();
  }
  // Keeps an eye on the room's own noise: down at once, up slowly, and faster while there is sound without any pitch.
  function follow(raw, now) {
    const dt = Math.min(1, (now - lastTick) / 1000); lastTick = now;
    if (!raw) return;                                        // (a microphone that is just being opened)
    room = now - openedAt < 600 ? Math.min(raw, room) : raw < room ? raw : Math.min(raw, room * Math.pow(pitched ? 1.2 : 3, dt));
    room = Math.max(0.0001, room); if (came.length && api.auto > 1.1 * Math.max(1, 0.005 / room)) setAuto();      // (it has become noisier)
    past = past.filter(p => now - p.t < 400); if (past.length && raw > 2.5 * Math.min(...past.map(p => p.raw))) roseAt = now; past.push({ t: now, raw });
  }
  const standsOut = (raw, now) => raw > FAINT && raw > 4 * room && now - openedAt > 600;
  let cand = null, count = 0, lastFired = null, armed = true, minRms = Infinity, dipped = false, firedAt = 0;
  let cState = 'idle', cT0 = 0, cFrames = [], cMin = Infinity;
  // Are there notes in it, or only noise? Notes stand out of the spectrum like towers; the highest point of noise is about 10 dB above its middle.
  function towers() {
    chordAn.getFloatFrequencyData(fbuf);
    const binHz = ctx.sampleRate / chordAn.fftSize, a = Array.from(fbuf.subarray(Math.floor(70 / binHz), Math.ceil(1400 / binHz))).sort((x, y) => x - y);
    return a[a.length - 1] - a[a.length >> 1] > 24;
  }
  function chordTick(rms, raw) {
    const now = performance.now();
    if (cState === 'idle') {
      if (rms <= 0.02 && standsOut(raw, now) && now - roseAt < 600) { if (++ringing >= 4 && towers()) { ringing = 0; arrived(raw, now); rms = raw * api.auto; } } else ringing = 0;      // faint, and ringing on
      if (rms > 0.02) { cState = 'wait'; cT0 = now; cFrames = []; }
    } else if (cState === 'wait') {
      if (rms < 0.008) { cState = 'idle'; return; }
      if (now - cT0 >= 380) {                           // let the analysis window fill with the ringing chord
        cFrames.push(chroma());
        if (cFrames.length >= 3) {
          const sum = new Array(12).fill(0);
          cFrames.forEach(f => f.forEach((v, i) => (sum[i] += v)));
          cState = 'held'; cMin = rms; arrived(raw, now);
          api.onChord && api.onChord(sum);
        }
      }
    } else {
      cMin = Math.min(cMin, rms);
      if (rms < 0.01) cState = 'idle';
      else if (rms > cMin * 2 && rms > 0.03) { cState = 'wait'; cT0 = now; cFrames = []; }   // strummed again
    }
  }
  function tick() {
    if (!running) return;
    analyser.getFloatTimeDomainData(buf);
    if (performance.now() < pausedUntil) return;
    const quick = agile && !api.chordMode, b = quick ? buf.subarray(buf.length - agile.win) : buf;
    let sum = 0;
    for (let i = 0; i < b.length; i++) sum += b[i] * b[i];
    const raw = Math.sqrt(sum / b.length), now = performance.now();
    follow(raw, now);
    let rms = api.level = raw * api.auto; api.raw = raw / api.boost;      // raw: what the microphone itself gives
    if (api.chordMode) {
      chordTick(rms, raw);
      api.onLive && api.onLive(rms < 0.01 ? null : { chord: true });
      return;
    }
    const faint = rms < 0.01;
    if (faint && !standsOut(raw, now)) { cand = null; count = 0; armed = pitched = true; api.onLive && api.onLive(null); return; }      // silence
    const f = detect(b, ctx.sampleRate, quick ? agile.low : Math.min(50, api.minFreq - 4), Math.max(2000, api.maxFreq * 1.1));
    // With the top register switched on, the metronome's own click (2.4 and 3.2 kHz) is within hearing: leave it out.
    if (!f || f < api.minFreq || f > api.maxFreq || [2400, 3200].some(c => Math.abs(f / c - 1) < 0.008)) { count = 0; pitched = false; if (faint) { under = true; api.onLive && api.onLive(null); } return; }
    const info = M.fromFreq(f), enough = quick ? 2 : 3, begins = now - roseAt < 600; pitched = true;
    if (info.midi === cand) count++; else { cand = info.midi; count = 1; startT = now - (500 * b.length) / ctx.sampleRate; }      // the new pitch fills about half of what was looked at
    let counted = false;
    if (faint) {                                             // a clear pitch, too faint for the limits: is it a note that has just begun?
      under = true;
      if (begins && count >= (quick ? 5 : 3)) { arrived(raw, now); counted = true; rms = api.level = raw * api.auto; }
      if (rms < 0.01) { api.onLive && api.onLive(null); return; }
      armed = true; minRms = top = rms;                      // heard now: it goes on as any other note
    }
    api.onLive && api.onLive(info);
    minRms = Math.min(minRms, rms); top = Math.max(top, rms); if (rms < 0.93 * top) dipped = true;
    if (!armed) {
      // Moved to a different note. (As a piano or guitar note dies away its overtones can outlast it. An octave or a twelfth above it that turns up
      // while the sound goes on falling is still the same note. One that holds its loudness has been played, slurred from the note before.)
      const ago = past.find(p => now - p.t < 330), echo = rms < 0.7 * top && rms < 1.15 * minRms && [12, 19, 24, 28, 31, 36].includes(info.midi - lastFired) && (now - ago.t < 150 || raw < 0.96 * ago.raw);
      if (info.midi !== lastFired && count >= 2 && !echo) armed = true;
      else if (under && begins) armed = true;                // it had sunk below the limit, and something has begun since
      // Struck again: suddenly louder, after it had begun to die away. (A note that swells is one note.) If the beat detector, which looks closer,
      // has noticed a stroke since, a small step is enough: the same key let go for a moment only.
      else if (dipped && rms > 0.02 && rms > api.auto * Math.min(...past.filter(p => now - p.t < 260).map(p => p.raw)) * (api.lastOnsetTime > firedAt + 60 && now - api.lastOnsetTime < 160 ? 1.15 : quick ? 1.5 : 1.8)) { armed = true; count = 1; startT = performance.now() - (500 * b.length) / ctx.sampleRate; } // same note struck again
    }
    if (armed && count >= enough) {
      lastFired = info.midi; armed = false; minRms = top = rms; dipped = under = false; firedAt = now; api.noteStart = startT; if (!counted) arrived(Math.max(raw, ...past.filter(p => now - p.t < 150).map(p => p.raw)), now, raw);
      api.onNote && api.onNote(info.midi, info.cents);
    }
  }

  api.detect = detect;
  api.maxFreq = 1800;                                      // highest note listened for; raised for exercises that go higher
  api.noteStart = 0;                                       // when the note last reported began, going by its pitch
  api.micOn = () => running;
  // Start listening. deviceId picks a specific audio input (USB interface, guitar cable…); omit for the default microphone.
  let pre;
  api.level = 0;
  api.boost = 1;
  api.setBoost = v => { if (v !== api.boost) afresh(); api.boost = v; if (pre) pre.gain.value = v; };
  api.startMic = async deviceId => {
    if (running) return;
    const base = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    session('auto');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base });
    } catch (err) {
      if (!deviceId || err.name === 'NotAllowedError') { session('playback'); throw err; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: base }); } catch (e) { session('playback'); throw e; }      // chosen device unplugged: fall back to the default
      api.fellBack = true;
    }
    const c = nodes();
    await c.resume();
    if (!pre) { pre = c.createGain(); pre.connect(analyser); pre.connect(chordAn); hookOnset(c, pre); }
    pre.gain.value = api.boost;
    const src = c.createMediaStreamSource(stream);
    src.connect(pre);
    api._src = src;
    api.inputLabel = (stream.getAudioTracks()[0] || {}).label || 'audio input';
    running = true; cState = 'idle'; hist = []; cand = null; count = 0; armed = true; afresh();
    timer = setInterval(tick, agile ? 15 : 45);
    onsetTimer = setInterval(onsetTick, 8);
  };
  // Audio inputs the browser can see (names appear once microphone permission has been granted).
  api.listInputs = async () => (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');

  // ---- USB / Bluetooth MIDI keyboards: exact notes and timing, no listening involved ----
  let midiNames = [];
  api.midiHeld = new Set(); api.onMidi = null; api.onMidiChange = null;
  api.midiInputs = () => midiNames;
  api.midiSupported = () => !!navigator.requestMIDIAccess;
  api.enableMidi = async () => {
    if (!navigator.requestMIDIAccess) throw new Error('This browser has no MIDI support — use Chrome, Edge or Firefox.');
    const acc = await navigator.requestMIDIAccess();
    const hook = () => {
      midiNames = [];
      acc.inputs.forEach(inp => {
        if (inp.state === 'disconnected') return;
        midiNames.push(inp.name || 'MIDI device');
        inp.onmidimessage = ev => {
          const [st, note, vel] = ev.data, cmd = st & 0xf0;
          if (cmd === 0x90 && vel > 0) { api.midiHeld.add(note); api.onMidi && api.onMidi(note, ev.timeStamp || performance.now(), vel); }
          else if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) { api.midiHeld.delete(note); api.onMidiOff && api.onMidiOff(note, ev.timeStamp || performance.now()); }
        };
      });
      api.onMidiChange && api.onMidiChange(midiNames);
    };
    acc.onstatechange = hook;
    hook();
    return midiNames;
  };

  // ---- Record what the input hears, to listen back. Resolves to a playable address when stopped. ----
  let rec = null;
  api.canRecord = () => !!window.MediaRecorder;
  api.recording = () => !!rec;
  api.recStart = () => {
    if (!stream || !window.MediaRecorder) throw new Error('Turn on the microphone first.');
    if (rec) return;
    const chunks = [], r = new MediaRecorder(stream);
    r.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec = { r, done: new Promise(res => (r.onstop = () => res(URL.createObjectURL(new Blob(chunks, { type: r.mimeType || 'audio/webm' }))))) };
    r.start();
  };
  api.recStop = () => { if (!rec) return Promise.resolve(null); const x = rec; rec = null; try { x.r.stop(); } catch (e) { return Promise.resolve(null); } return x.done; };

  api.stopMic = () => {
    if (rec) api.recStop();
    running = false; api.level = api.raw = 0;
    clearInterval(timer); clearInterval(onsetTimer);
    if (api._src) { api._src.disconnect(); api._src = null; }
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    session('playback');
  };

  // ---- Instrument voices (no sample files: both are modelled in the browser) ----
  // Guitar: a plucked string (Karplus-Strong) rendered once per pitch. Piano: a bright-to-mellow struck tone from
  // two slightly detuned strings whose brightness and loudness die away, faster for higher notes.
  api.instrument = 'piano';
  api.minFreq = 55;                                    // lowest pitch listened for; lowered for double bass and tuba
  api.transpose = 0;                                   // semitones added to everything played back (transposing instruments)
  const plucks = {};
  let pianoWave, noiseBuf;
  // electric: the same string over a solid body, heard by a pickup. It is brighter, and it rings for longer.
  function pluck(c, midi, electric) {
    const key = (electric ? 'e' : '') + midi;
    if (plucks[key]) return plucks[key];
    const sr = c.sampleRate, f = M.freq(midi), N = Math.max(2, Math.round(sr / f + 0.5)), len = Math.floor(sr * 2.8);
    const b = c.createBuffer(1, len, sr), d = b.getChannelData(0);
    let prev = 0, peak = 0;
    for (let i = 0; i < N; i++) { prev = 0.55 * (Math.random() * 2 - 1) + 0.45 * prev; d[i] = prev; }
    const keep = electric ? 0.9994 - Math.max(0, midi - 52) * 0.00006 : 0.9985 - Math.max(0, midi - 52) * 0.00004, mix = electric ? 0.3 : 0.5;      // mix: how fast the high part of the sound dies away
    for (let i = N; i < len; i++) d[i] = keep * ((1 - mix) * d[i - N] + mix * d[i - N + 1]);
    if (electric) { const at = Math.max(1, Math.round(N * 0.21)); for (let i = len - 1; i >= at; i--) d[i] -= 0.8 * d[i - at]; }      // the pickup sits a fifth of the way along the string
    for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
    for (let i = 0; i < len; i++) d[i] /= peak || 1;
    b._rate = f * (N - mix) / sr;                        // the loop is N - mix samples long; play it at exactly the right pitch
    return (plucks[key] = b);
  }
  function noise(c) {
    if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    return noiseBuf;
  }
  // ---- Recorded samples (samples/<instrument>/<midi>.mp3, every third note; see samples/CREDITS.txt) ----
  // Real instruments. Every file is in tune, begins on time and is as loud as the others (tools/sounds/make.py); LOUD brings them up to the level of the modelled voices.
  // Loaded in the background for the instrument on screen. Until they are ready, or if a folder is missing,
  // the modelled voices below are used instead, so playback never waits.
  const SAMPLE_RANGE = { __proto__: null, piano: [30, 100], guitar: [40, 84], eguitar: [40, 84], violin: [55, 98], viola: [48, 92], cello: [36, 80], bass: [28, 59], flute: [60, 97], clarinet: [50, 90], oboe: [58, 91], trumpet: [52, 83], horn: [40, 77], trombone: [40, 72], tuba: [29, 60], mallets: [48, 96], bassoon: [34, 74], timpani: [38, 57] };
  const LOUD = 2.4, HITS = [1, 2, 3];                    // samples/drum: the snare drum struck softly, middling and hard
  const TAKE = 2;                                        // one more whenever the recordings change: a browser keeps them for a while, and old ones among new ones would be far too quiet
  // Shortest time a struck or plucked note is left to ring, in seconds. A piano's damper stops the string as soon as the key is let go.
  const RINGS = { piano: 0.25, guitar: 0.6, eguitar: 0.6, mallets: 1.2 }, sets = {}, asked = {}, whole = {};
  // How a held note is joined to its own middle: the length of the join, and where the steady sound begins, in seconds
  const DIES = ['piano', 'guitar', 'eguitar', 'mallets', 'timpani'], JOIN = 0.35, STEADY = 1, curve = (level, out) => Float32Array.from({ length: 17 }, (_, i) => level * Math.sin((Math.PI / 2) * (out ? 1 - i / 16 : i / 16)));
  api.rings = id => RINGS[id] || 0;                      // how long a note of this instrument sounds at the least, in seconds
  api.samples = true; api.sampleId = 'piano';
  // asked: 'flute/72' -> a promise, true once that recording can be played, false if it can't be had (it may then be asked for again)
  function fetchNote(k, m) {
    const S = sets[k] || (sets[k] = { bufs: {}, n: 0 }), id = `${k}/${m}`;
    if (typeof fetch !== 'function') return Promise.resolve(false);
    return asked[id] || (asked[id] = fetch(`samples/${id}.mp3?v=${TAKE}`).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(b => ac().decodeAudioData(b)).then(buf => { S.bufs[m] = buf; S.n++; return true; })
      .catch(() => { delete asked[id]; return false; }));      // missing note: the neighbours or the modelled voice cover it
  }
  api.useSamples = id => {
    api.sampleId = SAMPLE_RANGE[id] ? id : 'piano';
    if (id === 'percussion' && api.samples) HITS.forEach(h => fetchNote('drum', h));
    [api.sampleId, 'piano'].forEach(k => {
      if (whole[k] || !api.samples) return;
      whole[k] = true;
      const [lo, hi] = SAMPLE_RANGE[k];
      for (let m = lo - 1; m <= hi + 1; m++) if (m % 3 === 0) fetchNote(k, m);
    });
  };
  // A phrase can name the instrument of each note (note.by): one of these. All are recorded.
  api.players = [...Object.keys(SAMPLE_RANGE), 'drum'];
  // Fetches just the recordings such a phrase needs (the snare drum can do without: its modelled voice is a snare drum too). False if one can't be had: the phrase must then not be played at all, because
  // a piano in place of a flute would be a wrong answer, not a poorer sound. Somebody who has switched “recorded sounds” off hears
  // these all the same: which instrument is playing is the question.
  api.ready = notes => Promise.all(notes.filter(n => SAMPLE_RANGE[n.by]).flatMap(n => [].concat(n.midi).map(m => fetchNote(n.by, Math.round(m / 3) * 3))).concat(notes.some(n => n.by === 'drum') ? HITS.map(h => fetchNote('drum', h).then(() => true)) : [])).then(all => all.every(Boolean));
  // load extra sample sets ahead of time (a score excerpt uses several instruments at once)
  api.loadSamples = ids => { const keep = api.sampleId; ids.forEach(id => SAMPLE_RANGE[id] && api.useSamples(id)); api.sampleId = keep; };
  api.sampleInfo = () => Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, s.n]));
  function sampleVoice(c, id, midi, t, dur, vol, dest, named) {      // named: this instrument and no other
    const S = sets[id];
    if (!S || !(api.samples || named)) return null;
    let m = null;
    const near = Math.round(midi);                       // a pitch between two keys (69.35) is a note played a little out of tune
    for (const d of [0, 1, -1, 2, -2]) if (S.bufs[near + d]) { m = near + d; break; }
    // Past either end of the recordings the last one is stretched, so that a scale does not change instrument on its way up.
    if (m == null && !named) { const keys = Object.keys(S.bufs).map(Number), top = Math.max(...keys), low = Math.min(...keys); if (S.n > 3) m = near > top && near - top <= 16 ? top : near < low && low - near <= 12 ? low : null; }
    if (m == null) return null;
    const buf = S.bufs[m], rate = Math.pow(2, (midi - m) / 12), end = t + Math.max(dur, RINGS[id] || 0), level = vol * (RINGS[id] ? 1.5 : 1.25) * LOUD, out = [];
    // A recording lasts three seconds. A blown or bowed note that is held for longer goes on with the steady middle of the same
    // recording, as often as it takes, each time faded in while the end of the last one fades out. Struck and plucked notes die away.
    for (let at = t, skip = 0; ;) {
      const src = c.createBufferSource(), g = c.createGain(), over = at + (buf.duration - skip) / rate, more = !DIES.includes(id) && over < end + 0.02, join = over - JOIN - 0.05;
      src.buffer = buf; src.playbackRate.value = rate;
      if (skip) g.gain.setValueCurveAtTime(curve(level, false), at, JOIN); else g.gain.setValueAtTime(level, at);
      // The note fades when its time is up. Without this every note sounds on underneath the next one.
      if (more) g.gain.setValueCurveAtTime(curve(level, true), join, JOIN); else g.gain.setTargetAtTime(0.0001, end, id === 'mallets' ? 0.12 : 0.07);
      src.connect(g); g.connect(dest || c.destination); src.start(at, skip); src.stop(more ? over : end + 0.7);
      out.push(src);
      if (!more) return out;
      at = join; skip = STEADY;
    }
  }
  // Schedule one note; returns the sources so a caller can stop them early.
  function voice(c, midi, t, dur, vol, inst, dest, sid, named) {
    if (sid) { const r = sampleVoice(c, sid, midi, t, dur, vol, dest, named); if (r) return r; }
    { const own = typeof INSTRUMENTS !== 'undefined' && INSTRUMENTS.has(api.sampleId) ? INSTRUMENTS.of(api.sampleId).voice : 'piano';
      const id = inst === own ? api.sampleId : SAMPLE_RANGE[inst] ? inst : null, r = id && sampleVoice(c, id, midi, t, dur, vol, dest);
      if (r) return r; }
    const g = c.createGain(), f = M.freq(midi);
    g.connect(dest || c.destination);
    if (inst === 'drum') {                               // a snare drum; the pitch asked for is ignored
      const hit = sets.drum && (named || api.samples) && sets.drum.bufs[vol < 0.25 ? 1 : vol < 0.5 ? 2 : 3];
      if (hit) { const src = c.createBufferSource(); src.buffer = hit; g.gain.setValueAtTime(vol * 1.25 * LOUD, t); src.connect(g); src.start(t); return [src]; }
      // until the recording is there: a burst of rattle over a short thud
      const src = c.createBufferSource(), hp = c.createBiquadFilter(), os = c.createOscillator(), tg = c.createGain();
      src.buffer = noise(c); hp.type = 'highpass'; hp.frequency.value = 1300; src.connect(hp); hp.connect(g);
      os.type = 'triangle'; os.frequency.setValueAtTime(210, t); os.frequency.exponentialRampToValueAtTime(140, t + 0.06); os.connect(tg); tg.connect(g);
      tg.gain.setValueAtTime(1.1, t); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      g.gain.setValueAtTime(vol * 0.58, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);       // measured: the peak is then about vol, as for the other sounds
      src.start(t, Math.random() * 0.5); src.stop(t + 0.15); os.start(t); os.stop(t + 0.15);
      return [src, os];
    }
    if (inst === 'guitar' || inst === 'electric') {
      const src = c.createBufferSource(), b = pluck(c, midi, inst === 'electric');
      src.buffer = b; src.playbackRate.value = b._rate;
      g.gain.setValueAtTime(vol * 1.5, t);
      g.gain.setTargetAtTime(0.0001, t + Math.max(dur, 0.5), 0.12);
      src.connect(g); src.start(t); src.stop(t + Math.max(dur, 0.5) + 0.7);
      return [src];
    }
    if (inst === 'bowed') {                             // a sustained, slightly vibrating string tone
      const o = c.createOscillator(), lp = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain(), end = t + Math.max(dur, 0.35);
      o.type = 'sawtooth'; o.frequency.value = f;
      lp.type = 'lowpass'; lp.frequency.value = Math.min(6000, 1400 + f * 2.2); lp.Q.value = 0.8;
      lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.004, t + 0.45);
      lfo.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.55, t + 0.07); g.gain.setTargetAtTime(0.0001, end, 0.06);
      o.connect(lp); lp.connect(g);
      [o, lfo].forEach(x => { x.start(t); x.stop(end + 0.4); });
      return [o, lfo];
    }
    if (!pianoWave) {
      const n = 20, re = new Float32Array(n), im = new Float32Array(n);
      for (let k = 1; k < n; k++) im[k] = (k % 8 === 0 ? 0.25 : 1) / Math.pow(k, 1.25);
      pianoWave = c.createPeriodicWave(re, im);
    }
    const lp = c.createBiquadFilter(), tau = Math.max(0.25, 1.5 * Math.pow(2, -(midi - 48) / 24));
    lp.type = 'lowpass'; lp.Q.value = 0.5;
    lp.frequency.setValueAtTime(Math.min(14000, f * 12), t);
    lp.frequency.setTargetAtTime(Math.max(700, f * 2.5), t + 0.01, tau * 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.setTargetAtTime(0.0001, t + 0.008, tau);
    g.gain.setTargetAtTime(0.0001, t + dur, 0.09);       // the damper falls when the note ends
    lp.connect(g);
    return [-2.5, 2.5].map(cents => {
      const o = c.createOscillator();
      o.setPeriodicWave(pianoWave); o.frequency.value = f; o.detune.value = cents;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.6);
      return o;
    });
  }
  api._voice = voice;

  // ---- Playback. Each entry is a note, or an array of notes to sound together as a chord. ----
  // A single note lasts until the next one starts, so that two notes being compared are heard one after the other and
  // not on top of each other; the last note, and a note on its own, ring a little longer.
  //   solo: stop whatever the last solo playback started first (the Learn pages, where one button follows another)
  let soloOut = null;
  const hush = () => { if (soloOut) { const c = ac(); soloOut.gain.cancelScheduledValues(c.currentTime); soloOut.gain.setTargetAtTime(0, c.currentTime, 0.02); soloOut = null; } };
  api.hush = hush;
  // Don't let the microphone grade the computer's own speakers.
  const deafen = sec => { pausedUntil = Math.max(pausedUntil || 0, performance.now() + sec * 1000); };
  api._deafen = deafen;                                      // (for tests/listening.js)
  function output(solo) {
    if (!solo) return undefined;
    hush();
    soloOut = ac().createGain(); soloOut.connect(ac().destination);
    return soloOut;
  }
  // An amp turned up until it can't follow (drive: how far, 6 is a lot): the notes of a chord go through it together, which is what
  // makes a 3rd growl. The speaker takes the shrill part away again.
  function amp(c, drive, to) {
    const push = c.createGain(), clip = c.createWaveShaper(), speaker = c.createBiquadFilter(), level = c.createGain();
    push.gain.value = drive; clip.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 3 + 0.15) - Math.tanh(0.15)); clip.oversample = '4x';
    speaker.type = 'lowpass'; speaker.frequency.value = 3800; level.gain.value = 0.18;
    push.connect(clip); clip.connect(speaker); speaker.connect(level); level.connect(to);
    return push;
  }
  api.play = (midis, gap = 0.5, solo = false, drive = 0) => {
    const c = ac();
    c.resume();
    const t0 = c.currentTime + 0.03, line = output(solo), out = drive ? amp(c, drive, line || c.destination) : line, n = midis.length;
    midis.forEach((entry, i) => {
      const group = [].concat(entry), isChord = group.length > 1;
      group.forEach((m, k) => {
        const t = t0 + i * gap + k * (api.instrument === 'guitar' || api.instrument === 'electric' ? 0.035 : 0.012), dur = isChord ? Math.max(gap, i === n - 1 ? 1.8 : 0.5) : i === n - 1 ? Math.max(0.7, gap * 1.3) : gap;
        voice(c, m + api.transpose, t, dur, isChord ? 0.2 : 0.42, api.instrument, out);
      });
    });
    deafen(n * gap + 0.9);
    return n * gap;
  };
  // A phrase with its own rhythm: notes = [{ midi (or a list, for a chord), at, len (beats), vol, fixed, by }]. Used where
  // note lengths, loudness, touch or the instrument (by: see api.ready) are the point. Returns how long it lasts, in seconds.
  api.playLine = (notes, bpm, solo = true) => {
    const c = ac(), spb = 60 / bpm;
    c.resume();
    const t0 = c.currentTime + 0.05, out = output(solo);
    let end = 0;
    notes.forEach(n => {
      const ms = [].concat(n.midi);
      end = Math.max(end, (n.at + n.len) * spb);
      ms.forEach((m, k) => voice(c, m + (n.fixed || n.by ? 0 : api.transpose), t0 + n.at * spb + k * 0.012, Math.max(0.08, n.len * spb * 0.95), (n.vol || 0.42) * (ms.length > 1 ? 0.5 : 1), n.by === 'drum' ? 'drum' : n.voice || api.instrument, out, SAMPLE_RANGE[n.by] ? n.by : undefined, true));
    });
    deafen(end + 0.6);
    return end;
  };

  // Self-test: synthesise a chord (with overtones) straight into the analyser and return its chroma.
  api.testChord = async (midis, harmonics = [1, 0.6, 0.35, 0.2, 0.12]) => {
    const c = nodes();
    await c.resume();
    const mix = c.createGain(), mute = c.createGain();
    mix.gain.value = 0.1; mute.gain.value = 0;
    mix.connect(chordAn); chordAn.connect(mute); mute.connect(c.destination);
    const oscs = [];
    midis.forEach(m => harmonics.forEach((amp, h) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = M.freq(m) * (h + 1); g.gain.value = amp;
      o.connect(g); g.connect(mix); o.start(); oscs.push(o);
    }));
    await new Promise(r => setTimeout(r, 650));
    const out = chroma();
    oscs.forEach(o => o.stop());
    mix.disconnect(); chordAn.disconnect(mute);
    return out;
  };

  // ---------- timing: note-onset detection + metronome ----------
  // Onsets are found on a fast (8 ms) loop from a low-passed copy of the microphone, so the metronome's
  // tick is filtered out and doesn't count as a played note.
  let onsetAn, obuf, onsetTimer, hist = [], lastOn = -1e9;
  api.onOnset = null; api.lastOnsetTime = -1e9;
  function hookOnset(c, src) {
    // The click's own two pitches are cut out once more: on a phone it comes out right beside the microphone, and a faint instrument is turned up.
    const cut = [['lowpass', 900], ['lowpass', 900], ['notch', 2400], ['notch', 3200]].map(([type, f]) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (type === 'notch') b.Q.value = 1.5; return b; });
    onsetAn = c.createAnalyser(); onsetAn.fftSize = 512;
    obuf = new Float32Array(onsetAn.fftSize);
    [src, ...cut].reduce((a, b) => { a.connect(b); return b; }).connect(onsetAn);
  }
  function onsetLevel(level, now) {                        // shared by the live loop and the self-test
    const floor = hist.length ? Math.min(...hist) : 0;
    hist.push(level); if (hist.length > 8) hist.shift();
    if (level > 0.025 && level > 1.8 * floor + 0.01 && now - lastOn > 110) {
      lastOn = now; api.lastOnsetTime = now - 12;
      api.onOnset && api.onOnset(now - 12);
      return true;
    }
    return false;
  }
  function onsetTick() {
    if (!running || !onsetAn) return;
    onsetAn.getFloatTimeDomainData(obuf);
    let sum = 0;
    for (let i = 0; i < obuf.length; i++) sum += obuf[i] * obuf[i];
    const level = Math.sqrt(sum / obuf.length) * beats(), now = performance.now();
    if (now >= pausedUntil) return onsetLevel(level, now);
    hist.push(level); if (hist.length > 8) hist.shift();       // the app itself is playing: no stroke, and what still sounds afterwards is none either
  }
  api._onsetLevel = onsetLevel;

  // metro.start({ bpm, totalBeats, pulse, barLen, countIn, notes:[{midi, at, len}] }) -> Promise<{ t0, spb, stop }>
  // t0 is the performance.now() time at which beat 0 of the music is heard (after the count-in).
  let live = [];
  api.clickVolume = 1;
  api.setClickVolume = v => { api.clickVolume = v; if (api._master) api._master.gain.value = v; };
  api.metro = {
    stop() { live.forEach(n => { try { n.stop(); } catch (e) { /* already ended */ } }); live = []; },
    async start(o) {
      const c = nodes();
      await c.resume();
      api.metro.stop();
      const spb = 60 / o.bpm, pulse = o.pulse || 1, barLen = o.barLen || 4, countIn = o.countIn == null ? barLen : o.countIn;
      const tA = c.currentTime + 0.25, tM = tA + countIn * spb;
      // The click sits where hearing is most sensitive and any speaker can reproduce it (2.4 kHz, 3.2 kHz on the first beat
      // of the bar). The onset detector's low-pass filter (900 Hz) keeps it from being mistaken for a played note.
      if (!api._master) { api._master = c.createGain(); api._master.connect(c.destination); }
      api._master.gain.value = api.clickVolume;
      const tick = (t, accent) => {
        const osc = c.createOscillator(), g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.value = accent ? 3200 : 2400;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(accent ? 0.9 : 0.6, t + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        osc.connect(g); g.connect(api._master);
        osc.start(t); osc.stop(t + 0.09); live.push(osc);
      };
      for (let b = -countIn; b < (o.backing || o.noClick ? 0 : o.totalBeats) - 1e-6; b += pulse) {
        const inBar = ((b % barLen) + barLen) % barLen;
        tick(tM + b * spb, inBar < 1e-6 || barLen - inBar < 1e-6);
      }
      (o.notes || []).forEach(n => {
        const t = tM + n.at * spb, dur = Math.max(0.18, n.len * spb * 0.95);
        live.push(...voice(c, n.midi + (n.fixed ? 0 : api.transpose), t, dur, n.vol || 0.4, n.voice || (INSTRUMENTS.has(o.inst) ? INSTRUMENTS.of(o.inst).voice : api.instrument), undefined, n.sample));
      });
      if (o.backing) {
        // Drums on the beats (and a bass note under each chord when the chords are known) in place of the click.
        const out = c.createGain(), bk = o.backing;
        out.gain.value = 0.55; out.connect(api._master);          // kick, snare, hat and bass together stay below clipping
        const kick = t => { const os = c.createOscillator(), g = c.createGain(); os.frequency.setValueAtTime(150, t); os.frequency.exponentialRampToValueAtTime(48, t + 0.11);
          g.gain.setValueAtTime(0.95, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); os.connect(g); g.connect(out); os.start(t); os.stop(t + 0.25); live.push(os); };
        const hit = (t, type, freq, vol, len) => { const src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); src.buffer = noise(c); fl.type = type; fl.frequency.value = freq;
          g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); src.connect(fl); fl.connect(g); g.connect(out); src.start(t, Math.random() * 0.5); src.stop(t + len + 0.02); live.push(src); };
        const snare = (t, v) => { hit(t, 'bandpass', 1900, 0.7 * v, 0.14); hit(t, 'highpass', 4500, 0.25 * v, 0.1); };
        const bass = (t, midi, len) => { const os = c.createOscillator(), fl = c.createBiquadFilter(), g = c.createGain(); os.type = 'sawtooth'; os.frequency.value = M.freq(midi); fl.type = 'lowpass'; fl.frequency.value = 420;
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 0.012); g.gain.setTargetAtTime(0.0001, t + len * 0.8, 0.05); os.connect(fl); fl.connect(g); g.connect(out); os.start(t); os.stop(t + len + 0.3); live.push(os); };
        const compound = pulse === 1.5, step = 0.5;
        const rootAt = b => { let r = null; (bk.roots || []).forEach(x => { if (x.at <= b + 1e-6) r = x.midi; }); return r; };
        for (let b = 0; b < o.totalBeats - 1e-6; b += step) {
          const t = tM + b * spb, inBar = ((b % barLen) + barLen) % barLen, whole = Math.abs(inBar - Math.round(inBar)) < 1e-6;
          let k = false, sn = 0;
          if (compound) { k = inBar < 1e-6; sn = Math.abs(inBar - 1.5) < 1e-6 ? 1 : 0; }
          else if (whole) { const n = Math.round(inBar); k = n === 0 || (barLen === 4 && n === 2); sn = k ? 0 : barLen === 3 ? 0.55 : 1; }
          if (k) kick(t);
          if (sn) snare(t, sn);
          hit(t, 'highpass', 7000, whole || compound ? 0.3 : 0.16, 0.05);
          const root = rootAt(b);
          if (bk.bass && root != null && (k || (sn && barLen === 3 && Math.round(inBar) === 2))) bass(t, root, (compound ? 1.5 : barLen === 4 ? 2 : 1) * spb);
        }
      }
      const ts = c.getOutputTimestamp ? c.getOutputTimestamp() : null;
      const t0 = ts && ts.contextTime > 0 && ts.performanceTime > 0
        ? ts.performanceTime + (tM - ts.contextTime) * 1000
        : performance.now() + (tM - c.currentTime) * 1000 + (c.outputLatency || 0) * 1000;
      return { t0, spb: spb * 1000, countIn, stop: api.metro.stop };
    },
  };

  return api;
})();
// Why the microphone (or another input) didn't open, and what to do about it. Browsers don't offer it at all on a page without https,
// and then there is no permission to look for; localhost, the computer that runs OpenEtude, counts as secure.
Sound.whyNot = err => (window.isSecureContext === false || !navigator.mediaDevices ? 'Browsers allow the microphone only on secure pages: open OpenEtude at an address that begins with https.'
  : err && err.name === 'NotFoundError' ? 'No microphone was found. Connect one, or choose another under 🔌 Input.'
  : `${err && err.name && err.name !== 'NotAllowedError' ? `(${err.name}) ` : ''}Allow microphone access for this page in your browser.`);
