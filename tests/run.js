// Automated checks for OpenEtude. Run with:  node tests/run.js
// Loads the app's own scripts (everything except the screen code) with a few browser stand-ins, then builds every
// lesson and exercise and checks that nothing is broken. It does not test listening — that needs a real instrument.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const store = {};
const sandbox = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {}, performance: { now: () => Date.now() }, Math, JSON, Date, Promise, Set, Map, Object, Array, Float32Array, RegExp, String, Number, Error, parseInt, isNaN,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => (store[k] = String(v)), removeItem: k => delete store[k] },
  XMLHttpRequest: function () { this.open = () => {}; this.send = () => { throw new Error('offline'); }; },
  BroadcastChannel: function () { this.postMessage = () => {}; }, navigator: {}, crypto: {}, fetch: () => Promise.reject(new Error('offline')),
  document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, visibilityState: 'visible', body: { contains: () => false } } };
sandbox.window = sandbox; sandbox.addEventListener = () => {};
vm.createContext(sandbox);
const scripts = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(s => !/app\.js|extras\.js|boot/.test(s));
// top-level const/let in one script are not visible to the next when run separately, so the files are run as one program
vm.runInContext(scripts.map(s => fs.readFileSync(path.join(root, s), 'utf8')).join('\n;\n') + '\n;globalThis.__T = { LESSONS, PIECES, INSTRUMENTS, PRACTICE, TUTOR, C, M, R };', sandbox, { filename: 'music-tutor' });
const { LESSONS, PIECES, INSTRUMENTS, PRACTICE, C, M } = sandbox.__T;

let failures = 0, checks = 0;
const fail = msg => { failures++; if (failures <= 40) console.log('  FAIL ' + msg); };
const ok = (cond, msg) => { checks++; if (!cond) fail(msg); };
// The upper units use the whole range of an instrument (reaches); the first course, and tunes you bring yourself, stay inside what the first course teaches (playable).
function checkItem(where, it, I, upper) {
  ok(it && it.kind, `${where}: empty exercise`);
  if (!it) return;
  const can = I && (upper && I.reaches ? m => I.reaches(m) : I.playable ? m => I.playable(m) : null);
  if (it.kind === 'mc') { ok(it.choices.length >= 2, `${where}: question with fewer than two choices`); ok(new Set(it.choices).size === it.choices.length, `${where}: duplicate choices in “${String(it.q).slice(0, 50)}”`); ok(it.answer >= 0 && it.answer < it.choices.length, `${where}: answer not among the choices`); }
  if (it.kind === 'play') { ok(it.notes.length > 0, `${where}: “${it.title}” has no notes`);
    it.notes.forEach(n => { ok(Number.isFinite(n.midi), `${where}: bad note in “${it.title}”`); if (can) ok(can(n.midi), `${where}: ${M.midiName(n.midi)} cannot be fingered on ${I.name}`); }); }
  if (it.kind === 'timed') { const ev = it.seq.filter(x => !x.bar), sum = ev.reduce((a, e) => a + e.beats, 0);
    ok(ev.length > 0, `${where}: “${it.title}” is empty`); ok(sum <= it.totalBeats + 1e-6 && it.totalBeats - sum < it.barLen + 1e-6, `${where}: “${it.title}” has ${sum} beats of notes in ${it.totalBeats} beats of measures`);
    if (it.lh) { const l = it.lh.filter(x => !x.bar).reduce((a, e) => a + e.beats, 0); ok(Math.abs(l - it.totalBeats) < it.barLen + 1e-6, `${where}: left hand of “${it.title}” is ${l} beats against ${it.totalBeats}`); }
    // every measure is full, in both hands; the last one may be short
    for (const line of [it.seq, it.lh]) if (line && !it.byEar) { let at = 0, bar = 1; line.forEach(e => { if (e.bar) { ok(Math.abs(at - it.barLen) < 0.02 || (bar === 1 && at < it.barLen), `${where}: measure ${bar} of “${it.title}” has ${+at.toFixed(3)} beats`); at = 0; bar++; } else at += e.beats; }); ok(at < it.barLen + 0.02, `${where}: the last measure of “${it.title}” has ${+at.toFixed(3)} beats`); }
    if (it.pitch && can) ev.forEach(e => { if (e.midi != null) ok(can(e.midi), `${where}: ${M.midiName(e.midi)} in “${it.title}” cannot be fingered on ${I.name}`); }); }
  if (it.kind === 'place') { ok(it.targets.length >= 3, `${where}: place exercise with ${it.targets.length} notes`); ok(new Set(it.exact ? it.targets : it.targets.map(n => n[0])).size === it.targets.length, `${where}: place exercise repeats a note`); ok(it.targets.every(n => Number.isFinite(M.parse(n).midi)), `${where}: place exercise has a bad note name`); }
  if (it.kind === 'follow') { const sc = C.scores.build(it.score); ok(sc.bars >= 2 && sc.staves.length >= 2, `${where}: score excerpt ${it.score} is too small`); sc.staves.forEach(t => { const sum = t.ev.reduce((m, e) => m + e.beats, 0); ok(Math.abs(sum - sc.total) < 1e-6, `${where}: ${t.label} in ${it.score} has ${sum} beats, the excerpt has ${sc.total}`); }); }
  if (it.kind === 'scoreq') { const sc = C.scores.build(it.score); it.qs.forEach(([mode, q, ans]) => ok(Number.isInteger(ans) && ans >= 0 && ans < (mode === 'bar' ? sc.bars : sc.staves.length), `${where}: pointing question “${q}” has answer ${ans} outside the score`)); }
  if (it.kind === 'placekey') ok(it.key !== 0 && Math.abs(it.key) <= 5 && !/undefined/.test(it.name), `${where}: bad key signature exercise (${it.name})`);
  if (it.kind === 'chords') ok(it.chords.length > 0, `${where}: chord exercise with no chords`);
}
const tracks = [...new Set(LESSONS.map(l => l.track))];
// Every generated course has a hand-written focus line for each "In Time" lesson and a note for each piece lesson.
if (sandbox.ORCHESTRA_PIECES || vm.runInContext('typeof ORCHESTRA_PIECES', sandbox) !== 'undefined') {
  const HW = vm.runInContext('ORCHESTRA_PIECES', sandbox);
  Object.entries(HW).forEach(([t, h]) => {
    const notes = h.piece || h.tunes.map(x => x[2]);        // the drum course names its tunes as well: [tune, about it, how to play it]
    ok(h.focus.length === 12 && notes.length === 12, `${t}: hand-written notes need 12 focus lines and 12 piece notes`);
    if (h.tunes) h.tunes.forEach(([key], k) => ok(PIECES[key] && LESSONS.find(l => l.id === `${t}-${k + 1}c`).title.endsWith(PIECES[key].name), `${t}-${k + 1}c: does not use the tune “${key}”`));
    for (let u = 1; u <= 12; u++) {
      const p = LESSONS.find(l => l.id === `${t}-${u}c`), b = LESSONS.find(l => l.id === `${t}-${u}b`);
      ok(p && p.learn[0].body().includes(notes[u - 1].slice(0, 30)), `${t}-${u}c: the hand-written piece note is not shown`);
      ok(b && b.learn.some(x => x.body().includes(h.focus[u - 1].slice(0, 30))), `${t}-${u}b: the hand-written focus line is not shown`);
    }
  });
}
console.log(`OpenEtude checks: ${LESSONS.length} lessons in ${tracks.length} tracks, ${Object.keys(PIECES).length} pieces`);
for (const t of tracks) {
  const ls = LESSONS.filter(l => l.track === t), I = INSTRUMENTS.has(t) ? INSTRUMENTS.of(t) : null, before = failures;
  ok(new Set(ls.map(l => l.id)).size === ls.length, `${t}: duplicate lesson ids`);
  for (const l of ls) {
    try { l.learn.forEach(s => ok(typeof s.body() === 'string' && s.h, `${l.id}: empty Learn section`));
      for (let rep = 0; rep < 3; rep++) { const p = l.practice(), x = l.test(); ok(p.length >= 3, `${l.id}: only ${p.length} practice exercises`); ok(x.length >= 3, `${l.id}: only ${x.length} test questions`); [...p, ...x].forEach(it => checkItem(l.id, it, I, l.unit > 12)); }
    } catch (e) { fail(`${l.id}: ${e.message}`); }
  }
  const units = Math.max(...ls.map(l => l.unit || 1));
  for (let u = 1; u <= units; u++) { try { PRACTICE.types(t, u).forEach(ty => ty.make().forEach(it => checkItem(`${t} practice room, unit ${u}, ${ty.key}`, it, I, u > 12))); } catch (e) { fail(`${t} practice room, unit ${u}: ${e.message}`); } }
  try { PRACTICE.repertoire(t).forEach(r => PRACTICE.repItems(t, r.key).forEach(it => checkItem(`${t} repertoire, ${r.key}`, it, I))); } catch (e) { fail(`${t} repertoire: ${e.message}`); }
  console.log(`  ${failures === before ? 'ok  ' : 'FAIL'} ${t} (${ls.length} lessons)`);
}
// pieces: every chord chart has one entry per measure
Object.entries(PIECES).forEach(([k, P]) => { if (!P.chords) return; const it = C.timed(k, P.notes, { inst: 'piano', time: P.time }); ok(Math.abs(it.totalBeats / it.barLen - P.chords.split('|').length) < 1e-6, `piece ${k}: ${it.totalBeats / it.barLen} measures of melody but ${P.chords.split('|').length} measures of chords`); });
// tune importer
try { ok(PRACTICE.abc(PRACTICE.SAMPLE).count > 5, 'importer: sample tune did not load'); } catch (e) { fail('importer: ' + e.message); }
try { PRACTICE.abc('hello, this is not a tune'); fail('importer accepted plain text'); } catch (e) { checks++; }
{ // tunes as they arrive on the clipboard
  // what Safari on an iPhone pasted on 2026-12-25 for a tune copied with a page's own Copy button, and the tune itself
  const REEL = 'X:1\nT:The Sample\'s Reel\nR:reel\nM:4/4\nL:1/8\nK:Dmaj\n|:"D"d2 fd Adfd|^c2 [ec]A eA|(3fga _B2 A>G|1 F4 z4:|2 F4 D4|]\n';
  const SAFARI = "x:1%0AT:The%20Sample's%20Reel%0AR:reel%0AM:4/4%0AL:1/8%0AK:Dmaj%0A%7C:%22D%22d2%20fd%20Adfd%7C%5Ec2%20%5Bec%5DA%20eA%7C(3fga%20_B2%20A%3EG%7C1%20F4%20z4:%7C2%20F4%20D4%7C%5D%0A";
  ok(PRACTICE.readable(SAFARI) === REEL, `importer: Safari's version is read as ${JSON.stringify(PRACTICE.readable(SAFARI))}`);
  // the way a chat writes one: several titles, chords, words under the notes, a tempo in dotted quarters
  const CHAT = 'X:1\nT:Amazing Grace\nT:New Britain\nC:Traditional, words by John Newton\nM:3/4\nL:1/4\nQ:1/4=84\nK:G\nD | "G"G2 B/G/ | B2 A | "G"G2 "Em"E | "G"D2 D |\nw: A-maz-ing * grace! How sweet the sound, That\n"G"G2 B/G/ | B2 A | "D"d3- | d2 B |\nw: saved a * wretch like me! * I\n"G"d2 B/d/ | B2 G | "C"E2 G/E/ | "G"D2 D |\n"G"G2 B/G/ | "D7"B2 A | "G"G3- | G2 |]\n';
  const JIG = 'X:3\nT:The Irish Washerwoman\nM:6/8\nL:1/8\nQ:3/8=116\nK:G\nD |: "G"BGG DGG | BGB dcB | "Am"cAA EAA | cAc edc |\n"G"BGG DGG | BGB dcB | "D7"cBc Adc | "G"BGG G2D :|\n', NOTE = 'X:4 % 100%20 sure\n%%scale 0.7\nT:Caf\u00e9 Waltz %1\nM:3/4\nL:1/4\nK:F#m % three sharps\nF A c |%1\nB A G |%2\nF3 |]%20\n';
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), link = t => encodeURI(t).replace(/^X/, 'x').replace(/%23/g, '#');
  for (const [name, t] of Object.entries({ REEL, CHAT, JIG, NOTE, SAMPLE: PRACTICE.SAMPLE })) { const want = PRACTICE.abc(t), way = (how, s) => { let got; try { got = PRACTICE.abc(s); } catch (e) { got = e.message; } ok(same(got, want), `importer: ${name}, ${how}, becomes ${JSON.stringify(got).slice(0, 200)}`); };
    ok(PRACTICE.readable(t) === t && !PRACTICE.coded(t), `importer: ${name} is changed though nothing is wrong with it`);
    way('as a link', link(t)); way('coded throughout', encodeURIComponent(t)); way('coded twice', encodeURIComponent(link(t))); way('as a form sends it', encodeURIComponent(t).replace(/%20/g, '+')); way('from Windows', t.replace(/\n/g, '\r\n')); way('in the address of a page', 'https://example.org/tune?abc=' + encodeURIComponent(t) + '&view=1');
    way('with web signs', t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/>/g, '&gt;')); way('with curly quotes', t.replace(/"([^"]*)"/g, '“$1”')); }
  const grace = PRACTICE.abc(CHAT), jig = PRACTICE.abc(JIG); ok(grace.title === 'Amazing Grace' && grace.bpm === 84 && grace.time === '3/4' && grace.count === 33, `importer: Amazing Grace is ${grace.count} notes at ${grace.bpm}`); ok(jig.bpm === 174 && jig.time === '6/8', `importer: a jig at 3/8=116 plays at ${jig.bpm} quarter notes a minute`);
  ok(PRACTICE.abc('X:1\nT:A\nM:4/4\nL:1/8\nQ:120\nK:C\nC2 D2 E2 F2|').bpm === 120 && PRACTICE.abc('X:1\nT:A\nM:4/4\nQ:"Allegro" 1/4=132\nK:C\nC2 D2|').bpm === 132, 'importer: other ways to write the tempo');
  ok(PRACTICE.readable('T:%E9t%E9%0AK:C%0ACDEF') === 'T:\u00e9t\u00e9\nK:C\nCDEF', 'importer: old codes for accents'); ok(!/[<>]/.test(PRACTICE.abc('X:1\nT:<img src=x>\nK:C\nCDEF|').title), 'importer: a title can hold a tag');
  // written out as it was meant: every measure full, a held note joined by a tie and never turned into a rest, and the key at the start
  ok(/D5\/h\.~ \| D5\/h B4 \|/.test(grace.notes) && /G4\/h\.~ \| G4\/h$/.test(grace.notes) && grace.keySig === 1, `importer: Amazing Grace is written ${grace.notes}`);
  for (const [name, t] of Object.entries({ REEL, CHAT, JIG, NOTE, SAMPLE: PRACTICE.SAMPLE, LONG: 'X:1\nT:L\nM:4/4\nL:1/4\nK:Bb\nB5 A3 | G7/2 F/2 z6 |', SMALL: 'X:1\nT:S\nM:2/4\nL:1/16\nK:C\nC5 D3 | (3E2F2G2 A4- | A8 |' })) {
    const x = PRACTICE.abc(t), [n, d] = x.time.split('/').map(Number), bar = (n * 4) / d, sq = C.seq(x.notes, { barLen: bar }), sum = b => C.seq(b, { barLen: bar }).filter(e => !e.bar).reduce((a, e) => a + e.beats, 0), bars = x.notes.split('|');
    ok(bars.every((b, k) => Math.abs(sum(b) - bar) < 0.02 || (k === bars.length - 1 && sum(b) < bar)), `importer: ${name} has measures of ${bars.map(b => +sum(b).toFixed(2))} beats in ${x.time}`);
    ok(sq.filter(e => e.midi != null && !e.tied).length === x.count, `importer: ${name} has ${x.count} notes, but ${sq.filter(e => e.midi != null && !e.tied).length} are to be played`); }
  { const held = C.seq(PRACTICE.abc('X:1\nT:L\nM:4/4\nL:1/4\nK:Bb\nB5 A3 | G7/2 F/2 z6 |').notes).filter(e => e.midi != null && !e.tied).map(e => e.hold || e.beats).join(); ok(held === '5,3,3.5,0.5', `importer: long notes last ${held} beats`); }
  for (const t of tracks) { const got = PRACTICE.fromAbc(t, CHAT); got.items.forEach(i => checkItem(`importer, ${t}`, i, INSTRUMENTS.has(t) && !/outside what this course teaches/.test(i.prompt) ? INSTRUMENTS.of(t) : null)); ok(/outside what/.test(got.items[0].prompt) === (t === 'bass'), `importer, ${t}: says “${got.items[0].prompt}”`); ok(got.items.length > 0, `importer: nothing for ${t}`); }
  { // what a tune can hold besides notes: [the tune after its headers, how it is written, more headers]
    const H = 'X:1\nT:t\nM:4/4\nL:1/4\n', w = (body, k = 'C', head = '') => { try { return PRACTICE.abc(H + head + 'K:' + k + '\n' + body).notes; } catch (e) { return '! ' + e.message; } };
    for (const [body, want, k, head] of [['Z2 | G2 A2 |', 'r/w | r/w | G4/h A4/h'], ['C>D C<D|', 'C4/q. D4/e C4/e D4/q.'], ['C>>D C2|', 'C4/q.~ C4/s D4/s C4/h'], ['(3CDE F2|', 'C4/qt D4/qt E4/qt F4/h'], ['(3:2:2C2D F2|', 'C4/ht D4/qt F4/h'], ['F G A2 |\nK:D\nF4 | [K:F] B4', 'F4 G4 A4/h | F#4/w | Bb4/w'], ['C2 D2 |\nd:|', null], ['E F G A |', 'E#4 F#4 G#4 A#4', 'F#'], ['F G A B |', 'F#4 G#4 A#4 B4', 'G#m'],
      ['V:1\nC D E F|\nV:2\nC,4|\nV:1\nG4|', 'C4 D4 E4 F4 | G4/w'], ['[V:1] C2 D2|\n[V:2] G,4|', 'C4/h D4/h'], ['+fermata+C2 D2|', 'C4/h D4/h'], ['=F ^c _B2 | F4', 'F4 C#5 Bb4/h | F#4/w', 'G'], ['C/0 D|', '!'], ['C0 D|', '!'], ['(5CDEFG|', '!']]) {
      const got = w(body, k, head); ok(want === null ? !/^!/.test(got) : want === '!' ? /^! /.test(got) : got === want, `importer: “${body.replace(/\n/g, ' / ')}” in ${k || 'C'} becomes ${got}`); }
    ok((w('C2 D2 |\nd:|').match(/D5/g) || []).length === 2, 'importer: a line that starts with one note and a repeat is taken for a header');
    let said2 = ''; try { PRACTICE.abc('X:1\nM:4/0\nK:C\nC D|'); } catch (e) { said2 = e.message; } ok(/time signature/.test(said2), 'importer: M:4/0'); ok(PRACTICE.abc('X:1\nM:4/4\nL:1/0\nK:C\nC D|').count === 2, 'importer: L:1/0');
    ok(PRACTICE.abc(H + 'Q:1/4 1/8=80\nK:C\nC|D').bpm === 120 && PRACTICE.abc(H + 'Q:118\nK:C\nC|D').bpm === 118, 'importer: two notes as one beat, and a bare number');
    const years = H + 'K:C\n%2024 draft\n%2025 edit\n%2026 final\n% ref%0Aadded 2024\nC D E F | G4 |]\n'; ok(PRACTICE.readable(years) === years && PRACTICE.abc(years).count === 5, 'importer: comments that look like codes'); }
  const two = PRACTICE.abc(REEL + '\n' + CHAT); ok(two.more === 1 && two.title === "The Sample's Reel" && two.notes === PRACTICE.abc(REEL).notes, 'importer: of two tunes the first is taken, and the other is mentioned');
  let said = ''; try { PRACTICE.abc('https://thesession.org/tunes/1'); } catch (e) { said = e.message; } ok(/address of a page/.test(said), `importer: a page's address gets “${said}”`);
}
// adaptive practice: nothing extra without answers; two right answers raise the level, a wrong one resets it; at most four extras
try {
  const { TUTOR } = sandbox.__T, a0 = TUTOR.adaptive('reading', 3);
  ok(a0.next() === null, 'adaptive: extra question before any answer');
  const a = TUTOR.adaptive('reading', 3);
  a.answer(true); ok(a.level() === 3, 'adaptive: level rose after one right answer');
  ok(/harder/.test(a.answer(true)) && a.level() === 4, 'adaptive: level did not rise after two right answers');
  const q = a.next(); ok(q && q.kind === 'mc' && q.choices.length >= 2, 'adaptive: no harder question was made');
  a.answer(false); ok(a.level() === 3, 'adaptive: a wrong answer did not reset the level');
  let n = 0; while (a.next()) n++;
  ok(n === 3, `adaptive: expected 4 extra questions in all, got ${n + 1}`);
  const top = TUTOR.adaptive('reading', 99); top.answer(true); top.answer(true); ok(top.level() === 99, 'adaptive: level went past the last unit');
} catch (e) { fail('adaptive: ' + e.message); }
// credits: every picture exists, has alt text and names how it was made and its license; every lesson video has a
// title and a creator, for the credit shown under it (or on the About page: tests/about.js)
try {
  const PH = vm.runInContext('PHOTOS', sandbox), there = f => fs.existsSync(path.join(__dirname, '..', 'photos', f));
  const CHATGPT = ['timpani-strike', 'trombone-positions'];                    // the only two not made with the 3D model
  const check = (what, html, file, alt, how) => {
    const credit = (/<span class="credit">([\s\S]*?)<\/span>/.exec(html) || [])[1] || '';
    ok(there(file) && html.includes(`src="photos/${file}?v=`), `${what}: photos/${file} is missing or not shown`);
    ok(alt && alt.trim() && !/["<>]/.test(alt), `${what}: no alt text, or it holds a character that breaks the page`);
    ok(credit.includes(how), `${what}: the credit doesn't say it was made with ${how}`);
    ok(/<a href="https:\/\/creativecommons\.org\/licenses\/by-nc-sa\/4\.0\/"[^>]*>CC BY-NC-SA 4\.0<\/a>/.test(credit), `${what}: the credit has no license link`);
  };
  Object.entries(PH.list).forEach(([key, [file, alt]]) => check(`picture ${key}`, PH.photo(key), file, alt, '3D model'));
  Object.entries(PH.illus).forEach(([n, alt]) => check(`illustration ${n}`, PH.ill(n), `ill-${n}.jpg`, alt, CHATGPT.includes(n) ? 'ChatGPT' : '3D model'));
  CHATGPT.forEach(n => ok(PH.illus[n], `illustration ${n} is gone: update the list of ChatGPT pictures`));
  const used = new Set([...Object.values(PH.list).map(p => p[0]), ...Object.keys(PH.illus).map(n => `ill-${n}.jpg`)]);
  fs.readdirSync(path.join(__dirname, '..', 'photos')).filter(f => /\.(jpe?g|png)$/.test(f)).forEach(f => ok(used.has(f), `photos/${f} is not used anywhere`));
  LESSONS.filter(l => l.vid).forEach(l => ok(/^[\w-]{11}$/.test(l.vid.id) && l.vid.title && (l.vid.channel || l.vid.about), `${l.id}: video without an id, title or creator`));
  // The app itself plays every piece first, with the very notes the learner then plays. A video in such a lesson has the same notes, which tests/tunes.json
  // proves note by note, or it is about technique: somebody who is learning can't tell that a tune is in another key. For the same reason the first tunes offer no search.
  { const PROOF = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'tunes.json'), 'utf8')), used = new Set(), pieces = LESSONS.filter(l => l.part === 2), notesOf = it => it.seq.filter(e => !e.bar && !e.rest && !e.tied);
    ok(pieces.length > 400 && pieces.every(l => l.watch) && LESSONS.every(l => l.part === 2 || !l.watch), 'a piece that the app does not play on the warm-up page');
    pieces.forEach(l => { const w = l.watch(), full = l.practice().find(x => x.kind === 'timed' && / — complete$|^Whole piece/.test(x.title)), tap = !full || full.inst === 'tap', of = it => notesOf(it).map(e => [tap ? '' : e.midi, e.at, e.beats].join(' ')).join();
      ok(w.watch && notesOf(w).length > 2 && full && of(w) === of(full), `${l.id}: the warm-up page does not play what the lesson teaches`);
      ok(!l.video || /masterclass$| score$/.test(l.video), `${l.id} sends a beginner to search for “${l.video}”`);
      if (!l.vid) return; ok(!l.vid.same !== !l.vid.how, `${l.id}: its video is neither marked SAME nor HOW (js/videos.js)`); if (!l.vid.same) return;
      const p = PROOF[l.id], mine = notesOf(w).slice(0, 8).map(e => e.midi); used.add(l.id);
      ok(p && p.video === l.vid.id && p.notes.length >= 6 && p.notes.every((n, k) => M.parse(n).midi === mine[k]), `${l.id}: no proof that its video has the notes of the lesson (${p ? p.notes.join(' ') : 'none'})`); });
    Object.keys(PROOF).forEach(id => ok(used.has(id), `tests/tunes.json has ${id}, whose lesson shows no such video`)); }
} catch (e) { fail('credits: ' + e.message); }
console.log(`${checks} checks,${failures} failure${failures === 1 ? '' : 's'}`);
process.exit(failures ? 1 : 0);
