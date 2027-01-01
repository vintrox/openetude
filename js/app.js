// App shell: opening prompts, lesson list, 30-minute lesson flow, practice/test runner, grading.
const App = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  // The tracks: reading, plus every instrument that has a course (see instruments.js).
  const TR = { reading: { name: 'Reading Sheet Music', icon: '🎼' }, ear: { name: 'Ear Training', icon: '👂' }, theory: { name: 'Music Theory', icon: '📐' }, perform: { name: 'Preparing for an Audition/\u200bPerformance', icon: '🎤' } };      // \u200b: a line may break here, or the name is too wide for a small phone
  const NAMING = ['reading', 'ear', 'theory', 'perform'];   // courses that need no instrument: a line of notes is answered by naming each one
  INSTRUMENTS.list().filter(d => d.course).forEach(d => (TR[d.id] = { name: d.name, icon: d.icon }));
  const TRACKS = Object.keys(TR);
  const STEPS = ['Warm-up', 'Learn', 'Practice', 'Test'];
  const grade = p => (p >= 90 ? 'A' : p >= 80 ? 'B' : p >= 70 ? 'C' : p >= 60 ? 'D' : 'F');
  const strip = h => h.replace(/<[^>]+>/g, '');

  const store = {
    // Each signed-in person has their own saved data (see auth.js).
    get() { const k = ACCOUNT.key(); if (!k) return {}; try { return JSON.parse(DB.getItem(k) || '{}'); } catch { return {}; } },
    set(v) { const k = ACCOUNT.key(); if (!k) return; try { DB.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  let active = null;      // note handler of the exercise currently on screen
  let activeChord = null; // chord handler, when the exercise is a strummed / block chord
  let activeTap = null;   // tap/clap/strum handler for rhythm-only exercises
  let activeMidi = null;  // handler for notes arriving from a USB MIDI keyboard
  let activeMidiOff = null; // key released (used to judge staccato / legato)
  let activeKey = null;   // letter-key handler for the note-naming fluency drill
  let stopTimed = null;   // stops a running metronome exercise
  // Called before every new exercise and every page change: nothing from the previous one may keep listening or running.
  const releaseInput = () => { quiet(); active = null; activeChord = null; activeTap = null; activeMidi = null; activeMidiOff = null; activeKey = null; clearInterval(demoTimer); if (stopTimed) stopTimed(); };
  let demoTimer = null;

  // ---------- global input: microphone + on-screen instruments ----------
  let hearT = 0;         // transposition of the instrument on screen: what is heard, minus this, is the written note
  let lastHeard = null;  // the most recent input, for “The app got that wrong”
  Sound.onNote = (midi, cents) => { lastActive = Date.now(); lastHeard = { heard: M.midiName(midi - hearT), cents, src: 'microphone', level: +(Sound.level || 0).toFixed(3), raw: +(Sound.raw || 0).toFixed(4), up: +(Sound.auto || 1).toFixed(1) }; active && active(midi - hearT, cents, 'mic'); };
  const liveText = info => {
    const el = document.getElementById('live');
    if (!el) return;
    if (Sound.chordMode) el.textContent = info ? 'Hearing sound — let it ring…' : 'Listening for a chord — play it and let it ring';
    else el.textContent = info ? `Hearing ${M.midiName(info.midi - hearT)}${hearT ? ' (written)' : ''} (${info.cents >= 0 ? '+' : ''}${info.cents}¢)` : 'Listening…';
  };
  Sound.onChord = c => { lastActive = Date.now(); activeChord && activeChord(c); };
  let lastActive = 0;
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => (lastActive = Date.now()), true));
  setInterval(() => { if (document.visibilityState === 'visible' && /^#\/(lesson|practice|review|place)\//.test(location.hash) && !TOUR.on() && Date.now() - lastActive < 90000) TUTOR.tick(15, location.hash); }, 15000);
  Sound.onOnset = t => activeTap && activeTap(t, 'mic');
  Sound.onMidiOff = (midi, t) => activeMidiOff && activeMidiOff(midi - hearT, t);
  Sound.onMidi = (midi, t, vel) => {
    const el = document.getElementById('lastnote');
    if (el) el.textContent = M.midiName(midi);
    lastActive = Date.now();
    lastHeard = { heard: M.midiName(midi - hearT), src: 'MIDI' };
    if (activeMidi) activeMidi(midi - hearT, t, vel);
  };
  Sound.onMidiChange = names => { const el = document.getElementById('midistat'); if (el) el.innerHTML = midiStatus(); if (inputPageRefresh) inputPageRefresh(); };
  let inputPageRefresh = null;
  const midiStatus = () => (Sound.midiInputs().length ? `🎹 MIDI: ${Sound.midiInputs().join(', ')}` : '');
  const startAudio = () => { const st = store.get(); Sound.setBoost(st.boost || 1); return Sound.startMic(st.audioIn || undefined); };
  if (store.get().midi && Sound.midiSupported()) Sound.enableMidi().catch(() => {});
  document.addEventListener('keydown', e => {
    if (activeKey && !e.repeat && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) activeKey(e);
    if (e.code !== 'Space' || !activeTap || e.repeat || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    e.preventDefault();
    activeTap(performance.now(), 'key');
  });
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-midi]');
    if (!t) return;
    const m = +t.dataset.midi;
    Sound.play([m]);
    lastHeard = { heard: M.midiName(m), src: 'on-screen' };
    if (active) active(m, 0, 'click', t);
  });

  // ---------- the Learn pages: sounds, and “check yourself” (the HTML is made in teach.js) ----------
  const soundOn = () => store.get().noteSound !== false;
  let lights = [];                                          // timers that light up each note as it sounds
  let turn = 0;                                             // goes up whenever something else is to be heard
  function quiet() { turn++; lights.forEach(clearTimeout); lights = []; document.querySelectorAll('.lit').forEach(x => x.classList.remove('lit')); Sound.metro.stop(); Sound.hush(); }
  const lightUp = (els, spans) => els.forEach((el, k) => { const [from, to] = spans[k]; lights.push(setTimeout(() => el.classList.add('lit'), Math.max(0, from)), setTimeout(() => el.classList.remove('lit'), Math.max(0, to))); });
  const marksIn = box => (box.querySelector('.ncard') ? [...box.querySelectorAll('.ncard')] : [...box.querySelectorAll('svg.staff .note:not(.rest)')]);
  const playList = s => s.trim().split(/\s+/).map(t => (t.includes(',') ? t.split(',').map(Number) : +t));
  let tapNote = 71;                                         // the pitch a bare rhythm is played on: one that suits the instrument of the lesson
  // A phrase played by particular instruments (note.by) waits for their recordings. If they can't be had it isn't played, and the button says so.
  const named = notes => notes.some(n => n.by), NO_BAND = 'The instrument sounds could not be fetched. Check the connection, then press the button again.';
  function withBand(notes, btn, play) {
    const mine = ++turn, note = btn && btn.nextElementSibling, old = note && note.matches('.noband') ? note : null;
    Sound.ready(notes).then(ok => {
      if (mine !== turn || (btn && !btn.isConnected)) return;
      if (ok) { if (old) old.remove(); play(); } else if (btn && !old) btn.insertAdjacentHTML('afterend', ` <span class="noband" role="status">${NO_BAND}</span>`);
    });
  }
  // On the drum course a question about pitch is heard on the piano instead.
  const tuned = (pitches, play) => { const was = Sound.instrument; if (was === 'drum' && new Set(pitches.flat()).size > 1) Sound.instrument = 'piano'; const r = play(); Sound.instrument = was; return r; };
  const tuneOf = b => C.timed('', b.dataset.tune, { time: b.dataset.time, bpm: +b.dataset.bpm, shift: +b.dataset.shift || undefined, lh: b.dataset.lh });
  function playButton(b) {
    quiet();
    const box = b.closest('.hs'), one = b.classList.contains('ncard');
    if (b.dataset.score) {                                  // an excerpt from a score, with a line that moves across the page
      const sc = C.scores.build(b.dataset.score, b.dataset.only && b.dataset.only.split(' ').map(Number)), line = box && box.querySelector('.scursor');
      Sound.loadSamples(sc.staves.map(t => t.sample).filter(Boolean));
      Sound.metro.start({ bpm: sc.bpm, totalBeats: sc.total, barLen: sc.barLen, pulse: 1, countIn: 0, noClick: true, notes: C.scores.notes(sc, sc.total, sc.staves.length > 2 ? 0.2 : 0.32) }).then(m => {
        const from = m.t0 - performance.now(), end = from + sc.total * m.spb;
        lightUp([b], [[0, end]]);
        if (!line) return;
        for (let beat = 0; beat < sc.total; beat += 0.25) lights.push(setTimeout(() => { const x = +line.dataset.x0 + beat * +line.dataset.ppb; line.setAttribute('x1', x); line.setAttribute('x2', x); line.setAttribute('visibility', 'visible'); }, Math.max(0, from + beat * m.spb)));
        lights.push(setTimeout(() => line.setAttribute('visibility', 'hidden'), end));
      });
      return;
    }
    if (b.dataset.line) {
      const notes = JSON.parse(b.dataset.line), go = () => { const sec = tuned(notes.filter(n => !n.fixed).map(n => n.midi), () => Sound.playLine(notes, +b.dataset.bpm)); lightUp([b], [[0, sec * 1000]]); };
      if (named(notes)) withBand(notes, b, go); else go();
      return;
    }
    if (b.dataset.play) {
      const list = playList(b.dataset.play), gap = +b.dataset.gap || 0.65, marks = one || !box ? [b] : marksIn(box);
      tuned(list, () => (b.dataset.drive ? Sound.play(list, gap, true, +b.dataset.drive) : Sound.play(list, gap, true)));
      lightUp(marks.length === list.length ? marks : [b], marks.length === list.length ? list.map((_, k) => [k * gap * 1000, (k + 1) * gap * 1000]) : [[0, list.length * gap * 1000]]);
      return;
    }
    const it = tuneOf(b), seen = it.seq.filter(e => !e.bar && !e.rest), marks = box ? marksIn(box) : [];
    Sound.metro.start({ bpm: it.bpm, totalBeats: it.totalBeats, pulse: it.pulse, barLen: it.barLen, countIn: b.dataset.click ? it.countIn : 0, noClick: !b.dataset.click,
      notes: [...seen, ...(it.lh || []).filter(e => !e.bar && !e.rest)].filter(e => !e.tied).flatMap(e => [e, ...(e.also || [])].map(n => ({ midi: e.name === 'tap' ? tapNote : n.midi, at: e.at, len: e.hold || e.beats }))) }).then(m => {
      const from = m.t0 - performance.now();
      if (marks.length === seen.length) lightUp(marks, seen.map(e => [from + e.at * m.spb, from + (e.at + e.beats) * m.spb])); else lightUp([b], [[0, from + it.totalBeats * m.spb]]);
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-play],[data-tune],[data-line],[data-score]');
    if (b) return playButton(b);
    const sv = e.target.closest('.hs svg.staff');
    if (sv) {                                               // a note tapped on a staff: play the nearest one
      const box = sv.closest('.hs'), marks = marksIn(box), src = box.querySelector('[data-play],[data-tune]');
      if (!src || !marks.length) return;
      const sounds = src.dataset.play ? playList(src.dataset.play) : tuneOf(src).seq.filter(x => !x.bar && !x.rest).map(x => x.midi);
      const dist = m => { const r = m.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - e.clientX); };
      const k = marks.reduce((best, m, i) => (dist(m) < dist(marks[best]) ? i : best), 0);
      if (sounds.length !== marks.length || dist(marks[k]) > 26) return;
      quiet(); Sound.play([sounds[k]], 0.65, true); lightUp([marks[k]], [[0, 700]]);
      return;
    }
    const ck = e.target.closest('[data-ck]');
    if (ck) {
      const box = ck.closest('.ck'), why = $('.ckx', box), msg = $('.ckmsg', box);
      if (!why.hidden) return;                              // already answered
      if (+ck.dataset.ck === +box.dataset.answer) { ck.classList.add('right'); box.querySelectorAll('[data-ck]').forEach(x => (x.disabled = x !== ck)); msg.textContent = '✓ Yes.'; why.hidden = false; }
      else { ck.classList.add('wrong'); ck.disabled = true; msg.textContent = '✗ Not that one. Look again, then try another.'; }
    }
  });
  const playAudio = (a, btn) => (a.line && named(a.line) ? withBand(a.line, btn, () => Sound.playLine(a.line, a.bpm)) : a.line ? Sound.playLine(a.line, a.bpm) : Sound.play(a.notes, a.gap || 0.7, true));

  // ---------- correction guidance ----------
  const guidance = (inst, tgt, got) => INSTRUMENTS.of(inst).guidance(tgt, got);

  // What to fix when a whole chord doesn't match: r = { missing:[pitch classes], extra:[pitch classes] }
  function chordGuidance(g, ch, r) {
    const out = [], nm = p => `<b>${M.NAMES[p]}</b>`, handled = new Set();
    if (g) {
      const strings = [...ch.shape].map((c, i) => ({ s: 6 - i, f: c === 'x' ? -1 : parseInt(c, 36) }));
      const pcOf = x => (M.TUNING[x.s] + x.f) % 12, where = x => (x.f ? 'fret ' + x.f : 'open');
      const first = strings.find(x => x.f >= 0).s;
      r.extra.forEach(p => {
        const off = strings.find(x => x.f >= 0 && r.missing.includes(pcOf(x)) && !handled.has(pcOf(x)) && [1, 2, 10, 11].includes((pcOf(x) - p + 12) % 12));
        const muted = strings.find(x => x.f < 0 && M.TUNING[x.s] % 12 === p);
        const open = strings.find(x => x.f > 0 && M.TUNING[x.s] % 12 === p);
        if (off) { handled.add(pcOf(off)); out.push(`String ${off.s} sounds like ${nm(p)} but should be ${nm(pcOf(off))} (${where(off)}) — check which fret that finger is on, or whether it's down at all.`); }
        else if (open) out.push(`I can hear ${nm(p)} — string ${open.s} seems to be ringing open. Press it down at fret ${open.f} (it should sound ${nm(pcOf(open))}).`);
        else if (muted) out.push(`I can hear ${nm(p)}, most likely open string ${muted.s}. ${ch.name} leaves that string out — start your strum from string ${first}.`);
        else out.push(`I can hear a strong ${nm(p)}, which isn't part of ${ch.name}. Compare each finger with the chord box.`);
      });
      r.missing.filter(p => !handled.has(p)).forEach(p => {
        const on = strings.filter(x => x.f >= 0 && pcOf(x) === p).map(x => `string ${x.s} (${where(x)})`);
        out.push(`I can't hear ${nm(p)} — that's ${on.join(' and ')}. A neighbouring finger may be touching it, or it needs firmer pressure just behind the fret.`);
      });
    } else if (r.missing.length === 1 && r.extra.length === 1) {
      const d = ((r.missing[0] - r.extra[0] + 18) % 12) - 6, n = Math.abs(d);
      out.push(`You played ${nm(r.extra[0])} where ${nm(r.missing[0])} belongs — move that finger ${n} key${n === 1 ? '' : 's'} to the ${d > 0 ? 'right' : 'left'}.`);
    } else {
      if (r.missing.length) out.push(`I can't hear ${r.missing.map(nm).join(' or ')} — press ${r.missing.length > 1 ? 'those keys' : 'that key'} at the same moment as the others, with equal weight.`);
      if (r.extra.length) out.push(`I can hear ${r.extra.map(nm).join(' and ')}, which ${r.extra.length > 1 ? "aren't" : "isn't"} in ${ch.name} — a finger is on a neighbouring key.`);
    }
    return out.join(' ');
  }

  // What to do when nothing was heard: the microphone is off, or on and too far away.
  const hearHelp = I => (Sound.micOn() ? `The microphone is on, but nothing loud enough reached it. Put the phone, tablet or computer closer to the instrument${I.id === 'piano' ? ' (with a digital piano, right beside its loudspeaker)' : ''}, or test it under Input at the top.` : `Turn on the microphone, or click the on-screen ${I.inputName}.`);
  const micBar = (I, hearLabel, extra) => { const on = Sound.micOn(); return `<div class="micbar"><button class="btn ${on ? 'on' : ''}" id="mic">${on ? '🎤 Listening' : '🎤 Turn on microphone'}</button>
    <span id="live" class="muted">${on ? 'Listening…' : `or click the on-screen ${I.inputName}`}</span><span class="grow"></span>
    <span id="midistat" class="midistat">${midiStatus()}</span><a class="muted inputlink" href="#/input" target="_blank" title="Choose a USB audio input or connect a MIDI keyboard">Input options</a>${I.tuner ? `<a class="muted inputlink" href="#/tuner/${I.id}" target="_blank" title="Tune the instrument before you play">Tuner</a>` : ''}
    ${hearLabel ? `<button class="btn ghost" id="hear">${hearLabel}</button>` : ''}${extra || ''}</div>`; };
  // "Record yourself": a take from the microphone / audio input, to listen back next to the reference.
  // "The app got that wrong": saves what was asked, what was heard and what the app said, for tuning detection later.
  function flagWire(box, after) {
    const row = document.createElement('div');
    row.className = 'flagrow';
    row.innerHTML = `<button class="btn ghost small" id="flag" title="Keeps this example under Input, for a problem report">🚩 The app got that wrong</button><span class="muted" id="flagmsg"></span>${store.get().setup ? '' : ' <a class="muted inputlink" href="#/input" target="_blank">First time? Run the one-minute set-up check</a>'}`;
    after.after(row);
    $('#flag', row).onclick = () => {
      const said = ($('#fb', box) || {}).innerText || '';
      if (!said.trim()) { $('#flagmsg', row).textContent = 'There is nothing to report yet — this is for when the app has just judged something.'; return; }
      const n = EXTRAS.report({ where: location.hash, title: ($('h3', box) || {}).textContent || '', want: (($('#target', box) || {}).innerText || '').slice(0, 80), said: said.slice(0, 240), input: Sound.micOn() ? Sound.inputLabel : 'microphone off', ...(lastHeard || {}) });
      $('#flagmsg', row).textContent = `Saved (${n} so far). See them under 🔌 Input.`;
    };
  }
  function recWire(box) {
    if (Sound.recording()) Sound.recStop();                 // a take left running on the previous exercise is dropped
    const bar = $('.micbar', box);
    if (!bar) return;
    if (!Sound.canRecord()) { flagWire(box, bar); return; }
    const row = document.createElement('div');
    row.className = 'recrow';
    row.innerHTML = '<button class="btn ghost" id="recb">⏺ Record yourself</button><span class="muted" id="rect">Record a take, then listen back and compare.</span><span id="take"></span>';
    bar.after(row);
    flagWire(box, row);
    const b = $('#recb', row);
    const show = url => {
      b.textContent = '⏺ Record again'; b.classList.remove('on');
      if (!url || !document.body.contains(row)) return;
      if (row._url) URL.revokeObjectURL(row._url);
      row._url = url;
      const ref = $('#demo', box) || $('#hear', box);
      $('#rect', row).textContent = 'Your take:';
      $('#take', row).innerHTML = `<audio controls src="${url}"></audio>${ref ? ' <button class="btn ghost" id="refp">▶ Hear the reference</button>' : ''}`;
      if (ref) $('#refp', row).onclick = () => { $('audio', row).pause(); ref.click(); };
    };
    box._recDone = () => { if (Sound.recording()) Sound.recStop().then(show); };
    b.onclick = async () => {
      if (Sound.recording()) return box._recDone();
      try {
        if (!Sound.micOn()) { await startAudio(); const m = $('#mic', box); m.className = 'btn on'; m.textContent = '🎤 Listening'; $('#live', box).textContent = 'Listening…'; }
        Sound.recStart();
        b.textContent = '■ Stop recording'; b.classList.add('on');
        $('#rect', row).textContent = 'Recording… play now, then press Stop recording.'; $('#take', row).innerHTML = '';
      } catch (err) { $('#rect', row).textContent = `Couldn't record (${err.message || err.name}). Recording needs the microphone or an audio input.`; }
    };
  }
  function wireMic(box, I) {
    recWire(box);
    $('#mic', box).onclick = async () => {
      const b = $('#mic', box);
      if (Sound.micOn()) { Sound.stopMic(); b.className = 'btn'; b.textContent = '🎤 Turn on microphone'; $('#live', box).textContent = 'Microphone off'; return; }
      try {
        await startAudio();
        if (!$('#mic')) { Sound.stopMic(); return; }        // allowed only after the page had gone on to something that doesn't listen
        b.className = 'btn on'; b.textContent = '🎤 Listening'; $('#live', box).textContent = 'Listening…';
        b.title = 'Using: ' + Sound.inputLabel;
      } catch (err) {
        const fb = $('#fb', box);
        fb.className = 'fb bad';
        fb.innerHTML = `Couldn't open the microphone. ${Sound.whyNot(err)} Or click the on-screen ${I.inputName} instead.`;
      }
    };
  }

  // ---------- practice / test runner ----------
  const heard = x => !!(x.audio || x.byEar);               // a question answered by listening
  const leftOut = n => `${n} listening question${n === 1 ? '' : 's'}`;
  function runner(el, items, opt) {
    let i = 0;
    const results = [];
    const test = opt.mode === 'test', noted = opt.track && !opt.unnoted;      // noted: slips go on the list of weak spots, to come back in reviews (not from a placement test)
    // Listening questions can be left out by someone who cannot use sound just now, or cannot hear it. They are then neither
    // asked nor counted. (Not in the ear-training course, which is about nothing else.) For a test that is decided before it
    // starts, never question by question, and onDone is told how many were left out so that the result can say so.
    const mayDrop = opt.track !== 'ear' && items.some(x => !heard(x));
    let left = 0;
    const dropHeard = () => { for (let k = items.length - 1; k >= i; k--) if (heard(items[k])) { items.splice(k, 1); left++; } };
    if (mayDrop && store.get().noEar) dropHeard();
    const end = () => { releaseInput(); opt.onDone(results, left); };      // (whatever still sounds or counts stops, also when the last question was skipped)
    function next() {
      if (test && !opt.unnoted && results[i]) PAPERS.look(results[i], $('.item', el));      // the music on the page, kept for going over the test later
      i++;
      const more = i >= items.length && opt.adapt && opt.adapt.next();
      if (more && !(mayDrop && store.get().noEar && heard(more))) { items.push(more); show(); }
      else if (i >= items.length) end(); else { if (test && opt.onStep) opt.onStep(results); show(); }
    }
    // for the placement test: goes on without an answer, which counts as wrong
    if (opt.control) opt.control.skip = () => { if (i >= items.length) return; const it = items[i]; if (!results[i]) results[i] = { kind: 'play', label: it.title || strip(it.q || ''), score: 0, misses: [], weight: it.weight, skipped: true }; next(); };
    function show() {
      releaseInput();
      const it = items[i];
      Sound.chordMode = it.kind === 'chords';
      // A question that shows a note is heard on the course's own instrument; one asked by ear is heard on the piano unless it says otherwise.
      const voiceId = it.inst || (it.hear && INSTRUMENTS.has(opt.track) ? opt.track : 'piano'), def = INSTRUMENTS.of(it.kind === 'mc' ? voiceId : it.inst);
      hearT = Sound.transpose = def.transpose; Sound.onLive = liveText;
      Sound.minFreq = INSTRUMENTS.has(it.inst) && def.lowHz ? Math.min(55, def.lowHz) : 55; Sound.setPace(null);
      { const all = [...(it.notes || []), ...(it.seq || [])].map(n => n.midi).filter(m => m != null); Sound.maxFreq = Math.max(1800, all.length ? M.freq(Math.max(...all) + (def.transpose || 0) + 4) : 0); }
      if (INSTRUMENTS.has(it.kind === 'mc' ? voiceId : it.inst)) { Sound.instrument = def.voice; Sound.useSamples(def.id); }
      else if (it.inst === 'tap') Sound.instrument = INSTRUMENTS.has(opt.track) && INSTRUMENTS.of(opt.track).rhythmOnly ? 'drum' : 'piano';
      const naming = it.kind === 'play' && NAMING.includes(opt.track), sounds = naming || it.kind === 'place' || (it.kind === 'mc' && it.hear && !it.audio);
      el.innerHTML = `<div class="progress"${it.watch ? ' hidden' : ''}><span>${test ? 'Question' : 'Exercise'} ${i + 1} of ${items.length}</span><div class="bar"><i style="width:${(i / items.length) * 100}%"></i></div>${sounds ? '<button type="button" class="nsound" id="nsound"></button>' : ''}</div><div class="item"></div>`;
      if (mayDrop && store.get().noEar) { const b = document.createElement('button'); b.type = 'button'; b.className = 'nsound'; b.textContent = '👂 Listening questions off'; b.title = 'Ask listening questions again, from the next set on'; b.onclick = () => { store.set({ ...store.get(), noEar: false }); b.textContent = '👂 Back on from the next set'; b.disabled = true; }; $('.progress', el).append(b); }
      if (sounds) { const b = $('#nsound', el), draw = () => { b.textContent = soundOn() ? '🔊 Note sounds on' : '🔇 Note sounds off'; b.setAttribute('aria-pressed', soundOn()); }; b.title = 'Play each note as you name it'; b.onclick = () => { store.set({ ...store.get(), noteSound: !soundOn() }); if (!soundOn()) quiet(); draw(); }; draw(); }
      (naming ? nameItem : KINDS[it.kind] || playItem)($('.item', el), it);
      if (i) $('.progress', el).scrollIntoView({ block: 'nearest' });      // from its beginning, also when the end of the last one had been further down
    }

    // ---- shared by the exercise kinds below ----
    const KINDS = { mc: mcItem, chords: chordItem, timed: timedItem, fluency: fluencyItem, improv: improvItem, place: placeItem, placekey: placeKeyItem, follow: followItem, scoreq: scoreQItem };   // anything else: playItem
    const feedback = (box, cls, html) => { const fb = $('#fb', box) || $('.fb', box); fb.className = cls ? 'fb ' + cls : 'fb'; fb.innerHTML = html; return fb; };   // the green / red line under an exercise
    const STAFF_BOTTOM = { treble: 30, bass: 18, alto: 24, tenor: 22, soprano: 28, mezzo: 26, baritone: 20 };      // staff step of each clef's bottom line
    const tryScore = tries => (tries === 0 ? 1 : tries === 1 ? 0.5 : 0);     // full credit first time, half on the second try, then none
    // On a phone, what is needed next can be beyond the edge of the screen, or behind the browser's own bar. Then the page moves, just as far as it takes to show it,
    // together with what belongs to it (also) if there is room for both.
    const reveal = (it, ...also) => {
      const css = getComputedStyle(document.documentElement), top = parseFloat(css.scrollPaddingTop) || 0, end = window.innerHeight - (parseFloat(css.scrollPaddingBottom) || 0);
      const span = els => { const at = els.filter(e => e && e.getClientRects().length).map(e => e.getBoundingClientRect()); return at.length ? [Math.min(...at.map(r => r.top)), Math.max(...at.map(r => r.bottom))] : [top, top]; };
      let [from, to] = span([it, ...also]); if (to - from > end - top) [from, to] = span([it]);
      const by = from < top || to - from > end - top ? from - top : Math.max(0, to - end), calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (by) window.scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' });
    };
    const offer = (box, id = '#nextx') => { const b = $(id, box); b.hidden = false; reveal(b, $('#fb', box) || $('.fb', box)); };      // “Continue” and what is said about the answer
    const triesLeft = tries => (test ? ` <span class="muted">(${Math.max(0, 3 - tries)} ${3 - tries === 1 ? 'try' : 'tries'} left)</span>` : '');   // tests move on after three misses
    // End of a one-at-a-time exercise (notes, places on the staff, chords): record the average of the per-step
    // scores, add the closing line to the feedback and offer Continue (and Repeat in practice).
    function complete(box, it, scores, count, misses, closing) {
      const notes = Array.from({ length: count }, (_, k) => scores[k] || 0), sum = notes.reduce((a, b) => a + b, 0);
      const score = sum / count, fb = $('#fb', box);
      results[i] = { kind: 'play', label: it.title, score, misses, notes };
      fb.innerHTML += ` <b>${closing(Math.round(score * 100))}</b>`;
      if (!/good|bad/.test(fb.className)) fb.className = 'fb good';
      if (!test) $('#again', box).hidden = false;
      offer(box);
      return fb;
    }

    function mcItem(box, it) {
      let answered = false;
      const listen = () => it.audio && playAudio(it.audio, $('#listen', box)), shows = it.hear && !it.audio;      // shows: the question shows notes that can also be heard
      const label = k => (it.tags || it.choices)[k];
      box.innerHTML = `${it.audio ? `<p><button class="btn" id="listen">🔊 Listen again</button> <span class="muted">${it.tags || it.visual ? 'Listen as often as you like.' : 'Answer by ear — there is nothing to read.'}</span>${mayDrop && !test ? ' <button type="button" class="nsound" id="noear">No sound? Leave out listening questions</button>' : ''}</p>` : ''}${it.visual ? `<div class="scroll">${it.visual}</div>` : ''}${shows && !test ? '<p><button type="button" class="btn ghost small" id="hearq">🔊 Hear it</button></p>' : ''}<p class="q">${it.q}</p>
        <div class="choices${it.tags ? ' pics' : ''}">${it.choices.map((c, k) => `<button class="choice" data-k="${k}">${c}</button>`).join('')}</div>
        <div class="fb"></div><button class="btn" id="nextx" hidden>Continue →</button>`;
      const btns = [...box.querySelectorAll('.choice')];
      btns.forEach(b => (b.onclick = () => {
        if (answered) return;
        answered = true;
        const k = +b.dataset.k, ok = k === it.answer;
        b.classList.add(ok ? 'right' : 'wrong');
        btns[it.answer].classList.add('right');
        results[i] = { kind: 'mc', score: ok ? 1 : 0, label: strip(it.q), chosen: label(k), correct: label(it.answer), explain: it.explain || '', k, right: it.answer, audio: it.audio };
        if (noted) TUTOR.markQ(opt.track, it, ok);
        const shift = opt.adapt ? opt.adapt.answer(ok) : '';
        // A wrong name is heard next to the right one, so that the ear learns the difference as well as the eye.
        const mine = shows && !ok && it.hear.each && it.hear.each[k], both = mine ? [...mine, ...it.hear.notes] : null, d = both ? both[1] - both[0] : 0;
        const compare = both ? `<p class="hearboth"><button type="button" class="btn ghost small hear" data-play="${both.join(' ')}" data-gap="0.95">🔊 Your ${label(k)}, then ${label(it.answer)}</button> <span>${label(it.answer)} is ${d ? `${TEACH.semis(d)} ${d > 0 ? 'higher' : 'lower'}` : 'the same sound with another name'}.</span></p>` : '';
        feedback(box, ok ? 'good' : 'bad', (ok ? '✓ Correct. ' : `✗ Not quite — the answer is <b>${label(it.answer)}</b>. `) + (it.explain || '') + (shift ? ` <span class="muted">${shift}</span>` : '') + compare);
        if (shows && soundOn()) Sound.play(both || it.hear.notes, both ? 0.95 : 0.7, true);
        offer(box);
      }));
      $('#nextx', box).onclick = next;
      if ($('#noear', box)) $('#noear', box).onclick = () => { store.set({ ...store.get(), noEar: true }); quiet(); dropHeard(); if (i >= items.length) end(); else show(); };
      if ($('#hearq', box)) $('#hearq', box).onclick = () => Sound.play(it.hear.notes, 0.7, true);
      if (it.audio) { $('#listen', box).onclick = listen; setTimeout(() => { if (document.body.contains(box)) listen(); }, 300); }
    }

    function playItem(box, it) {
      const notes = it.notes, I = INSTRUMENTS.of(it.inst), g = I.fretted, labels = opt.labels && !it.sight && !it.byEar, hints = !test && !it.sight && !it.byEar;
      let pos = 0, tries = 0, done = false, last = 0;
      const scores = [], misses = [];
      const clef = I.clefFor(notes, it.clef), tune = [];     // tune: how many cents off each right note was (instruments graded on intonation)
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt || ''}</p>${it.extra ? `<div class="figs">${it.extra}</div>` : ''}
        <div class="scroll" id="notation"></div><div class="target" id="target"></div>
        ${I.intonation ? '<div class="tmeter intune"><div class="tscale"><span>flat</span><span>in tune</span><span>sharp</span></div><div class="ttrack"><i class="tzone"></i><i class="tneedle" id="tneedle" hidden></i></div><p class="muted">With the microphone on, the needle shows how close each note is to in tune. Every note is graded on it.</p></div>' : ''}
        <div class="scroll" id="diagram"></div>
        ${micBar(I, it.byEar ? '🔊 Hear it again' : hints ? '▶ Watch &amp; hear it' : '', `<label class="chk"><input type="checkbox" id="anyoct" ${store.get().anyOctave ? 'checked' : ''}> Accept any octave</label>`)}
        <div class="fb" id="fb"></div>
        <div class="row">
          ${test ? '' : '<button class="btn ghost" id="again" hidden>↻ Repeat</button>'}
          <button class="btn" id="nextx" hidden>Continue →</button></div>`;

      function draw(demo) {
        const at = demo != null ? demo : pos, cur = notes[at];
        $('#notation', box).innerHTML = it.byEar && !done ? `<p class="phase">🔊 A phrase of ${notes.length} notes, starting on <b>${notes[0].name}</b>${I.where(notes[0]) ? ` (${I.where(notes[0])})` : ''}. Nothing is written down — listen, then play it back. The notes appear once you finish.</p>`
          : I.notation({ notes, at, labels, clef });
        $('#diagram', box).innerHTML = I.diagram({ all: notes, cur: hints && cur ? [cur] : [], labels: hints || labels || !!it.byEar });
        $('#target', box).innerHTML = !cur ? '' : it.byEar ? `Play back note ${pos + 1} of ${notes.length}` : demo != null ? `Demonstration: <b>${cur.name}</b>` : (labels || g ? `Now play: <b>${cur.name}</b>` : 'Play the highlighted note') +
          (I.where(cur) ? ` <span class="muted">— ${I.where(cur)}</span>` : '') + ` <span class="muted">(${pos + 1} of ${notes.length})</span>`;
      }
      function finish() {
        done = true;
        const fb = complete(box, it, scores, notes.length, misses, pct => `Exercise complete — ${pct}%${I.intonation && tune.length ? '' : ' first-try accuracy'}.`);
        if (I.intonation && tune.length) {                 // intonation summary, overall and string by string
          const avgOf = a => a.reduce((x, t) => x + t.cents, 0) / a.length, good = tune.filter(t => Math.abs(t.cents) <= 15).length, byStr = {};
          tune.forEach(t => { const st = I.stringOf(t.n.midi); if (st) (byStr[st.name] = byStr[st.name] || []).push(t); });
          const habits = Object.entries(byStr).filter(([, a]) => a.length >= 2 && Math.abs(avgOf(a)) >= 12 && a.filter(t => Math.sign(t.cents) === Math.sign(avgOf(a))).length >= a.length * 0.75)
            .map(([name, a]) => `consistently <b>${avgOf(a) > 0 ? 'sharp' : 'flat'} on the ${name} string</b> (about ${Math.round(Math.abs(avgOf(a)))} cents)`);
          const all = avgOf(tune);
          fb.innerHTML += ` <b>Intonation:</b> ${good} of ${tune.length} notes within 15 cents. ` + (habits.length ? `You are ${habits.join(' and ')}.` : Math.abs(all) >= 12 ? `Overall you play about ${Math.round(Math.abs(all))} cents ${all > 0 ? 'sharp' : 'flat'}.` : good === tune.length ? 'Well in tune.' : 'No one-sided habit — the out-of-tune notes go both ways, so listen closely to each one.');
          if (good < tune.length) misses.push({ text: `intonation: ${tune.length - good} of ${tune.length} notes more than 15 cents out${habits.length ? ', ' + habits.join(' and ').replace(/<\/?b>/g, '') : ''}` });
        }
      }
      function advance() { pos++; tries = 0; if (pos >= notes.length) finish(); draw(); }

      active = (midi, cents, src) => {
        if (done) return;
        const now = performance.now();
        if (src === 'mic' && now - last < 250) return;
        last = now;
        const tgt = notes[pos];
        const ok = store.get().anyOctave ? (midi - tgt.midi) % 12 === 0 : midi === tgt.midi;
        if (ok) {
          scores[pos] = tryScore(tries);
          if (noted && tries === 0) TUTOR.markNote(opt.track, it.inst, tgt, true);
          let msg = `✓ <b>${tgt.name}</b> — correct${tries ? ' (after a retry)' : ''}.`;
          if (I.intonation && src === 'mic') {              // right note; now how well in tune?
            const off = Math.abs(cents);
            tune.push({ n: tgt, cents });
            scores[pos] *= off <= 15 ? 1 : off <= 30 ? 0.8 : 0.5;
            msg += off <= 15 ? ` In tune (${cents >= 0 ? '+' : ''}${cents} cents).` : ` But ${off} cents <b>${cents > 0 ? 'sharp' : 'flat'}</b> — ${I.centsTip(cents, tgt)}`;
          } else if (src === 'mic' && Math.abs(cents) >= 25) msg += ` It rang ${Math.abs(cents)} cents ${cents > 0 ? 'sharp' : 'flat'} — ${I.centsTip(cents, tgt)}`;
          feedback(box, 'good', msg);
          advance();
        } else {
          tries++;
          misses.push({ want: tgt.name, got: I.say(midi) });
          if (noted && tries === 1) TUTOR.markNote(opt.track, it.inst, tgt, false);
          feedback(box, 'bad', '✗ ' + (it.byEar ? `${I.say(midi)} is too ${midi > tgt.midi ? 'high' : 'low'}. Listen again and try another note.` : guidance(it.inst, tgt, midi)) + triesLeft(tries));
          if (test && tries >= 3) { scores[pos] = 0; advance(); }
        }
      };

      activeMidi = midi => active(midi, 0, 'midi');
      if (I.intonation) Sound.onLive = info => {            // live tuning needle against the note being asked for
        liveText(info);
        const nd = $('#tneedle', box), tgt = notes[pos];
        if (!nd) return;
        const off = info && info.midi != null && tgt ? (info.midi - hearT - tgt.midi) * 100 + info.cents : null;
        if (off == null || Math.abs(off) > 60) { nd.hidden = true; return; }
        nd.hidden = false; nd.style.left = (50 + Math.max(-50, Math.min(50, off))) + '%'; nd.className = 'tneedle' + (Math.abs(off) <= 15 ? ' ok' : '');
      };
      if (it.byEar) { const hear = () => Sound.play(notes.map(n => n.midi), 0.6); $('#hear', box).onclick = hear; setTimeout(() => { if (document.body.contains(box) && !done) hear(); }, 350); }
      wireMic(box, I);
      $('#anyoct', box).onchange = e => store.set({ ...store.get(), anyOctave: e.target.checked });
      if (hints) $('#hear', box).onclick = () => {          // play it and walk the highlight along in time
        clearInterval(demoTimer);
        Sound.play(notes.map(n => n.midi), 0.6);
        let k = 0;
        draw(0);
        demoTimer = setInterval(() => { k++; if (k >= notes.length) { clearInterval(demoTimer); draw(); } else draw(k); }, 600);
      };
      if (!test) $('#again', box).onclick = () => playItem(box, it);
      $('#nextx', box).onclick = next;
      draw();
    }
    // A line of notes to read, answered by tapping (or typing) each note's letter name: no instrument, no keyboard picture.
    function nameItem(box, it) {
      const notes = it.notes, I = INSTRUMENTS.of('piano'), clef = I.clefFor(notes, it.clef);
      const nameOf = n => { const p = M.parse(n.spelled || n.name); return p.letter + ({ 2: '𝄪', 1: '♯', '-1': '♭', '-2': '𝄫' }[p.acc] || ''); };
      const extra = [...new Set(notes.map(nameOf).filter(x => x.length > 1))];
      const choices = [...'CDEFGAB', ...extra.sort((a, b) => 'CDEFGAB'.indexOf(a[0]) - 'CDEFGAB'.indexOf(b[0]))];
      // By ear, the first note is given: without a note to start from, only the few people with perfect pitch could answer.
      let pos = it.byEar ? 1 : 0, tries = 0, done = false;
      const scores = it.byEar ? [1] : [], misses = [];
      const sound = (...ms) => { if (soundOn()) Sound.play(ms, 0.8, true); };
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.byEar ? 'Listen to the phrase, then name its notes in order. Work each one out from the note before it: same, a step, or a skip — and up or down?' : 'Read each note from the staff, left to right, and tap its letter name (or type the letter). You hear each note as you name it. No instrument needed.'}</p>
        <div class="scroll" id="notation"></div><div class="target" id="target"></div>
        <div class="choices namebtns" id="nbtns">${choices.map(c => `<button class="choice" data-n="${c}">${c}</button>`).join('')}</div>
        ${it.byEar ? '<p><button class="btn ghost" id="hear">🔊 Hear it again</button></p>' : ''}
        <div class="fb" id="fb"></div>
        <div class="row">${test ? '' : '<button class="btn ghost" id="again" hidden>↻ Repeat</button>'}<button class="btn" id="nextx" hidden>Continue →</button></div>`;
      const draw = () => {
        $('#notation', box).innerHTML = it.byEar && !done ? `<p class="phase">🔊 A phrase of ${notes.length} notes. The first is <b>${nameOf(notes[0])}</b>. So far: <b>${notes.slice(0, pos).map(nameOf).join(' ')}</b></p>` : I.notation({ notes, at: pos, labels: false, clef });
        $('#target', box).innerHTML = done ? '' : `${it.byEar ? `Name note ${pos + 1}` : 'Name the highlighted note'} <span class="muted">(${pos + 1} of ${notes.length})</span>`;
      };
      const advance = () => { pos++; tries = 0; if (pos >= notes.length) { done = true; box.querySelectorAll('#nbtns button').forEach(b => (b.disabled = true)); complete(box, it, scores, notes.length, misses, pct => `Exercise complete — ${pct}% named right first time.`); } draw(); };
      function answer(c) {
        if (done) return;
        const tgt = notes[pos], want = nameOf(tgt);
        if (c === want) {
          scores[pos] = tryScore(tries);
          if (noted && !it.byEar && tries === 0) TUTOR.markNote(opt.track, it.inst, tgt, true);
          feedback(box, 'good', `✓ <b>${want}</b>${tries ? ' (after a retry)' : ''}.`);
          sound(tgt.midi);
          advance();
        } else {
          tries++;
          misses.push({ want, got: c });
          if (noted && !it.byEar && tries === 1) TUTOR.markNote(opt.track, it.inst, tgt, false);
          const help = !test && tries >= 2 && !it.byEar ? ' ' + C.noteQ(clef, (p => p.letter + p.oct)(M.parse(tgt.spelled || tgt.name))).explain : ' Find a line or space you know and count up or down the alphabet from it.';
          const mine = C.nearLetter(M.parse(tgt.spelled || tgt.name), c), d = tgt.midi - mine;
          const heard = soundOn() && d ? ` <span>🔊 You hear ${c}, then the note ${it.byEar ? 'in the phrase' : 'on the staff'}: it is <b>${d > 0 ? 'higher' : 'lower'}</b>.</span>` : '';
          feedback(box, 'bad', `✗ Not ${c}.${it.byEar ? '' : help}${heard}` + triesLeft(tries));
          sound(mine, tgt.midi);
          if (test && tries >= 3) { scores[pos] = 0; advance(); }
        }
      }
      box.querySelectorAll('#nbtns button').forEach(b => (b.onclick = () => answer(b.dataset.n)));
      activeKey = e => { const l = e.key.toUpperCase(); if (l.length === 1 && 'ABCDEFG'.includes(l)) answer(l); };     // a typed letter is the plain note; sharps and flats are tapped
      if (it.byEar) { const hear = () => Sound.play(notes.map(n => n.midi), 0.6); $('#hear', box).onclick = hear; setTimeout(() => { if (document.body.contains(box) && !done) hear(); }, 350); }
      if (!test) $('#again', box).onclick = () => nameItem(box, it);
      $('#nextx', box).onclick = next;
      draw();
    }
    // Played with the metronome: graded on when each note lands (and, for instruments, on which note it is).
    // Options carried on the item: lh (second, left-hand line), expr (dynamics / articulation, MIDI only),
    // byEar (notation hidden until after the attempt), vanish (bars disappear as they start), loopOf (looping a few bars).
    function timedItem(box, it) {
      const I = INSTRUMENTS.of(it.inst), g = I.strums, tapOnly = !it.pitch, two = !!it.lh, strum = g && tapOnly;
      const rhEv = it.seq.filter(x => !x.bar).map((e, k) => ({ ...e, k, hand: 'R' }));
      const lhEv = two ? it.lh.filter(x => !x.bar).map((e, k) => ({ ...e, k: rhEv.length + k, hand: 'L', same: rhEv.some(r => !r.rest && !r.tied && r.midi === e.midi && Math.abs(r.at - e.at) < 1e-6) })) : [];      // same: both staves show one key, and it is pressed once
      const events = [...rhEv, ...lhEv].sort((a, b) => a.at - b.at || a.k - b.k);
      const exp = events.filter(e => !e.rest && !e.tied && !e.same);      // a tied note is held over, not played again
      const clef = it.clef || (it.pitch ? I.clefFor(exp) : 'none');      // 'none': a rhythm to tap has no pitches
      const showFing = !test && !it.byEar && !it.vanish, fin = e => (showFing ? e.finger : null);     // suggested fingering: practice only
      const lat = src => { const L = store.get().lat || {}; return src === 'mic' ? (L.mic != null ? L.mic : 45) : (L[src] || 0); };
      // Tests begin with an unscored slower run; the scored full-tempo run opens once that is reasonably clean (or after three tries).
      let phase = test ? 'slow' : 'free', slowTries = 0, fullOpen = false, looping = false, loopTimer = 0, passes = 0;
      let rate = 0.8, run = null, raf = 0, attempts = 0, best = null, shown = '', lit = [];
      const nBars = Math.round(it.totalBeats / it.barLen);
      const ex = it.expr, EXN = { pf: 'soft, then loud', cresc: 'getting gradually louder', dim: 'getting gradually softer', staccato: 'staccato (short and detached)', legato: 'legato (smooth and connected)' };

      // what is printed under each note: the count, plus any dynamic marking
      const markOf = e => { if (!ex || e.rest) return '';
        if (ex.type === 'pf') return e.k === exp[0].k ? 'p' : e.k === (exp.find(x => x.at >= ex.split) || {}).k ? 'f' : '';
        if (ex.type === 'cresc') return e.k === exp[0].k ? 'p <' : e.k === exp[exp.length - 1].k ? 'f' : '';
        if (ex.type === 'dim') return e.k === exp[0].k ? 'f >' : e.k === exp[exp.length - 1].k ? 'p' : '';
        return e.k === exp[0].k && ex.type === 'legato' ? 'legato' : ''; };
      const lab = e => e.count + (markOf(e) ? '  ' + markOf(e) : '');

      // bass notes for the backing track, when the chords over each bar are known ("C G | Am - | …")
      const roots = [], acc = [], spans = [], duet = [];
      let liveCents = null;
      const chart = it.over || it.chords, cshift = it.over ? 0 : it.cshift || 0;
      if (chart) { const bars = chart.split('|').map(b => b.trim().split(/\s+/).filter(Boolean)), PCS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
        if (bars.length === nBars) bars.forEach((bar, n) => bar.forEach((ch, j) => { const m = /^([A-G])([#b♯♭]?)/.exec(ch); if (!m) return;
          const at = n * it.barLen + (j * it.barLen) / bar.length, len = it.barLen / bar.length, pc = (PCS[m[1]] + (m[2] ? (/[#♯]/.test(m[2]) ? 1 : -1) : 0) + cshift + 120) % 12, minor = /^[A-G][#b♯♭]?m(?!aj)/.test(ch), seventh = /7/.test(ch) && !/maj7/.test(ch);
          roots.push({ at, midi: 40 + ((pc + 8) % 12) });
          // accompaniment: a bass note on the first beat of each chord, the chord itself on the beats after it
          const low = 36 + pc, mid = 48 + ((pc + 5) % 12) + 7 - 5, fifth = /b5|♭5|dim|°|ø/.test(ch) ? 6 : /#5|♯5|aug|\+/.test(ch) ? 8 : 7, top = /maj7/.test(ch) ? [11] : /dim7|°7|6/.test(ch) ? [9] : seventh ? [10] : [], tones = [0, minor || /dim|°|ø/.test(ch) ? 3 : 4, fifth, ...top].map(x => 48 + ((pc + x) % 12)), step = it.pulse === 1.5 ? 1.5 : 1;
          acc.push({ midi: low, at, len: Math.min(len, step), voice: 'piano', vol: 0.3 });
          for (let b = step; b < len - 1e-6; b += step) tones.forEach(t => acc.push({ midi: t, at: at + b, len: step * 0.9, voice: 'piano', vol: 0.13 }));
          spans.push({ at, pcs: tones.map(t => t % 12) });
          void mid; })); }
      // a second melodic part: a chord note a third to a sixth below each melody note, in the same rhythm
      if (spans.length && it.pitch && !two) { let prev = null;
        exp.forEach(e => { let sp = spans[0]; spans.forEach(x => { if (x.at <= e.at + 1e-6) sp = x; });
          const c = []; for (let m = e.midi - 9; m <= e.midi - 3; m++) if (sp.pcs.includes(((m + cshift * 0) % 12 + 12) % 12)) c.push(m);
          const pickN = c.length ? c.sort((a, b) => (Math.abs(a - (e.midi - 4)) + 0.3 * Math.abs(a - (prev == null ? e.midi - 4 : prev))) - (Math.abs(b - (e.midi - 4)) + 0.3 * Math.abs(b - (prev == null ? e.midi - 4 : prev))))[0] : e.midi - 12;
          prev = pickN; duet.push({ midi: pickN, at: e.at, len: e.hold || e.beats, vol: 0.28 }); }); }
      let scoreHtml;
      if (two) {                                            // both hands on a grand staff, a few bars per system
        const minDur = Math.min(...events.map(e => e.beats)), ppb = Math.max(40, Math.min(104, 22 / minDur));
        const per = Math.max(1, Math.floor(640 / (it.barLen * ppb))), sys = [];
        for (let b = 0; b < nBars; b += per) { const from = b * it.barLen, to = Math.min(nBars, b + per) * it.barLen;
          sys.push(R.grandStaff({ rh: R.between(rhEv, from, to).map(e => ({ ...e, i: e.k, finger: fin(e) })), lh: R.between(lhEv, from, to).map(e => ({ ...e, i: e.k, finger: fin(e) })), from, to, barLen: it.barLen, ppb, time: b === 0 ? it.time : null, keySig: it.keySig, meter: it.time, autoClef: it.autoClef })); }
        scoreHtml = sys.map(x => `<div class="scroll">${x}</div>`).join('');
      } else {
        const lines = [];
        let cur = [], k = 0;
        it.seq.forEach(x => {
          if (x.bar) { if (cur.filter(y => !y.bar).length >= 12) { lines.push(cur); cur = []; } else cur.push(x); }
          else cur.push({ ...x, i: k, label: lab({ ...x, k: k++ }) });
        });
        if (cur.length) lines.push(cur);
        R.carry(lines);
        // piano music that runs over the whole keyboard changes clef from line to line
        const lineClef = ln => { if (!it.autoClef) return clef; const ms = ln.filter(x => x.midi != null).map(x => x.midi); return ms.reduce((a, m) => a + m, 0) / (ms.length || 1) >= 60 ? 'treble' : 'bass'; };
        scoreHtml = lines.map((ln, li) => `<div class="scroll">${strum ? R.strumSeq(ln.map(x => (x.bar ? x : { ...x, count: x.label })))
          : it.pitch && I.seqLine ? I.seqLine(ln, fin, { ...it, first: li === 0 })
          : R.staff({ clef: lineClef(ln), keySig: it.keySig, time: li === 0 ? it.time : null, gap: 38, beam: it.time === '7/8' ? [1, 1, 1.5] : /\/8$/.test(it.time || '') ? 1.5 : 1,
            notes: ln.map(x => (x.bar ? x : x.rest ? { rest: true, dur: x.dur, i: x.i, label: x.label } : { name: it.pitch ? x.spelled : 'B4', names: it.pitch ? x.names : undefined, dur: x.dur, i: x.i, label: x.label, slur: x.slur, stacc: ex && ex.type === 'staccato', tied: x.tied, tieOn: x.tieOn, finger: it.pitch ? fin(x) : null })) })}</div>`).join('');
      }

      const loopRow = it.loopOf ? '<p class="phase">🔁 Looping: it restarts after each pass until you press Stop. <button class="btn ghost" id="unloop">← Back to the whole exercise</button></p>'
        : !test && nBars > 1 && !it.byEar ? `<p class="looprow muted">Loop a tricky spot: bars <select id="la" aria-label="First bar to loop">${Array.from({ length: nBars }, (_, n) => `<option>${n + 1}</option>`).join('')}</select> to <select id="lb" aria-label="Last bar to loop">${Array.from({ length: nBars }, (_, n) => `<option ${n === Math.min(1, nBars - 1) ? 'selected' : ''}>${n + 1}</option>`).join('')}</select> <button class="btn ghost" id="loopgo">🔁 Loop these bars</button></p>` : '';
      box.innerHTML = it.watch ? `<div class="watching"><div class="transport"><button type="button" class="btn" id="go">▶ Play it</button><label class="chk">Tempo <select id="rate"><option value="0.6">Slow</option><option value="0.8" selected>Medium</option><option value="1">Full</option></select></label>
          <span class="muted" id="bpm"></span><span class="grow"></span><span class="beat" id="beat"></span><span class="count" id="count"></span></div>
        ${it.pitch ? '<div class="scroll" id="diagram"></div>' : ''}<div class="score" id="score">${scoreHtml}</div><div class="fb" id="fb"></div><button type="button" class="btn ghost" id="more" hidden></button></div>`
        : `<h3>${it.title}</h3><p class="muted">${it.prompt}</p>
        ${it.over ? `<p class="over">Chords: <b>${it.over}</b></p>` : ''}
        ${ex ? `<p class="phase">Play it <b>${EXN[ex.type]}</b>. How hard and how long you press each key is graded when you play from a USB/MIDI keyboard.</p>` : ''}
        ${two && !Sound.midiInputs().length ? '<p class="phase">Both hands at once can only be graded from a USB/MIDI keyboard (see 🔌 Input). The microphone hears one note at a time, so without one, use this to play along with “Listen first” and take your grade from the single-hand exercises.</p>' : ''}
        ${it.byEar ? '<p class="phase" id="earnote">🔊 The notation is hidden. Press <b>Listen</b> as often as you like, then <b>Start</b> and play it back from memory. It is revealed after your attempt.</p>' : ''}
        <div class="score${it.byEar ? ' veiled' : ''}" id="score">${scoreHtml}</div>
        ${it.pitch ? '<div class="scroll" id="diagram"></div>' : ''}
        <div class="transport"><button class="btn" id="go">● Start</button>${test && !it.byEar ? '' : `<button class="btn ghost" id="demo">${it.byEar ? '🔊 Listen' : '▶ Listen first'}</button>`}
          ${test ? '' : `<label class="chk">Tempo <select id="rate"><option value="0.6">Slow</option><option value="0.8" selected>Medium</option><option value="1" disabled>Full — after a clean slower run</option></select></label>`}
          <span class="muted" id="bpm"></span><span class="grow"></span><span class="beat" id="beat" title="Flashes on every click"></span><span class="count" id="count"></span></div>
        ${tapOnly ? `<button class="btn tap" id="tapbtn">${g ? 'Strum along — or tap here / press Space' : 'TAP here, press Space, or clap'}</button>` : ''}
        <p class="clickrow muted">🔉 You should hear a click on every beat once you press Start. Click volume <input type="range" id="cvol" aria-label="Click volume" min="0" max="1.6" step="0.1" value="${store.get().clickVol != null ? +store.get().clickVol : 1}"> <button class="btn ghost" id="ctest">Test the click</button>
          <label class="chk">Play along with <select id="bk"><option value="">the click</option><option value="drums">drums</option>${roots.length ? '<option value="bass">drums and bass</option>' : ''}${acc.length ? '<option value="acc">an accompaniment (bass and chords)</option>' : ''}${duet.length ? '<option value="duet">a duet part (harmony line)</option>' : ''}</select></label>
          <span id="bknote" hidden>With the microphone on, wear headphones so the backing is not heard as your playing.</span></p>
        ${micBar(I, '', '<button class="btn ghost" id="cal" title="Measures the delay between the click and what the app hears from you">Calibrate timing</button>')}
        ${test ? '<p class="phase" id="phase"></p>' : ''}${loopRow}
        <div class="fb" id="fb"></div>
        <div class="row"><button type="button" class="btn ghost" id="more" hidden></button><button class="btn" id="nextx" hidden>Continue →</button></div>`;
      // After a run, the button that starts the next one is there a second time, below what is said about this one: on a phone the first is far up the page.
      const more = $('#more', box), offerMore = () => { more.textContent = $('#go', box).textContent; more.hidden = $('#go', box).hidden; }; more.onclick = () => $('#go', box).click();
      const marks = [];
      box.querySelectorAll('#score [data-i]').forEach(m => (marks[+m.dataset.i] = m));
      const bpmNow = () => Math.round(it.bpm * rate);
      // the speed in clicks: one on each dotted quarter in 6/8, on each eighth in 3/8 (it.bpm always counts quarters)
      const showBpm = () => ($('#bpm', box).textContent = it.pulse === 1.5 ? `♩. = ${Math.round(bpmNow() / 1.5)}` : it.pulse === 0.5 ? `♪ = ${bpmNow() * 2}` : `♩ = ${bpmNow()}`);
      const whole = e => [e, ...(e.also || [])];             // a chord: the event and the notes struck with it
      const diagram = evs => {
        if (!it.pitch) return;
        const list = (evs || []).filter(e => e.midi != null).flatMap(whole), show = !test && !it.byEar && !it.vanish;
        $('#diagram', box).innerHTML = I.diagram({ all: exp.flatMap(whole), cur: show ? list.filter((e, k) => list.findIndex(x => x.midi === e.midi && x.s === e.s) === k) : [], labels: !test });
      };
      // On the warm-up page the picture stands above the music: as high as its highest note needs from the start, so that the music never jumps, and beside it on a low screen (.tall).
      const steady = () => { const d = $('#diagram', box); if (!d) return; d.style.minHeight = ''; let h = 0; exp.filter((e, k) => exp.findIndex(x => x.midi === e.midi) === k).forEach(e => { diagram([e]); h = Math.max(h, d.offsetHeight); }); d.style.minHeight = `${h}px`; d.parentNode.classList.toggle('tall', h > 130); diagram(null); };
      const where = e => `${two ? (e.hand === 'L' ? 'left hand, ' : 'right hand, ') : ''}bar ${Math.floor(e.at / it.barLen + 1e-6) + 1}, count ${e.count}`;
      const unveil = () => { const s = $('#score', box); if (s) s.classList.remove('veiled'); marks.forEach(m => m && m.classList.remove('gone')); const n = $('#earnote', box); if (n) n.hidden = true; };

      const showPhase = () => { const el = $('#phase', box); if (el) el.innerHTML = phase === 'slow' ? '<b>Step 1 of 2 — slower run-through (not scored).</b> Reach 70% to open the scored run at full tempo.' : '<b>Step 2 of 2 — scored run at full tempo.</b> Two attempts; the better one counts.'; };
      function stop() { if (run && run.kind === 'run' && !looping && box._recDone) box._recDone(); clearTimeout(loopTimer); cancelAnimationFrame(raf); Sound.metro.stop(); run = null; $('#count', box) && ($('#count', box).textContent = ''); $('#go', box) && ($('#go', box).textContent = it.watch ? '▶ Play it again' : attempts ? '● Try again' : '● Start'); }
      stopTimed = () => { looping = false; stop(); };

      function begin(kind) {
        stop();
        marks.forEach(m => m && m.classList.remove('n-cur', 'n-done', 'n-warn', 'n-bad', 'gone'));
        shown = ''; lit = [];
        const cal = kind === 'cal';
        const o = cal ? { bpm: 90, totalBeats: 8, pulse: 1, barLen: 4, countIn: 0 }
          : { bpm: bpmNow(), totalBeats: it.totalBeats, pulse: it.pulse, barLen: it.barLen, countIn: it.countIn,
            inst: it.inst, backing: bkNow() && bkNow() !== 'acc' && bkNow() !== 'duet' ? { bass: bkNow() === 'bass', roots } : null,
            notes: [...(kind === 'demo' ? exp.flatMap(e => (it.pitch ? whole(e).map(n => ({ midi: n.midi, at: e.at, len: e.hold || e.beats })) : [{ midi: 83, at: e.at, len: 0.2 }])) : []), ...(bkNow() === 'acc' ? acc : bkNow() === 'duet' ? duet : []), ...(it.accomp && kind !== 'cal' ? it.accomp : [])] };
        $('#go', box).textContent = '■ Stop'; more.hidden = true;
        if (it.watch) steady();      // (the phone may have been turned since)
        box.querySelectorAll('#score .scroll').forEach(s => (s.scrollLeft = 0));      // a line wider than a phone: back to its first note
        feedback(box, '', cal ? 'Calibrating: tap, clap or play exactly on each of the 8 clicks…' : kind === 'demo' ? (it.byEar ? 'Listen…' : 'Listen and follow the highlighted notes.') : '');
        const sung = exp.filter(e => e.midi != null), quickest = it.pitch && !cal && sung.length ? (Math.min(...sung.map(e => e.beats)) * 60) / o.bpm : null;
        Sound.setPace(quickest, quickest ? M.freq(Math.min(...sung.flatMap(whole).map(e => e.midi)) + (I.transpose || 0)) : 0);
        Sound.metro.start(o).then(m => { run = { kind, m, inputs: [], total: o.totalBeats, countIn: o.countIn }; loop();
          if (it.watch) reveal($('#diagram', box) || $('#score svg', box), $('.transport', box), $('#score svg', box)); else reveal($('#score svg', box), kind === 'demo' ? null : $('#tapbtn', box)); });      // the first line of the music, and the button to tap on (now that the count, which can take a line of its own, is there)
      }
      let lastPulse = null;
      function loop() {
        if (!run) return;
        const beat = (performance.now() - run.m.t0) / run.m.spb, cEl = $('#count', box);
        if (!cEl) return stop();
        // flash the beat light with every click, so there is a visible pulse as well as an audible one
        const pulseLen = run.kind === 'cal' ? 1 : it.pulse, pn = Math.floor((beat + run.countIn) / pulseLen + 1e-6);
        if (pn !== lastPulse && beat < run.total) { lastPulse = pn; const b = $('#beat', box), first = Math.abs(((beat % (run.kind === 'cal' ? 4 : it.barLen)) + 99 * it.barLen) % (run.kind === 'cal' ? 4 : it.barLen)) < pulseLen * 0.5;
          if (b) { b.className = 'beat on' + (first ? ' first' : ''); setTimeout(() => { b.className = 'beat'; }, 110); } }
        if (run.kind !== 'cal') {
          if (beat < 0) cEl.textContent = 'Count-in: ' + (Math.floor((beat + run.countIn) / it.pulse + 1e-6) + 1);
          else {
            const bar = Math.floor(beat / it.barLen);
            cEl.textContent = 'Bar ' + (bar + 1);
            const now = events.filter(e => e.at <= beat + 0.03 && beat < e.at + e.beats - 0.02), key = now.map(e => e.k).join(',');
            if (key !== shown) {
              lit.forEach(e => marks[e.k] && marks[e.k].classList.remove('n-cur'));
              shown = key; lit = now;
              now.forEach(e => marks[e.k] && marks[e.k].classList.add('n-cur'));
              if (now[0] && marks[now[0].k] && !it.byEar) marks[now[0].k].scrollIntoView({ block: 'nearest', inline: 'center' });
              if (!test || run.kind === 'demo') diagram(now.filter(e => !e.rest));
              // read-ahead training: a bar disappears the moment it begins, so your eyes have to be on the next one
              if (it.vanish && run.kind === 'run') events.forEach(e => { if (Math.floor(e.at / it.barLen + 1e-6) <= bar && marks[e.k]) marks[e.k].classList.add('gone'); });
            }
          }
        } else cEl.textContent = 'Click ' + Math.min(8, Math.max(1, Math.floor(beat) + 1)) + ' of 8';
        if (beat > run.total + 0.7) return run.kind === 'run' ? finish() : run.kind === 'cal' ? finishCal() : (stop(), diagram(null), marks.forEach(m => m && m.classList.remove('n-cur')));
        raf = requestAnimationFrame(loop);
      }
      const record = (raw, src, midi, vel) => { if (run && (run.kind === 'run' || run.kind === 'cal') && raw > run.m.t0 - run.countIn * run.m.spb) run.inputs.push({ raw, t: raw - lat(src), src, midi, vel, cents: src === 'mic' ? liveCents : null }); };

      function finishCal() {
        const r = run; stop();
        const errs = [];
        for (let b = 0; b < 8; b++) {
          const te = r.m.t0 + b * r.m.spb;
          const near = r.inputs.map(p => p.raw - te).filter(d => Math.abs(d) < 300).sort((a, c) => Math.abs(a) - Math.abs(c))[0];
          if (near != null) errs.push(near);
        }
        if (errs.length < 5) { reveal(feedback(box, 'bad', `Only caught ${errs.length} of 8 — try again, one clear tap, clap or note on every click.`)); return; }
        errs.sort((a, c) => a - c);
        const med = Math.max(-60, Math.min(300, Math.round(errs[Math.floor(errs.length / 2)])));
        const src = r.inputs[0].src, st = store.get();
        st.lat = { ...(st.lat || {}), [src]: med };
        store.set(st);
        reveal(feedback(box, 'good', `Calibrated: ${src === 'mic' ? 'audio input' : src === 'midi' ? 'MIDI keyboard' : 'tap/keyboard'} timing offset set to ${med} ms. Your playing is now judged with that delay removed.`));
      }

      // Dynamics and articulation, from MIDI key velocity (1–127) and how long each key was held.
      function expression(res, spb) {
        const hits = res.filter(x => !x.miss && x.p.vel != null), mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1), cl = v => Math.max(0, Math.min(1, v));
        if (hits.length < exp.length * 0.6) return { score: null, note: 'Dynamics and touch can only be graded from a USB/MIDI keyboard, which reports how hard and how long each key is pressed. This run was graded on notes and timing only.' };
        if (ex.type === 'pf') {
          const soft = mean(hits.filter(x => x.e.at < ex.split).map(x => x.p.vel)), loud = mean(hits.filter(x => x.e.at >= ex.split).map(x => x.p.vel)), d = loud - soft;
          return { score: cl(d / 25), note: d >= 25 ? `Clear contrast between soft and loud (key strength ${Math.round(soft)} → ${Math.round(loud)} out of 127).` : d > 8 ? `Some contrast (${Math.round(soft)} → ${Math.round(loud)}), but exaggerate it: let the soft bars barely speak, and use arm weight for the loud ones.` : `The soft and loud bars came out about the same (${Math.round(soft)} and ${Math.round(loud)}). Soft means slower key travel, not just lighter fingers.` };
        }
        if (ex.type === 'cresc' || ex.type === 'dim') {
          const third = Math.max(1, Math.floor(hits.length / 3)), a = mean(hits.slice(0, third).map(x => x.p.vel)), z = mean(hits.slice(-third).map(x => x.p.vel)), d = (z - a) * (ex.type === 'cresc' ? 1 : -1);
          return { score: cl(d / 25), note: d >= 25 ? `A real ${ex.type === 'cresc' ? 'crescendo' : 'diminuendo'}: ${Math.round(a)} → ${Math.round(z)}.` : `It should get steadily ${ex.type === 'cresc' ? 'louder' : 'softer'}, but the start and end were close (${Math.round(a)} → ${Math.round(z)}). Change a little on every note.` };
        }
        const held = hits.filter(x => x.p.off != null).map(x => { const same = exp.filter(o => o.hand === x.e.hand), nx = same[same.indexOf(x.e) + 1]; return (x.p.off - x.p.t) / (((nx ? nx.at - x.e.at : x.e.beats)) * spb); });
        if (held.length < 3) return { score: null, note: 'I could not tell how long the keys were held on this run.' };
        const good = held.filter(f => (ex.type === 'staccato' ? f <= 0.55 : f >= 0.8)).length, share = good / held.length, av = Math.round(mean(held) * 100);
        return { score: share, note: ex.type === 'staccato' ? (share >= 0.8 ? `Crisp staccato — keys held for about ${av}% of each beat.` : `Not short enough: keys were held for about ${av}% of each beat. Let the key bounce straight back up; aim for under half.`)
          : (share >= 0.8 ? `Smooth legato — each note lasted about ${av}% of the way to the next.` : `There were gaps between notes (each lasted about ${av}% of the way to the next). Hold each key until the next one goes down.`) };
      }

      function finish() {
        const r = run; attempts++; stop(); diagram(null); unveil();      // (attempts first: the start button says “Try again” from now on)
        const spb = r.m.spb, ins = r.inputs.slice().sort((a, b) => a.t - b.t), used = new Set(), anyOct = store.get().anyOctave;
        const isNote = (p, m) => (anyOct ? (p.midi - m) % 12 === 0 : p.midi === m);
        // When each note is due, and how far from that moment it may be found; ways: every note of a chord.
        const due = exp.map(e => {
          const same = exp.filter(o => o.hand === e.hand), n = same.indexOf(e), gap = Math.min(n ? e.at - same[n - 1].at : 9, n < same.length - 1 ? same[n + 1].at - e.at : 9);
          return { e, te: r.m.t0 + e.at * spb, win: Math.min(280, 0.5 * spb * gap), ways: it.pitch ? whole(e).map(x => x.midi) : [null], got: [] };
        });
        const take = (d, fits) => { let best = -1, far = 1e9; ins.forEach((p, j) => { const x = Math.abs(p.t - d.te); if (!used.has(j) && x <= d.win && x < far && fits(p)) { far = x; best = j; } }); if (best >= 0) used.add(best); return ins[best]; };
        // First all the right notes, in both hands. Only then does a note that is still missing count what was played nearest to it as a wrong one,
        // so that a slip in one hand never takes a right note away from the other.
        due.forEach(d => d.ways.forEach(m => { const p = take(d, x => m == null || isNote(x, m)); if (p) d.got.push(p); }));
        due.forEach(d => { if (!d.got.length) d.wrong = take(d, () => true); });
        const res = due.map(({ e, te, ways, got, wrong }) => {
          const p = got.length ? got.reduce((a, b) => (Math.abs(b.t - te) < Math.abs(a.t - te) ? b : a)) : wrong;
          if (!p) return { e, miss: true, score: 0 };
          // A MIDI keyboard reports every key, so all the notes of a chord are asked for: those missing cost up to half. A microphone hears one
          // note of it, whichever is strongest, and a mouse can click only one, so there any of them counts.
          const off = Math.abs(p.t - te), okPitch = !!got.length, lost = okPitch && p.src === 'midi' ? ways.length - got.length : 0;
          return { e, p, err: p.t - te, got: p.midi, okPitch, lost, onTime: off <= 90, score: okPitch ? (off <= 90 ? 1 : off <= 170 ? 0.6 : 0.3) * (lost ? 1 - (0.5 * lost) / (ways.length - 1) : 1) : off <= 170 ? 0.2 : 0 };
        });
        const extras = ins.length - used.size;
        let score = Math.max(0, res.reduce((a, x) => a + x.score, 0) - 0.25 * extras) / exp.length;
        res.forEach(x => marks[x.e.k] && marks[x.e.k].classList.add(x.score === 1 ? 'n-done' : x.score >= 0.3 ? 'n-warn' : 'n-bad'));

        const hit = res.filter(x => !x.miss), onTime = hit.filter(x => x.onTime).length, rightNotes = hit.filter(x => x.okPitch).length;
        const bias = hit.length ? hit.reduce((a, x) => a + x.err, 0) / hit.length : 0;
        const tips = [];
        let exprText = '';
        if (!ins.length) tips.push(`I didn't hear anything. ${tapOnly ? 'Tap the button, press Space, or turn on the microphone and clap.' : hearHelp(I)}`);
        else {
          if (two) { const cnt = h => { const a = res.filter(x => x.e.hand === h); return `${a.filter(x => !x.miss && x.onTime && x.okPitch).length} of ${a.length}`; }; tips.push(`Right hand ${cnt('R')} correct and on the beat; left hand ${cnt('L')}.`); }
          if (bias > 60) tips.push(`You are consistently <b>late</b> (about ${Math.round(bias)} ms behind the click) — you're dragging. Aim to land with the click, not after you hear it. If it feels on the beat to you, run “Calibrate timing”.`);
          else if (bias < -60) tips.push(`You are consistently <b>early</b> (about ${Math.round(-bias)} ms ahead) — you're rushing. Count out loud and wait for each click.`);
          const missed = res.filter(x => x.miss);
          if (missed.length) tips.push(`Missed ${missed.length === 1 ? 'the note' : missed.length + ' notes'} at ${missed.slice(0, 3).map(x => where(x.e)).join('; ')}${missed.length > 3 ? '…' : ''}.`);
          const wrong = hit.filter(x => !x.okPitch);
          if (wrong.length) tips.push(`Wrong note at ${wrong.slice(0, 3).map(x => `${where(x.e)} (played ${I.say(x.got)}, should be ${x.e.name})`).join('; ')}.`);
          const thin = hit.filter(x => x.lost);
          if (thin.length) tips.push(`Not every note of the chord sounded at ${thin.slice(0, 3).map(x => where(x.e)).join('; ')}${thin.length > 3 ? '…' : ''}.`);
          const off = hit.filter(x => x.okPitch && !x.onTime && Math.abs(x.err - bias) > 70).sort((a, b) => Math.abs(b.err) - Math.abs(a.err));
          if (off.length) tips.push(`Uneven timing at ${off.slice(0, 3).map(x => `${where(x.e)} (${Math.round(Math.abs(x.err))} ms ${x.err > 0 ? 'late' : 'early'})`).join('; ')}.`);
          if (extras) tips.push(`${extras} extra ${extras === 1 ? 'sound' : 'sounds'} that ${extras === 1 ? "doesn't" : "don't"} match a written note — check the rests and long notes are held for their full length.`);
          if (ex) { const x = expression(res, spb); exprText = ` <b>Expression:</b> ${x.note}`; if (x.score != null) score = 0.7 * score + 0.3 * x.score; }
          if (score < 0.7 && !test && rate > 0.6) tips.push('Switch the tempo to Slow, get it clean, then speed up.');
        }
        let sour = [], inTune = '';                         // right notes that were out of tune
        if (I.intonation && ins.length) {                   // instruments without frets or keys: how well in tune were the right notes?
          const tuned = hit.filter(x => x.okPitch && x.p.cents != null);
          sour = tuned.filter(x => Math.abs(x.p.cents) > 15); inTune = `intonation: ${sour.length} of ${tuned.length} right notes more than 15 cents out`;
          if (tuned.length) { const good = tuned.filter(x => Math.abs(x.p.cents) <= 15).length, avg = tuned.reduce((a, x) => a + x.p.cents, 0) / tuned.length, byStr = {};
            tuned.forEach(x => { const st = I.stringOf && I.stringOf(x.e.midi); if (st) (byStr[st.name] = byStr[st.name] || []).push(x.p.cents); });
            const habit = Object.entries(byStr).map(([n, a]) => [n, a.reduce((p, c) => p + c, 0) / a.length, a.length]).filter(([, m, c]) => c >= 3 && Math.abs(m) >= 12).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
            exprText += ` <b>Intonation:</b> ${good} of ${tuned.length} right notes within 15 cents. ` + (habit ? `You are consistently ${habit[1] > 0 ? 'sharp' : 'flat'} on the ${habit[0]} string (about ${Math.round(Math.abs(habit[1]))} cents).` : Math.abs(avg) >= 12 ? `Overall about ${Math.round(Math.abs(avg))} cents ${avg > 0 ? 'sharp' : 'flat'}.` : good === tuned.length ? 'Well in tune.' : 'The out-of-tune notes go both ways — listen to each one.');
            score = 0.8 * score + 0.2 * (good / tuned.length); } }
        const pct = Math.round(score * 100), fb = $('#fb', box);
        if (noted && ins.length) TUTOR.markTimed(opt.track, it, res, bias);
        fb.className = 'fb ' + (pct >= 80 ? 'good' : 'bad');
        fb.innerHTML = `<b>${pct}%</b> — on the beat: ${onTime} of ${exp.length}${it.pitch ? `; right notes: ${rightNotes} of ${exp.length}` : ''}. ${tips.join(' ') || 'Steady and accurate — well done.'}${exprText}
          <span class="muted">Green = on time, amber = early/late, red = missed or wrong.</span>`;
        if (it.loopOf) {                                   // looping a few bars: keep going until stopped, nothing is scored
          passes++;
          fb.innerHTML = `Pass ${passes}: ` + fb.innerHTML;
          if (looping) loopTimer = setTimeout(() => { if (looping && document.body.contains(box)) begin('run'); }, 1100);
          return;
        }
        if (phase === 'slow') {                            // test warm-up run
          slowTries++; attempts = 0;
          if (pct >= 70 || slowTries >= 3) { phase = 'full'; rate = 1; showBpm(); showPhase(); fb.innerHTML += ` <b>${pct >= 70 ? 'Clean enough — the scored run is open.' : 'Three tries used — the scored run is open.'}</b>`; $('#go', box).textContent = '● Start the scored run'; if (it.byEar) $('#score', box).classList.add('veiled'); }
          else fb.innerHTML += ` <b>Not scored. Try the slower run again (${3 - slowTries} more before the scored run opens anyway).</b>`;
          offerMore(); reveal(more, fb);
          return;
        }
        if (!test && !fullOpen && rate < 1 && pct >= 85) { fullOpen = true; const o = $('#rate option[value="1"]', box); o.disabled = false; o.textContent = 'Full'; fb.innerHTML += ' <b>Full tempo is now unlocked.</b>'; }
        if (!best || score > best.score) best = { score, notes: res.map(x => (x.score === 1 && !sour.includes(x) ? 1 : x.score >= 0.3 ? 0.5 : 0)), misses: [...(sour.length ? [{ text: inTune }] : []), ...(pct >= 90 ? [] : [{ text: `${pct}% (${onTime}/${exp.length} on the beat${it.pitch ? `, ${rightNotes}/${exp.length} right notes` : ''})${bias > 60 ? ', dragging' : bias < -60 ? ', rushing' : ''}` }])] };
        results[i] = { kind: 'play', label: it.title, score: best.score, misses: best.misses, notes: best.notes, weight: it.weight };
        if (test) {
          if (attempts >= 2) $('#go', box).hidden = true;
          else { $('#go', box).textContent = '● One more try (best one counts)'; }
        }
        offerMore(); offer(box);
      }

      const bkNow = () => { const v = $('#bk', box) ? $('#bk', box).value : ''; return (v === 'acc' && !acc.length) || (v === 'duet' && !duet.length) ? '' : v === 'bass' && !roots.length ? 'drums' : v; };
      if (it.watch) { $('#go', box).onclick = () => (run ? stop() : begin('demo')); $('#rate', box).onchange = e => { rate = +e.target.value; showBpm(); }; showBpm(); steady(); return; }      // only shown and played: nothing listens
      active = (midi, cents, src) => {
        if (!it.pitch) return;
        const now = performance.now();
        liveCents = cents;
        // A note is timed by the moment something was struck, if that was about when its pitch began, and otherwise by its pitch. (A soft note is not
        // always noticed as a stroke; it must not get the time of the note before.)
        const began = Math.abs(Sound.lastOnsetTime - Sound.noteStart) < (Sound.agile() ? 60 : 130) ? Sound.lastOnsetTime : Sound.noteStart;
        record(src === 'mic' ? began : now, src === 'mic' ? 'mic' : 'key', midi);
      };
      activeTap = (t, src) => { if (tapOnly || (run && run.kind === 'cal' && src === 'key')) record(t, src, null); };
      activeMidi = (midi, t, vel) => record(t, 'midi', it.pitch ? midi : null, vel);     // any key works as a tap in rhythm-only exercises
      activeMidiOff = (midi, t) => { if (!run || run.kind !== 'run') return; for (let j = run.inputs.length - 1; j >= 0; j--) { const p = run.inputs[j]; if (p.midi === midi && p.off == null) { p.off = t - lat('midi'); break; } } };
      if (tapOnly) $('#tapbtn', box).onpointerdown = e => { e.preventDefault(); activeTap(performance.now(), 'key'); };
      $('#go', box).onclick = () => { if (run || looping) { looping = false; stop(); } else { looping = !!it.loopOf; begin('run'); } };
      if (it.loopOf) $('#unloop', box).onclick = () => { looping = false; stop(); timedItem(box, it.loopOf); };
      else if ($('#loopgo', box)) $('#loopgo', box).onclick = () => {
        let a = +$('#la', box).value, b = +$('#lb', box).value;
        if (b < a) [a, b] = [b, a];
        const cut = seq => { const bars = [[]]; seq.forEach(x => (x.bar ? bars.push([]) : bars[bars.length - 1].push(x))); const part = [], at0 = (a - 1) * it.barLen;
          bars.slice(a - 1, b).forEach((bar, n) => { if (n) part.push({ bar: true }); bar.forEach(e => part.push({ ...e, at: e.at - at0 })); }); return part; };
        stop();
        timedItem(box, { ...it, title: `${it.title} — bars ${a}${b > a ? '–' + b : ''}`, seq: cut(it.seq), lh: two ? cut(it.lh) : null, totalBeats: (b - a + 1) * it.barLen, loopOf: it, chords: it.chords && it.chords.split('|').slice(a - 1, b).join('|'), over: it.over && it.over.split('|').slice(a - 1, b).join('|'), weight: undefined, vanish: false });
      };
      if ($('#demo', box)) $('#demo', box).onclick = () => begin('demo');
      if (!test) $('#rate', box).onchange = e => { rate = +e.target.value; showBpm(); };
      $('#cal', box).onclick = () => begin('cal');
      Sound.setClickVolume(+$('#cvol', box).value);
      $('#cvol', box).oninput = e => { Sound.setClickVolume(+e.target.value); store.set({ ...store.get(), clickVol: +e.target.value }); };
      { const want = store.get().backing || ''; $('#bk', box).value = (want === 'acc' && !acc.length) || (want === 'duet' && !duet.length) ? '' : want === 'bass' && !roots.length ? 'drums' : want; }
      $('#bknote', box).hidden = !bkNow();
      $('#bk', box).onchange = e => { store.set({ ...store.get(), backing: e.target.value }); $('#bknote', box).hidden = !e.target.value; };
      $('#ctest', box).onclick = () => { if (!run) Sound.metro.start({ bpm: 100, totalBeats: 4, pulse: 1, barLen: 4, countIn: 0 }); };
      wireMic(box, I);
      $('#nextx', box).onclick = () => { stop(); next(); };
      if (tapOnly && !Sound.micOn()) $('#live', box).textContent = g ? 'to grade your real strumming' : 'to clap instead of tapping';
      if (results[i] && !it.loopOf) $('#nextx', box).hidden = false;   // back from looping: the earlier score still stands
      showBpm(); showPhase(); diagram(null);
    }

    // Note-naming against the clock: how many can you name in the time, and how accurately? Best score is kept.
    // Improvisation: play anything you like from a small set of notes over a backing. Nothing is "wrong" except leaving
    // the note set; the feedback is about staying in the set, playing enough, and finishing on the home note.
    function improvItem(box, it) {
      const I = INSTRUMENTS.of(it.inst), spbMs = 60000 / it.bpm, total = it.bars * 4, from = it.question ? 8 : 0;
      let run = null, timer = 0, best = null;
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt}</p>
        <div class="scroll">${I.notation({ notes: it.notes, at: -1, labels: true, clef: I.clefFor(it.notes, it.clef) })}</div><div class="scroll" id="diagram">${I.diagram({ all: it.notes, cur: [], labels: true })}</div>
        <div class="transport"><button class="btn" id="go">● Start</button>${it.question ? '<button class="btn ghost" id="hearq">🔊 Hear the question</button>' : ''}<span class="muted">♩ = ${it.bpm} · ${it.bars} bars${it.question ? ' (two to listen, two to answer)' : ''}</span><span class="grow"></span><span class="count" id="count"></span></div>
        <p class="clickrow muted">Drums and a bass note play along. With the microphone on, wear headphones so the backing is not heard as your playing.</p>
        ${micBar(I, '')}
        <div class="fb" id="fb"></div><div class="row"><button class="btn" id="nextx" hidden>Continue →</button></div>`;
      const allowed = new Set(it.notes.map(n => n.midi)), homePc = it.home.midi % 12, anyOct = () => store.get().anyOctave;
      const inSet = m => (anyOct() ? it.notes.some(n => (n.midi - m) % 12 === 0) : allowed.has(m));
      const stop = () => { clearTimeout(timer); Sound.metro.stop(); run = null; const g = $('#go', box); if (g) g.textContent = best ? '● Try another' : '● Start'; const c = $('#count', box); if (c) c.textContent = ''; };
      stopTimed = stop;
      const hit = (midi, t) => { if (run && midi != null) run.inputs.push({ midi, t }); };
      active = (midi, cents, src) => hit(midi, performance.now() - (src === 'mic' ? 60 : 0));
      activeMidi = (midi, t) => hit(midi, t);
      function finish() {
        const r = run; stop();
        const ins = r.inputs.filter(p => p.t >= r.m.t0 + from * spbMs - 250);
        if (!ins.length) { feedback(box, 'bad', `I didn't hear anything${it.question ? ' in your two bars' : ''}. ${hearHelp(I)}`); return; }
        const good = ins.filter(p => inSet(p.midi)).length, want = (it.bars - from / 4) * 2, kinds = new Set(ins.map(p => p.midi % 12)).size, last = ins[ins.length - 1], home = last.midi % 12 === homePc;
        const score = 0.5 * (good / ins.length) + 0.3 * Math.min(1, ins.length / want) + 0.2 * (home ? 1 : 0), pct = Math.round(score * 100), tips = [];
        if (good < ins.length) tips.push(`${ins.length - good} of your ${ins.length} notes were outside the set — stay on ${it.notes.map(n => n.name).join(', ')}.`);
        if (ins.length < want) tips.push('Play a little more: aim for at least two notes in every bar.');
        if (kinds < Math.min(3, it.notes.length)) tips.push('Try using more of the notes; three different ones make a tune.');
        if (!home) tips.push(`You finished on ${M.midiName(last.midi)}. End on ${it.home.name} and it will sound complete.`);
        feedback(box, pct >= 80 ? 'good' : 'bad', `<b>${pct}%</b> — ${ins.length} notes, ${good} from the set${home ? ', and you finished on the home note' : ''}. ${tips.join(' ') || 'That was a real phrase. Now do it again and change one thing: the rhythm, the order, or where you leave a gap.'}`);
        if (!best || score > best) best = score;
        results[i] = { kind: 'play', label: it.title, score: best, misses: pct >= 80 ? [] : [{ text: `${pct}%: ${tips[0] || ''}` }] };
        offer(box);
      }
      const begin = listenOnly => {
        stop();
        $('#go', box).textContent = '■ Stop'; feedback(box, '', it.question ? 'Listen to the question…' : 'Go — anything from the notes shown.');
        const beats = listenOnly ? 8 : total;
        Sound.metro.start({ bpm: it.bpm, totalBeats: beats, pulse: 1, barLen: 4, countIn: 4, inst: it.inst, backing: { bass: true, roots: [{ at: 0, midi: 40 + ((homePc + 8) % 12) }] }, notes: it.question || [] })
          .then(m => { run = { m, inputs: [] };
            if (it.question && !listenOnly) setTimeout(() => { if (run) $('#fb', box).textContent = 'Now your answer — two bars.'; }, Math.max(0, m.t0 - performance.now()) + 8 * spbMs - 200);
            timer = setTimeout(() => (listenOnly ? stop() : finish()), Math.max(0, m.t0 - performance.now()) + beats * spbMs + 350); });
      };
      $('#go', box).onclick = () => (run ? stop() : begin(false));
      if (it.question) $('#hearq', box).onclick = () => begin(true);
      wireMic(box, I);
      $('#nextx', box).onclick = () => { stop(); next(); };
    }
    // Writing notes: the lesson names some notes and the learner clicks where each one goes on the staff.
    function placeItem(box, it) {
      const bottom = STAFF_BOTTOM[it.clef] || 30, lo = bottom - 4, hi = bottom + 12, GAP = 54, W = 96 + it.targets.length * GAP;
      const SYM = { 1: '♯', 0: '', '-1': '♭' }, WORD = { 1: 'a sharp', 0: 'no sharp or flat', '-1': 'a flat' }, withAcc = (st, a) => { const n = M.stepName(st); return n[0] + (a > 0 ? '#' : a < 0 ? 'b' : '') + n.slice(1); };
      const T = it.targets.map(n => { const p = M.parse(n); return { name: n, letter: p.letter, step: p.step, acc: p.acc || 0, label: it.exact ? M.pretty(n) : p.letter + SYM[p.acc || 0] }; });
      let sel = 0;                                         // the accidental chosen in the palette
      const placed = [], scores = [], misses = [], ghost = M.stepName(bottom + 4);
      let pos = 0, tries = 0, done = false, wrongAt = null;
      const where = st => { const d = st - bottom; return d < 0 || d > 8 ? (d < 0 ? 'below the staff' : 'above the staff') : d % 2 === 0 ? `line ${d / 2 + 1}` : `space ${(d + 1) / 2}`; };
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt}</p><p class="placelist" id="plist"></p>
        ${it.acc ? '<div class="accpal" id="accpal"><span class="muted">Next note is:</span><button class="btn ghost on" data-a="0">♮ natural</button><button class="btn ghost" data-a="1">♯ sharp</button><button class="btn ghost" data-a="-1">♭ flat</button></div>' : ''}
        <div class="scroll"><div class="placestaff" id="pstaff"></div></div>
        <p class="muted">Lines and spaces are counted from the bottom. Each line or space is one letter; the short lines above and below the staff are ledger lines.</p>
        <div class="fb" id="fb"></div><div class="row">${test ? '' : '<button class="btn ghost" id="again" hidden>↻ Another set</button>'}<button class="btn" id="nextx" hidden>Continue →</button></div>`;
      function draw() {
        $('#plist', box).innerHTML = (done ? 'All placed: ' : 'Place, in order: ') + T.map((t, k) => `<span class="${k < pos ? 'pdone' : k === pos && !done ? 'pcur' : ''}">${t.label}</span>`).join(' ');
        const notes = T.map((t, k) => (placed[k] ? { name: placed[k], state: 'done', label: (test && !done) ? '' : T[k].label } : k === pos && wrongAt != null ? { name: withAcc(wrongAt, sel), state: 'bad' } : { name: ghost, state: 'ghost' }));
        let zones = '';
        for (let st = lo; st <= hi; st++) zones += `<rect class="pzone" data-step="${st}" x="46" y="${90 - (st - bottom) * 5 - 2.5}" width="${W - 50}" height="5"><title>${where(st)}</title></rect>`;
        $('#pstaff', box).innerHTML = R.staff({ clef: it.clef, notes, width: W }).replace('</svg>', zones + '</svg>');
      }
      function finish() {
        done = true;
        complete(box, it, scores, T.length, misses, pct => `All placed — ${pct}% first-try accuracy.`);
      }
      $('#pstaff', box).onclick = e => {
        const z = e.target.closest('.pzone');
        if (!z || done) return;
        const st = +z.dataset.step, t = T[pos], fb = $('#fb', box), posOk = it.exact ? st === t.step : M.stepName(st)[0] === t.letter, ok = posOk && (!it.acc || sel === t.acc);
        if (ok) {
          scores[pos] = tryScore(tries);
          if (noted && tries === 0) TUTOR.markQ(opt.track, t.acc ? C.accQ(it.clef, withAcc(st, t.acc)) : C.noteQ(it.clef, M.stepName(st)), true);
          placed[pos] = withAcc(st, t.acc); wrongAt = null;
          if (soundOn()) Sound.play([M.parse(placed[pos]).midi], 0.7, true);
          feedback(box, 'good', `✓ <b>${t.label}</b> — ${where(st)}${tries ? ' (after a retry)' : ''}.`);
          pos++; tries = 0;
          if (pos >= T.length) finish();
        } else {
          tries++; wrongAt = st;
          const got = M.stepName(st), near = it.exact ? t.step : [...Array(hi - lo + 1)].map((_, k) => lo + k).filter(x => M.stepName(x)[0] === t.letter).sort((a, b) => Math.abs(a - st) - Math.abs(b - st))[0], d = near - st;
          misses.push({ want: t.label, got: it.exact ? M.pretty(got) : got[0] });
          if (noted && tries === 1) TUTOR.markQ(opt.track, C.noteQ(it.clef, M.stepName(near)), false);
          fb.className = 'fb bad';
          if (posOk) fb.innerHTML = `✗ Right place, but <b>${t.label}</b> needs ${WORD[t.acc]} and you chose ${WORD[sel]}. Pick ${t.acc > 0 ? '♯' : t.acc < 0 ? '♭' : '♮'} above the staff, then click the same place again.` + triesLeft(tries);
          else fb.innerHTML = `✗ That is <b>${it.exact ? M.pretty(got) : got[0]}</b> (${where(st)}). ${t.label} is ${Math.abs(d)} step${Math.abs(d) === 1 ? '' : 's'} ${d > 0 ? 'higher' : 'lower'} — count one letter for each line or space.` + triesLeft(tries);
          if (test && tries >= 3) { scores[pos] = 0; placed[pos] = withAcc(near, t.acc); wrongAt = null; pos++; tries = 0; fb.innerHTML += ` It is shown in place.`; if (pos >= T.length) finish(); }
        }
        draw();
      };
      if (it.acc) box.querySelectorAll('#accpal button').forEach(b => (b.onclick = () => { sel = +b.dataset.a; box.querySelectorAll('#accpal button').forEach(x => x.classList.toggle('on', x === b)); }));
      if (!test) $('#again', box).onclick = () => placeItem(box, PRACTICE.place(it.unit || 1, T.length, it.title));
      $('#nextx', box).onclick = next;
      draw();
    }
    // Writing a key signature: each sharp or flat placed in order, then "That's all of them".
    function placeKeyItem(box, it) {
      const bottom = STAFF_BOTTOM[it.clef] || 30, lo = bottom - 2, hi = bottom + 10, W = 250;
      const sharp = it.key > 0, need = Math.abs(it.key), ORDER = sharp ? 'FCGDAEB' : 'BEADGCF', ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'], kind = sharp ? 'sharp' : 'flat';
      let n = 0, sel = 1, mistakes = 0, done = false;
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt}</p>
        <div class="accpal" id="accpal"><span class="muted">Place a:</span><button class="btn ghost on" data-a="1">♯ sharp</button><button class="btn ghost" data-a="-1">♭ flat</button></div>
        <div class="scroll"><div class="placestaff" id="pstaff"></div></div>
        <div class="row"><button class="btn" id="alldone">✓ That's all of them</button><button class="btn ghost" id="undo">Undo the last one</button></div>
        <div class="fb" id="fb"></div><div class="row">${test ? '' : '<button class="btn ghost" id="again" hidden>↻ Another key</button>'}<button class="btn" id="nextx" hidden>Continue →</button></div>`;
      const draw = () => { let zones = '';
        for (let st = lo; st <= hi; st++) zones += `<rect class="pzone" data-step="${st}" x="40" y="${90 - (st - bottom) * 5 - 2.5}" width="${W - 44}" height="5"/>`;
        $('#pstaff', box).innerHTML = R.staff({ clef: it.clef, keySig: (sharp ? 1 : -1) * n, notes: [], width: W }).replace('</svg>', (done ? '' : zones) + '</svg>'); };
      const say = (good, html) => feedback(box, good ? 'good' : 'bad', html);
      const miss = html => { mistakes++; say(false, '✗ ' + html + triesLeft(mistakes)); if (test && mistakes >= 3) { n = need; finish(true); } };
      function finish(gaveUp) {
        done = true;
        const score = gaveUp ? 0 : Math.max(0, 1 - 0.25 * mistakes);
        results[i] = { kind: 'play', label: it.title, score, misses: mistakes ? [{ text: `${mistakes} mistake${mistakes === 1 ? '' : 's'} writing the key signature of ${it.name}` }] : [] };
        if (noted) TUTOR.markQ(opt.track, C.keySigQ(it.key, /minor/.test(it.name), it.clef), mistakes === 0);
        say(!gaveUp && mistakes < 2, `${gaveUp ? 'Here it is.' : '✓ Complete.'} <b>${it.name}</b> has ${need} ${kind}${need === 1 ? '' : 's'}: ${ORDER.slice(0, need).split('').join(', ')}. ${sharp ? 'Sharps always come in the order F C G D A E B; the key is a half step above the last one.' : 'Flats always come in the order B E A D G C F; the key is the second-to-last flat (one flat is F major).'}${/minor/.test(it.name) ? ' A minor key shares the signature of the major key a minor third above it.' : ''} <b>${Math.round(score * 100)}%</b>`);
        $('#alldone', box).hidden = true; $('#undo', box).hidden = true; $('#accpal', box).hidden = true;
        if (!test) $('#again', box).hidden = false;
        draw(); offer(box);
      }
      $('#pstaff', box).onclick = e => {
        const z = e.target.closest('.pzone');
        if (!z || done) return;
        const letter = M.stepName(+z.dataset.step)[0];
        if ((sel > 0) !== sharp) return miss(`${it.name} is written with <b>${kind}s</b>, not ${sharp ? 'flats' : 'sharps'}.`);
        if (n >= need) return miss(`${it.name} has only ${need} ${kind}${need === 1 ? '' : 's'} — you already have them all. Press “That's all of them”.`);
        if (letter !== ORDER[n]) return miss(`You placed it on <b>${letter}</b>. The ${ORD[n]} ${kind} is always <b>${ORDER[n]}</b>: ${kind}s come in the order ${ORDER.split('').join(' ')}.`);
        n++; say(true, `✓ ${ORD[n - 1]} ${kind}: <b>${letter}${sharp ? '♯' : '♭'}</b>. It is drawn in its standard place on the staff.`); draw();
      };
      $('#alldone', box).onclick = () => { if (n === need) finish(false); else miss(`Not yet: ${it.name} needs more than ${n} ${kind}${n === 1 ? '' : 's'}. ${sharp ? 'For sharp keys, the last sharp is a half step below the key note.' : 'For flat keys, the key note is the second-to-last flat.'}`); };
      $('#undo', box).onclick = () => { if (n > 0 && !done) { n--; draw(); say(true, 'Removed the last one.'); } };
      box.querySelectorAll('#accpal button').forEach(b => (b.onclick = () => { sel = +b.dataset.a; box.querySelectorAll('#accpal button').forEach(x => x.classList.toggle('on', x === b)); }));
      if (!test) $('#again', box).onclick = () => placeKeyItem(box, PRACTICE.placeKey(it.unit || 9));
      $('#nextx', box).onclick = next;
      draw();
    }
    // Score following: the excerpt plays with a moving line, stops somewhere, and the learner clicks the bar it stopped in.
    function followItem(box, it) {
      const sc = C.scores.build(it.score), ppb = sc.barLen === 2 ? 74 : 46, rounds = it.rounds || 3;
      let round = 0, right = 0, stopBar = 0, waiting = false, timer = 0, raf = 0, run = null;
      const misses = [];
      Sound.loadSamples([...new Set(sc.staves.map(t => t.sample).filter(Boolean))]);
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt}</p>
        <div class="scroll" id="sys">${R.system({ staves: sc.staves, from: 0, to: sc.total, barLen: sc.barLen, time: sc.time, ppb, firstBar: sc.firstBar, zones: true })}</div>
        <p class="muted">${sc.note || ''}</p>
        <div class="transport"><button class="btn" id="go">▶ Play — round 1 of ${rounds}</button><button class="btn ghost" id="all">🔊 Hear it all</button><span class="muted">♩ = ${sc.bpm} · ${sc.bars} bars · one bar of clicks first</span></div>
        <div class="fb" id="fb"></div><div class="row"><button class="btn" id="nextx" hidden>Continue →</button></div>`;
      const cur = () => $('.scursor', box), fb = (cls, html) => feedback(box, cls, html);
      const notesTo = beats => C.scores.notes(sc, beats);
      const stop = () => { clearTimeout(timer); cancelAnimationFrame(raf); Sound.metro.stop(); run = null; const c = cur(); if (c) c.setAttribute('visibility', 'hidden'); };
      stopTimed = stop;
      function play(beats, then) {
        stop();
        box.querySelectorAll('.barzone').forEach(z => z.classList.remove('hit', 'miss'));
        Sound.metro.start({ bpm: sc.bpm, totalBeats: beats, barLen: sc.barLen, pulse: 1, countIn: sc.barLen, noClick: true, notes: notesTo(beats) }).then(m => {
          run = m;
          const c = cur(), x0 = +c.dataset.x0, step = () => { if (run !== m) return; const b = (performance.now() - m.t0) / m.spb;
            if (b >= 0 && b <= beats) { c.setAttribute('visibility', 'visible'); c.setAttribute('x1', x0 + b * ppb - 8); c.setAttribute('x2', x0 + b * ppb - 8); } else c.setAttribute('visibility', 'hidden');
            raf = requestAnimationFrame(step); };
          step();
          timer = setTimeout(() => { stop(); then(); }, Math.max(0, m.t0 - performance.now()) + beats * m.spb + 200);
        });
      }
      $('#all', box).onclick = () => { waiting = false; fb('', 'Listening to the whole excerpt…'); play(sc.total, () => fb('', 'That was all of it. Press Play when you are ready to be tested.')); };
      $('#go', box).onclick = () => {
        if (round >= rounds) return;
        stopBar = sc.bars <= 2 ? 1 : 1 + Math.floor(Math.random() * (sc.bars - 1));          // stops after this many bars
        waiting = false; fb('', 'Follow the moving line…'); $('#go', box).disabled = true;
        play(stopBar * sc.barLen, () => { waiting = true; fb('', '<b>Where did the music stop?</b> Click the last bar you heard.'); });
      };
      $('#sys', box).onclick = e => {
        const z = e.target.closest('.barzone');
        if (!z || !waiting) return;
        waiting = false;
        const n = +z.dataset.bar, ok = n === stopBar - 1, target = box.querySelector(`.barzone[data-bar="${stopBar - 1}"]`);
        if (target) target.classList.add('hit');
        if (!ok) { z.classList.add('miss'); misses.push({ text: `chose bar ${sc.firstBar + n}; the music stopped in bar ${sc.firstBar + stopBar - 1}` }); } else right++;
        round++;
        const done = round >= rounds;
        fb(ok ? 'good' : 'bad', (ok ? `✓ Yes — it stopped in bar ${sc.firstBar + stopBar - 1}.` : `✗ It stopped in bar ${sc.firstBar + stopBar - 1} (shown in green); you chose bar ${sc.firstBar + n}. Count the bar lines as they go by, one per ${sc.barLen === 2 ? 'two' : sc.barLen === 3 ? 'three' : 'four'} beats.`) + (done ? ` <b>${right} of ${rounds} correct.</b>` : ''));
        if (done) { results[i] = { kind: 'play', label: it.title, score: right / rounds, misses }; $('#go', box).hidden = true; offer(box); }
        else { $('#go', box).disabled = false; $('#go', box).textContent = `▶ Play — round ${round + 1} of ${rounds}`; }
      };
      $('#nextx', box).onclick = () => { stop(); next(); };
    }
    // "Click the staff in alto clef": questions answered by pointing at the score.
    function scoreQItem(box, it) {
      const sc = C.scores.build(it.score), ppb = sc.barLen === 2 ? 74 : 46;
      let k = 0, right = 0, tries = 0;
      const misses = [];
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt}</p><p class="q" id="sq"></p><div class="scroll" id="sys"></div><div class="fb" id="fb"></div><div class="row"><button class="btn" id="nextq" hidden>Next question →</button><button class="btn" id="nextx" hidden>Continue →</button></div>`;
      const show = () => { const [mode, q] = it.qs[k]; tries = 0;
        $('#sq', box).innerHTML = `<b>${k + 1} of ${it.qs.length}.</b> ${q}`;
        $('#sys', box).innerHTML = R.system({ staves: sc.staves, from: 0, to: sc.total, barLen: sc.barLen, time: sc.time, ppb, firstBar: sc.firstBar, zones: mode });
        feedback(box, '', ''); $('#nextq', box).hidden = true; if (k) $('#sq', box).scrollIntoView({ block: 'nearest' }); };
      $('#sys', box).onclick = e => {
        const z = e.target.closest('.barzone'), fb = $('#fb', box);
        if (!z || !$('#nextq', box).hidden || !$('#nextx', box).hidden) return;
        const [mode, , ans, why] = it.qs[k], got = +(mode === 'bar' ? z.dataset.bar : z.dataset.staff), ok = got === ans;
        if (ok || tries >= 1) {
          if (ok && tries === 0) right++; else misses.push({ text: it.qs[k][1].replace(/<[^>]+>/g, '') });
          box.querySelector(`.barzone[data-${mode}="${ans}"]`).classList.add('hit'); if (!ok) z.classList.add('miss');
          feedback(box, ok ? 'good' : 'bad', (ok ? '✓ ' : '✗ The answer is shown in green. ') + why);
          k++;
          if (k >= it.qs.length) { results[i] = { kind: 'play', label: it.title, score: right / it.qs.length, misses }; fb.innerHTML += ` <b>${right} of ${it.qs.length} right first time.</b>`; offer(box); }
          else offer(box, '#nextq');
        } else { tries++; z.classList.add('miss'); feedback(box, 'bad', 'Not that one — try again.'); setTimeout(() => z.classList.remove('miss'), 700); }
      };
      $('#nextq', box).onclick = show;
      $('#nextx', box).onclick = next;
      show();
    }
    function fluencyItem(box, it) {
      let left = it.seconds, right = 0, wrong = 0, cur = null, on = false;
      const bestOf = () => ((store.get().fluency || {})[it.key] || 0);
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt}</p>
        <div class="fluhead"><b id="fclock">${left}s</b><span id="fcount">0 named</span><span class="muted">Target ${it.target} a minute · your best ${bestOf()}</span></div>
        <div class="scroll" id="fnote" style="min-height:120px"></div>
        <div class="choices" id="fbtns">${'CDEFGAB'.split('').map(l => `<button class="choice" data-l="${l}">${l}</button>`).join('')}</div>
        <div class="fb" id="fb"></div>
        <div class="row"><button class="btn" id="fgo">Start — ${it.seconds} seconds</button><button class="btn" id="nextx" hidden>Continue →</button></div>`;
      const nextNote = () => { let n; do { n = it.pool[Math.floor(Math.random() * it.pool.length)]; } while (cur && n.name === cur.name && it.pool.length > 1);
        cur = n; $('#fnote', box).innerHTML = R.staff({ clef: n.clef, notes: [{ name: n.name, dur: 'w' }], width: 190 }); };
      function answer(l) {
        if (!on) return;
        if (l === cur.name[0]) { right++; feedback(box, '', ''); }
        else { wrong++; feedback(box, 'bad', `That one was ${cur.name[0]} (${cur.clef} clef).`); if (noted) TUTOR.markQ(opt.track, C.noteQ(cur.clef, cur.name), false); }
        $('#fcount', box).textContent = `${right} named${wrong ? `, ${wrong} wrong` : ''}`;
        nextNote();
      }
      function end() {
        clearInterval(demoTimer); on = false;
        const npm = Math.round((right * 60) / it.seconds), acc = right + wrong ? right / (right + wrong) : 0, score = Math.min(1, npm / it.target) * acc;
        const st = store.get(), prev = (st.fluency || {})[it.key] || 0;
        if (npm > prev && acc >= 0.8) { st.fluency = { ...(st.fluency || {}), [it.key]: npm }; store.set(st); }
        results[i] = { kind: 'play', label: it.title, score, misses: score >= 0.9 ? [] : [{ text: `${npm} notes a minute at ${Math.round(acc * 100)}% accuracy (target ${it.target})` }] };
        feedback(box, score >= 0.8 ? 'good' : 'bad', `<b>${npm} notes a minute</b>, ${Math.round(acc * 100)}% accurate. ${npm > prev && acc >= 0.8 ? '🏅 A new best.' : `Your best is ${prev}.`} ${acc < 0.8 ? 'Accuracy first: a fast wrong answer teaches the wrong thing. (A best score needs at least 80% accuracy.)' : npm < it.target ? `Fluent reading is around ${it.target} a minute at this level — it comes with daily short runs.` : 'That is fluent for this level.'}`);
        $('#fnote', box).innerHTML = ''; $('#fgo', box).hidden = false; $('#fgo', box).textContent = '↻ Go again'; offer(box);
      }
      $('#fgo', box).onclick = () => { left = it.seconds; right = wrong = 0; on = true; $('#fgo', box).hidden = true; feedback(box, '', ''); $('#fcount', box).textContent = '0 named'; $('#fclock', box).textContent = left + 's'; nextNote();
        clearInterval(demoTimer); demoTimer = setInterval(() => { if (!document.body.contains(box)) return clearInterval(demoTimer); left--; $('#fclock', box).textContent = left + 's'; if (left <= 0) end(); }, 1000); };
      box.querySelectorAll('#fbtns .choice').forEach(b => (b.onclick = () => answer(b.dataset.l)));
      activeKey = e => { const l = e.key.toUpperCase(); if (l.length === 1 && 'ABCDEFG'.includes(l)) answer(l); };
      $('#nextx', box).onclick = next;
    }

    // Whole chords: strummed on guitar or played as a block on piano, judged as one sound.
    function chordItem(box, it) {
      const I = INSTRUMENTS.of(it.inst), g = I.fretted, bow = !g && !!I.strings, hints = !test, list = it.chords;      // bow: two notes at once on a bowed string (double stops)
      let pos = 0, tries = 0, done = false, sel = g || bow ? {} : new Set();
      const scores = [], misses = [];
      const all = list.flatMap(c => c.midis);
      const frets = g && Math.max(...list.flatMap(c => [...c.shape].map(x => (x === 'x' ? 0 : parseInt(x, 36))))) > 5 ? 12 : 5;
      const kFrom = Math.floor(Math.min(...all) / 12) * 12, kTo = Math.max(kFrom + 23, Math.ceil((Math.max(...all) + 1) / 12) * 12 - 1);
      box.innerHTML = `<h3>${it.title}</h3><p class="muted">${it.prompt || ''}</p>
        <div class="chips" id="chips"></div><div class="figs" id="show"></div><div class="scroll" id="diagram"></div>
        ${micBar(I, hints ? (bow ? '▶ Hear the two notes' : '▶ Hear the chord') : '')}
        <div class="fb" id="fb"></div>
        <div class="row"><button class="btn ghost" id="check">Check the ${g ? 'frets' : bow ? 'notes' : 'keys'} I clicked</button><button class="btn ghost" id="clear">Clear clicks</button>
          ${test ? '' : '<button class="btn ghost" id="again" hidden>↻ Repeat</button>'}
          <button class="btn" id="nextx" hidden>Continue →</button></div>`;

      const staffOf = c => R.staff({ clef: bow ? I.clefFor([], it.clef) : Math.min(...c.midis) < 55 ? 'bass' : 'treble', notes: [{ names: c.keys, dur: 'w', label: c.name }], width: 170 });
      function draw() {
        const cur = list[pos];
        $('#chips', box).innerHTML = list.map((c, k) => `<span class="chip ${k < pos ? 'done' : k === pos ? 'cur' : ''}">${c.name}</span>`).join('<span class="muted">→</span>');
        if (g) {
          $('#show', box).innerHTML = cur && hints ? C.box(cur.name, cur.shape) + ((cur.name === 'G5' || PRACTICE.shapes[cur.name] === cur.shape ? PHOTOS.chordPhoto(cur.name, 240, it.inst === 'eguitar') : '') || `<figure>${R.frettingHand()}</figure>`) : '';
          const dots = [];
          if (cur && hints) [...cur.shape].forEach((c, k) => { if (c !== 'x') dots.push({ s: 6 - k, f: parseInt(c, 36), label: M.pc(M.TUNING[6 - k] + parseInt(c, 36)), hint: true }); });
          Object.entries(sel).forEach(([st, f]) => dots.push({ s: +st, f, label: M.pc(M.TUNING[st] + f), cur: true }));
          $('#diagram', box).innerHTML = R.fretboard({ frets, dots });
        } else if (bow) {
          $('#show', box).innerHTML = cur ? staffOf(cur) : '';
          const span = Math.max(I.span, ...list.flatMap(c => c.at.map(a => a[1] + 1)));
          $('#diagram', box).innerHTML = I.chart({ alt: cur && hints ? cur.at : [], spots: Object.entries(sel).map(([st, semi]) => [+st, semi, '●']), ...(span > I.span ? { span } : {}) });
        } else {
          $('#show', box).innerHTML = cur ? staffOf(cur) : '';
          $('#diagram', box).innerHTML = R.keyboard({ from: kFrom, to: kTo, highlight: cur && hints ? cur.midis : [], selected: [...sel] });
        }
      }
      function finish() {
        done = true;
        complete(box, it, scores, list.length, misses, pct => `Exercise complete — ${pct}%.`);
        if (!g) results[i].music = list.map(staffOf).join('');      // each was on the page only until it was played
        ['#check', '#clear'].forEach(id => ($(id, box).hidden = true));
      }
      function advance() { pos++; tries = 0; sel = g || bow ? {} : new Set(); if (pos >= list.length) finish(); draw(); }
      function evaluate(r) {
        if (done) return;
        const cur = list[pos];
        if (r.ok) {
          scores[pos] = tryScore(tries);
          if (noted && tries === 0 && !bow) TUTOR.markChord(opt.track, it.inst, cur, true);
          feedback(box, 'good', `✓ <b>${cur.name}</b> — ${bow ? 'both notes sound' : 'every note of the chord is there'}${tries ? ' (after a retry)' : ''}.${r.tuning ? ' ' + r.tuning : ''}`);
          advance();
        } else {
          tries++;
          const names = p => p.map(x => M.NAMES[x]).join(', ');
          if (noted && tries === 1 && !bow) TUTOR.markChord(opt.track, it.inst, cur, false);
          misses.push({ text: `${cur.name} chord (${[r.missing.length ? 'missing ' + names(r.missing) : '', r.extra.length ? 'wrong note ' + names(r.extra) : ''].filter(Boolean).join('; ') || 'wrong inversion or string'})` });
          feedback(box, 'bad', '✗ ' + (r.note || chordGuidance(g, cur, r)) + (triesLeft(tries) || ' Fix it and play the chord again.'));
          if (test && tries >= 3) { scores[pos] = 0; advance(); }
        }
      }

      // Two strings: which note is missing or wrong, and how the two are tuned, to the piano's pitches and to each other.
      const PURE = { 3: 16, 4: -14, 5: -2, 7: 2, 8: 14, 9: -16, 12: 0, 15: 16, 16: -14 };      // how far a beat-free interval is from the piano's, in cents
      function judgeBow() {
        const cur = list[pos]; if (!cur) return { ok: false, missing: [], extra: [] };
        const r = Sound.judgeStop(cur.midis.map(m => M.freq(m + (I.transpose || 0)))), word = ['lower', 'upper'], pcs = r.missing.map(i => cur.pcs[i]);
        const wrong = [...new Set(r.extra.map(f => M.fromFreq(f).midi - (I.transpose || 0)))];
        if (!r.ok) return { ok: false, missing: pcs, extra: wrong.map(m => ((m % 12) + 12) % 12), note: r.missing.length === 2 ? `I can't hear either note of <b>${cur.name}</b>. Check both fingers.` : wrong.length ? `I hear ${wrong.map(m => M.midiName(m)).join(' and ')}, which isn't part of <b>${cur.name}</b>${r.missing.length ? `; the ${word[r.missing[0]]} note should be ${M.pretty(cur.keys[r.missing[0]])}` : ''}.` : `Only the ${word[1 - r.missing[0]]} note sounds. Let the bow lie on both strings with the same weight, and check the finger for ${M.pretty(cur.keys[r.missing[0]])}.` };
        const far = r.cents.map((c, i) => (Math.abs(c) > 40 ? `the ${word[i]} note is about ${Math.abs(c)} cents ${c > 0 ? 'sharp' : 'flat'}` : '')).filter(Boolean);
        if (far.length) return { ok: false, missing: [], extra: [], note: `Both notes are there, but ${far.join(' and ')}.` };
        const size = cur.midis[1] - cur.midis[0], d = r.cents[1] - r.cents[0] - (PURE[size] || 0);
        return { ok: true, tuning: PURE[size] === undefined ? '' : Math.abs(d) <= 6 ? 'The two notes ring together: that is a pure interval.' : `The interval is about ${Math.abs(d)} cents ${d > 0 ? 'wider' : 'narrower'} than a pure one: move the ${Math.abs(r.cents[1]) >= Math.abs(r.cents[0]) ? 'upper' : 'lower'} finger a hair and listen for the beating to slow down.` };
      }
      activeChord = c => evaluate(bow ? judgeBow() : Sound.judge(c, list[pos] ? list[pos].pcs : []));
      active = (midi, cents, src, elm) => {             // clicks build up a chord to check by hand
        if (done || src !== 'click') return;
        if (g) { const st = +elm.dataset.s, f = +elm.dataset.f; if (sel[st] === f) delete sel[st]; else sel[st] = f; }
        else if (bow) { const st = +elm.dataset.st, semi = midi - I.strings[st].midi; if (sel[st] === semi) delete sel[st]; else sel[st] = semi; }
        else if (sel.has(midi)) sel.delete(midi); else sel.add(midi);
        draw();
      };
      $('#check', box).onclick = () => {
        const cur = list[pos];
        const got = new Set(g ? Object.entries(sel).map(([st, f]) => (M.TUNING[st] + f) % 12) : bow ? Object.entries(sel).map(([st, semi]) => (I.strings[st].midi + semi) % 12) : [...sel].map(m => m % 12));
        if (!got.size) { feedback(box, 'bad', bow ? 'Click the place of each note on its string first, then check.' : `Click the ${g ? 'fret on each string' : 'keys'} that make up the chord first, then check.`); return; }
        const r = { missing: cur.pcs.filter(p => !got.has(p)), extra: [...got].filter(p => !cur.pcs.includes(p)) };
        const badString = g && Object.keys(sel).find(st => cur.shape[6 - st] === 'x');
        if (badString && !r.extra.length && !r.missing.length) r.note = `Right notes, but ${cur.name} doesn't use string ${badString} — leave it out.`;
        if (bow) { const mine = Object.entries(sel).map(([st, semi]) => I.strings[st].midi + semi).sort((a, b) => a - b), odd = mine.filter(m => !cur.pcs.includes(m % 12));
          if (r.missing.length || r.extra.length) r.note = [r.missing.length ? `${r.missing.map(p => `<b>${M.pretty(cur.keys[cur.pcs.indexOf(p)])}</b>`).join(' and ')} ${r.missing.length > 1 ? 'are' : 'is'} missing.` : '', odd.length ? `You clicked ${odd.map(m => I.say(m)).join(' and ')}, which ${odd.length > 1 ? 'are' : 'is'} not part of ${cur.name}.` : '', 'Each note has a string of its own.'].filter(Boolean).join(' ');
          if (!r.missing.length && !r.extra.length && mine.join() !== cur.midis.join()) { r.note = `Right letters, wrong octave or string: the notes are ${cur.keys.map(k => M.pretty(k)).join(' and ')}.`; r.ok = false; evaluate(r); return; } }
        r.ok = !r.missing.length && !r.extra.length && !badString;
        evaluate(r);
      };
      $('#clear', box).onclick = () => { sel = g || bow ? {} : new Set(); draw(); };
      let midiTimer = null;
      activeMidi = () => {
        clearTimeout(midiTimer);
        midiTimer = setTimeout(() => {                      // wait a moment so all the fingers have landed
          const cur = list[pos], held = [...Sound.midiHeld].sort((a, b) => a - b);
          if (done || !box.isConnected || !cur || held.length < 2) return;
          const got = new Set(held.map(m => m % 12));
          const r = { missing: cur.pcs.filter(p => !got.has(p)), extra: [...got].filter(p => !cur.pcs.includes(p)) };
          r.ok = !r.missing.length && !r.extra.length;
          const bass = Math.min(...cur.midis) % 12;
          if (r.ok && !g && held[0] % 12 !== bass) { r.ok = false; r.note = `Right notes, but the lowest should be <b>${M.NAMES[bass]}</b> — you have ${M.NAMES[held[0] % 12]} on the bottom, which is a different inversion.`; }
          evaluate(r);
        }, 140);
      };
      wireMic(box, I);
      if (hints) $('#hear', box).onclick = () => list[pos] && Sound.play([list[pos].midis]);
      if (!test) $('#again', box).onclick = () => chordItem(box, it);
      $('#nextx', box).onclick = next;
      draw();
    }
    show();
  }

  // ---------- views ----------
  const app = () => $('#app');
  function crumbs(parts) {
    $('#crumbs').innerHTML = parts.map(([t, h]) => (h ? `<a href="${h}">${t}</a>` : t)).join(' › ');
  }

  function todayPanel() {
    const st = store.get(), prog = st.progress || {};
    const started = TRACKS.filter(t => mayUse(t) && (LESSONS.some(l => l.track === t && prog[l.id]) || (st.practice || {})[t] || PLACEMENT.at(t, st)));
    const track = st.lastTrack && TR[st.lastTrack] && mayUse(st.lastTrack) ? st.lastTrack : started[0];
    if (!track) return '';
    const lg = TUTOR.logStats(), list = LESSONS.filter(l => l.track === track), vis = shown(track), next = nextOf(vis, list) || vis[vis.length - 1] || list[0];
    const nDue = TUTOR.due(track).length, tech = track === 'reading' ? 'rhythm' : 'technique';
    const steps = [
      [TUTOR.reviewedToday(track), `#/review/${track}`, 'Review', `${nDue ? nDue + ' weak spot' + (nDue === 1 ? '' : 's') + ' due, plus' : 'Spaced'} material from ${OPEN(track) ? 'the lessons you have taken' : 'earlier units'}`, ''],
      [TUTOR.planIs(tech + ':' + track), `#/practice/${track}/-/${tech}`, track === 'reading' ? 'Rhythm warm-up' : FLAT(track) ? 'Ear training' : 'Technique', track === 'reading' ? 'Fresh rhythm lines to tap' : FLAT(track) ? 'Fresh questions to answer by ear' : track === 'piano' ? 'Scales and arpeggios in keys you know' : INSTRUMENTS.of(track).rhythmOnly ? 'New rhythm lines with the metronome' : 'Scale runs with the metronome', '5 min'],
      OPEN(track) ? [TUTOR.planIs('lesson:' + track), `#/track/${track}`, 'New material', 'Any lesson you need: they are all open', 'or continue where you left off']
        : [TUTOR.planIs('lesson:' + track), `#/lesson/${next.id}`, 'New material', `Lesson ${list.indexOf(next) + 1}: ${next.title}`, 'or continue where you left off'],
      [TUTOR.planIs('themes:' + track), `#/practice/${track}/-/themes`, FLAT(track) ? 'Mixed quiz' : 'Play something', OPEN(track) ? 'Eight questions from your lessons so far' : FLAT(track) ? 'Eight questions from every lesson so far' : 'Two real themes picked for your level', ''],
    ];
    const max = Math.max(10, ...lg.days.map(d => d.min));
    return `<section class="today stage"><div class="todayhead"><h2>Today's plan — ${TR[track].name}</h2>
        <span class="muted">${started.filter(t => t !== track).map(t => `<a href="#/" data-plan="${t}">${TR[t].name}</a>`).join(' · ')}</span></div>
      <div class="stats"><div><b>${lg.streak}</b><span>day streak</span></div><div><b>${lg.today}</b><span>min today</span></div><div><b>${lg.week}</b><span>min this week</span></div><div class="goalnote"><span>${EXTRAS.goalLine()}</span></div>
        <div class="spark" title="Minutes practised over the last 7 days">${lg.days.map(d => `<i style="height:${Math.max(6, Math.round((d.min / max) * 100))}%" class="${d.min >= 3 ? 'on' : ''}" title="${d.date}: ${d.min} min"></i>`).join('')}</div></div>
      <ol class="plan">${steps.map(([done, href, name, desc, time]) => `<li class="${done ? 'done' : ''}"><a href="${href}"><span class="tick">${done ? '✓' : ''}</span><span><b>${name}</b> — ${desc}${time ? `<small>${time}</small>` : ''}</span></a></li>`).join('')}</ol>
      <p class="muted">Short and regular beats long and occasional: twenty minutes a day does more than two hours on a Sunday. A day counts toward the streak after three minutes of practice.</p></section>`;
  }
  function viewHome() {
    crumbs([]);
    const note = welcome ? `<div class="fb good">${welcome}</div>` : '';
    welcome = '';
    app().innerHTML = note + `<section class="hero"><h1>What would you like to learn today${ACCOUNT.current().first ? ', ' + escHtml(ACCOUNT.current().first) : ''}?</h1>
      <p>Lessons from your very first note to an audition for a music college, each ending in a graded test.</p>
      <div class="cards">${homeCards()}</div></section>` + todayPanel();
    document.querySelectorAll('[data-plan]').forEach(a => (a.onclick = e => { e.preventDefault(); store.set({ ...store.get(), lastTrack: a.dataset.plan }); viewHome(); }));
    if (newHere()) showAround();
  }
  // Somebody new gets the guided tour (js/tour.js): nothing done yet, and the tour neither finished nor skipped. Whoever has practised or written
  // music before there was a tour knows their way around. (A teacher's classes say nothing: the admin may have brought them in with the
  // school's roster.) The profile page can start it at any time.
  const legible = () => { try { return JSON.parse(DB.getItem(ACCOUNT.key()) || '{}') || {}; } catch (e) { return null; } };      // null: it can't be read, so nothing may be saved over it
  const newHere = () => { const s = legible(); return !!s && !TOUR.on() && !s.tour && !['progress', 'practice', 'log', 'placed', 'tunes', 'music'].some(k => s[k] && Object.keys(s[k]).length); };
  function showAround(at) {
    const me = ACCOUNT.current(), key = ACCOUNT.key(), school = ACCOUNT.classroom();
    const about = () => { const mine = TRACKS.filter(t => mayUse(t) && shown(t).length), track = mine.find(t => !OPEN(t)) || mine[0], L = track && nextOf(shown(track), LESSONS.filter(l => l.track === track)); return { first: me.first, alone: ACCOUNT.alone(), school, teacher: teaching(), inClass: inClass(), picked: !!(track && inClass() && pickOf(track)), classes: ACCOUNT.classes().length, students: teaching() ? ACCOUNT.studentsOf(me.username).length : 0, invites: school && ACCOUNT.invitesOn(), placement: PLACEMENT.offered(),
      instruments: INSTRUMENTS.list().filter(d => d.course && mayUse(d.id)).length, course: track && { id: track, name: TR[track].name, open: OPEN(track) }, lesson: L && L.id }; };
    TOUR.start(about, () => { const s = legible(); if (s && ACCOUNT.key() === key) store.set({ ...s, tour: TUTOR.today() }); }, at);      // (kept for the person it was shown to, and for nobody who has signed in since)
  }
  function homeCards() {
    const instruments = INSTRUMENTS.list().filter(d => d.course && mayUse(d.id));
    const cards = [
      mayUse('reading') && `<a class="card" href="#/track/reading"><span class="icon">🎼</span><h2>Read sheet music</h2><p>Staff, clefs, rhythm, key signatures and everything else on the page.</p></a>`,
      mayUse('ear') && `<a class="card" href="#/track/ear"><span class="icon">👂</span><h2>Train your ear</h2><p>Tell high from low, steps from skips and major from minor, find the home note, name the instrument that is playing, and write down what you hear.</p></a>`,
      mayUse('theory') && `<a class="card" href="#/track/theory"><span class="icon">📐</span><h2>Understand music theory</h2><p>Scales, intervals, keys, chords and form — how music is put together, for any instrument, and where it comes from.</p></a>`,
      ACCOUNT.allowed() && instruments.length === 1 ? `<a class="card" href="#/track/${instruments[0].id}"><span class="icon">${instruments[0].icon}</span><h2>${instruments[0].name}</h2><p>${instruments[0].blurb}</p></a>` : instruments.length && `<a class="card" href="#/instrument"><span class="icon">🎶</span><h2>Play an instrument</h2><p>${ACCOUNT.allowed() ? instruments.map(d => d.name).join(', ') + ' — with the app listening as you play.' : 'Piano, guitar, or an orchestral instrument — strings, woodwind, brass or percussion — with the app listening as you play.'}</p></a>`,
      mayUse('perform') && `<a class="card" href="#/track/perform"><span class="icon">🎤</span><h2>Prepare for an audition/<wbr>performance</h2><p>Learn by heart, stay calm on a stage, play with others, choose your pieces, and know what to do on the day.</p></a>`,
      TRACKS.some(mayUse) && `<a class="card" href="#/practice"><span class="icon">🎲</span><h2>Practice room</h2><p>New exercises every time: melodies, rhythms, listening and note reading, for any course. You can also bring your own tune.</p></a>`,
      `<a class="card" href="#/music"><span class="icon">🎵</span><h2>My music</h2><p>Write your own pieces, see them on a staff, hear them played back, and keep them${ACCOUNT.classroom() ? ' or share them' : ''}.</p></a>`,
    ].filter(Boolean);
    return cards.length ? cards.join('') : '<p>No lessons are available yet.</p>';
  }
  // The instruments that have a course, by family: [name of the family, [instrument, …]]
  const families = may => [['', 'Keyboard and guitar'], ['Strings', 'Strings'], ['Woodwind', 'Woodwind'], ['Brass', 'Brass'], ['Percussion', 'Percussion']].map(([fam, label]) => [label, INSTRUMENTS.list().filter(d => d.course && may(d.id) && (d.family || '') === fam)]).filter(([, ds]) => ds.length);
  function viewInstrument() {
    crumbs([['Home', '#/'], ['Instrument']]);
    app().innerHTML = `<section class="hero"><h1>Which instrument?</h1><p>You can switch any time — progress is saved separately for each.</p>
      ${families(mayUse).map(([label, ds]) => `<h2 class="famhead">${label}</h2><div class="cards">${ds.map(d => `<a class="card" href="#/track/${d.id}"><span class="icon">${d.icon}</span><h2>${d.name}</h2><p>${d.blurb}</p></a>`).join('')}</div>`).join('')}</section>
      ${INSTRUMENTS.list().some(d => !d.course) && !ACCOUNT.allowed() ? `<section class="stage" style="margin-top:18px"><h2>Coming next</h2><div class="row">${INSTRUMENTS.list().filter(d => !d.course).map(d => `<a class="btn ghost" href="#/try/${d.id}">${d.icon} ${d.name} — listening check</a>`).join('')}</div></section>` : ''}`;
  }
  // A short play-these-notes check for an instrument that has a definition but no lessons yet.
  function viewTry(id) {
    const I = INSTRUMENTS.of(id);
    crumbs([['Home', '#/'], ['Instrument', '#/instrument'], [I.name]]);
    app().innerHTML = `<h1>${I.icon} ${I.name} — listening check</h1>
      <p class="muted">${I.blurb} Lessons for it are not written yet. Turn on the microphone and play the notes shown to see how well the app hears the instrument.
        ${I.transpose ? `The notes are shown <b>as written</b> for the instrument; the app listens for the pitch that actually sounds, ${Math.abs(I.transpose)} half steps ${I.transpose < 0 ? 'lower' : 'higher'}.` : ''}
        ${I.intonation ? 'Each note is also graded on how well in tune it is.' : ''}</p><div class="stage" id="run"></div>`;
    const start = () => runner($('#run'), [{ kind: 'play', inst: id, title: 'Play these notes', notes: C.pn(I.check), prompt: 'Play each note in turn and let it ring. The on-screen keys work too, but they tell you nothing about the microphone.' }],
      { mode: 'practice', labels: true, onDone: res => { $('#run').innerHTML = `<p><b>${Math.round(res[0].score * 100)}%</b>${res[0].misses.length ? ' — ' + res[0].misses.map(m => m.text || `${m.want} (heard ${m.got})`).join('; ') : ' — every note was heard correctly.'}</p><div class="row"><button class="btn" id="tryagain">Try again</button></div>`; $('#tryagain').onclick = start; } });
    start();
  }
  // A lesson opens only once every earlier lesson in its track has been passed (C, 70%, or better).
  const PASS = 70;
  // Mastery: an A (90%+) on two days in a row. Once earned it is kept. Records saved before A-days were tracked
  // count their latest attempt if it was an A.
  const aDaysOf = p => (!p ? [] : Array.isArray(p.aDays) ? p.aDays.slice(-30) : p.last >= 90 && p.date ? [p.date] : []);      // (never more than are kept: a teacher's page reads this in saves that a student may have edited)
  const isMastered = p => !!p && (p.mastered || aDaysOf(p).some(d => aDaysOf(p).includes(TUTOR.addDays(d, 1))));
  const PARTS = ['Learn', 'In time', 'Piece & review'], FLAT = track => C.gen.FLAT.includes(track), OPEN = track => C.gen.OPEN.includes(track);     // FLAT: one lesson to a unit; OPEN: no order and no levels, every lesson is open from the start (js/lessons-expand.js)
  const passed = id => { const p = (store.get().progress || {})[id]; return !!p && p.best >= PASS; };
  // Two courses can teach the same thing (the guitars: see same in lessons-guitar.js). A lesson passed in one doesn't hold anybody up in the other.
  const knows = l => !!l.same && !passed(l.id) && passed(l.same);
  const trackOf = L => LESSONS.filter(l => l.track === L.track);
  // Lessons a teacher chose for this student in a course: only those, all open at once. Without a choice, each lesson
  // opens when the one before it is passed.
  const pickOf = track => { const p = ACCOUNT.picks(); return p && Array.isArray(p[track]) ? p[track] : null; };
  // A teacher in a school can open every lesson, in any order, to see what to give a class. They also see which grades each one is
  // suggested for. Students don't: “for grades 3–4” would only put an older one off.
  const teaching = () => ACCOUNT.classroom() && (ACCOUNT.current() || {}).role === 'teacher';
  const gradesFor = l => (teaching() ? GRADES.label(l) : '');
  const anyOrder = track => OPEN(track) || !!pickOf(track) || teaching();   // the lessons of this course don't wait for one another
  const inClass = () => { const c = ACCOUNT.current(); return !!(c && c.role === 'student' && c.teacher); };
  // A lesson that joined its course later (added: true) must not lock what a learner already had open. The first time
  // someone partway through a course is seen in the new version, the new lessons behind the point they had reached become
  // optional for them. That is settled once and kept with their progress; for everyone else a new lesson is an ordinary step.
  function optionalIn(all) {                                 // {id: true} for the new lessons this learner may skip
    const s = store.get(), track = all[0].track, seen = (s.grown || {})[track] || {}, start = PLACEMENT.at(track, s), skipped = new Set(start ? start.before.map(l => l.id) : []), ok = x => skipped.has(x.id) || ((s.progress || {})[x.id] || {}).best >= PASS;
    if (all.some(x => x.added && !(x.id in seen))) {
      const known = all.filter(x => !x.added || x.id in seen), here = known.find(x => !ok(x) && !seen[x.id]);        // here: the lesson they are up to
      const reached = !known.some(ok) ? -1 : here ? all.indexOf(here) : all.length;
      all.forEach((x, i) => { if (x.added && !(x.id in seen)) seen[x.id] = i < reached ? 1 : 0; });
      if (!TOUR.on()) store.set({ ...s, grown: { ...(s.grown || {}), [track]: seen } });      // (the tour only looks)
    }
    return start ? { ...seen, ...Object.fromEntries(start.before.map(l => [l.id, 'placed'])) } : seen;      // what a placement test has skipped is optional too
  }
  // the first earlier lesson still to be passed, if any
  const blocker = L => { if (anyOrder(L.track)) return undefined; const all = trackOf(L), skip = optionalIn(all); return all.slice(0, all.indexOf(L)).find(l => !passed(l.id) && !skip[l.id] && !knows(l)); };
  const nextOf = (vis, all) => { const skip = optionalIn(all); return vis.find(l => !passed(l.id) && !skip[l.id] && !knows(l)) || vis.find(l => !passed(l.id)); };
  const available = L => { const pk = pickOf(L.track); return pk ? pk.includes(L.id) : !blocker(L); };
  // What a student in a class sees of a course: only lessons they can open (locked ones stay hidden). Others see all.
  const shown = track => LESSONS.filter(l => l.track === track && (!inClass() || available(l)));
  function viewNotOpen(L) {
    crumbs([['Home', '#/'], [TR[L.track].name, '#/track/' + L.track]]);
    app().innerHTML = `<section class="hero"><h1>Not available yet</h1><p>${pickOf(L.track) ? 'This lesson is not available.' : 'This lesson opens when you pass the one before it.'}</p><p><a class="btn" href="#/track/${L.track}">Your ${TR[L.track].name} lessons</a></p></section>`;
  }
  function viewLocked(L) {
    const list = trackOf(L), need = blocker(L);
    crumbs([['Home', '#/'], [TR[L.track].name, '#/track/' + L.track], [`Lesson ${list.indexOf(L) + 1}`]]);
    app().innerHTML = `<section class="hero"><span class="icon" style="font-size:2.4rem">🔒</span><h1>${L.title} is locked</h1>
      <p>Pass <b>Lesson ${list.indexOf(need) + 1}: ${need.title}</b> with a C (${PASS}%) or better to unlock the next lesson.</p>
      <div class="row" style="justify-content:center"><a class="btn" href="#/lesson/${need.id}">Go to Lesson ${list.indexOf(need) + 1} →</a><a class="btn ghost" href="#/track/${L.track}">All ${TR[L.track].name} lessons</a></div></section>`;
  }
  function viewTrack(track) {
    const T = TR[track], prog = store.get().progress || {};
    const list = LESSONS.filter(l => l.track === track), vis = shown(track), pk = inClass() && pickOf(track);
    const open = OPEN(track), nextUp = open ? null : nextOf(vis, list), skip = optionalIn(list);      // (in an open course no lesson comes next)
    const done = list.filter(l => passed(l.id)).length, mastered = id => isMastered(prog[id]);
    const nMast = list.filter(l => mastered(l.id)).length, nDue = TUTOR.due(track).length;
    if (!TOUR.on()) store.set({ ...store.get(), lastTrack: track });
    crumbs([['Home', '#/'], ...(NAMING.includes(track) ? [] : [['Instrument', '#/instrument']]), [T.name]]);
    let html = `<div class="proom"><a class="btn ghost" href="#/review/${track}">🔁 Today's review${nDue ? ` · ${nDue} due` : ''}${TUTOR.reviewedToday(track) ? ' ✓' : ''}</a> <a class="btn ghost" href="#/practice/${track}">🎲 Practice room</a> ${FLAT(track) ? '' : `<a class="btn ghost" href="#/repertoire/${track}">🎼 Repertoire</a>`}${INSTRUMENTS.of(track).tuner && INSTRUMENTS.has(track) ? ` <a class="btn ghost" href="#/tuner/${track}">${T.icon} Tuner</a>` : ''}</div><h1>${T.icon} ${T.name}</h1><p class="muted">${FLAT(track) ? `${list.length} lessons` : `${list.length} lessons in ${new Set(list.map(l => l.unit)).size} units · every unit has three lessons: learn the idea, play it in time, then a complete piece with a review of everything so far`} · ${done} of ${list.length} passed, ${nMast} mastered (★ = an A on two days in a row). ${teaching() ? `You can open any lesson, in any order. ${open ? 'So can your students, unless you choose particular lessons for them.' : 'Students get the ones you choose for them; where you haven\'t chosen, each lesson opens when they pass the one before it.'}` : open ? 'Every lesson is open from the start: take the ones you need, in any order.' : `Each lesson unlocks when you pass the one before it with a C (${PASS}%) or better; lessons you have passed stay open for review and retakes.`}</p>`;
    html += placeLine(track, list);
    C.byLevel(vis).forEach(([lv, inLevel]) => {
      html += `<div class="level">${lv ? `<h2>${lv}</h2>` : ''}` + inLevel.map(l => {
        const p = prog[l.id], n = list.indexOf(l) + 1;
        if (blocker(l)) return `<div class="lrow locked" title="Pass lesson ${n - 1} to unlock"><span class="num">🔒</span>
          <span class="t">${FLAT(track) ? '' : `<span class="unit">Unit ${l.unit} · ${PARTS[l.part]}</span>`}<b>${n}. ${l.title}</b><span>Locked — pass lesson ${n - 1} with a C (${PASS}%) or better</span></span></div>`;
        return `<a class="lrow ${l === nextUp ? 'next' : ''}" href="#/lesson/${l.id}"><span class="num">${n}</span>
          <span class="t">${l === nextUp ? '<span class="tag">Up next</span>' : knows(l) ? `<span class="tag">Passed on ${TR[LESSONS.find(x => x.id === l.same).track].name.toLowerCase()}</span>` : !p && skip[l.id] === 'placed' ? '<span class="tag skipped">Skipped</span>' : !p && skip[l.id] ? '<span class="tag">New lesson</span>' : ''}${FLAT(track) ? '' : `<span class="unit">Unit ${l.unit} · ${PARTS[l.part]}</span>`}<b>${l.title}${gradesFor(l) ? ` <span class="gtag">${gradesFor(l)}</span>` : ''}</b><span>${l.goal}</span></span>
          ${p ? `<span class="badge g${grade(p.best)}" title="Best score ${p.best}%${+p.left > 0 ? `, with ${leftOut(+p.left)} left out` : ''}${mastered(l.id) ? ' — mastered' : passed(l.id) ? ' — score an A two days in a row to master' : ''}">${mastered(l.id) ? '★ ' : ''}${grade(p.best)} · ${p.best}%</span>` : ''}</a>`;
      }).join('') + '</div>';
    });
    if (inClass()) html = html.replace(/<p class="muted">[^]*?<\/p>/, pk ? '' : `<p class="muted">${open ? 'Every lesson is open: take the ones you need, in any order.' : `A new lesson appears here when you pass the one before it with a C (${PASS}%) or better.`} ${done} passed so far.</p>`);
    app().innerHTML = html;
  }

  // ---------- placement test ----------
  // Where somebody who already plays should start (js/placement.js; only at home). It is taken from the profile page, never offered inside a course.
  // A test that is going on is kept while the app stays open.
  const placing = {}, knowing = track => FLAT(track) || track === 'reading';      // placing: whose, and in which course -> the search so far; knowing: a course that needs no instrument
  const longDay = d => (d ? `${+d.slice(8)} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
  const stepName = (track, l, list) => (FLAT(track) ? `lesson ${list.indexOf(l) + 1}` : `unit ${l.unit}`);
  function placeLine(track, list) {                          // a course page says why lessons in it are marked as skipped, and nothing else about the test
    const here = PLACEMENT.at(track), up = here && nextOf(list, list);
    return here ? `<p class="muted placed">🎯 You started with ${stepName(track, here.lesson, list)} after a <a href="#/place">placement test</a>${here.d ? ` on ${longDay(here.d)}` : ''}. The lessons before it are open, but they don't count as passed.${up ? ` Next: <a href="#/lesson/${up.id}">lesson ${list.indexOf(up) + 1}, “${up.title}”</a>.` : ''}</p>` : '';
  }
  // The test begins with a choice (#/place, from the profile page): what do you want to be tested on? The places found so far are listed there too.
  const TESTS = { reading: ['Reading sheet music', 'Notes, clefs, rhythm and keys on the page. You need no instrument.'], ear: ['Listening', 'Notes, intervals, chords and instruments, told apart by ear. You need sound.'],
    theory: ['Music theory', 'Scales, intervals, keys, chords and form.'] };
  const placeKey = track => `${ACCOUNT.key()} ${track}`;
  function viewPlaces() {
    crumbs([['Home', '#/'], ['Profile', '#/profile'], ['Placement test']]);
    const st = store.get(), found = TRACKS.map(t => [t, PLACEMENT.at(t, st)]).filter(([, p]) => p), going = t => (placing[placeKey(t)] ? ' <small class="tag">Not finished</small>' : '');
    app().innerHTML = `<h1>🎯 Placement test</h1>
      <p class="muted">For people who play or read music already. A test takes about ten minutes. It finds the place where you should start, and opens every lesson up to there.</p>
      ${found.length ? `<section class="stage placedlist"><h2>Where you started</h2><ul>${found.map(([t, p]) => { const list = trackOf(p.lesson); return `<li><span class="grow"><b>${TR[t].icon} ${TR[t].name}</b>: ${stepName(t, p.lesson, list)}, “${p.lesson.title}”${p.d ? ` <span class="muted">(${longDay(p.d)})</span>` : ''}</span><button type="button" class="btn ghost small" data-unplace="${t}" aria-label="${TR[t].name}: start from lesson 1 instead">Start from lesson 1 instead</button></li>`; }).join('')}</ul></section>` : ''}
      <h2 class="placeask">What do you want to be tested on?</h2>
      <div class="cards placecards">${NAMING.filter(t => mayUse(t) && PLACEMENT.covers(t)).map(t => `<a class="card" href="#/place/${t}"><span class="icon">${TR[t].icon}</span><h2>${TESTS[t][0]}</h2><p>${TESTS[t][1]}</p>${going(t)}</a>`).join('')}</div>
      <h2 class="placeask">Or on an instrument</h2>
      ${families(mayUse).map(([label, ds]) => `<h3 class="famhead">${label}</h3><div class="row placeinst">${ds.map(d => `<a class="btn ghost" href="#/place/${d.id}">${d.icon} ${d.name}${going(d.id)}</a>`).join('')}</div>`).join('')}`;
    document.querySelectorAll('[data-unplace]').forEach(b => (b.onclick = () => { const t = b.dataset.unplace;
      if (!confirm(`Start ${TR[t].name} from lesson 1 instead?\n\nThe lessons that the placement test skipped have to be passed again before later ones open. Grades you have earned are kept.`)) return;
      store.set(PLACEMENT.undo(store.get(), t)); viewPlaces(); }));
  }
  function viewPlace(track) {
    const T = TR[track], list = LESSONS.filter(l => l.track === track), units = PLACEMENT.unitsOf(track), word = FLAT(track) ? 'lesson' : 'unit', firstOf = k => list.find(l => l.unit === units[k - 1]), key = placeKey(track), cap = t => t[0].toUpperCase() + t.slice(1);
    crumbs([['Home', '#/'], ['Profile', '#/profile'], ['Placement test', '#/place'], [T.name]]);
    app().innerHTML = `<h1>🎯 Placement test: ${T.name}</h1><div class="stage" id="stage"></div>`;
    const stage = () => $('#stage'), back = '<a class="btn ghost" href="#/place">Test something else</a>';
    function intro() {
      const levels = PLACEMENT.levels(track), up = nextOf(list, list), now = Math.max(0, levels.findIndex(v => up && v.name === up.level)), S = placing[key];
      stage().innerHTML = `<p>For people who ${knowing(track) ? 'know some of this already' : 'play already'}. The test finds the ${word} where you should start, and opens every lesson up to there. There is no grade, and nothing you have passed is lost.</p>
        <ul><li><b>About ten minutes.</b> You get short sets of five. After a good set the next one is harder, after a poor one it is easier, until the test has found the point where it gets difficult.</li>
        ${knowing(track) ? (track === 'ear' ? '<li><b>You need sound.</b> Everything is answered by ear, so use headphones or a quiet room.</li>' : '') : `<li><b>Have your instrument ready.</b> Turn on the microphone at the first exercise that you play, or connect a MIDI keyboard. You can <a href="#/input">check the input</a> first.</li>`}
        <li><b>Don't guess.</b> If something is new to you, press Skip. A lucky guess only takes you to lessons that are too hard.</li></ul>
        ${S ? `<p class="fb good" role="status">You are in the middle of this test, with ${S.done.length} set${S.done.length === 1 ? '' : 's'} done.</p><div class="row"><button class="btn" id="goon">Go on with it</button><button class="btn ghost" id="anew">Start again</button></div>` : `<fieldset class="levels"><legend>Where would you put yourself?</legend>
        ${levels.map((v, k) => `<label class="chk"><input type="radio" name="lv" value="${k}" ${k === now ? 'checked' : ''}> <span><b>${v.name}</b> <span class="muted">${word}${v.from === v.to ? ` ${v.from}: “${v.titles[0]}”` : `s ${v.from} to ${v.to}: from “${v.titles[0]}” to “${v.titles[1]}”`}</span></span></label>`).join('')}</fieldset>
        <p class="muted small">This only decides where the test begins. If you are wrong about it, the test finds out.</p>
        <div class="row"><button class="btn" id="start">Start the test</button>${back}</div>`}`;
      if (S) { $('#goon').onclick = () => ask(); $('#anew').onclick = () => { delete placing[key]; intro(); }; }
      else $('#start').onclick = () => { placing[key] = PLACEMENT.begin(track, levels[+$('input[name=lv]:checked').value].start); ask(); };
    }
    async function ask(note) {
      const S = placing[key], control = {}, more = PLACEMENT.left(S);
      let items = PLACEMENT.set(track, S.at, !!store.get().noEar);
      stage().innerHTML = `<p class="placebar"><b>Set ${S.done.length + 1}</b> <span class="muted">${more > 1 ? `of about ${S.done.length + more}` : 'may be the last one'}</span></p>${note ? `<div class="fb good" role="status">${note}</div>` : ''}<div id="run"></div>
        <div class="row placeskip"><button class="btn ghost" id="skip">Skip: this is new to me</button><button type="button" class="nsound" id="stop">Stop the test</button></div>`;
      const run = $('#run'), band = items.flatMap(x => (x.audio && x.audio.line) || []).filter(n => n.by);
      $('#stop').onclick = () => { releaseInput(); if (S.lo) finish(); else { Sound.stopMic(); delete placing[key]; location.hash = '#/place'; } };
      if (band.length) {                                    // recorded instruments are fetched before the set begins
        run.innerHTML = '<p class="muted">Fetching the instruments…</p>';
        const ok = await Sound.ready(band);
        if (!run.isConnected) return;
        if (!ok && track !== 'ear') items = PLACEMENT.set(track, S.at, true);      // five others, without sound
        else if (!ok) { $('.placeskip').hidden = true; run.innerHTML = '<p>These questions are played by recorded instruments, and their sounds could not be fetched. Check the connection, then try again.</p><button class="btn" id="retry">Try again</button>'; $('#retry').onclick = () => ask(note); return; }
      }
      runner(run, items, { mode: 'test', labels: firstOf(S.at).level === 'Beginner', track, unnoted: true, control, onDone: res => {
        const N = placing[key] = PLACEMENT.step(S, PLACEMENT.score(res));
        if (N.at == null) finish(); else { ask(N.again != null ? 'Nearly. Here is one more set like it.' : N.lo > S.lo ? 'That went well. The next set is harder.' : 'That one was too hard. The next set is easier.'); window.scrollTo(0, 0); }
      } });
      $('#skip').onclick = () => control.skip();
    }
    function finish() {
      const S = placing[key], k = PLACEMENT.place(S), L = firstOf(k), up = nextOf(list, list), open = !blocker(L);      // open: nothing to gain, the lesson can be opened already
      delete placing[key]; Sound.stopMic();
      if (!open) store.set({ ...PLACEMENT.keep(store.get(), track, L.id, TUTOR.today()), lastTrack: track });
      const go = open ? up || L : L, name = stepName(track, go, list), some = list.some(l => passed(l.id)) || !!PLACEMENT.at(track);
      stage().innerHTML = `<div class="result"><h2>${open ? (some ? 'Go on where you are' : 'Start at the beginning') : `Start with ${name}`}</h2><p class="placetitle">${go.title}</p>
        <p>${!open ? `<a href="#/track/${track}">Every lesson before it</a> is open too, so you can look anything up. They count as skipped, not as passed: a grade still comes only from a lesson's own test.` : some ? `This test would start you with ${stepName(track, L, list)}. You are there already, or further on, so nothing has changed.` : `The first ${word}s are the right place. They go quickly if you know some of it, and each lesson you pass opens the next.`}</p>
        <div class="row" style="justify-content:center"><a class="btn" href="#/lesson/${go.id}">Go to ${name} →</a>${back}<button class="btn ghost" id="anew">↻ Take the test again</button></div>
        ${S.done.length ? `<details><summary>How the test went</summary><table class="plain"><tr><th>Set</th><th>From</th><th>Result</th></tr>${S.done.map((d, n) => `<tr><td>${n + 1}</td><td>${cap(stepName(track, firstOf(d.at), list))}: ${firstOf(d.at).title}</td><td>${Math.round(d.score * 100)}%</td></tr>`).join('')}</table></details>` : ''}</div>`;
      $('#anew').onclick = intro; window.scrollTo(0, 0);
    }
    intro();
  }

  function viewLesson(L) {
    const T = TR[L.track], list = LESSONS.filter(l => l.track === L.track), idx = list.indexOf(L);
    crumbs([['Home', '#/'], [T.name, '#/track/' + L.track], [`Lesson ${idx + 1}`]]);
    let step = 0;
    app().innerHTML = `<div class="lesson-head"><div><span class="tag">${T.name}${L.level ? ` · ${L.level}` : ''} · Lesson ${idx + 1}${gradesFor(L) ? ` · ${GRADES.beyond(L) ? 'beyond grade 12' : `suggested for ${gradesFor(L)}`}` : ''}</span><h1>${L.title}</h1><p class="muted">${L.goal}</p></div></div>
      <div class="steps" role="group" aria-label="Parts of this lesson">${STEPS.map((n, k) => `<button type="button" data-k="${k}">${k + 1}. ${n}</button>`).join('')}</div>
      <div class="stage" id="stage"></div>
      <div class="nav"><button class="btn ghost" id="prev">← Back</button><button class="btn" id="next">Next →</button></div>`;

    const stage = () => $('#stage');
    function show() {
      releaseInput();      // (a piece that is still playing stops too)
      document.querySelectorAll('.steps button').forEach((b, k) => { b.classList.toggle('on', k === step); if (k === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      $('#prev').style.visibility = step ? 'visible' : 'hidden';
      $('#next').style.visibility = step < 3 ? 'visible' : 'hidden';
      $('#next').textContent = step === 2 ? 'Go to the test →' : 'Next →';
      [warm, learn, practice, testIntro][step]();
      window.scrollTo(0, 0);
    }
    function warm() {
      const mine = ACCOUNT.classVideo(L.id), vid = mine ? { ...mine, title: mine.title || 'Lesson video', channel: mine.channel || 'YouTube', length: 'chosen by your teacher' } : L.vid, piece = L.watch;
      // A piece is first played by the app itself, with the very notes of the lesson. A video there shows the same notes or the technique; see js/videos.js.
      stage().innerHTML = `<h2>Warm-up</h2>
        ${!piece ? '' : `<h3>Watch and listen first</h3><p>${L.track === 'reading' ? 'Here is the piece exactly as you will read it. The note you hear lights up in the music, and the picture shows where it is on a piano.'
          : INSTRUMENTS.of(L.track).rhythmOnly ? 'Here is the rhythm exactly as you will play it. The note you hear lights up in the music.' : 'Here is the piece exactly as you will play it, note for note. The note you hear lights up in the music, and the picture shows how to play it.'}</p><div id="watch"></div>`}
        ${vid && /^[\w-]{11}$/.test(vid.id) ? `<div class="vwrap"><p><b>${!piece ? 'Watch first (optional)' : !mine && vid.same ? 'See somebody play it (optional)' : 'Watch (optional)'}</b></p>${videoPlayer(vid)}${mine || !piece ? '' : `<p class="muted small">${vid.same ? 'The same tune with the same notes as in this lesson.' : 'About the technique this piece needs, not the piece itself.'}</p>`}${videoChooser(L)}</div>`
          : ACCOUNT.classroom() ? videoChooser(L, true)            // no open search in a school: a teacher can choose a video
          : !L.video ? ''
          : `<div class="video"><div><b>${piece ? 'Watch' : 'Watch first'} (optional):</b><br><span class="muted">Opens a YouTube search for “${L.video}” — pick a short, well-reviewed one.</span></div>
          <a class="btn" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(L.video)}">▶ Find the video on YouTube</a></div>`}
        ${L.warm}
        <h3>How this lesson runs</h3>
        <p>Nothing is timed: go at your own pace, and spend longer wherever you need to.</p>
        <ol><li><b>Warm-up</b> — this page.</li><li><b>Learn</b> — the new idea explained, with notes and examples to hear, and a few questions to check that it makes sense.</li>
        <li><b>Practice</b> — guided exercises with instant feedback; repeat each until it feels easy.</li>
        <li><b>Test</b> — graded A–F. Hints are switched off.</li></ol>`;
      wireChooser();
      if (piece) runner($('#watch'), [piece()], { mode: 'practice', labels: true, track: L.track, unnoted: true, onDone() {} });
    }
    let videoOpen = false;    // keeps the teacher's video panel open after a change
    // A teacher's own choice of video for this lesson, for one class or all of theirs.
    function videoChooser(L, none) {
      const me = ACCOUNT.current(), ks = me && me.role === 'teacher' ? ACCOUNT.classes() : [];
      if (!ks.length) return '';
      const now = ks.map(k => { const v = (k.videos || {})[L.id]; return `<li><b>${escHtml(k.name)}:</b> ${v ? `${escHtml(v.title || 'video ' + v.id)}${v.channel ? ` <span class="muted">· ${escHtml(v.channel)}</span>` : ''}` : `<span class="muted">${none ? 'none' : 'the video above'}</span>`}</li>`; }).join('');
      return `<details class="vchoose"${videoOpen ? ' open' : ''}><summary>🎬 ${none ? 'Choose a video for this lesson' : 'Use a different video for this lesson'}</summary>
        <p class="muted small">${none ? 'This lesson comes without a video. If you choose one, your students see it here.' : 'Your students see your choice in place of the video above. Other teachers\' classes keep it.'}</p>
        <ul class="vnow">${now}</ul>
        <label>YouTube address <input id="vurl" placeholder="https://www.youtube.com/watch?v=…" spellcheck="false" autocapitalize="none" autocomplete="off"></label>
        <label>For <select id="vcls">${ks.length > 1 ? '<option value="all">all my classes</option>' : ''}${ks.map(k => `<option value="${escHtml(k.id)}">${escHtml(k.name)}</option>`).join('')}</select></label>
        <div class="row"><button class="btn" id="vsave" type="button">Use this video</button><button class="btn ghost" id="vreset" type="button">${none ? 'No video' : 'Back to the video above'}</button></div><div class="fb" id="vmsg"></div></details>`;
    }
    function wireChooser() {
      if (!$('#vsave')) return;
      const msg = (t, good) => { const m = $('#vmsg'); m.className = 'fb ' + (good ? 'good' : 'bad'); m.textContent = t; };
      const go = async (url, done) => {
        const b = [$('#vsave'), $('#vreset')]; b.forEach(x => (x.disabled = true));
        if (url) msg('Checking the video with YouTube…', true);
        try { const v = await ACCOUNT.setVideo(L.id, url, $('#vcls').value); const where = $('#vcls').selectedOptions[0].textContent; videoOpen = true; warm(); msg(done(v, where), true); }
        catch (e) { b.forEach(x => (x.disabled = false)); msg(e.message, false); }
      };
      $('#vsave').onclick = () => { const url = $('#vurl').value.trim(); if (!url) return msg('Paste the address of a YouTube video first.', false); go(url, (v, where) => `Saved for ${where}: ${v && v.title ? v.title : 'your video'}.`); };
      $('#vreset').onclick = () => go(null, (v, where) => `${where[0].toUpperCase() + where.slice(1)} now see${/^all/.test(where) ? '' : 's'} the video above.`);
    }
    function learn() {
      const I = INSTRUMENTS.of(L.track);                    // every sound on the page is this course's instrument, as written for it
      tapNote = I.gen ? M.parse(I.known(2).slice(-1)[0]).midi : { guitar: 52, eguitar: 52, violin: 69 }[L.track] || 71;
      Sound.instrument = I.voice; hearT = Sound.transpose = I.transpose; Sound.useSamples(INSTRUMENTS.has(L.track) ? L.track : 'piano');
      stage().innerHTML = `<h2>Learn</h2><p class="muted learnhint">🔊 Tap any 🔊 button, note card or note on a staff to hear it.</p>` + TEACH.page(L);
      // read aloud, a staff says its notes; one inside a button that already says them stays silent, and one in a question gives nothing away
      stage().querySelectorAll('svg[data-m]').forEach(s => { if (s.closest('.ck')) return; if (s.closest('button')) s.setAttribute('aria-hidden', 'true'); else s.setAttribute('aria-label', R.inWords(s.dataset.m)); });
      stage().querySelectorAll('[data-line]').forEach(b => { const notes = JSON.parse(b.dataset.line); if (named(notes)) Sound.ready(notes); });      // fetched now, so that they play at once
    }
    function practice() {
      stage().innerHTML = `<h2>Practice</h2><div id="run"></div>`;
      runner($('#run'), L.practice(), {
        mode: 'practice', labels: true, track: L.track, adapt: L.part === 2 ? null : TUTOR.adaptive(L.track, L.unit),
        onDone: () => { $('#run').innerHTML = `<div class="fb good">Practice set complete. If anything still felt shaky, run it again — repetition is what builds the skill. Otherwise, take the test.</div><div class="row"><button class="btn ghost" id="redo">↻ Practice again</button><a class="btn ghost" href="#/practice/${L.track}/${L.id}">🎲 New material in the practice room</a><button class="btn" id="totest">Take the test →</button></div>`;
          $('#redo').onclick = practice; $('#totest').onclick = () => { step = 3; show(); }; },
      });
    }
    function testIntro(drawn) {                             // drawn: the questions already drawn, when only the choice about listening has changed
      const p = (store.get().progress || {})[L.id], items = Array.isArray(drawn) ? drawn : TUTOR.freshTest(L), ears = L.track === 'ear' || items.every(heard) ? 0 : items.filter(heard).length, off = !!store.get().noEar;
      stage().innerHTML = `<h2>Test</h2>
        <p>${L.track === 'reading' ? 'Answer each question once — there are no retries. Rhythm questions start with a slower, unscored run-through; the scored run at full tempo opens once that is clean.' : 'Knowledge questions are answered once. For playing questions, a note or chord played correctly the first time earns full credit, on the second try half credit, and after three misses the test moves on. Nothing can be skipped. Metronome questions start with a slower, unscored run-through; the scored run at full tempo opens once that is clean.'} Hints are off. The questions change on every attempt.</p>
        <p class="scale">Grading scale: A 90–100% · B 80–89% · C 70–79% · D 60–69% · F below 60%. You need a C (70%) or better to pass${list[idx + 1] && !anyOrder(L.track) ? ' and unlock the next lesson' : ''}.</p>
        ${!ears ? '' : off ? `<p>👂 ${leftOut(ears)} will be <b>left out</b> of this test. The result will say so. <button type="button" class="nsound" id="earswitch">Put them back</button></p>`
          : `<p>👂 ${ears === 1 ? 'One question in this test is' : `${ears} questions in this test are`} answered by ear. <button type="button" class="nsound" id="earswitch">No sound? Leave ${ears === 1 ? 'it' : 'them'} out</button></p>`}
        ${p ? `<p class="muted">Your best so far: <b>${grade(p.best)} (${p.best}%)</b> over ${p.attempts} attempt${p.attempts > 1 ? 's' : ''}.</p>` : ''}
        ${ACCOUNT.classroom() && inClass() ? '<p class="muted small">Your teacher sees your answers as you give them, to know where you could use some help.</p>' : ''}
        <button class="btn" id="start">Start the test</button><div id="run"></div>`;
      if (ears) $('#earswitch').onclick = () => { store.set({ ...store.get(), noEar: !off }); testIntro(items); };
      $('#start').onclick = async () => {
        stage().innerHTML = `<h2>Test</h2><div id="run"></div>`;
        const run = $('#run'), band = items.flatMap(x => (x.audio && x.audio.line) || []).filter(n => n.by);
        if (band.length) {                                  // every recording the test needs is fetched before it starts: no question may fail halfway
          run.innerHTML = '<p class="muted">Fetching the instruments…</p>';
          const ok = await Sound.ready(band);
          if (!run.isConnected) return;
          if (!ok) { run.innerHTML = '<p>This test is played by recorded instruments, and their sounds could not be fetched. Check the connection, then try again. Nothing has been counted.</p><button class="btn" id="retry">Try again</button>'; $('#retry').onclick = () => testIntro(items); return; }
        }
        // In a school the test is saved with every answer: the teacher sees one that is going on, or was given up halfway.
        const test = { d: TUTOR.today(), id: L.id, k: Math.random().toString(36).slice(2, 7), n: items.length };
        const onStep = ACCOUNT.classroom() && inClass() ? res => { const s = store.get(); PAPERS.going(s, test, res); s.here = 'lesson/' + L.id; store.set(s); } : null;
        runner(run, items, { mode: 'test', labels: L.level === 'Beginner', track: L.track, onStep, onDone: results });
      };
    }
    function results(res, left) {                           // left: listening questions that were left out of this test
      const wsum = res.reduce((a, r) => a + (r.weight || 1), 0);
      const pct = Math.round((res.reduce((a, r) => a + r.score * (r.weight || 1), 0) / wsum) * 100), g = grade(pct);
      const s = store.get();
      s.progress = s.progress || {};
      const old = s.progress[L.id] || { best: 0, attempts: 0 };
      const days = [...new Set([...(old.days || []), ...(pct >= PASS ? [TUTOR.today()] : [])])];
      const t = TUTOR.today(), was = isMastered(old), aBefore = aDaysOf(old);
      const aDays = [...new Set([...aBefore, ...(pct >= 90 ? [t] : [])])].sort().slice(-30);
      const now = { best: Math.max(old.best, pct), last: pct, attempts: old.attempts + 1, date: t, days, aDays };
      if (was || isMastered(now)) now.mastered = true;
      // whether the best score was reached with listening questions left out; the same score on the whole test clears that
      const out = !old.attempts || pct > old.best ? left : pct === old.best ? Math.min(left, old.left || 0) : old.left;
      if (out) now.left = out;
      s.progress[L.id] = now;
      (s.history = s.history || []).push({ d: t, id: L.id, pct, ...(left ? { left } : {}) });
      if (s.history.length > 600) s.history = s.history.slice(-600);
      PAPERS.save(s, { d: t, id: L.id, pct, ...(left ? { left } : {}) }, res);
      store.set(s);
      TUTOR.planDone('lesson:' + L.track);
      const masteryNote = now.mastered ? (was ? '★ <b>Mastered</b> — already earned with an A on two days in a row.' : '★ <b>Mastered</b> — an A on two days in a row.')
        : pct >= 90 ? (aBefore.includes(t) ? 'That\'s another A today. Score an A again <b>tomorrow</b> to mark it <b>mastered</b>.' : 'That\'s an A. Score an A again <b>tomorrow</b> to mark it <b>mastered</b>: skills that survive a night\'s sleep are the ones that last.')
        : pct >= PASS ? 'Passed. To mark it <b>mastered</b>, score an A (90% or better) on two days in a row.' : '';

      const work = [];
      res.forEach(r => {
        if (r.kind === 'mc' && r.score < 1) work.push(`<b>${r.label}</b> You answered “${r.chosen}”; the answer is “${r.correct}”. ${r.explain}`);
        if (r.kind === 'play' && r.misses.length) {
          const tally = {};
          r.misses.forEach(m => { const k = m.text || `${m.want} (you played ${m.got})`; tally[k] = (tally[k] || 0) + 1; });
          work.push(`<b>${r.label}:</b> missed ` + Object.entries(tally).map(([k, c]) => k + (c > 1 ? ` ×${c}` : '')).join(', ') + '.');
        } else if (r.kind === 'play' && r.score < 1) work.push(`<b>${r.label}:</b> not completed cleanly.`);
      });
      const after = inClass() ? LESSONS.filter(l => l.track === L.track && (pickOf(L.track) ? available(l) : true)) : list;
      const nextL = OPEN(L.track) ? undefined : after[after.indexOf(L) + 1], nextN = nextL ? list.indexOf(nextL) + 1 : 0;
      const verdict = { A: 'Excellent — you own this material.', B: 'Good work. A little polish and it\'s an A.', C: 'Passed. Review the points below before moving on.', D: 'Almost there, but not a pass yet — repeat the practice section, then retake.', F: 'Not yet. Go back through Learn and Practice; this takes repetition, not talent.' }[g];
      stage().innerHTML = `<div class="result"><h2>Your grade</h2><div class="grade g${g}">${g}</div><div class="pct">${pct}%</div><p>${verdict}</p>${left ? `<p>👂 ${leftOut(left)} ${left === 1 ? 'was' : 'were'} left out, so this grade doesn't cover ${left === 1 ? 'it' : 'them'}.</p>` : ''}${masteryNote ? `<p>${masteryNote}</p>` : ''}
        <p class="scale">A 90–100 · B 80–89 · C 70–79 · D 60–69 · F below 60</p>
        <table class="plain"><tr><th>#</th><th>Question</th><th>Score</th></tr>${res.map((r, k) => `<tr><td>${k + 1}</td><td>${r.label.length > 70 ? r.label.slice(0, 68) + '…' : r.label}</td><td>${Math.round(r.score * 100)}%</td></tr>`).join('')}</table></div>
        <p class="muted small" style="text-align:center">To go over this test again later, see “Recent tests” under <a href="#/progress">📈 Progress</a>.${inClass() ? ' Your teacher can see it too.' : ''}</p>
        ${work.length ? `<div class="work"><h3>What to work on</h3><ul>${work.map(w => `<li>${w}</li>`).join('')}</ul></div>` : ''}
        <div class="row" style="justify-content:center"><button class="btn ghost" id="retake">↻ Retake test</button><button class="btn ghost" id="review">Review lesson</button><a class="btn ghost" href="#/practice/${L.track}/${L.id}">🎲 Practice room</a>
        ${!nextL ? `<a class="btn" href="#/track/${L.track}">Back to all lessons</a>` : passed(L.id) || anyOrder(L.track) ? `<a class="btn" href="#/lesson/${nextL.id}">Next lesson: ${nextL.title} →</a>` : ''}</div>
        ${nextL ? `<p class="muted" style="text-align:center;margin-top:14px">${pct >= PASS ? (old.best >= PASS ? '' : `🔓 Lesson ${nextN}, “${nextL.title}”, is now ${anyOrder(L.track) ? 'next' : 'unlocked'}.`) : passed(L.id) ? `This attempt was below ${PASS}%, but your earlier pass (${old.best}%) keeps the next lesson open.` : anyOrder(L.track) ? `Try this one again whenever you are ready.` : `🔒 Lesson ${nextN} stays locked until you score ${PASS}% or better here — you need ${PASS - pct} more point${PASS - pct === 1 ? '' : 's'}.`}</p>` : ''}`;
      $('#retake').onclick = testIntro;
      $('#review').onclick = () => { step = 1; show(); };
    }

    document.querySelectorAll('.steps button').forEach(b => (b.onclick = () => { step = +b.dataset.k; show(); }));
    $('#prev').onclick = () => { step = Math.max(0, step - 1); show(); };
    $('#next').onclick = () => { step = Math.min(3, step + 1); show(); };
    show();
  }

  // The practice room's front door: every course it has exercises for, the ones somebody is learning first.
  function viewPracticeRooms() {
    crumbs([['Home', '#/'], ['Practice room']]);
    const st = store.get(), prog = st.progress || {}, open = TRACKS.filter(mayUse), sets = st.practice || {}, last = st.lastTrack;
    const mine = open.filter(t => t === last || sets[t] || LESSONS.some(l => l.track === t && prog[l.id])).sort((a, b) => (b === last) - (a === last)), rest = open.filter(t => !mine.includes(t));
    const WHAT = { reading: 'Note naming, rhythms to tap, sight-reading and placing notes on the staff.', ear: 'Listening drills, phrases to name by ear and rhythms to tap back.', theory: 'Quizzes, listening and freshly made questions.', perform: 'Listening to performances, and questions about practice, stage and audition.' };
    const what = t => WHAT[t] || (INSTRUMENTS.of(t).rhythmOnly ? 'New rhythms to read and play with the metronome.' : 'New melodies, sight-reading, technique, ear training and making up your own.');
    const card = t => `<a class="card" href="#/practice/${t}"><span class="icon">${TR[t].icon}</span><h2>${TR[t].name}</h2><p>${what(t)}${+sets[t] ? ` <span class="muted">${+sets[t]} set${+sets[t] === 1 ? '' : 's'} done.</span>` : ''}</p></a>`;
    const group = (name, ts) => (ts.length ? `<h2 class="famhead">${name}</h2><div class="cards">${ts.map(card).join('')}</div>` : '');
    app().innerHTML = `<section class="hero"><h1>🎲 Practice room</h1><p>Choose what to practise. The exercises are new every time and fit the lessons you have reached. Nothing here affects your grades.</p>
      ${group('What you are learning', mine)}${group('For every instrument', rest.filter(t => NAMING.includes(t)))}${group('Instruments', rest.filter(t => !NAMING.includes(t)))}</section>`;
  }
  // Practice room: generated material, never the same twice. Nothing here affects grades or unlocks.
  function viewPractice(track, lid, auto) {
    const T = TR[track], list = LESSONS.filter(l => l.track === track), open = OPEN(track);
    const units = [...new Set(list.filter(l => (pickOf(track) ? available(l) : l.part === 0 && !blocker(l))).map(l => l.unit))];
    const from = lid && list.find(l => l.id === lid);
    const upTo = teaching() ? (nextOf(list, list) || {}).unit : 0;      // every unit is open to a teacher: start where they are, not at the hardest
    const taken = open ? TUTOR.taken(track) : [];      // an open course has no “up to”: the exercises come from one lesson, or from all that somebody has taken
    let unit = from && units.includes(from.unit) ? from.unit : open ? (taken.length > 1 ? taken : taken[0] || units[0]) : upTo || units[units.length - 1];
    crumbs([['Home', '#/'], ['Practice room', '#/practice'], [T.name]]);
    const saved = () => ((store.get().tunes || {})[track] || []);
    app().innerHTML = `<h1>🎲 ${T.name} practice room</h1>
      <p class="muted">Fresh material every time you press a button — ${open ? 'questions on the lessons you choose here, and performances to listen to. Nothing here affects your grades,' : 'new melodies, rhythms, drills and questions, built from what you have covered. Nothing here affects your grades or unlocks,'} so repeat as often as you like. <a href="#/track/${track}">${T.name} lessons</a></p>
      <p><label>${open ? 'Practise' : 'Practise up to'}: <select id="unit" class="sel">${taken.length > 1 ? `<option value="taken" ${unit === taken ? 'selected' : ''}>The ${taken.length} lessons you have taken</option>` : ''}${units.map(u => `<option value="${u}" ${u === unit ? 'selected' : ''}>${open ? 'Lesson' : 'Unit'} ${u} — ${C.gen.unitTitle(track, u)}</option>`).join('')}</select></label>
        <span class="muted" id="pstat"></span></p>
      <div class="cards ptypes" id="types"></div>
      <div id="room"></div>
      <details class="stage" style="margin-top:22px" id="imp"><summary><b>Import a tune (ABC notation)</b> — thousands of free folk and classical melodies are published this way</summary>
        <p class="muted">ABC is a plain-text way of writing a melody. Sites such as abcnotation.com and thesession.org hold large free collections: copy a tune's ABC text, paste it here, and it becomes a graded exercise${INSTRUMENTS.of(track).fretted ? ' in tab' : ''}. The importer handles single-line melodies, including repeats, first and second endings, ties and triplets.</p>
        <textarea id="abc" aria-label="Tune in ABC notation" rows="8" spellcheck="false" autocapitalize="off" placeholder="Paste ABC notation here"></textarea>
        <div class="row"><button class="btn" id="load">Load this tune</button><button class="btn ghost" id="sample">Try a sample</button></div>
        <p id="abcmsg" class="muted"></p><div class="row" id="savedtunes"></div></details>`;
    const stat = () => { const n = ((store.get().practice || {})[track] || 0); $('#pstat').textContent = n ? ` · ${n} practice set${n === 1 ? '' : 's'} completed` : ''; };
    function begin(label, make, again, planKey) {
      let items;
      try { items = make(); } catch (err) { $('#room').innerHTML = `<div class="fb bad">${err.message}</div>`; return; }
      $('#room').innerHTML = `<div class="stage" style="margin-top:18px"><h2>${label}</h2><div id="run"></div></div>`;
      runner($('#run'), items, { mode: 'practice', labels: true, track, onDone: res => {
        if (planKey) TUTOR.planDone(planKey + ':' + track);
        const got = res.filter(Boolean), pct = got.length ? Math.round((got.reduce((a, r) => a + r.score, 0) / got.length) * 100) : null;
        const st = store.get(); st.practice = { ...(st.practice || {}), [track]: ((st.practice || {})[track] || 0) + 1 }; store.set(st); stat();
        $('#run').innerHTML = `<div class="fb good">Set complete${pct == null ? '' : ` — <b>${pct}%</b> (${grade(pct)})`}. This is practice only; it isn't recorded as a grade.</div>
          <div class="row"><button class="btn" id="more">🎲 Another set like this</button><button class="btn ghost" id="other">Choose something else</button></div>`;
        $('#more').onclick = again;
        $('#other').onclick = () => { $('#room').innerHTML = ''; window.scrollTo(0, 0); };
      } });
      $('#room').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function draw() {
      const types = PRACTICE.types(track, unit);
      $('#types').innerHTML = types.map(t => `<button class="card ptype" data-k="${t.key}"><b>${t.label}</b><p>${t.desc}</p></button>`).join('');
      $('#types').querySelectorAll('.ptype').forEach(b => (b.onclick = () => { const t = types.find(x => x.key === b.dataset.k), go = () => begin(t.label, t.make, go, t.key); go(); }));
    }
    function drawSaved() {
      $('#savedtunes').innerHTML = saved().map((t, k) => `<button class="btn ghost" data-k="${k}">♪ ${escHtml(t.title)}</button>`).join('');
      $('#savedtunes').querySelectorAll('button').forEach(b => (b.onclick = () => { $('#abc').value = saved()[b.dataset.k].abc; $('#load').click(); }));
    }
    $('#unit').onchange = e => { unit = e.target.value === 'taken' ? taken : +e.target.value; draw(); };
    $('#sample').onclick = () => { $('#abc').value = PRACTICE.SAMPLE; $('#load').click(); };
    // Safari on an iPhone can paste a tune as a web address (%20 for a space), though the proper text is on the clipboard too: take that.
    $('#abc').onpaste = e => {
      const d = e.clipboardData, box = $('#abc'), text = d && d.getData('text/plain');
      if (!text || !(d.getData('text/uri-list') || PRACTICE.coded(text))) return;
      e.preventDefault(); box.setRangeText(PRACTICE.readable(text), box.selectionStart, box.selectionEnd, 'end');
    };
    $('#abc').oninput = () => { const v = $('#abc').value; if (!PRACTICE.coded(v)) return; $('#abc').value = PRACTICE.readable(v); $('#abcmsg').textContent = 'The tune was pasted in the form of a web address. It has been put back into ABC notation.'; };
    $('#load').onclick = () => {
      const text = PRACTICE.readable($('#abc').value), msg = $('#abcmsg'); $('#abc').value = text;
      try {
        const t = PRACTICE.fromAbc(track, text);
        msg.textContent = `Loaded “${t.title}”.${t.more ? ` The text has ${t.more} more tune${t.more === 1 ? '' : 's'}: paste each one by itself.` : ''}`;
        const second = [...text.matchAll(/^X:/gm)][1], own = second ? text.slice(0, second.index).trim() : text;      // only the tune that was loaded is kept: a pasted tune book can be larger than all progress may be
        if (own.length > 30000) throw new Error(`“${t.title}” is too long to be kept.`);
        if (text !== PRACTICE.SAMPLE) { const st = store.get(), all = { ...(st.tunes || {}) }; all[track] = [{ title: t.title, abc: own }, ...(all[track] || []).filter(x => x.abc !== own)].slice(0, 20); st.tunes = all; store.set(st); drawSaved(); }
        const go = () => begin(t.title, () => PRACTICE.fromAbc(track, text).items, go); go();
      } catch (err) { msg.textContent = err.message; }
    };
    draw(); drawSaved(); stat();
    store.set({ ...store.get(), lastTrack: track });
    if (auto) { const b = $(`.ptype[data-k="${auto}"]`); if (b) b.click(); }
  }

  // Repertoire: complete pieces to learn and keep, outside the lesson sequence.
  function viewRepertoire(track, key) {
    const T = TR[track], list = PRACTICE.repertoire(track), best = (store.get().rep || {})[track] || {};
    store.set({ ...store.get(), lastTrack: track });
    const LV = ['', 'Easier', 'Moderate', 'Harder'];
    if (!key || !list.find(p => p.key === key)) {
      crumbs([['Home', '#/'], [T.name, '#/track/' + track], ['Repertoire']]);
      app().innerHTML = `<h1>🎼 ${T.name} repertoire</h1>
        <p class="muted">Complete pieces to learn and keep, open at any time. ${track === 'piano' ? 'Each has the melody, a left-hand part and both hands together.' : INSTRUMENTS.of(track).fretted ? 'Each has the melody in tab, its chords, and a strum-along.' : INSTRUMENTS.of(track).rhythmOnly ? 'For each one you play the rhythm of the melody with the metronome.' : INSTRUMENTS.has(track) && INSTRUMENTS.of(track).single ? 'Each is the melody, phrase by phrase and then complete, moved into the instrument\'s range where needed.' : 'For each one you tap the rhythm, then read the notes.'} Nothing here affects lesson grades.</p>
        ${[1, 2, 3].map(lv => { const ps = list.filter(p => p.lvl === lv); return ps.length ? `<div class="level"><h2>${LV[lv]}</h2>${ps.map(p => `<a class="lrow" href="#/repertoire/${track}/${p.key}"><span class="num">♪</span><span class="t"><b>${p.name}</b><span>${p.by}${p.chords ? ' · chords ' + p.chords : ''}</span></span>${best[p.key] != null ? `<span class="badge g${grade(best[p.key])}" title="Best run">${best[p.key]}%</span>` : ''}</a>`).join('')}</div>` : ''; }).join('')}`;
      return;
    }
    const P = list.find(p => p.key === key);
    crumbs([['Home', '#/'], [T.name, '#/track/' + track], ['Repertoire', '#/repertoire/' + track], [P.name]]);
    app().innerHTML = `<h1>${P.name}</h1><p class="muted">${P.by}${P.chords ? ` · chords: ${P.chords}` : ''}</p><div class="stage"><div id="run"></div></div>`;
    runner($('#run'), PRACTICE.repItems(track, key), { mode: 'practice', labels: true, track, onDone: res => {
      const got = res.filter(Boolean), pct = got.length ? Math.round((got.reduce((a, r) => a + r.score, 0) / got.length) * 100) : null;
      if (pct != null) { const st = store.get(), rep = { ...(st.rep || {}) }; rep[track] = { ...(rep[track] || {}), [key]: Math.max((rep[track] || {})[key] || 0, pct) }; st.rep = rep; store.set(st); }
      $('#run').innerHTML = `<div class="fb good">Finished${pct == null ? '' : ` — <b>${pct}%</b> across the steps`}. A piece is yours when you can play it three days running without the notation.</div>
        <div class="row"><a class="btn" href="#/repertoire/${track}">More pieces</a><button class="btn ghost" id="again">↻ Play it again</button></div>`;
      $('#again').onclick = () => viewRepertoire(track, key);
    } });
  }

  // Daily review: weak spots that are due, plus spaced material from earlier units.
  function viewReview(track) {
    const T = TR[track];
    crumbs([['Home', '#/'], [T.name, '#/track/' + track], ['Review']]);
    store.set({ ...store.get(), lastTrack: track });
    const weak = TUTOR.weak(track), due = TUTOR.due(track), tm = TUTOR.timing(track);
    const when = r => (r.due <= TUTOR.today() ? '<b>due now</b>' : 'next on ' + r.due);
    app().innerHTML = `<h1>🔁 ${T.name} review</h1>
      <p class="muted">A short session built from what you have got wrong and from ${OPEN(track) ? 'the lessons you have taken' : 'earlier units'}. Anything you miss comes back the next day; each time you get it right the gap doubles (1, 2, 4, 8, 16 days) until it is retired.</p>
      <div class="row"><button class="btn" id="startrev">Start today's review${due.length ? ` — ${due.length} weak spot${due.length === 1 ? '' : 's'} due` : ''}</button>${TUTOR.reviewedToday(track) ? '<span class="muted" style="align-self:center">✓ Already done today — you can still run it again.</span>' : ''}</div>
      <div id="room"></div>
      <div class="stage" style="margin-top:20px"><h2>Your weak spots</h2>
        ${tm && tm.n >= 3 && Math.abs(tm.bias) >= 40 ? `<p>Timing tendency: you usually play <b>${tm.bias > 0 ? 'late (dragging)' : 'early (rushing)'}</b>, about ${Math.abs(tm.bias)} ms ${tm.bias > 0 ? 'behind' : 'ahead of'} the click. ${tm.bias > 0 ? 'If that feels wrong, run “Calibrate timing” in any metronome exercise.' : 'Count out loud and wait for each click.'}</p>` : ''}
        ${weak.length ? `<table class="plain"><tr><th>What</th><th>Missed</th><th>Right since</th><th>Review</th></tr>${weak.slice(0, 25).map(r => `<tr><td>${r.label.length > 80 ? r.label.slice(0, 78) + '…' : r.label}</td><td>${r.miss}×</td><td>${r.hit}×</td><td>${when(r)}</td></tr>`).join('')}</table>${weak.length > 25 ? `<p class="muted">…and ${weak.length - 25} more.</p>` : ''}`
          : '<p class="muted">Nothing recorded yet. As you work through lessons and the practice room, every missed note, chord, rhythm and question is collected here.</p>'}</div>`;
    $('#startrev').onclick = () => {
      const rv = TUTOR.review(track);
      $('#room').innerHTML = `<div class="stage" style="margin-top:18px"><h2>Today's review</h2><div id="run"></div></div>`;
      runner($('#run'), rv.items, { mode: 'practice', labels: false, track, onDone: res => {
        TUTOR.reviewDone(track);
        const got = res.filter(Boolean), pct = got.length ? Math.round((got.reduce((a, r) => a + r.score, 0) / got.length) * 100) : null;
        $('#run').innerHTML = `<div class="fb good">Review complete${pct == null ? '' : ` — <b>${pct}%</b>`}. What you got right has been pushed further into the future; what you missed will be back tomorrow.</div>
          <div class="row"><a class="btn" href="#/">Back to today's plan</a><a class="btn ghost" href="#/track/${track}">Lessons</a></div>`;
      } });
      $('#room').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }

  function viewInput() {
    crumbs([['Home', '#/'], ['Input']]);
    const st = store.get();
    // The microphone comes first where a keyboard can't be connected (every browser on an iPhone or iPad).
    const noMidi = !Sound.midiSupported(), box = html => `<div class="stage" style="margin-bottom:16px">${html}</div>`;
    const mic = box(`<h2>🎤 Microphone</h2>
        <p>Works with every instrument. Put the phone, tablet or computer close to it, no further than an arm's length, and keep the room quiet. With a digital piano, lay it <b>right beside the loudspeaker</b>: that helps more than turning the piano up.</p>
        <div class="row"><button class="btn" id="mictest">Test the microphone</button><span id="micmsg" class="muted" role="status" style="align-self:center"></span></div>
        <div class="meter"><i id="meterbar"></i></div><p class="muted">Level <span id="hear"></span></p>
        <p class="muted">Play a note and let it ring. The bar should move to about half way, and the name of the note should appear. Many phones have a quiet microphone; the app turns it up by itself as soon as it has heard a note.</p>
        <label class="chk">Input boost <input type="range" id="boost" min="1" max="12" step="0.5" value="${+st.boost || 1}"> <span id="boostv">×${+st.boost || 1}</span></label>
        <p class="muted">Raise this only if the bar still hardly moves. If the bar stays pinned at the end, lower it.</p>`);
    const midi = box(`<h2>🎹 Keyboard or digital piano over USB (MIDI)</h2>
        <p>Connect the instrument's <b>USB “to host”</b> port to this computer (a USB-B to USB-C cable, or an adapter). The keyboard then sends the exact keys you press — every note, chords, which note is lowest, and precise timing — with no microphone involved, even with headphones on.</p>
        <p class="muted">${noMidi ? '<b>This browser can\'t do that.</b> It needs Chrome, Edge or Firefox on a computer, or Chrome on an Android device. On an iPhone or iPad, use the microphone.' : 'The browser asks for permission once.'}</p>
        <div class="row" ${noMidi ? 'hidden' : ''}><button class="btn" id="midibtn">Connect MIDI keyboard</button><span id="midimsg" class="muted" style="align-self:center"></span></div>
        <p ${noMidi ? 'hidden' : ''}>Last key received: <b id="lastnote">—</b> <span class="muted">(press any key on the instrument to test)</span></p>`);
    const usb = box(`<h2>🎸 Guitar (or any instrument) through a USB audio input</h2>
        <p>A guitar can't plug straight into a USB-C port — it needs something that turns its signal into digital audio: a <b>USB audio interface</b>, a <b>USB guitar cable</b>, or an amp or multi-effects unit with USB output. Once that is plugged in, pick it below and the app listens to that input instead of the microphone. A direct signal is cleaner than a microphone and ignores room noise and the metronome.</p>
        <div class="row"><button class="btn" id="scan">Show audio inputs</button>
          <select id="devs" class="sel" aria-label="Audio input" hidden></select><button class="btn ghost" id="testin" hidden>Test this input</button></div>
        <p id="inmsg" class="muted"></p>
        <p class="muted">The level under “Microphone” shows this input too. If it hardly moves, raise the gain on the interface first.</p>`);
    app().innerHTML = `<h1>🔌 How the app hears you</h1>
      <p class="muted">There are ${noMidi ? 'two' : 'three'} ways to play into the lessons. Use whichever fits your instrument; the on-screen keys and fretboard always work too.</p>${noMidi ? mic + usb + midi : midi + mic + usb}`;
    const msg = $('#midimsg'), showMidi = () => { const n = Sound.midiInputs(); msg.textContent = n.length ? `Connected: ${n.join(', ')}` : (store.get().midi ? 'MIDI is on, but no keyboard is plugged in yet — connect one and it will appear here.' : ''); };
    inputPageRefresh = showMidi;
    showMidi();
    $('#midibtn').onclick = async () => {
      try { await Sound.enableMidi(); store.set({ ...store.get(), midi: true }); showMidi(); if (!Sound.midiInputs().length) msg.textContent = 'MIDI is on, but no keyboard was found. Check the cable and that the instrument is switched on.'; }
      catch (err) { msg.textContent = `Couldn't start MIDI: ${err.message || err.name}`; }
    };
    const devs = $('#devs'), inmsg = $('#inmsg');
    async function fill() {
      const list = await Sound.listInputs(), cur = store.get().audioIn || '';
      devs.innerHTML = `<option value="">System default input</option>` + list.filter(d => d.deviceId && d.deviceId !== 'default').map(d => `<option value="${d.deviceId}" ${d.deviceId === cur ? 'selected' : ''}>${d.label || 'Audio input'}</option>`).join('');
      devs.hidden = false; $('#testin').hidden = false;
      inmsg.textContent = `${list.length} audio input${list.length === 1 ? '' : 's'} found. Your choice is remembered and used by the “Turn on microphone” button in every lesson.`;
    }
    const listen = async () => {
      Sound.stopMic();
      try { await startAudio(); await fill(); inmsg.textContent = `Listening to: ${Sound.inputLabel}.` + (Sound.fellBack ? ' (The saved device was not found, so the default is being used.)' : ''); Sound.fellBack = false; }
      catch (err) { inmsg.textContent = `Couldn't open the audio input. ${Sound.whyNot(err)}`; }
    };
    // The check comes first; what hardly anybody needs is at the end.
    const check = document.createElement('div'), extra = document.createElement('div');
    check.id = 'setupbox'; app().querySelector('h1').after(check);
    extra.innerHTML = '<div id="reportbox"></div>'; app().append(extra);
    EXTRAS.setupCheck($('#setupbox'), startAudio); EXTRAS.reports($('#reportbox'));
    const snd = document.createElement('div');
    snd.className = 'stage'; snd.style.marginBottom = '16px';
    snd.innerHTML = `<h2>🔊 Demonstration sounds</h2><label class="chk"><input type="checkbox" id="usesamp" ${store.get().samples !== false ? 'checked' : ''}> Use recorded instrument sounds</label><p class="muted">Recordings of real instruments are used for “hear it” and play-along. Untick to use the simpler built-in sounds (they need no files and start instantly).</p>`;
    extra.prepend(snd);
    $('#usesamp').onchange = e => { store.set({ ...store.get(), samples: e.target.checked }); Sound.samples = e.target.checked; };
    $('#scan').onclick = listen;
    $('#mictest').onclick = async () => { await listen(); $('#micmsg').textContent = Sound.micOn() ? 'Listening. Play a note.' : inmsg.textContent; };
    $('#testin').onclick = listen;
    devs.onchange = () => { store.set({ ...store.get(), audioIn: devs.value }); listen(); };
    $('#boost').oninput = e => { const v = +e.target.value; $('#boostv').textContent = '×' + v; Sound.setBoost(v); store.set({ ...store.get(), boost: v }); };
    Sound.onLive = info => { const h = document.getElementById('hear'); if (h && info && info.midi) h.textContent = `— hearing ${M.midiName(info.midi)}${Sound.auto > 1.5 ? ` (a quiet microphone, turned up ${Math.round(Sound.auto)} times)` : ''}`; };
    clearInterval(demoTimer);
    demoTimer = setInterval(() => { const b = document.getElementById('meterbar'); if (!b) return clearInterval(demoTimer); b.style.width = Math.min(100, Math.round(Math.sqrt(Sound.level) * 220)) + '%'; }, 60);
  }

  // ---------- lesson videos, played in the page ----------
  // Nothing is fetched from YouTube until the student presses play: then the card becomes YouTube's privacy-enhanced
  // player (youtube-nocookie.com), which sets no tracking cookies until the video is played.
  // "Full screen" enlarges the player box (starting the video if needed). iPhones can't make a page element full
  // screen, so there the link is hidden and YouTube's own full-screen button does the job.
  const canFull = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  // Under every video: its title and creator, and a link to it on YouTube. Videos are only ever played in YouTube's
  // own player, as YouTube's terms allow; they belong to their creators and are never copied into the app.
  // Lessons name no schools: where the title or the creator would, the full credit is on the About page (v.about, js/videos.js).
  const videoCredit = v => {
    const by = v.channel && v.channel !== 'YouTube' ? ` by ${escHtml(v.channel)}` : '', full = v.about ? ` · <a href="${EDITION.about('v-' + v.id)}" target="_blank" rel="noopener">full credit</a>` : '';
    return `<p class="credit">Video: “${escHtml(v.title)}”${by} · <a href="https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}" target="_blank" rel="noopener">watch on YouTube</a>${full} · © its creator, played with YouTube's player</p>`;
  };
  const videoPlayer = v => `<div class="vplayer" data-vid="${escHtml(v.id)}" data-title="${escHtml(v.title)}"><button class="vstart" type="button" aria-label="Play the video: ${escHtml(v.title)}">
      <span class="vplay" aria-hidden="true">▶</span><span class="vtext"><b>${escHtml(v.title)}</b><span>${v.channel ? escHtml(v.channel) + ' · ' : ''}${escHtml(v.length)}</span></span></button></div>
    ${videoCredit(v)}
    ${canFull() ? '<p class="small"><button class="vfull" type="button">⛶ Full screen</button></p>' : ''}`;
  function startVideo(box) {
    const id = box.dataset.vid;
    if (box.classList.contains('on') || !/^[\w-]{11}$/.test(id)) return;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`;
    f.title = box.dataset.title || 'Lesson video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(f);
    box.classList.add('on');
  }
  document.addEventListener('click', e => {
    const start = e.target.closest('.vstart');
    if (start) return startVideo(start.closest('.vplayer'));
    const full = e.target.closest('.vfull');
    if (!full) return;
    const box = full.closest('.vwrap')?.querySelector('.vplayer');
    if (!box) return;
    startVideo(box);
    const go = box.requestFullscreen || box.webkitRequestFullscreen;
    if (go) Promise.resolve(go.call(box)).catch(() => {});
  });

  // ---------- sign in / create a profile ----------
  const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function showWho() {
    const el = $('#who'), me = ACCOUNT.current();
    if (!el) return;
    el.innerHTML = !me ? '' : me.role === 'admin' ? `<b>Admin</b> · <a href="#/" id="signout">Sign out</a>`
      : `${me.first ? '<span class="hi">Hi, </span>' : ''}<a href="#/profile" title="Your profile${me.role === 'teacher' ? ', invite link and students' : ''}"><b>${escHtml(me.first || 'Profile')}</b></a>${me.role === 'teacher' ? ' · <a href="#/teacher">My classes</a>' : ''}${ACCOUNT.alone() ? '' : ' · <a href="#/" id="signout">Sign out</a>'}`;
    LOOK.show(LOOK.mine());                                                // their own colours; the standard ones when nobody is signed in
    document.body.classList.toggle('signedout', !me);
    document.body.classList.toggle('adminmode', !!me && me.role === 'admin');
    const help = document.getElementById('helplink');                       // the guide for this person's role
    if (help) help.href = EDITION.help(me && me.role);
    brandSchool();
    if ($('#signout')) $('#signout').onclick = async e => { e.preventDefault(); try { await ACCOUNT.signOut().catch(err => { if (err.unsaved && confirm(err.message + '\n\nSign out all the same? That practice is lost then.')) return ACCOUNT.signOut({ anyway: true }); throw err; }); } catch (err) { if (!err.unsaved) alert(err.message || String(err)); return; } location.hash = '#/'; route(); };
  }
  // An installation for one person just opens. (answer: { one: true } from the first page, if no installer has asked, or { link } from the private link)
  let openings = 0;                                              // two can overlap (the address changes while the page is still opening): only the latest may change the page
  async function viewOpening(answer) {
    const my = ++openings;
    if (answer && answer.link) history.replaceState(null, '', '#/');           // (it need not stay in this device's history)
    crumbs([]); app().innerHTML = `<section class="hero login"><h1>${EDITION.name}</h1><p>Opening…</p></section>`;
    try {
      await ACCOUNT.openHere(answer);
      if (my !== openings) return;
      if (!ACCOUNT.current()) throw new Error('This browser doesn\'t keep cookies for OpenEtude, and it needs one to know that it is you. Allow cookies for this page, then try again.');
    } catch (err) {
      if (my !== openings) return;
      app().innerHTML = `<section class="hero login"><h1>${EDITION.name}</h1><div class="fb bad">${escHtml(err instanceof TypeError ? 'OpenEtude does not answer. Is it running on its computer? Then try again.' : err.message || String(err))}</div><p><button class="btn" id="again">Try again</button></p></section>`;
      $('#again').onclick = () => viewOpening(answer); return;
    }
    showWho(); route();
  }
  let several = false;                                           // chosen on that first page, until the first profile is made
  function viewAsk() {
    crumbs([]);
    app().innerHTML = `<section class="hero login"><p class="schoolname">${escHtml(EDITION.name)}</p><h1>Welcome!</h1>
      <form class="stage loginform" id="askf"><label class="chk" style="align-items:flex-start"><input type="checkbox" id="askmany" style="margin-top:4px"> <span>Check this box for a multi-person installation. If selected, each person will need to create their own account when they log in the first time.</span></label>
        <p class="muted small">If you leave the box empty, OpenEtude simply opens on this computer, without a login. Anybody who uses this computer can open it then. There are no accounts and no passwords.</p>
        <button class="btn" type="submit">Continue</button></form></section>`;
    $('#askf').onsubmit = e => { e.preventDefault(); if (!$('#askmany').checked) return viewOpening({ one: true }); several = true; viewLogin('up'); };
  }
  function viewLogin(mode, invite) {
    if (ACCOUNT.one() === 'ask' && !several && mode !== 'in') return viewAsk();      // ('in': the admin account, or somebody who has a profile)
    if (ACCOUNT.one() === 'away') {                                               // for one person, on a device that has not opened the private link
      crumbs([]); app().innerHTML = `<section class="hero login"><h1>${EDITION.name}</h1><p>This OpenEtude is for one person. To use it on this device, open the private link here. The control panel shows it, on the computer OpenEtude is installed on: <b>Phones, backups and settings</b>. You can also point this device's camera at the code there.</p></section>`;
      return;
    }
    const people = ACCOUNT.list(), room = ACCOUNT.classroom(), fresh = ACCOUNT.home() && ACCOUNT.onThisComputer() && !people.length;      // fresh: just installed, so there is no profile to sign in with
    if (!room) invite = null;                                    // (invites are for schools)
    const teacher = invite ? ACCOUNT.teacherByInvite(invite) : null;
    mode = mode || ((people.length || room || ACCOUNT.checked()) && !invite && !fresh ? 'in' : 'up');
    crumbs([]);
    if (DB.state().unreached) {                                  // the classroom edition's server doesn't answer: nothing to sign in to
      app().innerHTML = `<section class="hero login"><h1>${EDITION.name}</h1><p>${EDITION.unreachable}</p><p><button class="btn" id="again">Try again</button></p></section>`;
      $('#again').onclick = () => location.reload();
      return;
    }
    if (mode === 'up' && (room ? !teacher : !ACCOUNT.mayJoin())) mode = 'in';               // the classroom copy: new profiles only through an invite; at home not from the internet
    let up = mode === 'up';
    // The classroom copy before it is set up: say how to start.
    if (room && !ACCOUNT.hasAdmin()) {
      app().innerHTML = `<section class="hero login"><h1>${EDITION.name}</h1><p>This copy has not been set up yet. Set-up creates the admin account, chooses how people sign in (the school's Google or Microsoft accounts, or passwords) and can import the school roster. It asks for the set-up code shown in the window where OpenEtude is running. If OpenEtude was installed on Windows, the Start menu shows it: “Show the set-up code”.</p>
        <p><a class="btn" href="#/setup">Set up</a></p></section>`;
      return;
    }
    const sso = room ? ACCOUNT.providers() : [], pw = ACCOUNT.passwordsOn();
    if (room && up && teacher && !pw) up = false;                  // joining with a school account only
    const sup = ACCOUNT.school().support, help = sup ? ` If you need help, email <a href="mailto:${escHtml(sup)}?subject=${encodeURIComponent('OpenEtude sign-in')}">${escHtml(sup)}</a>.` : ' If you need help, ask your teacher.';
    const why = { 'not-found': 'Account not found. Make sure you signed in with your school account.' + help, domain: 'Account not found. Please sign in with your school account.' + help, expired: 'The sign-in took too long or was interrupted. Please try again.', cancelled: 'Sign-in was cancelled.', untrusted: 'The sign-in could not be checked. Please try again, and tell your teacher if it keeps happening.', 'no-email': 'Sign-in could not be completed: your account did not share a verified email address.' + help, failed: 'The sign-in service could not be reached. Please try again later.' + help }[signinError] || '';
    signinError = '';
    const ssoButtons = sso.length ? `<div class="ssobtns">${sso.map(p => `<a class="btn sso" href="/auth/${escHtml(p.id)}/start${teacher ? '?invite=' + encodeURIComponent(invite) : ''}">${teacher ? 'Join' : 'Sign in'} with ${escHtml(p.name)}</a>`).join('')}</div>` : '';
    const sch = ACCOUNT.school(), mailed = up && !teacher && ACCOUNT.mailOn();     // a new profile confirms its email address with a code
    app().innerHTML = `<section class="hero login">${sch.logo ? `<img class="loginlogo" src="${escHtml(sch.logo)}" alt="${escHtml(sch.name || 'School logo')}">` : ''}<p class="schoolname">${escHtml(sch.name || EDITION.name)}</p><h1>${up ? (teacher ? `Join ${escHtml(teacher.className || teacher.first + "'s class")}` : 'Create your profile') : 'Sign in'}</h1>
      ${sch.welcome && !up ? `<p class="schoolnote">${escHtml(sch.welcome)}</p>` : ''}
      ${invite && !teacher ? `<div class="fb bad">This invite link is not valid any more. Ask your teacher for a new one.</div>` : ''}
      <p>${up ? (teacher ? `Create your profile. ${escHtml(teacher.first)} will see your weekly practice summary and the answers you give in tests, and choose which courses you use.` : fresh ? 'Welcome! Make a profile to begin. Everyone at home can have one, with their own lessons, grades and practice log.' : 'Each person gets their own lessons, grades, weak spots and practice log.') : sch.welcome ? '' : 'Sign in to pick up where you left off.'}${!up && teacher ? ` Already have a profile? Sign in, and you can add it to ${escHtml(teacher.first)}'s class.` : ''}</p>
      ${why ? `<div class="fb bad">${why}</div>` : ''}${ssoButtons}
      ${room && sso.length && !up ? `<details class="pwlogin" ${pw ? '' : ''}><summary class="muted">${pw ? 'Sign in with a username and password' : 'Admin sign-in'}</summary>` : ''}
      <form class="stage loginform" id="lf" autocomplete="on">
        ${up ? '<label>First name<input id="first" name="given-name" autocomplete="given-name" maxlength="40" required></label>' : ''}
        <label>Username<input id="user" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required></label>
        <label>Password${up ? ` <small class="muted">(${ACCOUNT.passwordRule()})</small>` : ''}<input id="pass" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" required></label>
        ${up ? '<label>Password again<input id="pass2" type="password" autocomplete="new-password" required></label>' : ''}
        ${up && ACCOUNT.earlier() ? '<label class="chk" style="align-items:flex-start"><input type="checkbox" id="earlier" checked style="margin-top:4px"> <span>Take over what has been practised here so far, without an account. (Uncheck this if somebody else did that.)</span></label>' : ''}
        ${mailed ? '<label>Email address<input id="email" type="email" name="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" required></label><p class="muted small">A code is sent to it now, and again whenever you change your password or reset a forgotten one.</p><label id="codebox" hidden>Code from the email<input id="ecode" inputmode="numeric" autocomplete="one-time-code" maxlength="15" placeholder="123 456 789"></label><p class="muted small" id="coderedo" hidden><a href="#/" id="codeagain">No code, or a different address? Start again</a></p>' : ''}
        <div class="fb" id="lmsg"></div>
        <button class="btn" type="submit">${up ? (mailed ? 'Continue' : 'Create profile') : 'Sign in'}</button>
        <p class="muted">${up ? (ACCOUNT.one() === 'ask' ? '<a href="#/" id="askagain">← Back</a>' : people.length || room || ACCOUNT.checked() ? '<a href="#/" id="swap">I already have a profile</a>' : '') : room ? (teacher && pw ? `New to the class? <a href="#/" id="swap">Create your profile</a> · ` : 'New here? Open the invite link your teacher sent you. ') + 'Forgotten your password? Your teacher can reset it.' : ACCOUNT.one() === 'open' ? '<a href="#/">← Back</a>' : (ACCOUNT.mayJoin() ? '<a href="#/" id="swap">Create a new profile</a> · ' : 'New profiles are made at home, on the computer that runs OpenEtude. ') + '<a href="#/" id="forgot">Forgot password?</a>'}</p>
      </form>${room && sso.length && !up ? '</details>' : ''}
      <p class="muted small">${room ? (sch.name ? `${EDITION.name} for ${escHtml(sch.name)}.` : '') : DB.isServer() ? 'Profiles are saved on the OpenEtude computer, in its folder.' : 'Profiles are stored in this browser only.'}${room && sup && !up ? `Can't sign in? Email <a href="mailto:${escHtml(sup)}?subject=${encodeURIComponent('OpenEtude sign-in')}">${escHtml(sup)}</a>. ` : ''}${room && !pw && !up ? '' : ` Choose a password you will remember${up ? '; usernames are 3–20 letters or numbers and passwords at least 6 characters' : ''}.`} <a href="${EDITION.help()}" target="_blank" rel="noopener">Help</a></p></section>`;
    const msg = $('#lmsg'), fail = t => { msg.className = 'fb bad'; msg.textContent = t; };
    const swap = $('#swap');
    if ($('#askagain')) $('#askagain').onclick = e => { e.preventDefault(); several = false; viewAsk(); };      // (the box was ticked by mistake)
    if (swap) swap.onclick = e => { e.preventDefault(); viewLogin(up ? 'in' : 'up', invite); };
    if (loginNote) { msg.className = 'fb good'; msg.textContent = loginNote; loginNote = ''; }
    if ($('#forgot')) $('#forgot').onclick = e => { e.preventDefault(); viewAccountTool(); };
    if ($('#codeagain')) $('#codeagain').onclick = e => {           // back to the first step: another code, or another address
      e.preventDefault();
      $('#codebox').hidden = true; $('#coderedo').hidden = true; $('#ecode').required = false; $('#ecode').value = ''; $('#email').readOnly = false;
      $('#lf button[type=submit]').textContent = 'Continue'; msg.className = 'fb'; msg.textContent = ''; $('#email').focus();
    };
    $('#lf').onsubmit = async e => {
      e.preventDefault();
      const btn = $('#lf button[type=submit]');
      btn.disabled = true;
      try {
        if (up) {
          if ($('#pass').value !== $('#pass2').value) throw new Error('The two passwords are not the same.');
          if (mailed && $('#codebox').hidden) {                  // first: email the code, then ask for it
            ACCOUNT.goodPassword($('#pass').value);
            await ACCOUNT.sendCode('join', { email: $('#email').value });
            $('#codebox').hidden = false; $('#coderedo').hidden = false; $('#ecode').required = true; $('#email').readOnly = true; btn.textContent = 'Create profile';
            msg.className = 'fb good'; msg.textContent = `We sent a 9-digit code to ${$('#email').value.trim()}. It can take a minute; check the spam folder too. Enter it below.`;
            btn.disabled = false; return $('#ecode').focus();
          }
          const r = await ACCOUNT.signUp($('#first').value, $('#user').value, $('#pass').value, { invite: teacher ? invite : null, email: mailed ? $('#email').value : null, code: mailed ? $('#ecode').value : null, earlier: !!$('#earlier') && $('#earlier').checked });
          if (r.teacher && !r.teacher.first) r.teacher = null;
          welcome = r.teacher ? `Welcome to ${escHtml(r.teacher.className || r.teacher.first + "'s class")}.` : r.adopted ? 'The progress already saved on this computer has been moved into your profile.' : '';
          if (invite) history.replaceState(null, '', '#/');      // no hashchange: the welcome note must survive the route() below
        } else await ACCOUNT.signIn($('#user').value, $('#pass').value);
        if (store.get().midi && Sound.midiSupported()) Sound.enableMidi().catch(() => {});
        route();
      } catch (err) { fail(err.message || String(err)); btn.disabled = false; }
    };
    (up ? $('#first') : $('#user')).focus();
  }
  let welcome = '', loginNote = '', signinError = '';
  // Reset a forgotten password from the sign-in screen. (Deleting a profile is on the signed-in person's own profile page.)
  // On the computer running OpenEtude no proof is asked for; elsewhere (home copy) a code is emailed to the profile.
  // who: whose password (from the link in an email that the admin has sent: they have a code already, unless `fresh`).
  function viewAccountTool(who = '', fresh = false) {
    const leave = () => { if (location.hash.startsWith('#/reset')) history.replaceState(null, '', '#/'); };
    const people = ACCOUNT.list();
    crumbs([]);
    const away = ACCOUNT.home() && !ACCOUNT.onThisComputer(), mailed = away && ACCOUNT.mailOn();
    if (away && !mailed) {
      app().innerHTML = `<section class="hero login"><h1>Reset a password</h1><p>On this copy of OpenEtude a forgotten password is reset on the computer that runs it, or by the admin.</p>
        <p><a href="#/" id="back">← Back to sign in</a></p></section>`;
      $('#back').onclick = e => { e.preventDefault(); leave(); viewLogin('in'); };
      return;
    }
    app().innerHTML = `<section class="hero login"><h1>Reset a password</h1>
      <p>${mailed ? (who && !fresh ? 'Enter the code from the email, and choose a new password. All of your progress is kept.' : 'Enter your username or email address. We\'ll email a code to the address on your profile; then choose a new password. All of your progress is kept.') : 'Pick the profile and choose a new password. All of its progress is kept.'}</p>
      <form class="stage loginform" id="af" autocomplete="off">
        ${people.length && !mailed ? `<label>Profile<select id="who2" required><option value="">Choose…</option>${people.map(p => `<option value="${escHtml(p.username)}" ${p.username === who ? 'selected' : ''}>${escHtml(p.first)} (@${escHtml(p.username)})</option>`).join('')}</select></label>`
          : `<label>${mailed ? 'Username or email address' : 'Username'}<input id="who2" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" value="${escHtml(who)}" required></label>`}
        <div id="step2" ${mailed ? 'hidden' : ''}>
          ${mailed ? '<label>Code from the email<input id="rcode" inputmode="numeric" autocomplete="one-time-code" maxlength="15" placeholder="123 456 789"></label>' : ''}
          <label>New password <small class="muted">(${ACCOUNT.passwordRule()})</small><input id="np" type="password" autocomplete="new-password"></label>
          <label>New password again<input id="np2" type="password" autocomplete="new-password"></label>
        </div>
        <div class="fb" id="amsg"></div>
        <button class="btn" type="submit">${mailed ? 'Email me a code' : 'Set new password'}</button>
        <p class="muted">${mailed ? '<a href="#/" id="have">I already have a code</a><a href="#/" id="again" hidden>Send a new code</a> · ' : ''}<a href="#/" id="back">← Back to sign in</a></p>
      </form>
      <p class="muted small">${mailed ? 'A code works once. One you ask for here lasts 15 minutes. No email? Check the spam folder, and that you typed the username or the address on your profile.'
        : 'No proof of identity is asked for on this computer: profiles keep each person\'s progress separate, but anyone using it can reset a password here.' + (ACCOUNT.mailOn() ? ' On other devices a code is emailed to the profile.' : '')}</p></section>`;
    const msg = $('#amsg'), btn = $('#af button[type=submit]');
    $('#back').onclick = e => { e.preventDefault(); leave(); viewLogin('in'); };
    // The second step: the code, and a new password.
    const second = say => { $('#step2').hidden = false; $('#again').hidden = false; $('#have').hidden = true; btn.textContent = 'Set new password'; if (say) { msg.className = 'fb good'; msg.textContent = say; } };
    if (mailed) {
      $('#again').onclick = e => { e.preventDefault(); viewAccountTool($('#who2').value.trim().toLowerCase(), true); };
      $('#have').onclick = e => { e.preventDefault(); if (!$('#who2').value.trim()) { msg.className = 'fb bad'; msg.textContent = 'First enter your username or email address.'; return $('#who2').focus(); } second(''); msg.textContent = ''; $('#rcode').focus(); };
      if (who && !fresh) { second(''); $('#rcode').focus(); }
    }
    $('#af').onsubmit = async e => {
      e.preventDefault();
      if (btn.disabled) return;
      const u = $('#who2').value.trim().toLowerCase(), name = (people.find(p => p.username === u) || {}).first || u;
      btn.disabled = true;
      try {
        if (mailed && $('#step2').hidden) {
          await ACCOUNT.sendCode('recover', { who: u });
          $('#who2').readOnly = true; second('If that profile has a confirmed email address, a code is on its way. It can take a minute.');
          btn.disabled = false; return $('#rcode').focus();
        }
        if (!$('#np').value) throw new Error('Please choose a new password.');
        if ($('#np').value !== $('#np2').value) throw new Error('The two passwords are not the same.');
        await ACCOUNT.resetPassword(u, $('#np').value, mailed ? $('#rcode').value : '');
        showWho();
        leave();
        if (mailed) return route();                            // signed in with the new password
        loginNote = `Password changed for ${name}. Sign in with the new one.`;
        viewLogin(ACCOUNT.list().length ? 'in' : 'up');
      } catch (err) { msg.className = 'fb bad'; msg.textContent = err.message || String(err); btn.disabled = false; }
    };
  }
  // The link in an email about a new password, opened while somebody is signed in here.
  function viewResetHere(who) {
    const me = ACCOUNT.current();
    crumbs([]);
    app().innerHTML = `<section class="hero login"><h1>Reset a password</h1><p>This is about the password of <b>@${escHtml(who)}</b>. You are signed in as <b>@${escHtml(me.username)}</b>, so sign out first.</p>
      <p><button class="btn" id="rout">Sign out and go on</button> <a class="btn ghost" href="#/">Stay signed in</a></p><div class="fb" id="rmsg"></div></section>`;
    $('#rout').onclick = async () => { try { await ACCOUNT.signOut(); route(); } catch (err) { $('#rmsg').className = 'fb bad'; $('#rmsg').textContent = err.message || String(err); } };
  }
  // Home copy with account emails: a profile without a confirmed email address adds one before anything else.
  function viewConfirmEmail() {
    crumbs([]);
    const me = ACCOUNT.current(), had = ACCOUNT.myEmail();
    app().innerHTML = `<section class="hero login"><h1>${had ? 'Confirm your email address' : 'Add your email address'}</h1>
      <p>Your profile needs an email address you can read. If you forget your password, a code sent to it lets you choose a new one, and a code is also sent when you change your password or email.</p>
      <form class="stage loginform" id="ef" autocomplete="off">
        <label>Email address<input id="em" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" value="${escHtml(had)}" required></label>
        <label>Your password<input id="empw" type="password" autocomplete="current-password" required></label>
        <label id="emcodebox" hidden>Code from the email<input id="emcode" inputmode="numeric" autocomplete="one-time-code" maxlength="15" placeholder="123 456 789"></label>
        <div class="fb" id="emsg"></div>
        <button class="btn" type="submit">Email me a code</button>
        <p class="muted"><a href="#/" id="emagain" hidden>No code, or a different address? Start again ·</a> <a href="#/" id="emout">Sign out</a></p>
      </form></section>`;
    const msg = $('#emsg'), btn = $('#ef button[type=submit]');
    $('#emagain').onclick = e => { e.preventDefault(); viewConfirmEmail(); };
    $('#emout').onclick = e => { e.preventDefault(); ACCOUNT.signOut().then(() => { showWho(); route(); }, err => { msg.className = 'fb bad'; msg.textContent = err.message; }); };
    $('#ef').onsubmit = async e => {
      e.preventDefault();
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        if ($('#emcodebox').hidden) {
          await ACCOUNT.sendCode('email', { email: $('#em').value, password: $('#empw').value });
          $('#emcodebox').hidden = false; $('#emagain').hidden = false; $('#emcode').required = true; $('#em').readOnly = true; btn.textContent = 'Confirm';
          msg.className = 'fb good'; msg.textContent = `We sent a 9-digit code to ${$('#em').value.trim()}. It can take a minute; check the spam folder too.`;
          btn.disabled = false; return $('#emcode').focus();
        }
        await ACCOUNT.updateProfile(me.first, $('#em').value, $('#empw').value, $('#emcode').value);
        showWho(); route();
      } catch (err) { msg.className = 'fb bad'; msg.textContent = err.message || String(err); btn.disabled = false; }
    };
    $(had ? '#empw' : '#em').focus();
  }

  // ---------- the school's name, logo and colour (classroom copy) ----------
  function brandSchool() {
    const brand = document.querySelector('.brand');
    if (!brand) return;
    const sc = ACCOUNT.school(), key = JSON.stringify([sc, ACCOUNT.classroom(), LOOK.now()]);
    if (brand.dataset.key === key) return;
    brand.dataset.key = key;
    brand.innerHTML = !ACCOUNT.classroom() ? '♪ OpenEtude'
      : `${sc.logo ? `<img class="brandlogo" src="${escHtml(sc.logo)}" alt="">` : '♪ '}${sc.name ? `<span>${escHtml(sc.name)}</span> <small class="roomtag">OpenEtude</small>` : 'OpenEtude <small class="roomtag">Classroom</small>'}`;
    document.title = sc.name ? `${sc.name} · ${EDITION.name}` : EDITION.name;
    const label = document.querySelector('meta[name=apple-mobile-web-app-title]');      // what an iPhone suggests as the icon's name
    if (label) label.content = EDITION.name;
    LOOK.school(sc.color);
    const tc = document.querySelector('meta[name=theme-color]');
    if (tc) tc.content = LOOK.ownColour() ? getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() : sc.color || '#b24a22';
  }
  // ---------- courses a student may use (set by their teacher; see auth.js), within those the school offers ----------
  const mayUse = id => { const al = ACCOUNT.allowed(); return !al || al.includes(id); };
  const myTracks = () => Object.fromEntries(Object.entries(TR).filter(([k]) => mayUse(k)));
  const cctx = () => ({ tracks: TR, lessons: LESSONS, grade, mastered: isMastered, esc: escHtml, rerender: route, look: showWho, more: profileMore, tour: () => showAround(1), say: msg => { welcome = escHtml(msg); if (location.hash.replace(/^#\/?/, '') === '') route(); else location.hash = '#/'; } });
  // What the profile page offers besides the account itself: the placement test (at home).
  const profileMore = () => (PLACEMENT.offered() ? `<div class="stage" id="placebox"><h2>🎯 Placement test</h2><p class="muted">Do you play or read music already? Test your reading, your listening or your instrument, and find out in about ten minutes where to start.</p>
      <p><a class="btn" href="#/place">Take a placement test</a></p></div>` : '');
  function viewNotAssigned(id) {
    crumbs([['Home', '#/']]);
    const t = ACCOUNT.current().teacher, tr = t && ACCOUNT.record(t);
    app().innerHTML = `<section class="hero"><h1>Not one of your courses</h1><p>${id ? `${TR[id] ? `<b>${TR[id].icon} ${TR[id].name}</b> is` : 'This is'} not assigned to you` : 'No instrument course is assigned to you'}${tr ? ` by ${escHtml(tr.first)}` : ''}. Ask your teacher if you would like to use ${id ? 'it' : 'one'}.</p><p><a class="btn" href="#/">Your courses</a></p></section>`;
  }

  function route() {
    releaseInput(); inputPageRefresh = null; Sound.chordMode = false;
    const [a, b, c, d] = location.hash.replace(/^#\/?/, '').split('/');
    showWho();
    const me = ACCOUNT.current();
    if (['teacher', 'join', 'setup'].includes(a) && !ACCOUNT.classroom()) { history.replaceState(null, '', '#/'); return route(); }      // pages of a school's copy
    if (a === 'reset') {                                         // the link in an email about a new password (home)
      const who = /^[a-z0-9_.-]{3,20}$/.test(b || '') ? b : '';
      if (!who || !ACCOUNT.home()) { history.replaceState(null, '', '#/'); return route(); }
      Sound.stopMic();
      return me ? viewResetHere(who) : viewAccountTool(who);
    }
    if (a === 'signin-error') { signinError = b || 'failed'; history.replaceState(null, '', '#/'); if (me) return route(); }
    if (!me) TOUR.stop();
    if (!me && a === 'setup' && ACCOUNT.classroom()) { crumbs([]); return CLASSES.setup(app(), cctx()); }
    if (a === 'link') {                                          // one person's private link, on a phone or tablet
      if (!me && ACCOUNT.one()) { Sound.stopMic(); return viewOpening({ link: b || '' }); }
      history.replaceState(null, '', '#/'); return route();
    }
    if (!me && ACCOUNT.one() === 'open') { Sound.stopMic(); return viewOpening(); }
    if (!me) { Sound.stopMic(); return a === 'admin' && !ACCOUNT.hasAdmin() ? CLASSES.admin(app(), cctx()) : viewLogin(a === 'join' ? 'up' : a === 'admin' ? 'in' : null, a === 'join' ? b : null); }   // nothing is available until someone signs in
    several = false;
    // The admin account manages accounts and can open nothing else.
    if (me.role === 'admin') { Sound.stopMic(); crumbs([]); if (a !== 'admin') history.replaceState(null, '', '#/admin'); return CLASSES.admin(app(), cctx()); }
    if (ACCOUNT.needsEmail()) { Sound.stopMic(); return viewConfirmEmail(); }
    if (a === 'join') { crumbs([['Home', '#/'], ['Invite']]); return CLASSES.join(app(), cctx(), b); }
    if (a === 'profile') { Sound.stopMic(); crumbs([['Home', '#/'], ['Profile']]); return CLASSES.profile(app(), cctx()); }
    if (a === 'music') { Sound.stopMic(); crumbs([['Home', '#/'], ['My music']]); return COMPOSE.page(app()); }
    if (a === 'teacher') { Sound.stopMic(); crumbs(b ? [['Home', '#/'], ['My classes', '#/teacher'], ['Class']] : [['Home', '#/'], ['My classes']]); return CLASSES.teacher(app(), cctx(), b); }
    if (a === 'admin') { crumbs([['Home', '#/'], ['Account admin']]); return CLASSES.admin(app(), cctx()); }
    const L = a === 'lesson' && LESSONS.find(l => l.id === b);
    // A student sees only the courses their teacher has assigned.
    const course = ['track', 'practice', 'review', 'repertoire', 'try', 'place'].includes(a) ? b : a === 'tuner' ? (INSTRUMENTS.has(b) && INSTRUMENTS.of(b).tuner ? b : 'guitar') : L ? L.track : null;
    if (course && !mayUse(course)) { Sound.stopMic(); return viewNotAssigned(course); }
    if (a === 'instrument' && !INSTRUMENTS.list().some(d => d.course && mayUse(d.id))) return viewNotAssigned(null);
    if (!L) Sound.stopMic();
    Sound.onLive = liveText;
    const here = INSTRUMENTS.list().find(d => location.hash.split(/[/-]/).includes(d.id));      // the instrument this page is about, if any
    Sound.instrument = (here || INSTRUMENTS.of(a === 'tuner' ? 'guitar' : 'piano')).voice;
    hearT = Sound.transpose = 0;
    Sound.minFreq = 55; Sound.maxFreq = 1800; Sound.setPace(null);      // what the last exercise listened for
    Sound.samples = store.get().samples !== false;
    Sound.useSamples((here || { id: 'piano' }).id);
    if (a === 'input') viewInput();
    else if (a === 'tuner') { const I = INSTRUMENTS.of(INSTRUMENTS.has(b) && INSTRUMENTS.of(b).tuner ? b : 'guitar'); crumbs([['Home', '#/'], [I.name, '#/track/' + I.id], ['Tuner']]); Sound.minFreq = I.lowHz ? Math.min(55, I.lowHz) : 55; TUNER.show(app(), startAudio, I); }
    else if (a === 'summary') { crumbs([['Home', '#/'], ['Progress', '#/progress'], ['Summary']]); EXTRAS.summary(app(), { lessons: LESSONS, tracks: myTracks(), grade, mastered: isMastered }); }
    else if (a === 'progress') { crumbs([['Home', '#/'], ['Progress']]); EXTRAS.progress(app(), { lessons: LESSONS, tracks: myTracks(), grade, mastered: isMastered, onRestore: () => { welcome = 'Progress restored from the backup file.'; location.hash = '#/'; } }); }
    else if (a === 'practice' && TR[b]) viewPractice(b, c, d);
    else if (a === 'practice') viewPracticeRooms();
    else if (a === 'review' && TR[b]) viewReview(b);
    else if (a === 'repertoire' && TR[b]) viewRepertoire(b, c);
    else if (a === 'instrument') viewInstrument();
    else if (a === 'try' && INSTRUMENTS.has(b) && !INSTRUMENTS.of(b).course) viewTry(b);
    else if (a === 'track' && TR[b]) viewTrack(b);
    else if (a === 'place' && PLACEMENT.offered()) (TR[b] && PLACEMENT.covers(b) ? viewPlace(b) : viewPlaces());
    else if (L && !available(L)) (inClass() ? viewNotOpen(L) : viewLocked(L));
    else if (L) viewLesson(L);
    else viewHome();
    window.scrollTo(0, 0);
  }
  // Tell the user where their progress is being kept, and if saving is failing.
  let reopened = 0, opening = false;
  DB.onStatus = st => {
    const b = document.getElementById('savebanner');
    if (!b) return;
    // Nobody signs in to an installation for one person, so it doesn't ask for that either: it opens again, and what is waiting is saved a moment later.
    if (st.why === 'signin' && !st.offline && ACCOUNT.alone() && (opening || Date.now() - reopened > 10000)) {      // (a second time at once: something is wrong, and the page says so)
      if (!opening) { opening = true; reopened = Date.now(); ACCOUNT.reopen().then(() => { opening = false; DB.sendAgain(); }, () => { opening = false; DB.onStatus(DB.state()); }); }
      return;
    }
    b.hidden = (st.server && !st.failing) || st.unreached;
    b.textContent = st.offline ? 'Working offline: progress is kept on this device and will be sent to OpenEtude when it becomes available.'
      : !st.server ? 'Progress is being saved in this browser only, and would be lost if its site data is cleared. Start the app with “Start OpenEtude” to keep profiles on the computer.'
      : st.why === 'signin' && ACCOUNT.alone() ? 'OpenEtude does not open here by itself any more, so recent progress is not saved yet. It is kept in this browser. '
      : st.why === 'signin' ? 'Your sign-in has ended, so recent progress is not saved yet. It is kept in this browser and saved as soon as you sign in again. '
      : st.why === 'big' ? 'Your progress has grown too large to be saved (more than 1 MB), so recent practice is not saved yet. Delete tunes that you brought into the practice room, or pieces in My music; then it saves by itself.'
      : 'Can\'t reach the OpenEtude server, so recent progress is not saved yet. Keep this page open — it will save as soon as the server is running again.';
    if (st.why === 'signin' && !b.hidden && !st.offline) { const again = document.createElement('button'); again.type = 'button'; again.className = 'btn small'; again.textContent = ACCOUNT.alone() ? 'What now?' : 'Sign in again'; again.onclick = () => location.reload(); b.appendChild(again); }
  };
  DB.onStatus(DB.state());
  // Offline use: keep a copy of the app itself in the browser, so it opens without the server (see sw.js).
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js' + (EDITION.id === 'home' ? '' : '?edition=' + EDITION.id)).catch(() => { /* not available here (for example an untrusted certificate) */ });
  // The bar at the top stays where it is while the page moves below it, so CSS is told its height (--top; see scroll-padding in style.css). It changes with the page, the
  // screen and the size of the text. If it takes more than a fifth of the window, as with the largest text on a phone, it scrolls away with the page (.loose).
  const bar = $('.top'), page = document.documentElement, measureBar = () => { const h = bar.offsetHeight; bar.classList.toggle('loose', h > page.clientHeight / 5); page.style.setProperty('--top', (getComputedStyle(bar).position === 'sticky' ? h : 0) + 'px'); };
  measureBar(); window.addEventListener('resize', measureBar); if (typeof ResizeObserver !== 'undefined') new ResizeObserver(measureBar).observe(bar);
  // Phones: tell CSS each drawing's natural width (--w), so it can shrink staves, keyboards and fretboards to fit
  // a narrow screen without going below a readable size (see "Phones" in style.css).
  const sizeSvg = s => { if (!s.style.getPropertyValue('--w')) s.style.setProperty('--w', parseFloat(s.getAttribute('width')) + 'px'); };
  // What the app answers (right or wrong, saved, refused) is said aloud by screen readers: every such line is one that announces its changes.
  const FB = 'div.fb, span.fb, p.fb', aloud = e => { if (!e.hasAttribute('role')) e.setAttribute('role', 'status'); };
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; if (n.matches(FB)) aloud(n); n.querySelectorAll(FB).forEach(aloud); if (n.matches('svg[width]')) sizeSvg(n); n.querySelectorAll('svg[width]').forEach(sizeSvg); }))).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', route);
  route();
  return { grade, guidance, runner };      // runner is exported for tests/ui.html, which drives every exercise kind
})();
