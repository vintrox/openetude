// Listening questions for the upper half of the courses, made the same way as those in ear.js and added to EAR: inversions, longer
// progressions, chromatic chords, changes of key, irregular meters, modes and other scales, two voices at once, a misprint to find,
// tuning in cents, and hearing with the eyes. They follow what the highest examinations and college entrance tests ask by
// ear (the About page names the outlines: tools/sources.json).
Object.assign(EAR, (() => {
  const { q, shuffle, pick } = C, rnd = a => a[Math.floor(Math.random() * a.length)], KEYS = [-3, -1, 0, 2, 4];
  const ask = (text, correct, wrongs, explain, audio, extra) => ({ ...q(text, correct, [...new Set(wrongs)].filter(w => w !== correct), explain), audio, ...extra });
  const plain = n => M.pretty(n).replace(/-?\d/, '');

  // ---------- chords ----------
  const SPOT = ['Root position', 'First inversion', 'Second inversion', 'Third inversion'];
  //   o: { seventh: true for the four positions of a dominant seventh }
  function position(o = {}) {
    const t = o.seventh ? [0, 4, 7, 10] : rnd([[0, 4, 7], [0, 3, 7]]), i = Math.floor(Math.random() * t.length), root = 52 + Math.floor(Math.random() * 8), ch = t.map((x, k) => root + x + (k < i ? 12 : 0)).sort((a, b) => a - b);
    const say = o.seventh ? ['the root is at the bottom, and the 7th is far away at the top', 'the 3rd is in the bass, and two neighbors rub at the very top', 'the 5th is in the bass, and two neighbors rub in the middle', 'the 7th is in the bass, and two neighbors rub at the very bottom']
      : ['the root is at the bottom and the chord stands firmly, one 3rd on another', 'the root is on top with a 4th beneath it: lighter, and ready to move', 'the root is in the middle and there is a 4th at the bottom: the most unsettled of the three'];
    return ask(o.seventh ? 'You hear a dominant seventh. Which position is it in?' : 'You hear a triad. Which position is it in?', SPOT[i], SPOT.slice(0, t.length), `${SPOT[i]}: ${say[i]}. Sing the chord from the bottom up, and find the note that sounds like its home.`, { notes: [ch, ...ch, ch], gap: 0.62 });
  }
  // Chords for four voices, bass first, in C. The upper voices stay close together, so that the bass can be followed.
  const CH = { I: [48, 60, 64, 67], I6: [52, 60, 67, 72], 'I6/4': [43, 60, 64, 67], ii6: [53, 62, 65, 69], iii: [52, 59, 64, 67], IV: [53, 60, 65, 69], V: [43, 59, 62, 67], V7: [43, 59, 62, 65], vi: [45, 60, 64, 69], 'V7/V': [50, 60, 66, 69], 'V7/IV': [48, 58, 64, 67], 'V7/vi': [52, 59, 62, 68], iv: [53, 60, 65, 68], N6: [53, 61, 65, 68], Ger6: [44, 60, 63, 66], 'vii°7/V': [54, 60, 63, 69] };
  const BASS = { 0: '1', 2: '2', 4: '3', 5: '4', 6: '♯4', 7: '5', 8: '♭6', 9: '6' };
  const played = (list, t, beats = 2) => list.map((c, i) => ({ midi: CH[c].map(x => x + t), at: i * beats, len: i === list.length - 1 ? beats * 2 : beats, vol: 0.5 }));
  const PROG = {
    1: ['I IV V vi IV', 'I V vi IV I', 'I vi IV V I', 'I IV I V I', 'I V I IV I', 'I IV V I vi', 'I vi V IV I'],
    2: ['I I6 IV V I', 'I vi ii6 V I', 'I IV I6/4 V I', 'I ii6 I6/4 V7 I', 'I V vi ii6 V', 'I IV ii6 V7 vi', 'I iii IV V I'],
    3: ['I IV iv V I', 'I vi V7/V V I', 'I N6 I6/4 V I', 'I Ger6 I6/4 V I', 'I V7/vi vi V I', 'I IV vii°7/V V I', 'I vi iv V7 I'],
  };
  const NOTE = { 'I6/4': 'I6/4 stands on the same bass as the V after it, and leans on it', ii6: 'ii6 has the bass of IV, but it is a minor chord', I6: 'I6 is the home chord with its 3rd in the bass', iii: 'iii is a minor chord on the 3rd note', iv: 'iv is IV with one note lowered, and the light goes out', 'V7/V': 'V7/V brings a raised 4th that pulls up to V', 'V7/vi': 'V7/vi is a bright major chord that wants to go to vi', N6: 'the Neapolitan has the bass of IV and a soft, strange major chord above it', Ger6: 'the German sixth starts a half step above the dominant and presses down on it', 'vii°7/V': 'vii°7/V fills the half step in the bass between 4 and 5' };
  //   o.level: 1 = I, IV, V, vi; 2 = with inversions and the cadential 6/4; 3 = with chromatic chords
  function progression(o = {}) {
    const four = pick(PROG[o.level || 1], 4), right = four[0], list = right.split(' '), show = s => s.split(' ').join(' – '), clues = list.filter(c => NOTE[c]).map(c => NOTE[c]);
    return ask('You hear five chords. Which progression is it?', show(right), four.map(show), `The bass goes ${list.map(c => BASS[(CH[c][0] + 12) % 12]).join(' ')}: follow it first, and most of the chords name themselves.${clues.length ? ` ${clues[0].replace(/^./, c => c.toUpperCase())}.` : ''}`, { line: played(list, rnd(KEYS)), bpm: 84 });
  }
  const COLOUR = { 'A secondary dominant, V7/V': ['V7/V', 'a dominant seventh on the 2nd note, with a raised 4th that wants to rise'], 'A borrowed iv': ['iv', 'an ordinary IV whose 3rd has been lowered, so the major key turns gray'], 'The Neapolitan sixth': ['N6', 'a major chord with no business in this key, soft and dark, over the 4th note in the bass'], 'An augmented sixth': ['Ger6', 'it sounds like a dominant seventh a half step above the dominant, and opens outward'] };
  function chromatic() {
    const name = rnd(Object.keys(COLOUR)), [c, say] = COLOUR[name];
    return ask('I, then a chord from outside the key, then I6/4 – V – I. What was the second chord?', name, Object.keys(COLOUR), `${name}: ${say}.`, { line: played(['I', c, 'I6/4', 'V', 'I'], rnd(KEYS)), bpm: 76 });
  }
  // A phrase that settles in a key, and then ends there or somewhere else.
  const ROADS = { 'In the home key': [['IV', 'V7', 'I'], 'It never left.'], 'In the dominant': [['vi', 'V7/V', 'V'], 'A new leading tone, the raised 4th, made the 5th note sound like home: brighter, one step up on the circle of fifths.'], 'In the subdominant': [['I', 'V7/IV', 'IV'], 'The leading tone was lowered, and the home chord turned into a dominant: softer, one step down on the circle of fifths.'], 'In the relative minor': [['ii6', 'V7/vi', 'vi'], 'A raised 5th led to the 6th note, and the phrase ended in the minor.'] };
  function journey() {
    const name = rnd(Object.keys(ROADS)), [end, say] = ROADS[name];
    return ask('The phrase begins by fixing a key. In which key does it end?', name, Object.keys(ROADS), `${say} Keep humming the first home note, and compare it with the last chord.`, { line: played(['I', 'IV', 'V7', 'I', ...end], rnd(KEYS), 1.5), bpm: 88 });
  }

  // ---------- rhythm ----------
  const GROUPS = { 5: ['2 + 3', '3 + 2'], 7: ['2 + 2 + 3', '3 + 2 + 2', '2 + 3 + 2'], 8: ['3 + 3 + 2', '3 + 2 + 3', '2 + 3 + 3'] };
  function groups(o = {}) {
    const n = rnd(o.of || [5, 7, 8]), right = rnd(GROUPS[n]), g = right.split(' + ').map(Number), k = rnd([48, 50, 53]), starts = g.map((_, i) => g.slice(0, i).reduce((a, b) => a + b, 0)), line = [];
    for (let bar = 0; bar < 4; bar++) for (let i = 0; i < n; i++) { const first = starts.includes(i); line.push({ midi: first ? (i ? k + 7 : k) : k + 19, at: (bar * n + i) * 0.5, len: 0.4, vol: first ? (i ? 0.55 : 0.7) : 0.2 }); }
    return ask(`Each measure has ${['', '', '', '', '', 'five', '', 'seven', 'eight'][n]} quick beats. How are they grouped?`, right, GROUPS[n], `${right}: the low notes start the groups, and the lowest starts the measure. Say it: ${g.map(x => (x === 2 ? 'ONE two' : 'ONE two three')).join(', ')}.`, { line, bpm: 118 });
  }

  // Two even rhythms at once: the high notes divide the beat one way, the low notes another.
  const AGAINST = [[3, 2], [4, 3], [5, 4], [5, 3], [5, 2]];
  function against(o = {}) {
    const set = AGAINST.filter(([a, b]) => !o.max || a <= o.max), [a, b] = rnd(set), swap = Math.random() < 0.5, [hi, lo] = swap ? [b, a] : [a, b], beats = 2, line = [], name = ([x, y]) => `${x} against ${y}`;
    for (let r = 0; r < 4; r++) { for (let i = 0; i < hi; i++) line.push({ midi: 79, at: +((r + i / hi) * beats).toFixed(4), len: beats / hi * 0.9, vol: i ? 0.3 : 0.42 }); for (let i = 0; i < lo; i++) line.push({ midi: 55, at: +((r + i / lo) * beats).toFixed(4), len: beats / lo * 0.9, vol: i ? 0.4 : 0.55 }); }
    line.push({ midi: [55, 79], at: 4 * beats, len: 1.5, vol: 0.5 });
    return ask('Two rhythms at once, four times round. They meet at the start of each round. How many notes has each?', name([a, b]), set.map(name), `${name([a, b])}: ${hi} high notes and ${lo} low ones in every round. Count one voice at a time, from one meeting to the next.`, { line: line.sort((x, y) => x.at - y.at), bpm: 60 });
  }

  // ---------- scales ----------
  const MODES = { 'Ionian (major)': [[0, 2, 4, 5, 7, 9, 11, 12], 'the ordinary major scale'], Dorian: [[0, 2, 3, 5, 7, 9, 10, 12], 'minor, but with a bright 6th'], Phrygian: [[0, 1, 3, 5, 7, 8, 10, 12], 'minor, and the 2nd note lies only a half step above home'], Lydian: [[0, 2, 4, 6, 7, 9, 11, 12], 'major, with a raised 4th that floats'], Mixolydian: [[0, 2, 4, 5, 7, 9, 10, 12], 'major, but the 7th is lowered and does not pull'], 'Aeolian (natural minor)': [[0, 2, 3, 5, 7, 8, 10, 12], 'the natural minor scale'] };
  function modeName(o = {}) {
    const four = pick(o.set || Object.keys(MODES), 4), [s, say] = MODES[four[0]], k = 55 + Math.floor(Math.random() * 8);
    return ask('A scale over a held home note. Which mode is it?', four[0], four, `${four[0]}: ${say}. First decide whether the 3rd is major or minor, then listen for the one note that is different.`, { line: [{ midi: [k - 12, k - 5], at: 0, len: 9.5, vol: 0.28 }, ...s.map((x, i) => ({ midi: k + x, at: 1 + i * 0.6, len: 0.6, vol: 0.45 })), ...[s[4], s[2], s[1], 0].map((x, i) => ({ midi: k + x, at: 6 + i * 0.6, len: i === 3 ? 1.6 : 0.6, vol: 0.42 }))], bpm: 92 });
  }
  const SCALES = { 'Whole-tone': [[0, 2, 4, 6, 8, 10, 12], 'six equal steps, and no home'], Octatonic: [[0, 1, 3, 4, 6, 7, 9, 10, 12], 'half step, whole step, half step, whole step: eight notes'], Chromatic: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'nothing but half steps'], 'Major pentatonic': [[0, 2, 4, 7, 9, 12], 'five notes with two gaps, and no half step anywhere'], 'Harmonic minor': [[0, 2, 3, 5, 7, 8, 11, 12], 'a wide gap near the top, between the 6th and the 7th'], Blues: [[0, 3, 5, 6, 7, 10, 12], 'a minor pentatonic with one extra note squeezed in under the 5th'] };
  function scaleKind() {
    const four = pick(Object.keys(SCALES), 4), [s, say] = SCALES[four[0]], k = 58 + Math.floor(Math.random() * 8), len = s.length > 9 ? 0.32 : 0.45;
    return ask('Which scale is this?', four[0], four, `${four[0]}: ${say}.`, { line: [...s, ...[...s].reverse().slice(1)].map((x, i, all) => ({ midi: k + x, at: +(i * len).toFixed(3), len: i === all.length - 1 ? 1.4 : len, vol: 0.42 })), bpm: 92 });
  }

  // ---------- the page and the ear ----------
  const CELLS = ['q q q q', 'q e e q q', 'q. e q q', 'h q q', 'q q h', 'e e q h', 'q q. e q', 'h. q'], TONIC = [['C', 0], ['G', 1], ['F', -1], ['D', 2], ['Bb', -2], ['A', 3], ['Eb', -3]];
  // A melody of four measures in a major key, as a list of bars: [[place on the scale, length], …]
  function melody() {
    let at = rnd([0, 2, 4]); const bars = []; for (let b = 0; b < 3; b++) bars.push(rnd(CELLS).split(' ').map((d, i) => { if (b || i) { const s = rnd(at > 7 ? [-1, -2] : at < 2 ? [1, 2] : [-2, -1, -1, 1, 1, 2]); at += s; } return [at, d]; }));
    bars.push([[at > 4 ? 6 : 1, 'q'], [at > 4 ? 8 : 2, 'q'], [at > 4 ? 7 : 0, 'h']]); return bars;
  }
  const sheet = (bars, names, ks, clef) => R.staff({ clef, keySig: ks, time: '4/4', gap: 28, notes: bars.flatMap((b, i) => [...(i ? [{ bar: true }] : []), ...b.map(([p, d]) => ({ name: names[p], dur: d }))]) });
  const LEN = { h: 2, 'h.': 3, q: 1, 'q.': 1.5, e: 0.5 }, sound = (bars, names, from = 0) => { let t = from; return bars.flat().map(([p, d]) => { const n = { midi: M.parse(names[p]).midi, at: t, len: LEN[d], vol: 0.42 }; t += LEN[d]; return n; }); };
  // What is played differs from the page in one measure. Which one?
  function misprint(o = {}) {
    const [k, ks] = rnd(TONIC), names = SC.scale(k, 'major', (['A', 'Bb', 'G'].includes(k) ? 3 : 4) - (/^(bass|tenor)$/.test(o.clef || '') ? 1 : 0), 2), bars = melody(), w = Math.floor(Math.random() * 4), page = bars.map(b => b.map(n => [...n])), b = page[w];
    const swap = b.findIndex((n, i) => i < b.length - 1 && n[1] === 'q' && b[i + 1][1] === 'q'); let say;
    if (w < 3 && swap >= 0 && Math.random() < 0.4) { b[swap][1] = 'q.'; b[swap + 1][1] = 'e'; say = 'The rhythm: the page has a long and a short note where you heard two equal ones.'; }
    else { const i = Math.floor(Math.random() * b.length), was = b[i][0]; b[i][0] += was > 7 ? -2 : was < 2 ? 2 : rnd([-2, -1, 1, 2]); if (w === 3 && i === 2) b[i][0] = was + 2; say = `The page has ${plain(names[b[i][0]])}, but you heard ${plain(names[was])}.`; }
    return ask('Follow the page while you listen. One measure is printed wrongly. Which?', `Measure ${w + 1}`, ['Measure 1', 'Measure 2', 'Measure 3', 'Measure 4'], `Measure ${w + 1}. ${say} Here is what was played:<div class="scroll">${sheet(bars, names, ks, o.clef)}</div>`, { line: sound(bars, names), bpm: 96 }, { visual: sheet(page, names, ks, o.clef) });
  }
  // One short line on the page, two versions in the air.
  function audiate() {
    const [k, ks] = rnd(TONIC.slice(0, 5)), names = SC.scale(k, 'major', ['Bb', 'G'].includes(k) ? 3 : 4, 2), a = [[rnd([0, 2, 4]), 'q']]; while (a.length < 6) { const l = a[a.length - 1][0]; a.push([l + rnd(l > 7 ? [-1, -2] : l < 2 ? [1, 2] : [-3, -2, -1, 1, 2, 3].filter(s => l + s >= 0)), a.length === 5 ? 'h.' : 'q']); }
    const b = a.map(n => [...n]), i = 2 + Math.floor(Math.random() * 4); b[i][0] += b[i][0] > 6 ? -1 : 1; const first = Math.random() < 0.5, bars = [a.slice(0, 4), a.slice(4)], two = first ? [a, b] : [b, a];
    return ask('Read the line and hear it in your head. Then listen to two versions. Which one is on the page?', first ? 'The first' : 'The second', ['The first', 'The second'], `${first ? 'The first' : 'The second'}. In the other one, note ${i + 1} was ${plain(names[b[i][0]])} and not ${plain(names[a[i][0]])}. If the right version sounded familiar, you had already heard it with your eyes.`, { line: [...sound([two[0]], names), ...sound([two[1]], names, 10)], bpm: 108 }, { visual: sheet(bars, names, ks) });
  }

  // ---------- two voices ----------
  const STEP = n => M.stepName(28 + n);          // 28 = C4
  function twoPart() {
    const start = rnd([[0, 7], [2, 7], [4, 9], [0, 4]]), v = [start]; let guard = 0;
    while (v.length < 4 && guard++ < 400) { const [l, u] = v[v.length - 1], a = l + rnd([-1, 0, 1, 2, -2]), b = u + rnd([-1, 0, 1, 2, -2]), d = b - a, same = (u - l) % 7 === d % 7 && a !== l && b !== u; if (a < 0 || b > 13 || ![2, 4, 5, 7, 9].includes(d) || (a === l && b === u) || (same && (d === 4 || d === 7)) || (v.length === 3 && ![2, 4, 7].includes(d)) || (a + 28) % 7 === 6 && d === 4) continue; v.push([a, b]); }
    if (v.length < 4) return twoPart();
    const key = x => x.map(p => p.join('+')).join(' '), seen = new Set([key(v)]), all = [v]; while (all.length < 3) { const w = v.map(p => [...p]), i = 1 + Math.floor(Math.random() * 3), j = rnd([0, 1]); w[i][j] += rnd([-1, 1]); if (w[i][0] < 0 || w[i][1] - w[i][0] < 1 || seen.has(key(w))) continue; seen.add(key(w)); all.push(w); }
    const mixed = shuffle(all), pic = x => R.staff({ gap: 40, notes: x.map(p => ({ names: p.map(STEP), dur: 'h' })) });
    return { kind: 'mc', q: 'Two voices sing together. Which of these did you hear?', choices: mixed.map((x, i) => `<b>${'ABC'[i]}</b>${pic(x)}`), tags: mixed.map((_, i) => 'staff ' + 'ABC'[i]), once: true, answer: mixed.indexOf(v),
      explain: `The upper voice sang ${v.map(p => plain(STEP(p[1]))).join(' ')}, the lower ${v.map(p => plain(STEP(p[0]))).join(' ')}. Listen once for each voice, and only then for both.`, audio: { line: v.map((p, i) => ({ midi: p.map(x => M.parse(STEP(x)).midi), at: i * 2, len: i === 3 ? 3 : 2, vol: 0.45 })), bpm: 84 } };
  }
  function whichVoice() {
    const l = 55 + Math.floor(Math.random() * 6), u = l + rnd([7, 8, 9, 12]), what = rnd(['Only the upper voice', 'Only the lower voice', 'Both voices']), d = () => rnd([-2, -1, 1, 2]), a = [l, u], b = [what === 'Only the upper voice' ? l : l + d(), what === 'Only the lower voice' ? u : u + d()];
    return ask('Two notes together, then two more. Which voice moved?', what, ['Only the upper voice', 'Only the lower voice', 'Both voices'], `${what}: ${what === 'Both voices' ? 'neither note was held.' : `the ${what === 'Only the upper voice' ? 'lower' : 'upper'} note was still there in the second chord. Hum it, and feel that you need not move.`}`, { notes: [a, b, a, b], gap: 1.1 });
  }

  // ---------- tuning ----------
  //   o: { cents: how far out, over: what the second note should be, in half steps above the first }
  // A 5th is tuned pure, 3 to 2, as two players tune it: 2 cents wider than on a piano. Only then do the two notes lie still together.
  function tuned(o = {}) {
    const over = rnd(o.over || [0]), c = rnd(o.cents || [40, 30]), what = rnd(['In tune', 'Too high', 'Too low']), root = 57 + Math.floor(Math.random() * 8), second = +(root + 12 * Math.log2({ 0: 1, 7: 1.5, 12: 2 }[over]) + (what === 'In tune' ? 0 : what === 'Too high' ? c : -c) / 100).toFixed(2);
    return ask(`The second note should be ${{ 0: 'the same as the first', 7: 'a perfect 5th above the first', 12: 'an octave above the first' }[over]}. Is it?`, what, ['In tune', 'Too high', 'Too low'],
      what === 'In tune' ? `It was exactly right. Sounded together, the two notes lie still.${over === 7 ? ' (A 5th that is still like this is 2 cents wider than the piano’s.)' : ''}` : `It was ${c} cents too ${what === 'Too high' ? 'high (sharp)' : 'low (flat)'}; a half step has 100 cents. Sounded together, the two notes beat: you hear a slow wobble, and it stops when the tuning is right.`, { notes: [root, second, [root, second], [root, second]], gap: 1.15 });
  }

  // ---------- performances ----------
  // The same phrase played twice, by somebody who only plays the notes and by somebody who knows where they are going.
  const LINES = [[0, 2, 4, 7, 5, 4, 2, 0], [4, 2, 4, 5, 9, 7, 5, 4], [7, 5, 4, 5, 7, 12, 11, 7], [0, 4, 7, 5, 9, 7, 2, 0]];
  function shaped() {
    const l = rnd(LINES), k = 60 + Math.floor(Math.random() * 6), top = l.indexOf(Math.max(...l)), first = Math.random() < 0.5, flat = l.map(() => 0.38), grown = l.map((_, i) => +(i <= top ? 0.2 + (0.42 * i) / top : 0.62 - (0.42 * (i - top)) / (l.length - 1 - top)).toFixed(3));
    const play = (vol, at) => l.map((d, i) => ({ midi: k + d, at: at + i, len: i === l.length - 1 ? 1.6 : 1, vol: vol[i] }));
    return ask('You hear a phrase twice. In which performance does it lead to a goal?', first ? 'In the first' : 'In the second', ['In the first', 'In the second'], `${first ? 'The first' : 'The second'} grew toward its highest note and relaxed afterward. In the other every note was equally loud, and so none of them mattered.`, { line: [...play(first ? grown : flat, 0), ...play(first ? flat : grown, l.length + 2)], bpm: 104 });
  }
  function strict() {
    const l = rnd(LINES), k = 60 + Math.floor(Math.random() * 6), first = Math.random() < 0.5, free = [1.25, 1.1, 0.9, 0.75, 0.8, 0.95, 1.15, 1.3], play = (len, at) => { let t = at; return l.map((d, i) => { const n = { midi: k + d, at: +t.toFixed(3), len: +(len[i] * 0.98).toFixed(3), vol: 0.42 }; t += len[i]; return n; }); };
    return ask('You hear a phrase twice. Which performance was strictly in time?', first ? 'The first' : 'The second', ['The first', 'The second'], `${first ? 'The first' : 'The second'}: you could have walked to it. The other held back at the start, pressed on in the middle and broadened at the end. That is <b>rubato</b>: what is taken in one place is given back in another.`, { line: [...play(first ? l.map(() => 1) : free, 0), ...play(first ? free : l.map(() => 1), l.length + 2.4)], bpm: 112 });
  }
  // Two players: do their notes begin at the same moment?
  function together(o = {}) {
    const what = rnd(['Together', 'The upper player is late', 'The lower player is late']), late = o.late || 0.16, k = 52 + Math.floor(Math.random() * 6), up = [16, 14, 12, 11, 12], low = [0, 7, 5, 7, 0], off = [what === 'The upper player is late' ? late : 0, what === 'The lower player is late' ? late : 0];
    return ask('Two players, five notes each. Are they together?', what, ['Together', 'The upper player is late', 'The lower player is late'], what === 'Together' ? 'Every pair of notes began as one sound.' : `${what}: each pair of notes opened like a badly closed door. In a group, trust the breath and the movement of the leader, not the sound of the note. By then it is too late.`, { line: up.flatMap((u, i) => [{ midi: k + low[i], at: i * 1.5 + off[1], len: 1.2, vol: 0.45 }, { midi: k + u, at: i * 1.5 + off[0], len: 1.2, vol: 0.45 }]).sort((a, b) => a.at - b.at), bpm: 84 });
  }

  // What the instrument courses ask by ear in their upper units, once their own questions (EAR.forUnit in ear.js) are used up.
  function higher(k, clef) {
    const SEV = ['Dominant 7th', 'Major 7th', 'Minor 7th', 'Half-diminished 7th', 'Diminished 7th'], all = [() => EAR.interval({ set: ['Minor 2nd', 'Major 2nd', 'Minor 3rd', 'Major 3rd', 'Perfect 4th', 'Tritone', 'Perfect 5th', 'Minor 6th', 'Major 6th', 'Minor 7th', 'Major 7th', 'Octave'], how: 'both' }), () => EAR.cadence({ all: true }), () => position(), () => EAR.chord({ set: SEV.slice(0, 3) }), () => progression({ level: 1 }), () => tuned({ cents: [35, 25] }),
      ...(k >= 3 ? [() => groups(), () => misprint({ clef }), () => progression({ level: 2 }), () => modeName()] : []), ...(k >= 6 ? [() => EAR.chord({ set: SEV }), () => position({ seventh: true }), journey, () => EAR.style()] : []), ...(k >= 9 ? [chromatic, () => progression({ level: 3 }), () => tuned({ cents: [20, 15], over: [0, 7] })] : [])];
    return rnd(all.slice(k >= 6 ? 4 : 0))();
  }
  return { position, progression, chromatic, journey, groups, against, modeName, scaleKind, misprint, audiate, twoPart, whichVoice, tuned, shaped, strict, together, higher };
})());
