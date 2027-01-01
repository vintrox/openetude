// Checks that the teaching is right, and that there is enough of it. Run with:  node tests/lessons.js
// tests/run.js makes sure that every lesson can be built and played. This one checks what the lessons SAY and ASK: that each
// one teaches before it tests, that sounds agree with the notes shown, that the answers to theory and listening questions
// are correct, and that fingerings, chord shapes, scales and keys are what they claim to be. The music theory here is written
// afresh, from tables, on purpose: a mistake in the app's own code must not be able to hide itself.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const box = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, performance: { now: () => Date.now() },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, crypto: {}, fetch: () => Promise.reject(new Error('offline')),
  XMLHttpRequest: function () { this.open = () => {}; this.send = () => { throw new Error('offline'); }; }, BroadcastChannel: function () { this.postMessage = () => {}; },
  document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, visibilityState: 'visible' } };
box.window = box; box.addEventListener = () => {};
vm.createContext(box);
const scripts = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(s => !/app\.js|extras\.js|classes\.js|boot/.test(s));
vm.runInContext(scripts.map(s => fs.readFileSync(path.join(root, s), 'utf8')).join('\n;\n') + '\n;globalThis.__T = { LESSONS, PIECES, INSTRUMENTS, PRACTICE, ORCHESTRA_PIECES, REPERTOIRE, THEORY, SC, PLACEMENT, C, M, R, EAR, TEACH, GRADES, TUTOR };', box, { filename: 'music-tutor' });
const { LESSONS, PIECES, INSTRUMENTS, PRACTICE, ORCHESTRA_PIECES, REPERTOIRE, THEORY, SC, PLACEMENT, C, M, R, EAR, TEACH, GRADES, TUTOR } = box.__T;

let checks = 0, failures = 0;
const ok = (cond, msg) => { checks++; if (!cond) { failures++; if (failures <= 40) console.log('  FAIL ' + msg); } };
// --part=2/3 does the second third of the parts, so that they can run side by side (tests/all.js does that); --only=grades does the parts with that word in their name
const [WHICH, OF] = (process.argv.map(a => /^--part=(\d+)\/(\d+)$/.exec(a)).find(Boolean) || [0, 1, 1]).slice(1).map(Number); let nth = 0;
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const part = (name, fn) => { if (ONLY ? !name.includes(ONLY) : nth++ % OF !== WHICH - 1) return; const c = checks, f = failures, t0 = Date.now(); try { fn(); } catch (e) { ok(false, `${name}: ${e.stack.split('\n').slice(0, 3).join(' ')}`); } console.log(`  ${failures === f ? 'ok  ' : 'FAIL'} ${name} (${checks - c} checks, ${((Date.now() - t0) / 1000).toFixed(1)} s)`); };
const text = h => String(h).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const bare = h => String(h).replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim();

// ---------- theory, from tables ----------
const LET = 'CDEFGAB', NAT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = n => { let v = NAT[n[0]]; for (const c of n.slice(1)) { if (/[♯#]/.test(c)) v++; else if (/[♭b]/.test(c)) v--; else if (c === '𝄪') v += 2; else if (!/[\d♮]/.test(c)) throw new Error(`not a note: ${n}`); } return ((v % 12) + 12) % 12; };
const letters = (a, b) => ((LET.indexOf(b[0]) - LET.indexOf(a[0]) + 7) % 7) + 1, up = (a, b) => (pc(b) - pc(a) + 12) % 12;
const SIZE = { 'minor 2nd': [2, 1], 'major 2nd': [2, 2], 'augmented 2nd': [2, 3], 'minor 3rd': [3, 3], 'major 3rd': [3, 4], 'perfect 4th': [4, 5], 'augmented 4th': [4, 6], 'diminished 5th': [5, 6], 'perfect 5th': [5, 7], 'augmented 5th': [5, 8], 'minor 6th': [6, 8], 'major 6th': [6, 9], 'minor 7th': [7, 10], 'major 7th': [7, 11], 'perfect octave': [1, 0], octave: [1, 0] };
const SIGS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F♯': 6, 'C♯': 7, F: -1, 'B♭': -2, 'E♭': -3, 'A♭': -4, 'D♭': -5, 'G♭': -6, 'C♭': -7 };
const major = k => { const n = SIGS[k], acc = {}; (n > 0 ? 'FCGDAEB'.slice(0, n) : 'BEADGCF'.slice(0, -n)).split('').forEach(l => (acc[l] = n > 0 ? '♯' : '♭')); const i = LET.indexOf(k[0]); return Array.from({ length: 7 }, (_, j) => { const l = LET[(i + j) % 7]; return l + (acc[l] || ''); }); };
const relMajor = m => Object.keys(SIGS).find(k => major(k)[5] === m), minor = m => { const s = major(relMajor(m)); return [...s.slice(5), ...s.slice(0, 5)]; };
// the note so many letters and half steps above another, spelled with that letter
const spell = (from, n, half) => { const l = LET[(LET.indexOf(from[0]) + n - 1) % 7], d = (((pc(from) + half - NAT[l]) % 12) + 18) % 12 - 6; return l + { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' }[d]; };
const CHORD = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 'm7♭5': [0, 3, 6, 10], '°': [0, 3, 6], 5: [0, 7], dim: [0, 3, 6], aug: [0, 4, 8], sus4: [0, 5, 7], sus2: [0, 2, 7], 9: [0, 2, 4, 7, 10], 6: [0, 4, 7, 9], dim7: [0, 3, 6, 9] };

// every staff drawn from here on is remembered, so that a picture can be compared with its sound and its labels
const drawn = new Map(), staff0 = R.staff;
R.staff = o => { const h = staff0(o); drawn.set(h, o); return h; };
const shapes = [], chord0 = R.chord;                      // and every guitar chord diagram
R.chord = (name, shape, fingers) => { shapes.push([name, shape]); return chord0(name, shape, fingers); };
const strung = shape => [...shape].map((f, i) => (f === 'x' ? null : M.TUNING[6 - i] + parseInt(f, 16))).filter(x => x != null);
const shown = o => o.notes.filter(n => !n.bar && !n.rest && !n.tied), midiOf = n => M.parse(n).midi;
const playedBy = attr => attr.split(' ').map(t => t.split(',').map(Number));

console.log(`OpenEtude teaching checks: ${LESSONS.length} lessons`);

// A finished test is kept as words and short codes, and its music is drawn again from those (js/papers.js, R.redraw).
part('the music of every test question can be kept as text and drawn again', () => {
  // everything printed, whatever its place across the page and its color; words under the notes don't count
  const printed = s => (s.match(/<(text|ellipse|rect|circle|polygon|line|path)\b[^>]*>([^<]*)/g) || []).filter(t => !/class="(nlabel|fing|ann|dyn)"/.test(t))
    .map(t => t.replace(/\b(x|x1|x2|cx|width)="[^"]*"/g, '').replace(/\bd="[^"]*"/g, 'd').replace(/points="[^"]*"/g, m => 'points' + m.split(' ').length).replace(/rotate\([^)]*\)/g, '').replace(/\s+/g, ' ')).sort().join('\n');
  const seen = new Set();
  const check = (where, html) => { for (const m of html.matchAll(/<svg class="(?:staff|tab|strums)"[^>]*data-m="([^"]*)"[\s\S]*?<\/svg>/g)) { if (seen.has(m[1])) continue; seen.add(m[1]); ok(printed(R.redraw(m[1])) === printed(m[0]), `${where}: “${m[1]}” comes back as different music`); } };
  for (const L of LESSONS) for (const it of L.test()) {
    const I = INSTRUMENTS.of(it.inst), kind = it.kind || 'play';
    if (kind === 'mc') { const pics = (it.visual || '') + it.choices.join(''); ok((pics.match(/<svg class="(staff|tab)"/g) || []).length === (pics.match(/ data-m="/g) || []).length, `${L.id}: a staff or tab without its text`); check(L.id, pics); }
    if (kind === 'play') check(L.id, I.notation({ notes: it.notes, at: it.notes.length, labels: false, clef: I.clefFor(it.notes, it.clef) }));
    if (kind === 'timed') check(L.id, I.strums && !it.pitch ? R.strumSeq(it.seq) : it.pitch && I.seqLine ? I.seqLine(it.seq, () => null) : R.staff({ clef: it.clef || 'none', keySig: it.keySig, time: it.time, beam: /\/8$/.test(it.time || '') ? 1.5 : 1, notes: it.seq.map(x => (x.bar || x.rest ? x : { name: it.pitch ? x.spelled : 'B4', dur: x.dur, tied: x.tied })) }));
  }
  ok(seen.size > 1000, `only ${seen.size} different drawings were tried`);
  // a student could edit their own save, and their teacher looks at it: anything that isn't such a line draws nothing
  for (const bad of ['', null, {}, 'treble', 'treble;0;;;<b>', 'treble;0;;;C4:q" onload="x', 'treble;0;;;H4:q', 'treble;0;;;C9:q', 'treble;0;;;C4:k', 'treble;9;;;C4:q', 'treble;0;<b>;;C4:q', 'treble;0;4/4;0;C4:q', 'tab;0;;;C4:q', 'tab;0;;;7.1', 'treble;0;;;6.1', 'treble;0;;;x:q', 'strum;0;;;C4:q', 'strum;0;;;x', 'strum;0;;;6.3:q', 'treble;0;;;' + Array(201).fill('C4').join(' '), 'x\ntreble;0;;;C4:q', 'treble;0;;;C4:q\n<b>'])
    ok(R.redraw(bad) === '', `“${String(bad).slice(0, 40)}” draws something`);
});

// A note that names its instrument needs a recording of it: samples/<instrument>/ holds every third note, and no other sound will do.
const recorded = n => !n.by || n.by === 'drum' || [].concat(n.midi).every(m => fs.existsSync(path.join(root, 'samples', n.by, `${Math.round(m / 3) * 3}.mp3`)));
// Finger numbers for the piano: only where there is no doubt (see fingerLine in js/curriculum-core.js). Worked out here once more, from the keys alone.
part('piano finger numbers can be played, and are the usual ones', () => {
  const black = m => [1, 3, 6, 8, 10].includes(m % 12), USUAL = { 'R C4': '12312345', 'L C4': '54321321', 'R D4': '12312345', 'R F4': '12341234', 'L F4': '54321321', 'R Bb3': '41231234', 'R Eb4': '31234123', 'L Bb3': '32143213', 'L Eb4': '32143213', 'R Ab4': '34123123' }; let lines = 0, scales = 0;
  const hand = (where, ev, left) => { const ns = (ev || []).filter(e => e.midi != null && !e.rest && !e.tied), f = ns.map(e => e.finger); if (!f.some(Boolean)) return; lines++;
    ok(f.every(x => x >= 1 && x <= 5) && !ns.some(e => e.also && e.also.length), `${where}: a finger is missing, or one number stands over a chord: ${f.join(' ')}`);
    const ms = ns.map(e => e.midi), lo = Math.min(...ms), hi = Math.max(...ms);
    if (hi - lo <= 7) { const on = {}; ns.forEach(e => (on[e.midi] = on[e.midi] || new Set()).add(e.finger)); const keys = Object.keys(on).map(Number).sort((a, b) => a - b), used = keys.map(k => [...on[k]][0]); ok(keys.every(k => on[k].size === 1) && used.every((x, i) => !i || (left ? x < used[i - 1] : x > used[i - 1])) && keys.every((k, i) => !(black(k) && (used[i] === 1 || used[i] === 5))), `${where}: the hand can't lie like this: ${keys.map((k, i) => k + '=' + used[i]).join(' ')}`); } };
  for (const L of LESSONS.filter(l => l.track === 'piano')) for (const it of [...L.practice(), ...L.test()].filter(i => i.kind === 'timed' && i.pitch)) { const low = it.seq.filter(e => e.midi != null), left = !it.lh && (it.clef === 'bass' || low.reduce((a, e) => a + e.midi, 0) / (low.length || 1) < 57.5); if (L.unit <= 14) { hand(`${L.id} ${it.title}`, it.seq, left); hand(`${L.id} ${it.title}, left hand`, it.lh, true); } }
  for (const [k, want] of Object.entries(USUAL)) { const [h, t] = k.split(' '), p = M.parse(t), kind = [0, 2, 4, 5, 7, 9, 11, 12], names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], sharp = /^[DGAEB]\d/.test(t), nm = m => { const n = names[m % 12], o = Math.floor(m / 12) - 1; return (sharp ? { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' }[n] || n : n) + o; }, up = kind.map(x => nm(p.midi + x - (h === 'L' ? 12 : 0)));
    const line = [...up, ...up.slice(0, -1).reverse()].map(n => n + '/e'), it = C.timed('scale', [line.slice(0, 8), [...line.slice(8), 'r/e']].map(b => b.join(' ')).join(' | '), { inst: 'piano', clef: h === 'L' ? 'bass' : undefined }), got = it.seq.filter(e => e.midi != null && !e.rest).map(e => e.finger).join(''); scales++; ok(got === want + [...want].slice(0, -1).reverse().join(''), `${k} major, up and down: ${got}, usually ${want}`); }
  ok(lines > 60 && scales === 10, `only ${lines} lines with finger numbers were looked at`);
  // and the two hands don't play the same line (in a real piece they may meet on a key: it is pressed once and counts for both, see `same` in js/app.js)
  for (const L of LESSONS.filter(l => l.track === 'piano' && l.part === 2)) for (const it of L.practice().filter(i => i.lh)) { const at = {}; it.lh.forEach(e => { if (e.midi != null && !e.rest && !e.tied) at[e.at.toFixed(3) + '/' + e.midi] = 1; }); const both = it.seq.filter(e => e.midi != null && !e.rest && !e.tied && at[e.at.toFixed(3) + '/' + e.midi]).length, low = Object.keys(at).length; ok(both <= low / 3, `${L.id} ${it.title}: both hands press the same key ${both} times, of ${low} notes in the left`); }
});

part('every lesson teaches before it asks', () => {
  const LEAST = [300, 400, 380];                          // words on the Learn page: the lesson itself, “In time”, the piece
  for (const L of LESSONS) {
    drawn.clear();
    const h = TEACH.page(L), t = text(h), p = L.part || 0, open = h.match(/<(b|i|p|ul|ol|li|table|tr|td|div|section|span|button|dl|dt|dd|h3|details)\b/g) || [], shut = h.match(/<\/(b|i|p|ul|ol|li|table|tr|td|div|section|span|button|dl|dt|dd|h3|details)>/g) || [];
    ok(t.split(' ').length >= LEAST[p], `${L.id}: only ${t.split(' ').length} words before Practice (want at least ${LEAST[p]})`);
    ok((L.aims || []).length >= 2, `${L.id}: does not say what the learner will be able to do`);
    ok(L.learn.length >= 3, `${L.id}: only ${L.learn.length} sections`);
    ok(new Set(L.learn.map(s => s.h)).size === L.learn.length, `${L.id}: two sections have the same heading`);
    ok(/data-(play|tune|line|score)="/.test(h), `${L.id}: there is nothing to listen to`);
    if (!p) { ok((L.slips || []).length >= 1, `${L.id}: no common mistakes`); ok((L.words || []).length >= 1, `${L.id}: no words explained`); ok((L.recap || []).length >= 1, `${L.id}: no summary`); }
    const own = L.check ? L.check() : [];
    ok(own.length >= 2, `${L.id}: fewer than two “check yourself” questions`);
    own.forEach(q => ok(q.kind === 'mc' && q.answer >= 0 && q.answer < q.choices.length && q.explain, `${L.id}: a “check yourself” question has no answer or no explanation`));
    ok(!/undefined|NaN|\[object|\bnull\b/.test(t), `${L.id}: the page shows “${(/.{0,40}(undefined|NaN|\[object|\bnull\b).{0,20}/.exec(t) || [''])[0]}”`);
    ok(!/\b(french|italian|german|english|spanish|irish|beethoven|mozart|bach)\b/.test(t), `${L.id}: “${(/\b(french|italian|german|english|spanish|irish|beethoven|mozart|bach)\b/.exec(t) || [''])[0]}” needs a capital letter`);
    ok(open.length === shut.length, `${L.id}: ${open.length} opening tags and ${shut.length} closing ones`);
    ok(!/\ba (eighth|octave|augmented|accidental|arpeggio|interval|upper|open)\b/.test(t), `${L.id}: “${(/\ba (eighth|octave|augmented|accidental|arpeggio|interval|upper|open)\b/.exec(t) || [''])[0]}” should be “an …”`);

    // the sounds: real pitches, as many as the picture beside them shows, and the notes under their own names
    for (const m of h.matchAll(/data-play="([^"]*)"/g)) ok(playedBy(m[1]).flat().every(n => n >= 24 && n <= 100), `${L.id}: a sound button plays ${m[1]}`);
    for (const m of h.matchAll(/data-line="([^"]*)"/g)) ok(JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')).every(recorded), `${L.id}: a phrase asks for a recording that isn't there`);
    for (const m of h.matchAll(/data-line="([^"]*)"/g)) ok(JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')).every(n => n.at >= 0 && n.len > 0 && [].concat(n.midi).every(x => x >= 24 && x <= 100)), `${L.id}: a phrase has a note out of range or without a length`);
    for (const m of h.matchAll(/data-tune="([^"]*)"/g)) ok(C.seq(m[1]).some(e => e.midi != null || e.name === 'tap' || !e.bar), `${L.id}: a tune button plays nothing`);
    for (const m of h.matchAll(/<div class="hs"><div class="scroll">([\s\S]*?)<\/div>\s*<p class="hsay">([\s\S]*?)<\/p>/g)) {
      const o = drawn.get(m[1]), pl = /data-play="([^"]*)"/.exec(m[2]);
      if (!o || !pl) continue;
      const seen = shown(o).map(n => (n.names || [n.name]).map(midiOf)), heard = playedBy(pl[1]);
      ok(seen.length === heard.length, `${L.id}: a staff shows ${seen.length} notes and plays ${heard.length}`);
      if (seen.length === heard.length) { const d = heard[0][0] - seen[0][0]; ok(d % 12 === 0 && seen.every((s, k) => s.length === heard[k].length && s.every((x, j) => Math.abs(heard[k][j] - x - d) < 0.5)), `${L.id}: a staff shows ${seen.map(s => s.map(x => M.midiName(x)).join('+')).join(' ')} and plays ${heard.map(s => s.map(x => M.midiName(Math.round(x))).join('+')).join(' ')}`); }
    }
    for (const o of drawn.values()) shown(o).forEach(n => { if (n.name && /^[A-G][♯♭]?\d?$/.test(n.label || '') && !/^[AB]$/.test(n.label)) ok(M.pretty(n.name).replace(/\d/, '') === n.label.replace(/\d/, ''), `${L.id}: ${M.pretty(n.name)} is labeled ${n.label}`); });
  }
});

part('printed notes read as the notes that are meant', () => {
  // Reads each staff back the way a musician does: a sign holds for its own line or space to the end of the measure, otherwise
  // the key signature decides. A B after a B♭ in the same measure, printed without ♮, would come out here as B♭.
  const VAL = { '♯': 1, '♭': -1, '♮': 0, '×': 2, '♭♭': -2 };
  const groups = svg => [...svg.matchAll(/<g class="note([^"]*)"[^>]*>([\s\S]*?)<\/g>/g)].filter(m => !/\brest\b/.test(m[1])).map(m => { const out = []; let sign = ''; for (const x of m[2].matchAll(/class="acc">([^<]*)<|<ellipse [^>]*rx="6\.4"/g)) { if (x[1] !== undefined) sign = x[1]; else { out.push(sign); sign = ''; } } return out; });
  // notes: [{ names, measure, tied, carried }] in the order they sound; signs: the signs printed before each
  const read = (where, notes, signs, ks) => {
    const sig = ks > 0 ? 'FCGDAEB'.slice(0, ks) : 'BEADGCF'.slice(0, -ks); let now = {}, bar = null;
    ok(notes.length === signs.length, `${where}: ${notes.length} notes, ${signs.length} drawn`);
    notes.forEach((n, k) => { if (n.bar !== bar) { now = {}; bar = n.bar; }
      n.names.map(x => M.parse(x)).sort((a, b) => a.step - b.step).forEach((p, j) => {
        const sign = (signs[k] || [])[j] || '', v = sign ? VAL[sign] : p.step in now ? now[p.step] : sig.includes(p.letter) ? Math.sign(ks) : 0;
        if (sign) now[p.step] = v;
        if (!n.tied && !n.carried) ok(v === p.acc, `${where}: ${M.pretty(p.name)} is printed so that it reads as ${p.letter}${['♭♭', '♭', '♮', '♯', '×'][v + 2]}`); }); });
  };
  const flat = (where, o) => { let bar = 0; const notes = []; o.notes.forEach(n => { if (n.bar) bar++; else if (!n.rest) notes.push({ names: n.names || [n.name], bar, tied: n.tied, carried: n.carried }); }); read(where, notes, groups(R.staff(o)), o.keySig || 0); };
  const at = (evs, barLen) => evs.filter(e => !e.rest).map(e => ({ names: e.names || [e.spelled], bar: Math.floor(e.at / barLen + 1e-6), tied: e.tied }));
  for (const L of LESSONS) {
    drawn.clear(); TEACH.page(L); [...drawn.values()].forEach(o => o.notes && flat(`${L.id} Learn page`, o));
    for (const it of [...L.practice(), ...L.test()]) {
      if (INSTRUMENTS.of(it.inst).fretted) continue;
      if (it.kind === 'play') flat(`${L.id} “${it.title}”`, { notes: it.notes.map(n => ({ name: n.spelled || n.name })) });
      if (it.kind !== 'timed' || !it.pitch) continue;
      const rh = it.seq.filter(e => !e.bar);
      if (it.lh) { const lh = it.lh.filter(e => !e.bar), g = groups(R.grandStaff({ rh, lh, from: 0, to: it.totalBeats, barLen: it.barLen, keySig: it.keySig })), n = rh.filter(e => !e.rest).length;
        read(`${L.id} “${it.title}”, right hand`, at(rh, it.barLen), g.slice(0, n), it.keySig || 0); read(`${L.id} “${it.title}”, left hand`, at(lh, it.barLen), g.slice(n), it.keySig || 0); }
      else flat(`${L.id} “${it.title}”`, { keySig: it.keySig, notes: it.seq.map(e => (e.bar ? { bar: true } : e.rest ? { rest: true, dur: e.dur } : { name: e.spelled, names: e.names, dur: e.dur, tied: e.tied })) });
    }
  }
  // the orchestral excerpts: each staff with one voice
  const keys = new Set(LESSONS.filter(l => l.track === 'reading').flatMap(l => [...l.practice(), ...l.test()]).map(it => it.score).filter(Boolean));
  ok(keys.size >= 3, 'no score excerpts were found');
  keys.forEach(k => { const sc = C.scores.build(k); sc.staves.forEach(t => { if (t.ev2) return; const svg = R.system({ staves: [t], from: 0, to: sc.total, barLen: sc.barLen, time: sc.time }); read(`score ${k}, ${t.label}`, at(t.ev, sc.barLen), groups(svg), t.keySig || 0); }); });
});

part('ties, scales and key signatures are written right', () => {
  // A tie leads to the same note, or to the same chord. (A mark that leads elsewhere once showed that an ornament had been taken for a note.)
  const same = t => t.replace(/[()~]/g, '').split('/')[0].split('+').map(x => x.split(':').slice(0, 2).join(':')).sort().join('+');
  const tied = (where, s) => { const w = s.split(/\s+/).filter(x => x && x !== '|'); w.forEach((x, i) => { if (x.includes('~')) ok(w[i + 1] !== undefined && same(x) === same(w[i + 1]), `${where}: ${x} is tied to ${w[i + 1]}`); }); };
  Object.entries(PIECES).forEach(([k, P]) => ['notes', 'lh'].forEach(f => { if (P[f]) tied(`${k}, ${f}`, P[f]); }));
  // Bar lines and last notes, also where thirds of a beat are added up.
  for (const time of ['4/4', '3/4', '2/4']) for (const dur of ['q', 'e', 's', 'et']) for (let n = 5; n < 60; n++) {
    const [a, b] = time.split('/').map(Number), bar = (a * 4) / b, line = SC.line(Array.from({ length: n }, (_, i) => 'CDEF'[i % 4] + 4), dur, { time }), bars = line.split(' | ').map(x => C.seq(x, { barLen: bar }).filter(e => !e.bar).reduce((s, e) => s + e.beats, 0));
    ok(bars.every(x => Math.abs(x - bar) < 1e-6), `${n} notes of ${dur} in ${time}: measures of ${bars.map(x => +x.toFixed(2)).join(', ')} beats`); ok(C.seq(line, { barLen: bar }).filter(e => !e.bar && !e.tied).length === n, `${n} notes of ${dur} in ${time}: one is missing`);
  }
  // The signature of a scale holds exactly the sharps or flats that its notes have. (The raised notes of a minor scale are written beside them.)
  for (const kind of ['major', 'natural', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian']) for (const t of ['C', 'G', 'D', 'A', 'E', 'B', 'F', 'Bb', 'Eb']) {
    const n = SC.signature(t, kind); if (n === undefined) continue;
    const have = new Set(SC.scale(t, kind, 4, 1).map(x => x.replace(/\d/, ''))), want = new Set((n > 0 ? 'FCGDAEB' : 'BEADGCF').slice(0, Math.abs(n)).split('').map(l => l + (n > 0 ? '#' : 'b')));
    ok([...want].every(x => have.has(x)) && [...have].filter(x => x.length > 1).every(x => want.has(x)), `${t} ${kind}: a signature of ${n} for ${[...have].join(' ')}`);
  }
});
part('theory questions have the right answer', () => {
  const DEG = ['tonic', 'supertonic', 'mediant', 'subdominant', 'dominant', 'submediant', 'leading tone'], ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'], RN = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], Q = ['', 'm', 'm', '', '', 'm', '°'];
  const seen = {}, WORKS = Object.values(THEORY.WORKS).flat(), RULES = [
    ['degree', /^What is the (\d\w\w) note of the (\S+) major scale/, (m, a) => major(m[2])[ORD.indexOf(m[1])] === a],
    ['relative minor', /^What is the relative minor of (\S+) major/, (m, a) => major(m[1])[5] + ' minor' === a],
    ['degree name', /^What is the (tonic|supertonic|mediant|subdominant|dominant|submediant|leading tone) of (\S+) major\?/, (m, a) => major(m[2])[DEG.indexOf(m[1])] === a],
    ['name the degree', /^In (\S+) major, (\S+) is the…/, (m, a) => DEG[major(m[1]).indexOf(m[2])] === a],
    ['relative major', /^What is the relative major of (\S+) minor/, (m, a) => relMajor(m[1]) + ' major' === a],
    ['half steps', /^How many half steps are in an? (.+)\?/, (m, a) => String(/octave/.test(m[1]) ? 12 : SIZE[m[1]][1]) === a],
    ['interval above', /^Which note is an? (.+) above (\S+)\?/, (m, a) => letters(m[2], a) === SIZE[m[1]][0] && up(m[2], a) === SIZE[m[1]][1], true],
    ['inversion', /^Turned upside down, an? (.+) becomes/, (m, a) => { const s = SIZE[m[1]], t = SIZE[a.toLowerCase()]; return s[0] + t[0] === 9 && s[1] + t[1] === 12; }],
    ['same sound', /^Which note sounds the same as (\S+)\?/, (m, a) => pc(m[1]) === pc(a) && m[1] !== a, true],
    ['7th of the minor', /^What is the 7th note of the (\S+) (natural|harmonic) minor/, (m, a) => { const s = minor(m[1]); return a[0] === s[6][0] && pc(a) === (pc(s[6]) + (m[2] === 'natural' ? 0 : 1)) % 12; }],
    ['minor signature', /^What is the key signature of (\S+) minor/, (m, a) => { const c = SIGS[relMajor(m[1])]; return a === `${Math.abs(c)} ${c > 0 ? 'sharp' : 'flat'}${Math.abs(c) === 1 ? '' : 's'}`; }],
    ['triad', /^Which notes make the (\S+) (major|minor) triad/, (m, a) => { const [r, t, f] = a.split(' '); return r === m[1] && letters(r, t) === 3 && letters(r, f) === 5 && up(r, t) === (m[2] === 'major' ? 4 : 3) && up(r, f) === 7; }],
    ['chord of a numeral', /^In the key of (\S+) major, which chord is (\S+)\?/, (m, a) => { const i = RN.indexOf(m[2]); return major(m[1])[i] + Q[i] === a; }],
    ['numeral of a chord', /^In the key of (\S+) major, what is the Roman numeral for (\S+)\?/, (m, a) => { const i = RN.indexOf(a); return major(m[1])[i] + Q[i] === m[2]; }],
    ['numeral in minor', /^In the key of (\S+) minor, which chord is (\S+)\?/, (m, a) => { const s = minor(m[1]); return { i: s[0] + 'm', iv: s[3] + 'm', V: s[4], VI: s[5] }[m[2]] === a; }],
    ['chord for a tune', /^In (\S+) major, the strong notes of a measure are (\S+) and (\S+)\./, (m, a) => { const s = major(m[1]), i = s.indexOf(/\((\S+)\)/.exec(a)[1]), t = [0, 2, 4].map(x => s[(i + x) % 7]); return t.includes(m[2]) && t.includes(m[3]); }, true],
    ['non-chord note', /^Over a (\S+) major chord \((\S+) (\S+) (\S+)\) the tune goes (\S+)–(\S+)–(\S+)\./, (m, a) => { const t = [m[2], m[3], m[4]]; return !t.includes(m[6]) && t.includes(m[5]) && t.includes(m[7]) && (m[5] === m[7]) === (a === 'neighbor note'); }],
    ['key of a part', /^A piece sounds in (\S+) major\. In which key is the part for (.+) written/, (m, a) => (pc(m[1]) + (/A$/.test(m[2]) ? 3 : /F$/.test(m[2]) ? 7 : /E♭/.test(m[2]) ? 9 : 2)) % 12 === pc(a.split(' ')[0])],
    ['sounding note', /^A (.+) plays a written (\S+)\. What sounds/, (m, a) => (pc(m[2]) - (/B♭/.test(m[1]) ? 2 : /F$/.test(m[1]) ? 7 : 9) + 12) % 12 === pc(a.replace(/^The | below$/g, ''))],
    ['pentatonic', /^Which notes make the (\S+) major pentatonic/, (m, a) => [0, 1, 2, 4, 5].map(i => major(m[1])[i]).join(' ') === a],
    ['related key', /^Which of these is closely related to (\S+) major/, (m, a) => { const [t, md] = a.split(' '), k = SIGS[md === 'major' ? t : relMajor(t)]; return k !== undefined && Math.abs(k - SIGS[m[1]]) <= 1; }, true],
    // harmony, counterpoint and form at college level
    ['two voices', /^The bass (?:stays on (\S+)|goes (up|down) from (\S+) to (\S+)) while the soprano goes (up|down) from (\S+) to (\S+)\./, (m, a) => { if (m[1]) return a === 'oblique motion'; if (m[2] !== m[5]) return a === 'contrary motion'; const x = [letters(m[3], m[6]), up(m[3], m[6])].join(), y = [letters(m[4], m[7]), up(m[4], m[7])].join(); return a === (x === '5,7' && y === '5,7' ? 'parallel 5ths' : x === '1,0' && y === '1,0' ? 'parallel octaves' : x[0] === '3' && y[0] === '3' ? 'parallel 3rds' : '?'); }],
    ['doubled note', /^(\S+) (\S+) (\S+) is written for four voices in root position/, (m, a) => a === m[1] && letters(m[1], m[2]) === 3 && letters(m[1], m[3]) === 5],
    ['figured bass', /^In (\S+) major the bass note (\S+) has (.+)\. Which notes/, (m, a) => { const s = major(m[1]), i = s.indexOf(m[2]), f = { 'no figure at all': [3, 5], 'the figure 6': [3, 6], 'the figures 6/4': [4, 6], 'the figure 7': [3, 5, 7], 'the figures 6/5': [3, 5, 6], 'the figures 4/3': [3, 4, 6], 'the figures 4/2': [2, 4, 6] }[m[3]]; return i >= 0 && f.map(n => s[(i + n - 1) % 7]).join(' ') === a; }],
    ['figures of V7', /^V7 of (\S+) major is (\S+) (\S+) (\S+) (\S+)\. With (\S+) in the bass/, (m, a) => { const s = major(m[1]), t = [s[4], s[6], s[1], s[3]]; return t.join() === m.slice(2, 6).join() && ['7', '6/5', '4/3', '4/2'][t.indexOf(m[6])] === a; }],
    ['note outside the chord', /^Over (\S+) major \((\S+) (\S+) (\S+)\) a tune goes (\S+)–(\S+)–(\S+)\./, (m, a) => { const t = [m[2], m[3], m[4]], step = (x, y) => [2, 7].includes(letters(x, y)), i = step(m[5], m[6]), o = step(m[6], m[7]); return t.includes(m[5]) && !t.includes(m[6]) && t.includes(m[7]) && a === (i && o ? (m[5] === m[7] ? 'a neighbor note' : 'a passing note') : o ? 'an appoggiatura' : i ? 'an escape note' : '?'); }],
    ['suspension', /^The bass plays (\S+)\. Above it (\S+) is held over from the chord before, and then falls to (\S+)\./, (m, a) => { const n = letters(m[1], m[2]), r = letters(m[1], m[3]); return a === (n === 4 && r === 3 ? '4–3' : n === 7 && r === 6 ? '7–6' : n === 2 && r === 1 ? '9–8' : '?'); }],
    ['secondary dominant', /^In (\S+) major, which chord is V7\/(\S+)\?/, (m, a) => { const goal = major(m[1])[RN.indexOf(m[2])]; return /7$/.test(a) && a.slice(0, -1) === spell(goal, 5, 7); }],
    ['the new note', /^Which note of V7\/(\S+) in (\S+) major does not belong/, (m, a) => { const s = major(m[2]), r = spell(s[RN.indexOf(m[1])], 5, 7); return [r, spell(r, 3, 4), spell(r, 5, 7), spell(r, 7, 10)].includes(a) && !s.includes(a); }, true],
    ['falling 5ths', /^A sequence in falling 5ths in (\S+) major has reached (\S+)\./, (m, a) => { const s = major(m[1]).map((n, i) => n + Q[i]), i = s.indexOf(m[2]); return i >= 0 && s[(i + 3) % 7] === a; }],
    ['falling 3rds', /^The bass of a sequence in (\S+) major goes (\S+)–(\S+)–(\S+)\./, (m, a) => { const down4 = (x, y) => letters(y, x) === 4, step = (x, y) => letters(x, y) === 2; return major(m[1]).includes(a) && (down4(m[2], m[3]) ? step(m[3], m[4]) && down4(m[4], a) : step(m[2], m[3]) && down4(m[3], m[4]) && step(m[4], a)); }],
    ['borrowed chord', /^In (\S+) major, which chord is (\S+), borrowed/, (m, a) => a === { i: m[1] + 'm', iv: spell(m[1], 4, 5) + 'm', '♭III': spell(m[1], 3, 3), '♭VI': spell(m[1], 6, 8), '♭VII': spell(m[1], 7, 10) }[m[2]]],
    ['Neapolitan', /^What is the Neapolitan chord in (\S+) minor/, (m, a) => a === spell(m[1], 2, 1) + ' major'],
    ['Neapolitan bass', /^In (\S+) minor the Neapolitan sixth stands/, (m, a) => a === spell(m[1], 4, 5)],
    ['augmented sixth', /^Which notes make the (Italian|French|German) sixth in (\S+) minor/, (m, a) => a === [spell(m[2], 6, 8), m[2], ...{ Italian: [], French: [spell(m[2], 2, 2)], German: [spell(m[2], 3, 3)] }[m[1]], spell(m[2], 4, 6)].join(' ')],
    ['it opens', /^An augmented sixth in (\S+) minor holds (\S+) below and (\S+) above/, (m, a) => m[2] === spell(m[1], 6, 8) && m[3] === spell(m[1], 4, 6) && a === 'both to ' + spell(m[1], 5, 7)],
    ['shared note', /^Which note do the chords of (\S+) major and (\S+) major share/, (m, a) => [m[1], m[2]].every(r => [r, spell(r, 3, 4), spell(r, 5, 7)].includes(a)), true],
    ['sounds like', /^On a keyboard the German sixth of (\S+) minor sounds/, (m, a) => a === spell(m[1], 6, 8) + '7'],
    ['the other door', /^The German sixth of (\S+) minor sounds like (\S+)7\. As/, (m, a) => m[2] === spell(m[1], 6, 8) && a === spell(m[1], 2, 1) + ' major'],
    ['leading-note chord', /^(\S+)°7 is the leading-note chord of which/, (m, a) => a === spell(m[1], 2, 1) + ' minor'],
    ['consonance', /^In strict two-part writing, what is an? (.+) above the bass/, (m, a) => { const s = SIZE[m[1]] || [8, 12]; return a === (/^perfect (5th|octave)/.test(m[1]) ? 'a perfect consonance' : [3, 6].includes(s[0]) && /major|minor/.test(m[1]) ? 'an imperfect consonance' : 'a dissonance'); }],
    ['fugue answer', /^A fugue subject is in (\S+) (major|minor)\./, (m, a) => a === `${spell(m[1], 5, 7)} ${m[2]}`],
    ['second theme', /^In a Classical sonata movement in (\S+) (major|minor)/, (m, a) => a === (m[2] === 'major' ? spell(m[1], 5, 7) : spell(m[1], 3, 3)) + ' major'],
    ['second theme at home', /^In a sonata movement in (\S+) major, in which key does the second theme return/, (m, a) => a === m[1] + ' major'],
    ['row upside down', /^A row begins with the notes 0 (\d+) (\d+)\./, (m, a) => { const x = a.split(' ').map(Number); return x.length === 3 && x[0] === 0 && (x[1] + +m[1]) % 12 === 0 && (x[2] + +m[2]) % 12 === 0; }, true],
    ['row backward', /^A twelve-tone row ends with the notes (.+)\. How/, (m, a) => a.split(' ').reverse().join(' ') === m[1], true],
    ['interval class', /^Two notes lie (\d+) half steps? apart/, (m, a) => +a === (+m[1] > 6 ? 12 - m[1] : +m[1])],
    ['prime form', /^What is the prime form of the notes (.+)\?/, (m, a) => { const p = m[1].split(' ').map(pc), all = []; for (const way of [1, -1]) for (let t = 0; t < 12; t++) { const x = p.map(n => (((way * n + t) % 12) + 12) % 12).sort((i, j) => i - j); if (x[0] === 0) all.push(x); } all.sort((x, y) => x[2] - y[2] || x[1] - y[1]); return all[0].join(' ') === a; }],
    ['ii–V–I', /^What is ii–V–I in (\S+) major/, (m, a) => { const s = major(m[1]); return a === `${s[1]}m7 ${s[4]}7 ${s[0]}maj7`; }],
    ['guide tones', /^Which are the guide tones of (\S+?)(maj7|m7|7)\?/, (m, a) => a === `${spell(m[1], 3, m[2] === 'm7' ? 3 : 4)} and ${spell(m[1], 7, m[2] === 'maj7' ? 11 : 10)}`],
    ['tritone substitute', /^Which dominant seventh can stand in for (\S+)7 as/, (m, a) => /7$/.test(a) && up(m[1], a.slice(0, -1)) === 6],
    ['extension', /^What is the (9th|13th|raised 11th|lowered 9th) of (\S+)7\?/, (m, a) => a === spell(m[2], ...{ '9th': [2, 2], '13th': [6, 9], 'raised 11th': [4, 6], 'lowered 9th': [2, 1] }[m[1]])],
    // rhythm and meter in the last reading units
    ['a grid for two rhythms', /^What is the smallest number of equal parts into which a beat must be divided to place (\d+) notes exactly against (\d+)/, (m, a) => { let n = 1; while (n % m[1] || n % m[2]) n++; return +a === n; }, true],
    ['moments in a polyrhythm', /^One hand plays (\d+) even notes while the other plays (\d+)\./, (m, a) => { const at = new Set(); [+m[1], +m[2]].forEach(n => { for (let i = 0; i < n; i++) at.add((i / n).toFixed(5)); }); return +a === at.size; }, true],
    ['a related tempo', /^♩ = (\d+)\. Then comes the instruction “(.+) = (.+)”/, (m, a) => { const len = { '♩': 1, '♩.': 1.5, 'triplet eighth': 1 / 3, eighth: 0.5 }; return Math.abs(+a - (m[1] * len[m[3]]) / len[m[2]]) < 1e-6; }, true],
    ['beats in a measure of groups', /^A measure of (\d+)\/8 is beamed (.+)\. On which/, (m, a) => { const g = m[2].split(' + ').map(Number), at = g.map((_, i) => 1 + g.slice(0, i).reduce((x, y) => x + y, 0)); return g.reduce((x, y) => x + y, 0) === +m[1] && a.match(/\d+/g).join() === at.join(); }, true],
    ['transposing by clef', /^Which clef do you imagine, to read a part in (\S+) /, (m, a) => ({ tenor: 'B', soprano: 'A', 'mezzo-soprano': 'F', bass: 'E', alto: 'D', baritone: 'G' })[a.replace(' clef', '')] === m[1][0], true],
    // the sums in Preparing for an Audition/Performance
    ['safe loudness', /^A rule for workplaces allows eight hours a day at 85 decibels.* allow at (\d+) decibels\?/, (m, a) => { const n = parseInt(a, 10) * (/hour/.test(a) ? 60 : 1); return n === 480 / 2 ** ((m[1] - 85) / 3); }, true],
    ['time left', /^Your program may last (\d+) minutes\. You have chosen pieces of (.+?) minutes? and (.+?) minutes?\./, (m, a) => { const n = s => parseInt(s, 10) + (/½/.test(s) ? 0.5 : 0); return n(a) === m[1] - n(m[2]) - n(m[3]); }, true],
    ['metronome ladder', /^You play a passage perfectly at ♩ = (\d+)\. You want ♩ = (\d+), and you raise the metronome by (\d+) a day/, (m, a) => parseInt(a, 10) === (m[2] - m[1]) / m[3], true],
    ['beat pattern', /^A conductor beats (two|three|four) in a measure with the right hand\. .* beat (\d) go/, (m, a) => { const n = { two: 2, three: 3, four: 4 }[m[1]]; return a === (+m[2] === 1 ? 'down' : +m[2] === n ? 'up' : n === 3 || +m[2] === 3 ? 'to the right' : 'to the left'); }, true],
    ['who wrote it', /^Who wrote (.+)\?$/, (m, a) => { const w = WORKS.find(x => x[0] === m[1]); return !w || w[1] === a; }],      // (another course may ask it about a work of its own)
    ['which came first', /^Which of these two came first\?/, null],
    ['when', /^When did this work by (.+?) first appear: (.+)\?/, (m, a) => { const w = WORKS.find(x => m[1] === x[1] && m[2] === x[0]); return Math.abs(+a.slice(6) - w[2]) <= 5; }, true],
  ];
  const HEARD = { Major: '4,7', Minor: '3,7', Diminished: '3,6', Augmented: '4,8', 'dominant 7th': '4,7,10', 'major 7th': '4,7,11', 'minor 7th': '3,7,10', 'half-diminished 7th': '3,6,10' }, INV = { 'root position': ['4,7', '3,7'], 'first inversion': ['3,8', '4,9'], 'second inversion': ['5,9', '5,8'] };
  const one = (id, it) => {
    const q = bare(it.q), a = bare(it.choices[it.answer]), others = it.choices.filter((_, k) => k !== it.answer).map(bare);
    const hit = (name, right) => { seen[name] = (seen[name] || 0) + 1; ok(right, `${id}: “${q}” gives “${a}”`); };
    for (const [name, re, right, only] of RULES) { const m = re.exec(q); if (!m) continue; if (!right) { const y = t => WORKS.find(w => w[0].toLowerCase() === t.toLowerCase())[2]; hit(name, others.length === 1 && y(a) < y(others[0]) - 11); return; } hit(name, right(m, a)); if (only) others.forEach(o => ok(!right(m, o), `${id}: “${q}” has a second right answer, “${o}”`)); return; }
    if (/^Name this interval/.test(q)) { const [lo, hi] = it.hear.notes, x = /^(\S+) up to (\S+):/.exec(bare(it.explain)), s = SIZE[a.toLowerCase()]; hit('named interval', x && pc(x[1]) === lo % 12 && pc(x[2]) === hi % 12 && (hi - lo) % 12 === s[1] && letters(x[1], x[2]) === s[0]); }
    else if (it.hear && HEARD[a]) { const n = it.hear.notes[0]; hit('kind of chord', n.slice(1).map(x => x - n[0]).join() === HEARD[a]); }
    else if (it.hear && INV[a]) { const n = it.hear.notes[0]; hit('position of a chord', INV[a].includes(n.slice(1).map(x => x - n[0]).join())); }
  };
  LESSONS.filter(l => l.track === 'theory').forEach(l => { for (let i = 0; i < 120; i++) one(l.id, l.more()); l.pool().forEach(it => one(l.id, it)); for (let i = 0; i < 4; i++) l.check().forEach(it => one(l.id, it)); });
  LESSONS.filter(l => l.track !== 'theory').forEach(l => l.practice().filter(x => x.kind === 'mc').forEach(it => one(l.id, it)));
  LESSONS.filter(l => /^reading-(27|28|29)$|^perform-/.test(l.id)).forEach(l => { for (let i = 0; i < 12; i++) l.practice().filter(x => x.kind === 'mc').forEach(it => one(l.id, it)); });
  [...RULES.map(r => r[0]), 'named interval', 'kind of chord', 'position of a chord'].forEach(n => ok((seen[n] || 0) >= 5, `“${n}” questions are no longer recognized by this test (${seen[n] || 0} found): their wording has changed`));
});

part('theory: four-part examples keep the rules they teach', () => {
  // the lessons print chords for four voices: from the bass up, one letter name and octave each
  LESSONS.filter(l => l.track === 'theory').forEach(l => TEACH.page(l));
  const RANGE = [[40, 60], [48, 67], [55, 74], [60, 79]], good = THEORY.shown.filter(x => !x.bad), bad = THEORY.shown.filter(x => x.bad);
  const faults = chords => { const v = chords.map(c => c.split(':')[0].split(' ').map(midiOf)), out = [];
    v.forEach((c, i) => { c.forEach((m, j) => { if (m < RANGE[j][0] || m > RANGE[j][1]) out.push(`${M.midiName(m)} is out of range`); if (j && m < c[j - 1]) out.push('voices cross'); }); if (c[3] - c[2] > 12 || c[2] - c[1] > 12) out.push('a gap of more than an octave between upper voices');
      const n = v[i + 1]; if (n) for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { const x = (c[b] - c[a]) % 12, y = (n[b] - n[a]) % 12; if (c[a] !== n[a] && c[b] !== n[b] && Math.sign(n[a] - c[a]) === Math.sign(n[b] - c[b]) && x === y && (x === 7 || x === 0)) out.push(`parallel ${x ? '5ths' : 'octaves'} at chord ${i + 2}`); } }); return out; };
  ok(good.length >= 14 && bad.length >= 2, `only ${good.length} examples and ${bad.length} faulty ones were found`);
  good.forEach(x => { const f = faults(x.chords); ok(!f.length, `${x.chords.join(' | ')}: ${f.join(', ')}`); }); bad.forEach(x => ok(faults(x.chords).some(f => /parallel/.test(f)), `${x.chords.join(' | ')} is shown as a mistake, but nothing is wrong with it`));
  // no work before its composer was fifteen, or after the composer's death
  const LIVES = { 'Guillaume de Machaut': [1300, 1377], 'Josquin des Prez': [1450, 1521], 'Giovanni Pierluigi da Palestrina': [1525, 1594], 'Claudio Monteverdi': [1567, 1643], 'Henry Purcell': [1659, 1695], 'Antonio Vivaldi': [1678, 1741], 'Johann Sebastian Bach': [1685, 1750], 'George Frideric Handel': [1685, 1759], 'Wolfgang Amadeus Mozart': [1756, 1791], 'Joseph Haydn': [1732, 1809], 'Ludwig van Beethoven': [1770, 1827], 'Franz Schubert': [1797, 1828], 'Hector Berlioz': [1803, 1869], 'Robert Schumann': [1810, 1856], 'Frédéric Chopin': [1810, 1849], 'Felix Mendelssohn': [1809, 1847], 'Giuseppe Verdi': [1813, 1901], 'Richard Wagner': [1813, 1883], 'Modest Mussorgsky': [1839, 1881], 'Georges Bizet': [1838, 1875], 'Johannes Brahms': [1833, 1897], 'Antonín Dvořák': [1841, 1904], 'Pyotr Ilyich Tchaikovsky': [1840, 1893], 'Claude Debussy': [1862, 1918], 'Amy Beach': [1867, 1944], 'John Philip Sousa': [1854, 1932], 'Scott Joplin': [1868, 1917], 'Giacomo Puccini': [1858, 1924], 'Gustav Mahler': [1860, 1911], 'Richard Strauss': [1864, 1949], 'Arnold Schoenberg': [1874, 1951], 'Igor Stravinsky': [1882, 1971], 'Alban Berg': [1885, 1935], 'Maurice Ravel': [1875, 1937], 'William Grant Still': [1895, 1978], 'Dmitri Shostakovich': [1906, 1975], 'Olivier Messiaen': [1908, 1992], 'Aaron Copland': [1900, 1990], 'Benjamin Britten': [1913, 1976], 'John Cage': [1912, 1992], 'Leonard Bernstein': [1918, 1990], 'Krzysztof Penderecki': [1933, 2020], 'Steve Reich': [1936, 2100], 'John Adams': [1947, 2100], 'Caroline Shaw': [1982, 2100] };
  const PERIOD = { 1: [1300, 1750], 2: [1750, 1850], 3: [1850, 1918], 4: [1918, 2100] };
  Object.entries(THEORY.WORKS).forEach(([p, list]) => list.forEach(([work, who, year]) => { ok(LIVES[who], `${who} is not in the list of lives here`); if (LIVES[who]) ok(year >= LIVES[who][0] + 15 && year <= LIVES[who][1], `${work}: ${year}, but ${who} lived ${LIVES[who].join('–')}`); ok(year >= PERIOD[p][0] && year <= PERIOD[p][1], `${work}: ${year} does not belong to lesson ${p}`); }));
});

part('listening questions match what is played', () => {
  const line = it => it.audio.line, notes = it => it.audio.notes, right = it => bare(it.choices[it.answer]);
  const gapOf = it => notes(it)[1] - notes(it)[0], rel = l => l.map(n => [].concat(n.midi)).map(c => c.map(x => x));
  const pictured = it => it.choices.map(c => drawn.get(c.replace(/^<b>.<\/b>/, '')));
  // the instruments, their names and families, written out here on purpose
  const KIN = { violin: ['Violin', 'Strings'], viola: ['Viola', 'Strings'], cello: ['Cello', 'Strings'], bass: ['Double bass', 'Strings'], flute: ['Flute', 'Woodwinds'], oboe: ['Oboe', 'Woodwinds'], clarinet: ['Clarinet', 'Woodwinds'], bassoon: ['Bassoon', 'Woodwinds'],
    trumpet: ['Trumpet', 'Brass'], horn: ['French horn', 'Brass'], trombone: ['Trombone', 'Brass'], tuba: ['Tuba', 'Brass'], mallets: ['Xylophone', 'Percussion'], timpani: ['Timpani', 'Percussion'], drum: ['Snare drum', 'Percussion'], piano: ['Piano', ''], guitar: ['Guitar', ''] };
  const players = it => [...new Set(line(it).map(n => n.by))];
  // a phrase in parts, cut wherever there is a silence of `gap` beats or more: each part as text, counted from its own beginning
  const cut = (l, gap = 0.5) => { const out = []; let end = -9, from = 0; l.forEach(n => { if (n.at - end >= gap) { out.push([]); from = n.at; } out[out.length - 1].push(`${n.midi}/${n.len}@${+(n.at - from).toFixed(3)}`); end = n.at + n.len; }); return out.map(x => x.join(' ')); };
  // the chords of a progression by their bass and their notes, both counted from the first bass note
  const NUMERAL = { '0:0,4,7': 'I', '4:0,4,7': 'I6', '7:0,4,7': 'I6/4', '5:2,5,9': 'ii6', '4:4,7,11': 'iii', '5:0,5,9': 'IV', '7:2,7,11': 'V', '7:2,5,7,11': 'V7', '9:0,4,9': 'vi', '2:0,2,6,9': 'V7/V', '4:2,4,8,11': 'V7/vi', '5:0,5,8': 'iv', '5:1,5,8': 'N6', '8:0,3,6,8': 'Ger6', '6:0,3,6,9': 'vii°7/V' };
  const numerals = l => l.map(n => { const r = x => (((x - l[0].midi[0]) % 12) + 12) % 12; return NUMERAL[`${r(n.midi[0])}:${[...new Set(n.midi.map(r))].sort((a, b) => a - b).join()}`] || '?'; });
  const RULE = {
    same: it => (gapOf(it) === 0) === (right(it) === 'The same'),
    hilo: it => right(it) === (gapOf(it) > 0 ? 'Higher' : gapOf(it) < 0 ? 'Lower' : 'The same'),
    contour: it => { const n = notes(it), top = n.indexOf(Math.max(...n)), low = n.indexOf(Math.min(...n)), w = right(it); return w === 'It goes up' ? n.every((x, i) => !i || x > n[i - 1]) : w === 'It goes down' ? n.every((x, i) => !i || x < n[i - 1]) : w === 'Up, then down' ? top > 0 && top < 3 : low > 0 && low < 3; },
    move: it => { const d = Math.abs(gapOf(it)); return right(it) === (d === 0 ? 'Repeat' : d <= 2 ? 'Step' : d <= 4 ? 'Skip' : 'Leap'); },
    pickStaff: it => { const p = pictured(it).map(o => shown(o).map(n => midiOf(n.name)).join()); return p[it.answer] === notes(it).join() && p.filter(x => x === notes(it).join()).length === 1; },
    matches: it => (shown(drawn.get(it.visual)).map(n => midiOf(n.name)).join() === notes(it).join()) === (right(it) === 'It matches'),
    nameIt: it => pc(right(it)) === notes(it)[1] % 12 && pc(/first note is (\S+)\./.exec(bare(it.q))[1]) === notes(it)[0] % 12,
    finished: it => /came home/.test(right(it)) === /home note/.test(it.explain),
    degree: it => { const n = notes(it), k = n[0][0]; return [0, 2, 4, 5, 7, 9, 11, 12][+right(it)[0] - 1] === n[n.length - 1] - k; },
    interval: it => { const f = notes(it).flat(), d = Math.max(...f) - Math.min(...f), s = { 'minor 2nd': 1, 'major 2nd': 2, 'minor 3rd': 3, 'major 3rd': 4, 'perfect 4th': 5, tritone: 6, 'perfect 5th': 7, 'minor 6th': 8, 'major 6th': 9, 'minor 7th': 10, 'major 7th': 11, octave: 12, 'minor 9th': 13, 'major 9th': 14, 'minor 10th': 15, 'major 10th': 16 }; return s[right(it).toLowerCase()] === d && new RegExp(`\\b${d} half step`).test(it.explain) && !(notes(it)[0] > notes(it)[1] && /rainbow|higher|twinkle|saints|greensleeves|auld|bonnie|jacques/i.test(it.explain)); },
    chord: it => { const c = notes(it)[0]; return c.slice(1).map(x => x - c[0]).join() === { Major: '4,7', Minor: '3,7', Diminished: '3,6', Augmented: '4,8', 'Dominant 7th': '4,7,10', 'Major 7th': '4,7,11', 'Minor 7th': '3,7,10', 'Half-diminished 7th': '3,6,10', 'Diminished 7th': '3,6,9' }[right(it)]; },
    mode: it => { const c = line(it)[line(it).length - 1].midi; return c[1] - c[0] === (right(it) === 'Major' ? 4 : 3); },
    cadence: it => { const b = line(it).map(n => n.midi[0]), home = b[0], end = b.slice(-2).map(x => (((x - home) % 12) + 12) % 12).join(); return end === { A: '7,0', H: '5,7', l: '5,0', D: '7,9' }[/^Plagal/.test(right(it)) ? 'l' : right(it)[0]]; },
    whichChord: it => { const b = line(it).map(n => n.midi[0]); return { I: 0, IV: 5, V: 7, vi: 9 }[right(it)] === (((b[1] - b[0]) % 12) + 12) % 12; },
    metre: it => { const strong = line(it).filter(n => n.vol > 0.5).map(n => n.at); return strong[1] - strong[0] === (/^Three/.test(right(it)) ? 3 : 2); },
    pickRhythm: it => { const at = o => { let t = 0; const out = []; o.notes.forEach(n => { if (!n.rest) out.push(t); t += { w: 4, 'h.': 3, h: 2, 'q.': 1.5, q: 1, 'e.': 0.75, e: 0.5, s: 0.25, et: 1 / 3, qt: 2 / 3, 's.': 0.375 }[n.dur]; }); return out.map(x => x.toFixed(2)).join(); }, p = pictured(it).map(at), h = line(it).filter(n => !n.fixed).map(n => (n.at - 4).toFixed(2)).join(); return p[it.answer] === h && p.filter(x => x === h).length === 1; },
    change: it => { const l = line(it), n = l.length / 2, a = l.slice(0, n), b = l.slice(n), pitch = a.findIndex((x, i) => x.midi !== b[i].midi), time = a.some((x, i) => x.len !== b[i].len); return /beginning|end$/.test(right(it)) ? /beginning/.test(right(it)) === (pitch < n / 2) && pitch >= 0 && !time : /rhythm/.test(right(it)) ? time && pitch < 0 : /higher or lower/.test(right(it)) ? pitch >= 0 && !time : pitch < 0 && !time; },
    feature: it => { const l = line(it), v = l.map(n => n.vol), d = l.slice(1).map((n, i) => n.at - l[i].at), w = right(it), hi = v[v.length - 1] - v[0]; return /^(Louder|Getting louder)/.test(w) ? hi > 0.2 : /^(Softer|Getting softer)/.test(w) ? hi < -0.2 : /detached/i.test(w) ? l.every(n => n.len < 0.5) : /smooth/i.test(w) ? l.every(n => n.len >= 1) : /faster/.test(w) ? d[0] > d[d.length - 1] : /slower/.test(w) ? d[0] < d[d.length - 1] : hi === 0 && Math.abs(d[0] - d[1]) < 1e-9; },
    // the notes, cut where there is silence between them
    pace: it => { const l = line(it), n = l.length / 2, d = [l[1].at - l[0].at, l[n + 1].at - l[n].at], v = [l[0].vol, l[n].vol], w = right(it), tune = a => a.map(x => x.midi).join(); return tune(l.slice(0, n)) === tune(l.slice(n)) && w === (d[1] < d[0] ? 'Faster' : d[1] > d[0] ? 'Slower' : v[1] > v[0] ? 'Louder' : v[1] < v[0] ? 'Softer' : 'The same speed') && (d[0] === d[1] || v[0] === v[1]); },
    longer: it => { const [a, b] = line(it); return right(it) === (a.len > b.len ? 'The first' : a.len < b.len ? 'The second' : 'They are the same') && b.at >= a.at + a.len; },
    syllables: it => { const on = c => c.split(' · ').flatMap((w, i) => ({ ta: [i], 'ti-ti': [i, i + 0.5], sh: [] })[w]).join(), h = line(it).filter(n => !n.fixed).map(n => n.at - 4).join(), all = it.choices.map(c => on(bare(c))); return all[it.answer] === h && all.filter(x => x === h).length === 1; },
    calls: it => { const [ref, ...l] = line(it); return right(it).split(' ').map(w => ref.midi + { sol: 0, mi: -3, la: 2 }[w]).join() === l.map(n => n.midi).join(); },
    again: it => { const g = cut(line(it)); return g.length === 2 && (g[0] === g[1]) === (right(it) === 'The same again'); },
    form: it => { const g = cut(line(it)), seen = []; return g.map(x => { if (!seen.includes(x)) seen.push(x); return 'ABCDE'[seen.indexOf(x)]; }).join(' ') === right(it); },
    added: it => { const [a, b, more] = cut(line(it), 1.5).map(x => x.split(' ').map(y => y.replace(/@.*/, '')).join(' ')), w = right(it); return !more && (w === 'Nothing' ? a === b : w === 'An introduction' ? a !== b && b.endsWith(a) : a !== b && b.startsWith(a)); },
    family: it => { const p = players(it); return p.length === 1 && KIN[p[0]][1] === right(it) && it.explain.includes(KIN[p[0]][0].toLowerCase().replace('french', 'French')) !== (p[0] === 'timpani'); },
    player: it => { const p = players(it); return p.length === 1 && KIN[p[0]][0] === right(it); },
    samePlayer: it => { const p = players(it), l = line(it), n = l.length / 2; return p.length === (right(it) === 'The same instrument' ? 1 : 2) && l.slice(0, n).map(x => x.midi).join() === l.slice(n).map(x => x.midi).join(); },
    howMany: it => { const n = players(it).length; return right(it) === (n === 1 ? 'One' : n === 2 ? 'Two' : 'A whole group') && n !== 3; },
    under: it => { const low = line(it).filter(n => n.by !== 'flute'), m = low.map(n => String(n.midi)), half = m.length / 2, w = right(it); return !low.length ? /^Nothing/.test(w) : low.length === 1 ? /held note/.test(w) && low[0].len >= 8 && !Array.isArray(low[0].midi) : low.every(n => Array.isArray(n.midi)) ? /^Chords that change/.test(w) && new Set(m).size >= 3 && m.slice(0, half).join() !== m.slice(half).join() : /over and over/.test(w) && m.slice(0, half).join() === m.slice(half).join() && new Set(m).size > 1; },
    layers: it => { const p = players(it), l = k => line(it).filter(n => n.by === p[k]), steps = a => a.slice(1).map((n, i) => n.midi - a[i].midi).join(), w = right(it); if (p.length === 1) return /^(One tune|Monophonic)/.test(w); if (l(1).every(n => Array.isArray(n.midi))) return /chords$/.test(w); const copy = steps(l(0)).startsWith(steps(l(1))) && l(1)[0].at > 0; return /^Polyphonic/.test(w) || (copy ? /^A round/ : /^Two different/).test(w); },
    voicePart: it => { const l = line(it), ch = [...l[0].midi].sort((a, b) => a - b); return right(it).split(':')[0] === ['Bass', 'Tenor', 'Alto', 'Soprano'][ch.indexOf(l[l.length - 1].midi)] && ch.length === 4; },
    scene: it => { const l = line(it), d = l.slice(1).map((n, i) => +(n.at - l[i].at).toFixed(3)), m = l.map(n => n.midi), up = m.slice(1).every((x, i) => x > m[i]), even = new Set(d).size === 1, quiet = l.every(n => n.vol <= 0.3);
      return right(it).split(': ')[1] === (up && even ? 'one step up at a time' : players(it)[0] === 'timpani' && new Set(m).size === 1 && l[0].vol < l[12].vol && l[23].vol < l[12].vol ? 'a low roll that swells and fades' : even && new Set(m).size === 2 && m.every((x, i) => i < 2 || x === m[i - 2]) ? 'two notes taking turns, always even' : Array.from({ length: 4 }, (_, i) => d.slice(i * 3, i * 3 + 3).join()).every(x => x === '0.25,0.25,0.5') ? 'short, short, long, again and again' : quiet ? 'soft and slow, rocking in three' : m[0] - m[1] >= 3 && m[0] - m[1] <= 4 && d[1] > l[1].len ? 'one high note, one low note, then silence' : '?'); },
    movement: it => { const l = line(it), low = l.filter(n => n.vol > 0.5).map(n => n.at), sec = l.reduce((a, n) => a + n.len, 0) / l.length * 60 / it.audio.bpm; return right(it) === (low.length > 2 && low.every((x, i) => x === i * 3) ? 'A dance in three' : sec > 0.9 ? 'Slow and singing' : sec < 0.3 ? 'Fast and running' : '?'); },
    // the harder questions of ear2.js
    position: it => { const n = notes(it)[0]; return right(it) === { '4,7': 'Root position', '3,7': 'Root position', '3,8': 'First inversion', '4,9': 'First inversion', '5,9': 'Second inversion', '5,8': 'Second inversion', '4,7,10': 'Root position', '3,6,8': 'First inversion', '3,5,9': 'Second inversion', '2,6,9': 'Third inversion' }[n.slice(1).map(x => x - n[0]).join()]; },
    progression: it => numerals(line(it)).join(' – ') === right(it) && it.choices.length === 4,
    chromatic: it => { const c = numerals(line(it)); return c.slice(2).join() === 'I6/4,V,I' && right(it).endsWith({ 'V7/V': 'V7/V', iv: 'borrowed iv', N6: 'Neapolitan sixth', Ger6: 'augmented sixth' }[c[1]]); },
    journey: it => { const l = line(it), last = l[l.length - 1].midi, d = (((last[0] - l[0].midi[0]) % 12) + 12) % 12, minor = last.some(x => (x - last[0] + 120) % 12 === 3); return right(it) === { 0: 'In the home key', 7: 'In the dominant', 5: 'In the subdominant', 9: 'In the relative minor' }[d] && minor === (d === 9); },
    groups: it => { const l = line(it), n = l.length / 4, on = l.slice(0, n).map((x, i) => (x.vol >= 0.5 ? i : -1)).filter(i => i >= 0); return on.map((x, i) => (on[i + 1] || n) - x).join(' + ') === right(it) && l.every((x, i) => x.midi === l[i % n].midi); },
    against: it => { const one = line(it).filter(n => n.at < 2 - 1e-6), hi = one.filter(n => n.midi === 79).length, lo = one.filter(n => n.midi === 55).length; return right(it) === `${Math.max(hi, lo)} against ${Math.min(hi, lo)}` && one.filter(n => n.at === 0).length === 2; },
    modeName: it => { const l = line(it), s = l.slice(1, 9).map(n => n.midi - l[1].midi).join(); return right(it) === { '0,2,4,5,7,9,11,12': 'Ionian (major)', '0,2,3,5,7,9,10,12': 'Dorian', '0,1,3,5,7,8,10,12': 'Phrygian', '0,2,4,6,7,9,11,12': 'Lydian', '0,2,4,5,7,9,10,12': 'Mixolydian', '0,2,3,5,7,8,10,12': 'Aeolian (natural minor)' }[s]; },
    scaleKind: it => { const m = line(it).map(n => n.midi), s = m.slice(0, (m.length + 1) / 2).map(x => x - m[0]).join(); return right(it) === { '0,2,4,6,8,10,12': 'Whole-tone', '0,1,3,4,6,7,9,10,12': 'Octatonic', '0,1,2,3,4,5,6,7,8,9,10,11,12': 'Chromatic', '0,2,4,7,9,12': 'Major pentatonic', '0,2,3,5,7,8,11,12': 'Harmonic minor', '0,3,5,6,7,10,12': 'Blues' }[s]; },
    misprint: it => { const B = { h: 2, 'h.': 3, q: 1, 'q.': 1.5, e: 0.5 }, page = [[]], heard = [[], [], [], []]; drawn.get(it.visual).notes.forEach(n => (n.bar ? page.push([]) : page[page.length - 1].push(`${midiOf(n.name)}/${B[n.dur]}`))); line(it).forEach(n => heard[Math.floor(n.at / 4 + 1e-6)].push(`${n.midi}/${n.len}`)); const off = page.map((b, i) => (b.join() === heard[i].join() ? 0 : i + 1)).filter(Boolean); return page.length === 4 && off.length === 1 && right(it) === `Measure ${off[0]}`; },
    audiate: it => { const p = drawn.get(it.visual).notes.filter(n => !n.bar).map(n => midiOf(n.name)).join(), l = line(it), v = [l.filter(n => n.at < 9.5), l.filter(n => n.at >= 9.5)].map(x => x.map(n => n.midi).join()); return v.filter(x => x === p).length === 1 && right(it) === (v[0] === p ? 'The first' : 'The second'); },
    twoPart: it => { const p = pictured(it).map(o => o.notes.map(n => n.names.map(midiOf).join('+')).join()), h = line(it).map(n => n.midi.join('+')).join(); return p[it.answer] === h && p.filter(x => x === h).length === 1; },
    whichVoice: it => { const [a, b] = notes(it); return right(it) === (a[0] === b[0] ? 'Only the upper voice' : a[1] === b[1] ? 'Only the lower voice' : 'Both voices') && a.join() !== b.join(); },
    tuned: it => { const [a, b] = notes(it), want = /perfect 5th/.test(it.q) ? 7.02 : /octave/.test(it.q) ? 12 : 0, c = Math.round((b - a - want) * 100);      // (a pure 5th, 3 to 2, has 702 cents)
      return right(it) === (c === 0 ? 'In tune' : c > 0 ? 'Too high' : 'Too low') && (!c || new RegExp(`\\b${Math.abs(c)} cents`).test(it.explain)) && Math.abs(c) <= 40; },
    shaped: it => { const l = line(it), n = l.length / 2, v = [l.slice(0, n), l.slice(n)], grows = a => { const top = a.findIndex(x => x.midi === Math.max(...a.map(y => y.midi))); return a[top].vol > a[0].vol + 0.3 && a[top].vol > a[n - 1].vol + 0.3; }, even = a => new Set(a.map(x => x.vol)).size === 1; return v[0].map(x => x.midi).join() === v[1].map(x => x.midi).join() && right(it) === (grows(v[0]) && even(v[1]) ? 'In the first' : grows(v[1]) && even(v[0]) ? 'In the second' : '?'); },
    strict: it => { const l = line(it), n = l.length / 2, even = a => { const d = a.slice(1).map((x, i) => x.at - a[i].at); return Math.max(...d) - Math.min(...d) < 1e-6; }, v = [even(l.slice(0, n)), even(l.slice(n))]; return v[0] !== v[1] && right(it) === (v[0] ? 'The first' : 'The second'); },
    together: it => { const l = line(it), d = []; for (let i = 0; i < l.length; i += 2) { const [a, b] = [l[i], l[i + 1]].sort((x, y) => x.midi - y.midi); d.push(+(b.at - a.at).toFixed(3)); } return new Set(d).size === 1 && right(it) === (d[0] === 0 ? 'Together' : d[0] > 0 ? 'The upper player is late' : 'The lower player is late'); },
    // each style has a mark that none of the others has, looked for here in the notes themselves
    style: it => { const l = line(it), one = l.filter(n => !Array.isArray(n.midi)), ch = l.filter(n => Array.isArray(n.midi)), shape = n => n.midi.slice(1).map(x => x - n.midi[0]).join(), pcs = l.flatMap(n => [].concat(n.midi).map(m => m % 12)), alone = l.every((n, i) => !i || n.at >= l[i - 1].at + l[i - 1].len - 1e-6), on = t => l.filter(n => Math.abs(n.at - t) < 1e-3), steps = one.slice(1).map((n, i) => Math.abs(n.midi - one[i].midi)), near = (a, b) => Math.abs(a - b) < 1e-3;
      const MARK = { Plainchant: () => alone && !ch.length && steps.every(s => s <= 5) && new Set(l.map(n => n.len)).size > 4, 'Medieval organum': () => !one.length && ch.every(n => shape(n) === '7,12'), 'Renaissance polyphony': () => [4, 8, 12].every(t => { const v = [0, 2, 4, 5, 6, 7].map(d => one.filter(n => near(n.at, d + t)).map(n => n.midi)), s = [0, 2, 4, 5, 6, 7].map(d => (one.find(n => near(n.at, d)) || {}).midi); return [-24, -12, 0, 12].some(o => v.every((x, i) => x.includes(s[i] + o))); }),
        Baroque: () => Array.from({ length: 32 }, (_, i) => on(i / 4).length > 0).every(Boolean) && one.filter(n => n.vol >= 0.5).length > 7, Classical: () => { const a = one.filter(n => n.vol < 0.3 && near(n.len, 0.5)).map(n => n.midi); return a.length === 28 && a.every((x, i) => i % 4 !== 3 || (x === a[i - 2] && a[i - 3] < a[i - 1] && a[i - 1] < x)); }, Romantic: () => { const a = one.filter(n => n.vol < 0.3 && near(n.len, 0.5)).map(n => n.midi); return a.length === 28 && a.every((x, i) => i % 4 !== 3 || x - a[i - 3] >= 22); },
        Impressionist: () => ch.length > 5 && ch.every(n => shape(n) === '4,8') && new Set(pcs.map(p => p % 2)).size === 1, 'Twelve-tone music': () => alone && pcs.length === 12 && new Set(pcs).size === 12 && steps.some(s => s > 12), Ragtime: () => { const a = l.filter(n => near(n.vol, 0.34)); return a.length === 15 && a.every((n, i) => near(n.at, i / 2) && Array.isArray(n.midi) === (i % 2 === 1)); },
        Bebop: () => Array.from({ length: 13 }, (_, i) => one.some(n => near(n.at, i) && n.vol >= 0.5)).every(Boolean) && l.filter(n => near(n.at % 1, 2 / 3)).length === 12, Minimalism: () => one.length > 18 && one.slice(0, 18).every((n, i) => near(n.at, i / 4) && (i < 6 || n.midi === one[i - 6].midi)) };
      return Object.keys(MARK).filter(k => MARK[k]()).join() === right(it) && it.choices.length === 4; },
    dictation: it => { const p = pictured(it).map(o => shown(o).map(n => midiOf(n.name)).join()), h = line(it).map(n => n.midi).join(); return p[it.answer] === h && p.filter(x => x === h).length === 1; },
  };
  const HOW = { hilo: [{}, { sizes: [1, 2] }], move: [{}, { kinds: ['Repeat', 'Step', 'Skip', 'Leap'] }], pickStaff: [{}, { clef: 'bass', pool: ['G2', 'A2', 'B2', 'C3', 'D3'], len: 4 }], matches: [{}, { len: 3 }], degree: [{}, { set: [1, 2, 3, 4, 5, 6, 7] }], interval: [{}, { how: 'down' }, { how: 'together', set: ['Minor 2nd', 'Octave', 'Tritone'] }, { how: 'both', set: ['Minor 9th', 'Major 9th', 'Minor 10th', 'Major 10th', 'Octave'] }, { set: ['Minor 3rd', 'Perfect 4th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th'] }],
    chord: [{}, { set: ['Major', 'Minor', 'Augmented', 'Diminished'] }, { set: ['Dominant 7th', 'Major 7th', 'Minor 7th'] }, { set: ['Half-diminished 7th', 'Diminished 7th', 'Dominant 7th'] }], position: [{}, { seventh: true }], progression: [{ level: 1 }, { level: 2 }, { level: 3 }], groups: [{}, { of: [7] }], against: [{}, { max: 4 }], tuned: [{}, { cents: [15, 25], over: [0, 7, 12] }], cadence: [{}, { all: true }], whichChord: [{}, { set: ['I', 'IV', 'V', 'vi'] }], pickRhythm: [{ level: 'ta' }, { level: 1 }, { level: 2 }, { level: 3 }, { level: 4 }, { level: 5 }, { level: 6 }], change: [{}, { kinds: ['pitch', 'rhythm'] }, { kinds: ['pitch', 'rhythm', 'none'] }],
    pace: [{}, { mix: true }], syllables: [{}, { rests: false }], calls: [{}, { la: false }, { long: true }, { long: true, la: false }], form: [{}, { set: ['ABA', 'AAB', 'ABC', 'AABA', 'ABAB', 'ABACA', 'ABAC'] }], player: [{}, { set: ['violin', 'cello', 'bass', 'guitar', 'piano'] }], samePlayer: [{}, { close: true }], layers: [{}, { names: true, set: ['one', 'chords', 'round'] }, { names: true, set: ['one', 'chords', 'partner'] }], voicePart: [{}, { outer: true }], scene: [{}, { n: 4 }] };
  Object.keys(EAR).filter(k => !['forUnit', 'higher', 'SOLFA', 'by', 'PLAYERS', 'DEMO'].includes(k)).forEach(k => ok(RULE[k], `“${k}” listening questions have no check here`));
  for (const [kind, right_] of Object.entries(RULE)) for (const o of HOW[kind] || [{}]) for (let i = 0; i < 80; i++) {
    drawn.clear();
    const it = EAR[kind](o), all = it.audio.notes ? it.audio.notes.flat() : it.audio.line.flatMap(n => n.midi);
    ok(it.choices.length >= 2 && new Set(it.choices).size === it.choices.length && it.answer >= 0, `${kind}: bad choices`);
    ok(all.every(m => m >= 36 && m <= 96), `${kind}: plays a note out of range`);
    ok((it.audio.line || []).every(recorded), `${kind}: there is no recording for ${JSON.stringify((it.audio.line || []).find(n => !recorded(n)))}`);
    ok(right_(it), `${kind}: “${bare(it.q)}” gives “${bare(it.choices[it.answer])}” for ${JSON.stringify(it.audio).slice(0, 160)}`);
  }
});

part('fingerings are physically right', () => {
  // Guitar pieces of the upper units show only fingers that were written for them (`ownFinger`): a calculated one was too often wrong (see js/curriculum-core.js).
  let own = 0; LESSONS.filter(l => /guitar$/.test(l.track) && l.unit > 15).forEach(L => L.practice().forEach(it => {
    if (it.kind !== 'timed' || !it.staffToo) return;
    const s = it.seq.filter(e => e.f > 0 && !e.rest && !e.tied), written = s.some(e => e.ownFinger); if (written) own++;
    s.forEach(e => ok(!e.finger || /^[pima]$/.test(e.finger) || (written && e.finger >= 1 && e.finger <= 4), `${L.id} “${it.title}”: finger ${e.finger} on string ${e.s}, fret ${e.f} was not written for this piece`));
  }));
  ok(own > 20, `only ${own} lines of the upper guitar units have fingers of their own`);
  // brass: a valve or slide position lowers the tube's own notes by a fixed number of half steps
  const VALVE = { open: 0, 2: 1, 1: 2, '1 2': 3, '2 3': 4, '1 3': 5, '1 2 3': 6 }, OPEN = { trumpet: [60, 67, 72, 76, 79, 84], horn: [48, 55, 60, 64, 67, 72, 74, 76, 79, 84], tuba: [34, 41, 46, 50, 53, 58], trombone: [46, 53, 58, 62, 65, 70] };
  // strings: how far above the open string each finger reaches in first (and, on the bass, half) position
  const REACH = { viola: { 'low 1st': 1, '1st': 2, 'low 2nd': 3, 'high 2nd': 4, '3rd': 5, 'high 3rd': 6, '4th': 7 }, cello: { '1st finger drawn back': 1, '1st': 2, '2nd': 3, '3rd': 4, '4th': 5 }, bass: { '1st finger, half position': 1, '1st': 2, '2nd': 3, '4th': 4 } };
  for (const [id, open] of Object.entries(OPEN)) INSTRUMENTS.of(id).known(12).forEach(n => { const f = INSTRUMENTS.of(id).fingering(midiOf(n)), low = id === 'trombone' ? +f[0] - 1 : VALVE[/open/.test(f) ? 'open' : f.replace(/[^\d ]/g, '').trim().replace(/\s+/g, ' ')]; ok(open.includes(midiOf(n) + low), `${id}: ${M.pretty(n)} cannot be played with ${f}`); });
  for (const [id, reach] of Object.entries(REACH)) { const I = INSTRUMENTS.of(id); I.known(12).forEach(n => { const f = I.fingering(midiOf(n)), m = /^open (\w) string$/.exec(f) || /^(\w) string, (.+)$/.exec(f), st = m && I.strings.find(s => s.name === m[1]), d = m && (m[2] ? reach[m[2]] ?? reach[m[2].replace(/ finger$/, '')] : 0); ok(st && d !== undefined && st.midi + d === midiOf(n), `${id}: ${M.pretty(n)} is not ${f}`); }); }
  // woodwind: the basic fingerings published by The Woodwind Fingering Guide (wfg.woodwind.org), read on 2026-12-23.
  //   note thumb left-hand right-hand [keys]     h = half-hole; thumb: T hole, R register key, TR both, I and II octave keys, - none
  const PUBLISHED = {
    flute: `C4 T 123 123 C, D4 T 123 123, Eb4 T 123 123 Eb, E4 T 123 12- Eb, F4 T 123 1-- Eb, F#4 T 123 --3 Eb, G4 T 123 --- Eb, G#4 T 123 --- G# Eb, A4 T 12- --- Eb, Bb4 T 1-- 1-- Eb, B4 T 1-- --- Eb, C5 - 1-- --- Eb,
      C#5 - --- --- Eb, D5 T -23 123, Eb5 T -23 123 Eb, E5 T 123 12- Eb, F5 T 123 1-- Eb, F#5 T 123 --3 Eb, G5 T 123 --- Eb, G#5 T 123 --- G# Eb, A5 T 12- --- Eb, Bb5 T 1-- 1-- Eb, B5 T 1-- --- Eb, C6 - 1-- --- Eb`,
    clarinet: `E3 T 123 123 E, F3 T 123 123 F, F#3 T 123 123 F#, G3 T 123 123, A3 T 123 12-, Bb3 T 123 1--, B3 T 123 -2-, C4 T 123 ---, D4 T 12- ---, E4 T 1-- ---, F4 T --- ---, F#4 - 1-- ---, G4 - --- ---, A4 - --- --- A, Bb4 R --- --- A,
      B4 TR 123 123 E, C5 TR 123 123 F, C#5 TR 123 123 F#, D5 TR 123 123, E5 TR 123 12-, F5 TR 123 1--, F#5 TR 123 -2-, G5 TR 123 ---, A5 TR 12- ---, B5 TR 1-- ---, C6 TR --- ---`,
    oboe: `C4 - 123 123 C, D4 - 123 123, Eb4 - 123 123 Eb, E4 - 123 12-, F4 - 123 12- F, F#4 - 123 1--, G4 - 123 ---, G#4 - 123 --- G#, A4 - 12- ---, Bb4 - 12- 1--, B4 - 1-- ---, C5 - 1-- 1--, C#5 - h23 123 C#, D5 - h23 123, Eb5 - h23 123 Eb,
      E5 I 123 12-, F5 I 123 12- F, F#5 I 123 1--, G5 I 123 ---, G#5 I 123 --- G#, A5 II 12- ---, Bb5 II 12- 1--, B5 II 1-- ---, C6 II 1-- 1--`,
    bassoon: `Bb1 - 123 123 Bb B C D E F, C2 - 123 123 C D E F, D2 - 123 123 D E F, E2 - 123 123 W E F, F2 - 123 123 W F, F#2 - 123 123 W F# F, G2 - 123 123 W, G#2 - 123 123 W G#, A2 - 123 12- W, Bb2 - 123 12- W Bb, B2 - 123 1-- W, C3 - 123 --- W, D3 - 12- --- W, Eb3 - 1-3 --- W,
      E3 - 1-- --- W, F3 - --- --- W, F#3 - h23 123 W F# F, G3 - h23 123 W Eb, G#3 - h23 123 W G#, A3 - 123 12-, Bb3 - 123 12- Bb, B3 - 123 1--, C4 - 123 ---, D4 - 12- ---, Eb4 - 12- 123, E4 - 1-3 123 Eb`,
  };
  for (const [id, chart] of Object.entries(PUBLISHED)) {
    const I = INSTRUMENTS.of(id), book = {};
    chart.split(/\s*,\s*/).forEach(x => { const [n, th, l, r, ...keys] = x.trim().split(/\s+/); book[midiOf(n)] = [th, l, r, keys.sort().join(' ')].join(' | '); });
    I.known(12).forEach(n => {
      const [th, l, r, ...rest] = I.tab[midiOf(n)].split(' '), hand = h => [...h].map((c, i) => (c === '1' ? i + 1 : c === 'h' ? 'h' : '-')).join('');
      const keys = rest.join(' ').replace(/^\+/, '').replace(/\([^)]*\)/g, '').split(/,| and /).map(k => k.trim().replace(/^low /, '').replace(/ key$/, '').replace('whisper', 'W').replace('♭', 'b').replace('♯', '#')).filter(Boolean).sort().join(' ');
      const have = [th, hand(l), hand(r), keys].join(' | ');
      ok(book[midiOf(n)], `${id}: ${M.pretty(n)} is not in the published chart above`);
      ok(have === book[midiOf(n)], `${id}: ${M.pretty(n)} is ${have}, but the published chart has ${book[midiOf(n)]}`);
    });
  }
  // chords: each shape or set of keys holds exactly the notes of its name
  const seen = new Set();
  // The upper guitar units name jazz chords, which may leave out the root or the fifth, add a ninth or a thirteenth, and put any note at the bottom.
  const JAZZ = { 9: [0, 4, 7, 10, 2], maj9: [0, 4, 7, 11, 2], m9: [0, 3, 7, 10, 2], '7♭9': [0, 4, 7, 10, 1], '7♯9': [0, 4, 7, 10, 3], 13: [0, 4, 7, 10, 9, 2], '7♭13': [0, 4, 7, 10, 8] };
  const chord = (id, name, midis, upper) => { const key = name + midis; if (seen.has(key)) return; seen.add(key);
    if (/^(Stacked fourths|Whole tones)$/.test(name)) return;
    const two = /^([A-G][♯♭]?)(\d?) and ([A-G][♯♭]?)(\d?)$/.exec(name);           // two notes at once
    if (two) return ok(midis.length === 2 && pc(two[1]) === midis[0] % 12 && pc(two[3]) === midis[1] % 12, `${id}: ${name} is played with ${midis.map(x => M.midiName(x)).join(' ')}`);
    const jazz = upper && /^([A-G][♯♭]?)(maj9|m9|7♭9|7♯9|7♭13|13|9|maj7|m7♭5|m7|m6|7|6)$/.exec(name);
    if (jazz) { const set = JAZZ[jazz[2]] || CHORD[jazz[2]] || [0, 3, 7, 9], pcs = midis.map(x => x % 12), at = x => (pc(jazz[1]) + x) % 12; return ok(pcs.every(x => set.map(at).includes(x)) && pcs.includes(at(set[1])) && pcs.includes(at(set[3])), `${id}: ${name} is played with ${midis.map(x => M.midiName(x)).join(' ')}`); }
    const m = /^([A-G][♯♭#b]?)(m7♭5|maj7|dim7|dim|aug|sus4|sus2|m7|m|7|9|6|5|°)?(?:\/([A-G][♯♭]?))?(?: \(?(.*?)\)?)?$/.exec(name);
    if (!m) return ok(false, `${id}: chord name “${name}” is not understood`);
    const want = CHORD[m[2] || ''].map(x => (pc(m[1]) + x) % 12), have = [...new Set(midis.map(x => x % 12))], low = Math.min(...midis) % 12;
    ok(have.every(x => want.includes(x)) && want.every(x => have.includes(x) || x === (pc(m[1]) + 7) % 12), `${id}: ${name} is played with ${midis.map(x => M.midiName(x)).join(' ')}`);
    if (m[3]) ok(low === pc(m[3]), `${id}: ${name} does not have ${m[3]} at the bottom`); else if (/1st inv/.test(m[4] || '')) ok(low === want[1], `${id}: ${name} is not a first inversion`); else if (/2nd inv/.test(m[4] || '')) ok(low === want[2], `${id}: ${name} is not a second inversion`); else if (/3rd inv/.test(m[4] || '')) ok(low === want[3], `${id}: ${name} is not a third inversion`); else ok(low === want[0], `${id}: ${name} does not have its root at the bottom`); };
  LESSONS.forEach(l => [...l.practice(), ...l.test()].forEach(it => { if (it.kind === 'chords') it.chords.forEach(c => chord(l.id, c.name, c.midis, l.unit > 12)); }));
  Object.entries(PRACTICE.shapes).forEach(([name, shape]) => chord('practice room', name, strung(shape)));
  // the diagrams on the Learn pages (one with a title in place of a name, such as “A shape”, is left out)
  LESSONS.filter(l => INSTRUMENTS.of(l.track).fretted).forEach(l => { shapes.length = 0; TEACH.page(l); shapes.forEach(([name, shape]) => { if (/^[A-G][♯♭]?(m|7|maj7|m7|5|dim|aug|sus[24])?( .*)?$/.test(bare(name)) && !/shape|form|box|pattern/i.test(name.replace(/\([^)]*\)/, ''))) chord(l.id, / inv\)/.test(name) ? bare(name) : bare(name).replace(/ .*/, ''), strung(shape)); }); });
});

part('instrument courses teach what they say', () => {
  const ALL = 'C C♯ D♭ D D♯ E♭ E F F♯ G♭ G G♯ A♭ A A♯ B♭ B'.split(' ');
  for (const [id, HW] of Object.entries(ORCHESTRA_PIECES)) {
    const I = INSTRUMENTS.of(id); if (I.rhythmOnly) continue;
    for (let u = 1; u <= 12; u++) {
      const L = LESSONS.find(l => l.id === `${id}-${u}`), known = I.known(u), names = new Set(known.map(n => M.pretty(n).replace(/\d/, ''))), page = text(TEACH.page(L));
      const same = x => [...names].some(k => pc(k) === pc(x));
      // a focus line or a piece note names only notes the learner has met by then
      for (const [what, s] of [['focus line', HW.focus[u - 1]], ['piece note', HW.piece[u - 1]]]) [...text(s).replace(/\(sounding [^)]*\)/g, '').replace(/([A-G][♯♭]?) (major|minor|key)\b/g, '').matchAll(/(?<![A-Za-z“])([A-G][♯♭]|[B-G])(?![A-Za-z♯♭'’”-])/g)].forEach(m => ok(ALL.includes(m[1]) && same(m[1]), `${id}-${u}: the ${what} names ${m[1]}, which has not been taught yet`));
      I.units[u - 1].split(/\s+/).filter(Boolean).forEach(n => ok(page.includes(M.pretty(n)), `${id}-${u}: the page never shows its new note ${M.pretty(n)}`));
      // “a complete octave of G major” must really be there
      const claim = /complete octave of ([A-G][♯♭]?) (major|minor)/.exec(page), have = new Set(known.map(midiOf));
      const whole = (t, kind) => [...have].some(m => m % 12 === pc(t) && (kind === 'major' ? [0, 2, 4, 5, 7, 9, 11, 12] : [0, 2, 3, 5, 7, 8, 11, 12]).every(x => have.has(m + x)));
      if (claim) ok(whole(claim[1], claim[2]), `${id}-${u}: says that ${claim[1]} ${claim[2]} is complete, and it is not`);
      [...page.matchAll(/(?:whole octave of|the whole of|full|play a one-octave) ([A-G][♯♭]?) (major|minor)/g)].forEach(m => ok(whole(m[1], m[2]), `${id}-${u}: says that ${m[1]} ${m[2]} is complete, and it is not`));
    }
  }
});

// A viola player can't read a tune in treble clef. Another clef than the instrument's own may only appear from the unit on that teaches it, and that unit names it.
part('every instrument reads its own clef, and another one only after learning it', () => {
  const OWN = { violin: 'treble', viola: 'alto', cello: 'bass', bass: 'bass', flute: 'treble', clarinet: 'treble', oboe: 'treble', bassoon: 'bass', trumpet: 'treble', horn: 'treble', trombone: 'bass', tuba: 'bass', mallets: 'treble', timpani: 'bass' };
  const LATER = { viola: { treble: 15 }, cello: { tenor: 15, treble: 18 }, bass: { tenor: 15, treble: 18 }, bassoon: { tenor: 15 }, trombone: { tenor: 15, alto: 22 }, horn: { bass: 15 }, mallets: { bass: 18 } }, met = new Set(); let seen = 0;
  for (const l of LESSONS) { const own = OWN[l.track], m = /-(\d+)[bc]?$/.exec(l.id); if (!own || !m) continue; const u = +m[1], page = TEACH.page(l), later = LATER[l.track] || {};
    // (a table that explains a new clef shows both; a key signature to name may stand in any clef)
    const used = [...[...page.matchAll(/data-m="([a-z]+);/g)].map(x => x[1]), ...[...l.practice(), ...l.test()].filter(i => i.kind === 'play' || i.kind === 'timed').map(i => i.clef)].filter(c => c && c !== 'none'); seen += used.length;
    const odd = used.filter(c => c !== own && !(later[c] <= u)); ok(!odd.length, `${l.id}: music in ${odd[0]} clef, which this course ${later[odd[0]] ? `teaches in unit ${later[odd[0]]}` : 'never teaches'}`); used.forEach(c => later[c] && met.add(l.track + ' ' + c)); }
  for (const [t, cs] of Object.entries(LATER)) for (const [c, u] of Object.entries(cs)) { const l = LESSONS.find(x => x.id === `${t}-${u}`); ok(new RegExp(`${c} clef`, 'i').test(text(TEACH.page(l))), `${l.id} brings the ${c} clef without a word about it`); ok(met.has(`${t} ${c}`), `${t}: the ${c} clef is never used`); }
  ok(seen > 2000, `only ${seen} pieces of music looked at`);
});

part('tunes are described correctly', () => {
  // the key each tune is said to be in: nearly all of its notes must belong to that scale, and only these few have none
  const NO_KEY = ['vopen', 'vbow', 'vfirst', 'openstudy', 'sakura'], STEPS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 9, 10, 11], Dorian: [0, 2, 3, 5, 7, 9, 10] };
  for (const [k, P] of Object.entries(PIECES)) {
    ok(P.about && P.by, `${k}: no description or no composer`);
    if (P.study) continue;
    ok(!!P.home !== (NO_KEY.includes(k) || !!P.free), `${k}: ${P.home ? 'has a key, but is listed here as having none' : 'its key is not given'}`);
    if (!P.home) continue;
    const [tonic, mode] = P.home.split(' '), it = C.timed(k, P.notes, { inst: /\d:\d/.test(P.notes) ? 'guitar' : 'piano', time: P.time, lh: P.lh }), ns = [...it.seq, ...(it.lh || [])].filter(e => e.midi != null).flatMap(e => [e, ...(e.also || [])]).map(e => (((e.midi - pc(tonic)) % 12) + 12) % 12);
    ok(ns.filter(x => STEPS[mode].includes(x)).length >= ns.length * (P.lvl === 4 ? 0.75 : 0.85), `${k}: too many of its notes lie outside ${P.home}`);
    ok(ns.includes(0) || k === 'sym5', `${k}: never plays its home note, ${tonic}`);
  }
  for (const L of LESSONS.filter(l => l.part === 2)) {
    const whole = L.practice().find(x => x.kind === 'timed' && /complete$|^Whole piece/.test(x.title)), about = text(L.learn[0].body());
    ok(whole, `${L.id}: the piece is never played whole`);
    if (!whole || whole.inst === 'tap') continue;
    const last = whole.seq.filter(e => e.midi != null && e.spelled).pop(), key = /\b(?:In|in) ([A-G][♯♭]?) (major|minor)\b/.exec(about.replace(/^.*?✓[^.]*\./, ''));
    if (key && last) ok(pc(key[1]) === last.midi % 12, `${L.id}: said to be in ${key[1]} ${key[2]}, but it ends on ${M.pretty(last.spelled)}`);
    const said = /Key ([A-G][♯♭]?) (major|minor|Dorian)/.exec(text(L.learn.find(s => s.h === 'What to notice').body()));
    if (key && said) ok(pc(said[1]) === pc(key[1]) && said[2] === key[2], `${L.id}: said to be in ${key[1]} ${key[2]} in one place and ${said[1]} ${said[2]} in another`);
  }
});

part('every upper unit has music of its own', () => {
  LESSONS.filter(l => l.adv).forEach(l => ok(l.adv.count === l.adv.studies().filter(it => !/, (right|left) hand$/.test(it.title)).length, `${l.id}: ${l.adv.count} studies are announced`));
  const courses = [...new Set(LESSONS.map(l => l.track))].filter(t => !['reading', 'ear', 'theory', 'perform'].includes(t)), used = new Set();
  ok(courses.join() === Object.keys(REPERTOIRE.of).sort((a, b) => courses.indexOf(a) - courses.indexOf(b)).join(), 'a course without music for its upper units, or music without a course');
  for (const t of courses) {
    const I = INSTRUMENTS.of(t), list = REPERTOIRE.of[t], first = Math.max(...LESSONS.filter(l => l.track === t).map(l => l.unit)) - 11;
    ok(list.length === 12 && new Set(list.map(x => x[0])).size === 12, `${t}: ${list.length} pieces for the twelve upper units, or one of them twice`);
    list.forEach(([key, o], k) => { used.add(key);
      const L = LESSONS.find(l => l.id === `${t}-${first + k}c`), P = PIECES[key], where = `${L.id}, ${key}`;
      ok(P && L.title === `Piece: ${P.name}`, `${where}: the lesson is called “${L.title}”`); ok(o.note && text(L.learn[0].body()).includes(text(o.note)), `${where}: says nothing about playing it on this instrument`);
      if (I.rhythmOnly) return;
      const it = L.practice().find(x => x.kind === 'timed' && /complete$/.test(x.title)), all = [...it.seq, ...(it.lh || [])].filter(e => e.midi != null).flatMap(e => [e, ...(e.also || [])]).map(e => e.midi);
      ok(all.every(m => (I.reaches ? I.reaches(m) : m >= 21 && m <= 108)), `${where}: ${I.name} cannot play all of it`);
      if (I.known) { const known = I.known(first + k).map(midiOf); ok(Math.min(...all) >= Math.min(...known) && Math.max(...all) <= Math.max(...known), `${where}: goes from ${M.midiName(Math.min(...all))} to ${M.midiName(Math.max(...all))}, further than its unit has taught`); }
      // a guitar chord: one note to a string, and frets a hand can reach
      if (I.fretted) it.seq.filter(e => e.also).forEach(e => { const g = [e, ...e.also], fr = g.filter(x => x.f > 0).map(x => x.f); ok(new Set(g.map(x => x.s)).size === g.length && (!fr.length || Math.max(...fr) - Math.min(...fr) <= 4), `${where}: a chord no hand can hold (${g.map(x => `${x.s}:${x.f}`).join(' ')})`); });
    });
  }
  for (const [k, P] of Object.entries(PIECES)) if (P.lvl === 4) ok(used.has(k), `${k}: no lesson uses it`);
});

part('the placement test finds the right unit', () => {
  const P = PLACEMENT, tracks = [...new Set(LESSONS.map(l => l.track))].filter(P.covers), run = (t, start, score) => { let S = P.begin(t, start); while (S.at != null) S = P.step(S, score(S.at)); return S; };
  for (const t of tracks) {
    const N = P.unitsOf(t).length, levels = P.levels(t); ok(levels[0].from === 1 && levels[levels.length - 1].to === N && levels.every((v, i) => v.start >= v.from && v.start <= v.to && (!i || v.from === levels[i - 1].to + 1)), `${t}: the levels to choose from don't cover the course`);
    // somebody who can do everything up to a unit and nothing after it, wherever the search begins
    for (const { start } of levels) for (let k = 0; k <= N; k++) { const S = run(t, start, at => (at <= k ? 1 : 0)); ok(P.place(S) === Math.min(N, k + 1) && S.done.length <= 7, `${t}: can do ${k} units, begins at ${start}, is placed at ${P.place(S)} after ${S.done.length} sets`); ok(P.left(P.begin(t, start)) <= 7 && P.left(S) === 0, `${t}: the number of sets still to come is wrong`); }
    // each set: five different things, playing in time counted double, and nothing by ear for somebody without sound (but for the course that is only that)
    for (let k = 1; k <= N; k++) for (const quiet of [false, true]) {
      const set = P.set(t, k, quiet), at = `${t} ${k}${quiet ? ', without sound' : ''}`, timed = set.filter(x => x.kind === 'timed'), flat = C.gen.FLAT.includes(t);
      ok(set.length === 5 && new Set(set.map(x => text(x.q || x.title) + (x.choices ? x.choices[x.answer] : ''))).size === 5, `${at}: ${set.length} things in a set, or one of them twice`);
      ok(flat ? !timed.length : timed.length === 1 && set[4] === timed[0] && timed[0].weight === 2 && set.slice(0, 4).every(x => x.weight === 1), `${at}: a set of ${set.map(x => (x.kind || 'play') + '×' + x.weight).join(', ')}`);
      if (quiet && t !== 'ear') ok(!set.some(x => x.audio || x.byEar), `${at}: a question by ear`);
      ok(set.every(x => !['improv', 'fluency', 'follow', 'scoreq'].includes(x.kind)), `${at}: something that can't be judged in a few moments`);
    }
  }
  // knowing about it is not enough: without playing in time nobody passes a set on an instrument
  ok(P.score([1, 1, 1, 1].map(score => ({ score })).concat({ score: 0, weight: 2 })) < P.GOOD && P.score([1, 1, 0, 1].map(score => ({ score })).concat({ score: 1, weight: 2 })) >= P.GOOD, 'a set can be passed without playing in time');
  // a set that nearly went well is tried once more, and both tries count; twice is enough
  let S = P.begin('violin', 9), T = P.step(S, 0.6); ok(T.at === 9 && T.again === 0.6 && T.lo === 0 && T.hi === S.hi, 'an almost good set is not tried again'); ok(P.step(T, 0.95).lo === 9 && P.step(T, 0.7).hi === 9 && P.step(T, 0.7).again === null, 'the second try counts wrongly');
  ok(run('violin', 9, () => 0.6).done.length <= 7, 'somebody who is always nearly there is asked forever');
  // where somebody was placed: only at a lesson of that course, and only at home
  const here = P.at('violin', { placed: { violin: { 'violin-9': '2026-12-26' } } }); ok(here && here.lesson.id === 'violin-9' && here.before.length === 24 && here.d === '2026-12-26', 'the starting point is not found');
  for (const bad of [undefined, {}, { placed: 5 }, { placed: { violin: 'violin-9' } }, { placed: { violin: ['violin-9'] } }, { placed: { violin: { 'piano-9': 'x' } } }, { placed: { violin: { 'violin-1': '2026-12-26' } } }, { placed: { piano: { 'violin-9': '2026-12-26' } } }]) ok(P.at('violin', bad || {}) === null, `${JSON.stringify(bad)} is taken for a placement`);
  // of several the furthest counts: what two devices found is combined into one entry each (merge in js/db.js)
  const both = P.at('violin', { placed: { violin: { 'violin-15': '2026-12-20', 'violin-9': '2026-12-26' } } }); ok(both.lesson.id === 'violin-15' && both.d === '2026-12-20', 'a later but lower placement on another device takes lessons away');
  const kept = P.keep({ a: 1, placed: { piano: { 'piano-3': 'x' }, violin: { 'violin-3': 'x' } } }, 'violin', 'violin-9', '2026-12-26'); ok(JSON.stringify(kept) === '{"a":1,"placed":{"piano":{"piano-3":"x"},"violin":{"violin-9":"2026-12-26"}}}' && JSON.stringify(P.undo(kept, 'violin').placed) === '{"piano":{"piano-3":"x"}}', 'a placement is not kept or undone by itself');
  const school = { ...box }; school.window = school; vm.createContext(school); vm.runInContext(scripts.map(s => fs.readFileSync(path.join(root, s.replace('editions/home/', 'editions/classroom/')), 'utf8')).join('\n;\n') + '\n;globalThis.__P = PLACEMENT;', school);
  ok(P.offered() && !school.__P.offered() && school.__P.at('violin', { placed: { violin: { 'violin-9': '2026-12-26' } } }) === null, 'the placement test is offered in a school, or missing at home');
});
part('a course to prepare with: no levels, no order, every lesson by itself', () => {
  const { OPEN, FLAT } = C.gen, of = t => LESSONS.filter(l => l.track === t), says = i => [text(i.q), i.choices[i.answer], i.visual || '', JSON.stringify(i.audio || i.hear || '')].join('|');
  ok(OPEN.join() === 'perform' && OPEN.every(t => FLAT.includes(t) && !PLACEMENT.covers(t)), `the open courses are ${OPEN}`);
  LESSONS.forEach(l => ok(OPEN.includes(l.track) ? l.level === undefined : C.LEVELS.includes(l.level), `${l.id} is at level ${l.level}`));
  // under their levels, no lesson is missing or there twice, and each keeps its place; an open course is one list without a name
  for (const t of new Set(LESSONS.map(l => l.track))) { const g = C.byLevel(of(t)), all = g.flatMap(([, ls]) => ls);
    ok(all.length === of(t).length && new Set(all).size === all.length && g.every(([lv, ls]) => ls.length && ls.every((l, i) => (l.level || '') === lv && (!i || of(t).indexOf(l) > of(t).indexOf(ls[i - 1])))), `${t}: the lessons under their levels`);
    ok(OPEN.includes(t) ? g.length === 1 && g[0][0] === '' : g.length > 1 && g.map(([lv]) => C.LEVELS.indexOf(lv)).every((n, i, a) => n >= 0 && (!i || n > a[i - 1])), `${t} has the levels ${g.map(([lv]) => lv || '(none)')}`); }
  for (const t of OPEN) {
    const list = of(t), real = list.map(l => [l.more, l.practice]), strangers = new Set(); let allowed = [];
    list.forEach((l, i) => { const spy = f => () => { if (!allowed.includes(l.unit)) strangers.add(l.id); return f(); }; l.more = spy(real[i][0]); l.practice = spy(real[i][1]); });
    try {
      for (const l of list) { allowed = [l.unit]; strangers.clear();
        const sets = { 'its test': l.test, 'its practice': l.practice, ...Object.fromEntries(PRACTICE.types(t, l.unit).map(x => [`“${x.label}” in the practice room`, x.make])) };
        for (const [what, make] of Object.entries(sets)) for (let i = 0; i < 40; i++) { const items = make(), n = items.length;
          ok(new Set(items.map(says)).size === n, `${l.id}: ${what} asks the same question twice`); ok(n === { 'its test': 11 }[what] || (what !== 'its test' && n >= 8), `${l.id}: ${what} has ${n} questions`); }
        const a = TUTOR.adaptive(t, l.unit); for (let i = 0; i < 6; i++) { ok(!a.answer(true) && a.level() === l.unit, `${l.id}: the extra questions move on to another lesson`); a.next(); }
        ok(TUTOR.extraQs(t, l.unit, 6).length === 6, `${l.id}: too few extra questions`);
        ok(!strangers.size, `${l.id} asks what belongs to ${[...strangers]}`); ok(PRACTICE.types(t, l.unit).some(x => x.desc.includes(`“${l.title}”`)), `${l.id}: the practice room doesn't say what it asks about`); }
      // several lessons in the practice room: those and no others, and every one of them
      allowed = [2, 7, 13]; strangers.clear(); const met = new Set(); list.forEach(l => { const f = l.more; l.more = () => { met.add(l.unit); return f(); }; });
      for (let i = 0; i < 30; i++) PRACTICE.types(t, allowed).forEach(x => x.make()); ok(!strangers.size && [...met].sort((x, y) => x - y).join() === allowed.join(), `chosen were lessons ${allowed}; asked were ${[...met]} and ${[...strangers]}`);
      ok(PRACTICE.types(t, []).length === 4 && PRACTICE.types(t, undefined).length === 4, 'without any lesson the practice room breaks');      // (a class whose chosen lessons are all gone)
      // a review for somebody who hasn't taken any lesson yet begins with the first, as in the other courses
      allowed = [1]; strangers.clear(); ok(TUTOR.taken(t).length === 0 && TUTOR.review(t).items.length >= 6 && !strangers.size, `the first review asks about ${[...strangers]}`);
    } finally { list.forEach((l, i) => { [l.more, l.practice] = real[i]; }); }
  }
  // the courses with an order still mix old questions in
  const ear = of('ear'), old = ear[2].more; let asked = 0; ear[2].more = () => { asked++; return old(); }; for (let i = 0; i < 60; i++) ear[5].test(); ear[2].more = old; ok(asked > 0, 'a test in ear training asks nothing from earlier lessons anymore');
});
part('suggested grades', () => {
  // the six bands of New York's guide, and every grade level a teacher can give a class
  const BANDS = { Kindergarten: [0, 0], 'Grades 1–2': [1, 2], 'Grades 3–4': [3, 4], 'Grades 5–6': [5, 6], 'Grades 7–8': [7, 8], 'Grades 9–12': [9, 12], 'Beyond grade 12': [13, 99] }, unit = {};
  LESSONS.forEach(l => {
    const label = GRADES.label(l), b = BANDS[label];
    ok(b, `${l.id} has no suggested grades: add it to js/grades.js ("${label}")`);
    if (!b) return;
    for (let g = 0; g <= 12; g++) ok(GRADES.fits(l, g) === (g >= b[0] && g <= b[1]), `${l.id}, ${label}, is ${GRADES.fits(l, g) ? '' : 'not '}suggested for grade ${g}`);
    const k = `${l.track}-${l.unit}`; unit[k] = unit[k] || label;
    ok((label === 'Beyond grade 12') === (l.level === 'Conservatory'), `${l.id}, at level ${l.level}, is suggested for “${label}”`);
    if (l.track !== 'theory') ok(unit[k] === label, `${l.id} has other grades than the rest of its unit`);
    const before = BANDS[unit[`${l.track}-${l.unit - 1}`]];
    if (before && !['reading', 'ear', 'theory', 'perform'].includes(l.track)) ok(b[0] >= before[0], `${l.id} is suggested for a lower grade than the unit before it`);
  });
  [null, undefined, '', '5', -1, 13, 5.5, NaN, true].forEach(g => ok(!GRADES.valid(g) && LESSONS.every(l => !GRADES.fits(l, g)), `${JSON.stringify(g)} counts as a grade level`));
  ok(GRADES.all.join() === '0,1,2,3,4,5,6,7,8,9,10,11,12' && GRADES.all.every(g => LESSONS.some(l => GRADES.fits(l, g))), 'a grade level has no lessons at all');
  ok(!GRADES.label({ track: 'reading', unit: 26, id: 'reading-26' }) && !GRADES.label({ track: 'kazoo', unit: 1, id: 'kazoo-1' }), 'a unit nobody has placed gets grades');
  ok(LESSONS.filter(l => l.track === 'theory').length === 42, 'Music Theory has new lessons: see that their grades in js/grades.js are right (9–12 unless it says otherwise), then change this number');
  // topics the guide names, and where: high and low (K); the resting tone (K to 2); 6/8 and writing a tune (5–6); I, IV and V, pentatonic and blues (7–8);
  // modes (9–12); on instruments, enharmonics and chromatic patterns at Level II, arpeggios and a third timpani at Level III
  Object.entries({ 'ear-1': 'Kindergarten', 'ear-4': 'Grades 1–2', 'ear-form': 'Grades 1–2', 'ear-families': 'Grades 3–4', 'ear-instruments': 'Grades 5–6', 'ear-10': 'Grades 7–8', 'reading-1': 'Grades 3–4', 'reading-11': 'Grades 5–6', 'theory-melody': 'Grades 5–6', 'theory-7': 'Grades 7–8', 'theory-scales': 'Grades 7–8', 'theory-modes': 'Grades 9–12',
    'perform-practice': 'Grades 5–6', 'perform-body': 'Grades 7–8', 'perform-words': 'Grades 9–12', 'perform-programme': 'Grades 9–12', 'perform-recording': 'Grades 9–12', 'perform-audition': 'Grades 9–12', 'violin-1': 'Grades 5–6', 'flute-11': 'Grades 7–8', 'mallets-11': 'Grades 7–8', 'horn-9': 'Grades 7–8', 'oboe-12': 'Grades 9–12', 'timpani-4': 'Grades 5–6', 'timpani-7': 'Grades 9–12' })
    .forEach(([id, want]) => { const l = LESSONS.find(x => x.id === id); ok(l && GRADES.label(l) === want, `${id} is suggested for ${l && GRADES.label(l)}, not ${want}`); });
});

part('the acoustic and the electric guitar course', () => {
  const G = ['guitar', 'eguitar'], of = t => LESSONS.filter(l => l.track === t), byId = id => LESSONS.find(l => l.id === id), page = l => text(TEACH.page(l)), key = (t, u) => byId(`${t}-${u}`).key;
  const items = l => [...l.practice(), ...l.test()], notes = l => items(l).filter(i => i.kind === 'play' && !i.sight).map(i => i.notes.map(n => `${n.s}:${n.f}`).join(' '));
  ok(INSTRUMENTS.of('guitar').name === 'Acoustic guitar' && INSTRUMENTS.of('eguitar').name === 'Electric guitar', 'their names');
  // what somebody passed as “guitar” before there were two courses must still mean the same
  ok(Array.from({ length: 15 }, (_, k) => key('guitar', k + 1)).join(' ') === 'meet notes map first three prog penta power barre major lead finger barre2 lead2 finger2', 'a unit of the acoustic course has moved, so somebody\'s progress now belongs to another lesson');
  for (const t of G) for (const l of of(t)) {
    const other = t === 'guitar' ? 'eguitar' : 'guitar', html = TEACH.page(l), all = items(l);
    ok(all.every(i => i.inst !== other), `${l.id}: an exercise is for the other guitar`);
    ok(t === 'guitar' ? !/photos\/(e|ill-e)(guitar|chord)/.test(html + all.map(i => i.extra).join()) : !/photos\/(chord-|guitar-(seated|pick|barre|finger)|ill-guitar-(strum|palm))/.test(html + all.map(i => i.extra).join()), `${l.id}: a picture shows the other guitar`);
    ok(t === 'guitar' ? !/\b(neck|bridge) pickup|pickups|pickup selector|tremolo arm|through an amp/i.test(text(html)) : !/sound hole|hollow body|nylon/i.test(text(html)), `${l.id}: speaks of parts this guitar doesn't have`);
    // a picture of a chord belongs to the shape that is drawn, not just to one of the same name
    shapes.length = 0; TEACH.page(l);
    [...html.matchAll(/photos\/e?chord-([A-G][a-zA-Z0-9]*)\.jpg/g)].forEach(m => ok(m[1] === 'G5' || !shapes.some(([n]) => n.replace(/ .*/, '') === m[1]) || shapes.some(([n, s]) => n.replace(/ .*/, '') === m[1] && s === PRACTICE.shapes[m[1]]), `${l.id}: the picture of ${m[1]} stands beside another shape`));
    if (!l.same) continue;
    const s = byId(l.same); ok(s && s.track === other && s.same === l.id && s.part === l.part && byId(`${t}-${l.unit}`).key === byId(`${other}-${s.unit}`).key, `${l.id}: ${l.same} doesn't teach the same`);
  }
  ok(of('guitar').filter(l => l.same).length === 30 && of('eguitar').filter(l => l.same).length === 30, 'ten units teach the same in both courses');
  for (const [t, u] of [['guitar', 1], ['guitar', 8], ['guitar', 11], ['guitar', 12], ['guitar', 15], ['eguitar', 1], ['eguitar', 4], ['eguitar', 9], ['eguitar', 11], ['eguitar', 15]]) ok(!byId(`${t}-${u}`).same, `${t}-${u} is only in its own course`);
  // the electric course: nothing is asked for before it has been taught
  const E = u => byId(`eguitar-${u}`), at = INSTRUMENTS.of('eguitar').at, A = INSTRUMENTS.of('guitar').at;
  for (const [t, x] of [['guitar', A], ['eguitar', at]]) for (const [k, unit] of Object.entries({ low: 'power', first: 'first', three: 'three', prog: 'prog', barre: 'barre', barre2: 'barre2', sevenths: t === 'guitar' ? 'finger' : 'blues' })) ok(key(t, x[k]) === unit, `${t}: “${k}” is said to be learned in unit ${x[k]}, which is ${key(t, x[k])}`);
  for (const t of G) for (const l of of(t)) for (const i of items(l).filter(x => x.kind === 'chords' && !/shapes|power|small/i.test(x.title))) for (const c of i.chords) { const n = Object.keys(PRACTICE.shapes).find(k => PRACTICE.shapes[k] === c.shape); if (n && l.part !== 0) ok(PRACTICE.known(l.unit, t).includes(n), `${l.id}: ${c.name} is asked for in “${i.title}” before it is taught`); }
  ok(/pickups/i.test(page(E(1))) && /Turn the amp's volume .* to zero/.test(page(E(1))) && /sound hole/.test(page(byId('guitar-1'))), 'the first lessons don\'t describe their own guitar');
  // the practice room's home notes, and strumming no faster than it has been taught
  for (const t of G) for (let u = 1; u <= 15; u++) { const n = PRACTICE.types(t, u).find(x => x.key === 'create').make()[0]; ok(n.notes.length && n.home, `${t}-${u}: nothing to improvise with`); }
  for (let k = 0; k < 40; k++) ok(!PRACTICE.strums(14, 3, 'eguitar').some(i => /Sixteenth/.test(i.title)), 'sixteenth-note strumming before the funk unit');
  // bends: a whole step on thin electric strings, a half step on heavy acoustic ones
  ok(/string 3 fret 7 until it sounds like fret 9/.test(page(E(11))) && /string 1 fret 10 until it sounds like fret 11/.test(page(byId('guitar-11'))), 'how far to bend');
  ok((TEACH.page(E(4)).match(/data-drive="6"/g) || []).length === 2 && LESSONS.filter(l => l.track !== 'eguitar').every(l => !/data-drive/.test(TEACH.page(l))), 'the overdriven sounds');
  ok(notes(E(9)).some(n => n.startsWith('5:0 4:2 5:0 4:4')) && notes(E(15)).some(n => n.startsWith('3:6 2:5 1:5')), 'the riff and the small chords are played');
});

part('the numbered hands', () => {
  // each number sits on its own finger: in a left hand seen from the back the thumb is on the right, in a right hand on the left
  const read = svg => [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="[\d.]+"\/><text[^>]*>([^<]+)</g)].map(m => [+m[1], +m[2], m[3]]), hands = R.pianoHands().split('</svg>').filter(Boolean);
  ok(hands.length === 2 && /Left hand/.test(hands[0]) && /Right hand/.test(hands[1]), 'two hands, the left one first');
  hands.forEach((h, right) => { const n = read(h), xs = n.map(x => x[0]);
    ok(n.map(x => x[2]).join('') === '12345' && xs.every((x, i) => !i || (right ? x > xs[i - 1] : x < xs[i - 1])), `${right ? 'right' : 'left'} hand: the numbers stand in the wrong order`);
    ok(n[2][1] === Math.min(...n.map(x => x[1])) && n[0][1] === Math.max(...n.map(x => x[1])), 'the middle finger is not the longest, or the thumb not the lowest');
    ok(/class="skin"/.test(h) && !/<rect/.test(h), 'the hand is put together from boxes again'); });
  ok(read(R.frettingHand()).map(x => x[2]).join('') === 'T1234' && read(R.pickingHand()).map(x => x[2]).join('') === 'pima', 'the letters and numbers of the guitar hands');
});

part('no lesson has lost its id', () => {
  // Progress is stored by lesson id: an id that disappears takes the learner's stars with it.
  const ids = new Set(LESSONS.map(l => l.id)), need = [];
  const three = (t, n) => { for (let u = 1; u <= n; u++) need.push(`${t}-${u}`, `${t}-${u}b`, `${t}-${u}c`); };
  three('reading', 25); three('piano', 14); three('guitar', 15); three('eguitar', 15); ['violin', 'viola', 'cello', 'bass', 'flute', 'clarinet', 'oboe', 'bassoon', 'trumpet', 'horn', 'trombone', 'tuba', 'mallets', 'timpani', 'percussion'].forEach(t => three(t, 12));
  for (let u = 1; u <= 12; u++) need.push(`theory-${u}`);
  for (let u = 1; u <= 15; u++) need.push(`ear-${u}`);
  need.forEach(id => ok(ids.has(id), `lesson ${id} is gone`));
  ['loud', 'long', 'solmi', 'form', 'under', 'families', 'rounds', 'rondo', 'instruments', 'voices', 'texture', 'story', 'works'].forEach(k => ok(ids.has(`ear-${k}`), `lesson ear-${k} is gone`));
  // a lesson added later is marked, so that it never locks what somebody had already opened
  LESSONS.filter(l => ['theory', 'ear'].includes(l.track) && !/-\d+$/.test(l.id)).forEach(l => ok(l.added, `${l.id}: a new lesson in an old course must say added: true`));
});

// ---------- words that belong to one edition ----------
// At home nobody is a teacher or a student. Where a lesson needs somebody's eye it says EDITION.expert: “an experienced player” there,
// “your teacher” in a school. (The titles and channels of videos, and the pages themselves, are not looked at here: see tests/ui-tests.js.)
part('Lessons speak of teachers and students only in schools', () => {
  const school = { ...box }; school.window = school; vm.createContext(school);
  vm.runInContext(scripts.map(s => fs.readFileSync(path.join(root, s.replace('editions/home/', 'editions/classroom/')), 'utf8')).join('\n;\n') + '\n;globalThis.__T = { LESSONS, PIECES, INSTRUMENTS, EDITION, TEACH, PLACEMENT };', school);
  // everything a lesson says in one string, made once for each edition: [where, text]
  const read = T => { const out = [], look = (v, id, deep) => { if (typeof v === 'string') out.push([id, text(v.replace(/<[^>]+(?:alt|title|aria-label)="([^"]*)"[^>]*>/g, ' $1 '))]); else if (v && typeof v === 'object' && deep < 9) for (const [k, x] of Object.entries(v)) if (k !== 'vid') look(x, id, deep + 1); };
    T.LESSONS.forEach(l => { look(l, l.id, 0); look(l.test(), l.id, 0); if (l.practice) look(l.practice(), l.id, 0); }); look(T.PIECES, 'pieces', 0); T.INSTRUMENTS.list().forEach(d => look(d, 'instrument ' + d.id, 0)); return out; };
  const says = (texts, word) => { const at = new Map(); for (const [id, t] of texts) { const m = word.exec(t); if (m) at.set(id, t.slice(Math.max(0, m.index - 50), m.index + 50)); } return at; };
  // Every Learn page as it is read in each edition: whose teacher it speaks of, and slips such as “your an experienced player”.
  const slip = /\b(your (an?|your|the)|an? (an?|the|your)|the (the|an?|your)|to to|of of|and and|is is)\b|undefined|NaN|\[object|\$\{/, page = (T, l) => T.TEACH.page(l).split('<svg').map((x, i) => (i ? x.slice(x.indexOf('</svg>') + 6) : x)).join(' ').replace(/<\/(p|li|td|th|h3|h4|div|section|button)>/g, ' ¶ ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  for (const [name, T, banned] of [['at home', { LESSONS, TEACH }, /\b(teachers?|students?|pupils?|classmates?|classrooms?)\b/i], ['in a school', school.__T, /\bexperienced player\b/]]) T.LESSONS.forEach(l => { const p = page(T, l);
    for (const re of [slip, banned]) { const m = re.exec(p); ok(!m, `${l.id} ${name}: “${m && p.slice(Math.max(0, m.index - 40), m.index + 40)}”`); } });
  // “a” or “an”, in lessons, questions and the descriptions of pictures. Before the name of a note it goes by how the letter is said: an F major chord, a B♭ trumpet.
  const KIND = '(?:major|minor|chord|scale|string|clarinet|trumpet|horn|alto|saxophone)\\b', article = new RegExp(`\\b[Aa] [AEF][♭♯]?m?7? ${KIND}|\\b[Aa]n [BCDG][♭♯]?m?7? ${KIND}|\\ba (?!one\\b|once\\b|are\\b|and\\b|eu|ii)[aeio][a-z]{2,}|\\bA (?:oboe|alto|electric|acoustic|octave|interval|eighth|orchestra|exercise|accent|instrument|easy|old)\\b|\\b[Aa]n (?!hour|honest)[b-df-hj-np-tv-z][a-z]{2,}`);
  const said = h => text(h.replace(/<[^>]+(?:alt|title|aria-label)="([^"]*)"[^>]*>/g, ' $1 . ').replace(/<\/(?:p|li|td|th|h3|h4|div|section|button)>/g, ' . ')), check = (t, id) => { const m = article.exec(t); ok(!m, `${id}: “${m && t.slice(Math.max(0, m.index - 30), m.index + 50)}”`); };
  LESSONS.forEach(l => { check(said(TEACH.page(l)), l.id); for (const i of [...(l.practice ? l.practice() : []), ...l.test()]) check(said([i.q, i.prompt, i.title, i.explain, ...(i.choices || [])].filter(Boolean).join(' . ')), l.id); });
  let made = 0; for (const [name, make] of Object.entries(THEORY.G)) for (let k = 0; k < 40; k++) { let i = null; try { i = make(); } catch (e) { break; } if (i && i.q) { made++; check(said([i.q, i.explain, ...(i.choices || [])].filter(Boolean).join(' . ')), 'theory questions, ' + name); } } ok(made > 600, `only ${made} theory questions were made`);
  const mine = read({ LESSONS, PIECES, INSTRUMENTS }), theirs = read(school.__T);
  const home = says(mine, /\b(teachers?|students?|pupils?|classmates?|classrooms?)\b/i), player = says(mine, /\ban experienced player\b/), S = school.__T, teacher = says(theirs, /\byour teacher\b/), wrong = says(theirs, /\bexperienced player\b/);
  ok(!home.size, `at home ${home.size} lessons speak of teachers or students: ${[...home].slice(0, 3).map(x => x.join(': …')).join(' | ')}`); ok(!wrong.size && S.EDITION.id === 'classroom', `in a school a lesson speaks as at home: ${[...wrong].slice(0, 2).join()}`);
  ok(player.size >= 15 && [...player.keys()].sort().join() === [...teacher.keys()].sort().join(), `${player.size} lessons send a home user to an experienced player, and ${teacher.size} a student to their teacher`); LESSONS.forEach((l, i) => ok(S.LESSONS[i].id === l.id && S.LESSONS[i].title === l.title, `${l.id} is another lesson in the school edition`));
});

console.log(`${checks} checks, ${failures} failure${failures === 1 ? '' : 's'}`);
process.exit(failures ? 1 : 0);
