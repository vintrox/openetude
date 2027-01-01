// Listening questions: everything the app asks by ear. Each maker returns a multiple-choice question that carries its sound:
//   audio: { notes, gap }          notes one after another (a list inside is a chord)
//   audio: { line, bpm }           a phrase with its own rhythm, loudness or touch: [{ midi, at, len, vol }], in beats
// The explanation says what was played and, where it helps, shows it written down. Nothing is shown before the answer.
//   a note may say who plays it    { midi, at, len, vol, by: 'flute' }: a recorded instrument (see Sound.ready)
//   tags                           short names for choices that are pictures, for the results page
// The kinds of question follow what the exam boards ask in their aural tests: direction and size of a move, the home note,
// a change of pitch or rhythm, two time or three time, major or minor, intervals, chords, cadences, loudness, touch and speed.
const EAR = (() => {
  const { q, shuffle, pick } = C;
  const rnd = a => a[Math.floor(Math.random() * a.length)], M_ = n => (typeof n === 'number' ? n : M.parse(n).midi), nm = n => M.pretty(n).replace(/\d/, '');
  const ask = (text, correct, wrongs, explain, audio, extra) => ({ ...q(text, correct, [...new Set(wrongs)].filter(w => w !== correct), explain), audio, ...extra });
  // for somebody who reads bass clef: the same notes an octave lower, so that they stand on the staff
  const forClef = (clef, s) => (/^(bass|tenor)$/.test(clef || '') ? s.replace(/\b([A-G][#b]?)(\d)/g, (_, n, d) => n + (d - 1)) : s);
  const SCALE = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'], SOLFA = ['do', 're', 'mi', 'fa', 'sol', 'la', 'ti', 'do'];
  const written = (names, o = {}) => `<div class="scroll">${R.staff({ clef: o.clef, keySig: o.keySig, notes: names.map((n, k) => (Array.isArray(n) ? { names: n, dur: 'w' } : { name: n, dur: 'w', label: o.labels ? o.labels[k] || '' : nm(n) })), gap: 44 })}</div>`;
  const beats = (name, str, o = {}) => { const ev = C.seq(str); return `<div class="scroll">${R.staff({ clef: o.clef, time: o.time, notes: ev.map(e => (e.bar ? { bar: true } : e.rest ? { rest: true, dur: e.dur } : { name: name || e.spelled, dur: e.dur, tied: e.tied })), gap: 34 })}</div>`; };

  // ---------- one note against another ----------
  function same(o = {}) {
    const root = 57 + Math.floor(Math.random() * 14), d = Math.random() < 0.4 ? 0 : rnd(o.sizes || [1, 2, 3, 5]) * rnd([1, -1]);
    return ask('You hear two notes. Are they the same or different?', d ? 'Different' : 'The same', ['The same', 'Different'],
      d ? `Different: the second was ${TEACH.semis(d)} ${d > 0 ? 'higher' : 'lower'}. The smaller the gap, the more carefully you have to listen.` : 'The same pitch twice. Humming the first note while you wait for the second makes this easy.', { notes: [root, root + d], gap: 0.95 });
  }
  function hilo(o = {}) {
    const root = 57 + Math.floor(Math.random() * 14), d = rnd([...(o.sizes || [2, 4, 7, 12]), ...(o.sizes || [2, 4, 7, 12]).map(x => -x), 0]);
    return ask('Is the second note higher, lower, or the same?', d > 0 ? 'Higher' : d < 0 ? 'Lower' : 'The same', ['Higher', 'Lower', 'The same'],
      d === 0 ? 'Both notes were the same pitch.' : `The second note was ${TEACH.semis(d)} ${d > 0 ? 'higher' : 'lower'}.`, { notes: [root, root + d], gap: 0.95 });
  }
  // the shape of a short tune
  function contour(o = {}) {
    const [name, shape, say] = rnd([['It goes up', [0, 1, 2, 3], 'Every note is higher than the one before.'], ['It goes down', [4, 3, 2, 1], 'Every note is lower than the one before.'],
      ['Up, then down', [0, 2, 3, 1], 'It climbs to a top note and comes back.'], ['Down, then up', [4, 2, 1, 3], 'It dips to a low note and climbs again.'], ...(o.flat ? [['It stays on one note', [2, 2, 2, 2], 'Four notes on one pitch.']] : [])]);
    const names = shape.map(k => SCALE[k + (o.up || 0)]);
    return ask('Which way does this little tune go?', name, ['It goes up', 'It goes down', 'Up, then down', 'Down, then up'], say + written(names), { notes: names.map(M_), gap: 0.55 });
  }
  // repeat, step, skip or leap
  function move(o = {}) {
    const kinds = o.kinds || ['Repeat', 'Step', 'Skip'], kind = rnd(kinds), n = { Repeat: 0, Step: 1, Skip: 2, Leap: rnd([4, 5]) }[kind], up = Math.random() < 0.5;
    const a = Math.floor(Math.random() * (8 - n)), pairN = (up ? [SCALE[a], SCALE[a + n]] : [SCALE[a + n], SCALE[a]]).map(x => forClef(o.clef, x));
    return ask(`How does the tune move from the first note to the second?`, kind, kinds, `${{ Repeat: 'A repeat: the same note again.', Step: 'A step: the very next letter, a 2nd.', Skip: 'A skip: one letter is jumped over, a 3rd.', Leap: `A leap: ${n === 4 ? 'three letters are jumped over, a 5th' : 'four letters are jumped over, a 6th'}.` }[kind]}${written(pairN, { clef: o.clef })}`,
      { notes: pairN.map(M_), gap: 0.9 });
  }

  // ---------- the page and the ear together ----------
  // Hear a few notes, then find the picture of them.   o: { clef, pool (names, low to high), len }
  function pickStaff(o = {}) {
    const pool = o.pool || SCALE, len = o.len || 3, top = pool.length - 1, walk = () => { const w = [Math.floor(Math.random() * pool.length)]; while (w.length < len) { const last = w[w.length - 1], s = rnd([-2, -1, -1, 1, 1, 2]); if (last + s >= 0 && last + s <= top) w.push(last + s); } return w; };
    const right = walk(), seen = new Set([right.join()]), wrongs = [];
    // wrong pictures are close to the right one: the same tune upside down, or with one note moved
    const flip = right.map(i => right[0] * 2 - i);
    if (flip.every(i => i >= 0 && i <= top) && !seen.has(flip.join())) { wrongs.push(flip); seen.add(flip.join()); }
    for (let t = 0; wrongs.length < 2 && t < 200; t++) { const w = [...right], k = 1 + Math.floor(Math.random() * (len - 1)); w[k] += rnd([-2, -1, 1, 2]); if (w[k] < 0 || w[k] > top || seen.has(w.join())) continue; seen.add(w.join()); wrongs.push(w); }
    const pic = w => R.staff({ clef: o.clef, notes: w.map(i => ({ name: pool[i], dur: 'q' })), gap: 34, width: 66 + len * 34 }), all = shuffle([right, ...wrongs]), answer = all.indexOf(right), tags = all.map((_, k) => 'picture ' + 'ABC'[k]);
    const way = k => { const d = M.parse(pool[right[k + 1]]).step - M.parse(pool[right[k]]).step; return d === 0 ? 'stays' : `${Math.abs(d) === 1 ? 'steps' : Math.abs(d) === 2 ? 'skips' : 'leaps'} ${d > 0 ? 'up' : 'down'}`; };
    return { kind: 'mc', q: `Listen, then choose the notes you heard. The first note is <b>${nm(pool[right[0]])}</b>.`, choices: all.map((w, k) => `<b>${'ABC'[k]}</b>${pic(w)}`), tags, once: true, answer,
      explain: `It ${right.slice(1).map((_, k) => way(k)).join(', then ')}: ${right.map(i => nm(pool[i])).join(' ')}.`, audio: { notes: right.map(i => M_(pool[i])), gap: 0.7 } };
  }
  // Look at a few notes and decide whether that is what was played.
  function matches(o = {}) {
    const pool = o.pool || SCALE, len = o.len || 2, top = pool.length - 1, w = [Math.floor(Math.random() * pool.length)];
    while (w.length < len) { const s = w[w.length - 1] + rnd([-2, -1, 1, 2]); if (s >= 0 && s <= top) w.push(s); }
    const played = [...w], same = Math.random() < 0.5;
    if (!same) { const last = len - 1, d = played[last] - played[last - 1], opts = [played[last - 1] - d, played[last] + (d > 0 ? 2 : -2), played[last] - 2 * Math.sign(d)].filter(i => i >= 0 && i <= top && i !== played[last]); played[last] = opts.length ? rnd(opts) : (played[last] + 2) % (top + 1); }
    const say = a => a.map(i => nm(pool[i])).join(' ');
    return ask('Does the sound match the notes on the page?', same ? 'It matches' : 'It does not match', ['It matches', 'It does not match'], same ? `Yes: ${say(w)}.` : `The page shows ${say(w)}, but you heard ${say(played)}: listen for whether the last note goes higher or lower than the picture says.`,
      { notes: played.map(i => M_(pool[i])), gap: 0.8 }, { visual: R.staff({ clef: o.clef, notes: w.map(i => ({ name: pool[i], dur: 'w' })), width: 90 + len * 46 }) });
  }
  // With a named note to start from, name the next one: this is how musicians without “perfect pitch” know what they hear.
  function nameIt(o = {}) {
    const pool = o.pool || ['C4', 'D4', 'E4', 'F4', 'G4'], ref = o.ref || pool[0], t = rnd(pool), steps = M.parse(t).step - M.parse(ref).step;
    return { kind: 'mc', q: `The first note is <b>${nm(ref)}</b>. What is the second?`, choices: pool.map(nm), answer: pool.indexOf(t), audio: { notes: [M_(ref), M_(t)], gap: 1 },
      explain: `${steps === 0 ? `${nm(t)} again: the pitch did not move.` : `${nm(t)}, ${TEACH.stepWords(steps)} than ${nm(ref)}. Sing from one to the other — ${Array.from({ length: Math.abs(steps) + 1 }, (_, k) => M.stepName(M.parse(ref).step + Math.sign(steps) * k)[0]).join(' ')} — and count the steps.`}${written(steps === 0 ? [ref] : [ref, t], { clef: o.clef })}` };
  }

  // ---------- the home note and the scale ----------
  const KEYNOTES = [57, 58, 60, 62, 63, 65], MAJOR = [0, 2, 4, 5, 7, 9, 11, 12], MINOR = [0, 2, 3, 5, 7, 8, 10, 12];
  const cadenceIn = k => [[k, k + 4, k + 7], [k, k + 5, k + 9], [k - 1, k + 5, k + 7], [k, k + 4, k + 7]];          // I IV V7 I: fixes the key in the ear
  function finished() {
    const home = Math.random() < 0.5, k = rnd(KEYNOTES), body = rnd([[0, 1, 2, 3, 4, 2], [4, 3, 2, 4, 3, 1], [2, 3, 4, 2, 0, 1], [0, 2, 4, 5, 4, 3]]), end = home ? 0 : rnd([1, 3, 6]);
    return ask('Does this tune sound finished?', home ? 'Finished: it came home' : 'Unfinished: it stopped away from home', ['Finished: it came home', 'Unfinished: it stopped away from home'],
      home ? 'The last note was the home note (do), so the tune came to rest.' : `The last note was ${SOLFA[end]}, note ${end + 1} of the scale. It leans toward another note, so the ear waits for more.`,
      { line: [...body.map((s, i) => ({ midi: k + MAJOR[s], at: i, len: 1, vol: 0.4 })), { midi: k + MAJOR[end], at: body.length, len: 2, vol: 0.45 }], bpm: 112 });
  }
  function degree(o = {}) {
    const set = o.set || [1, 2, 3, 4, 5], k = rnd(o.keys || KEYNOTES), n = rnd(set), label = x => `${x} (${SOLFA[x - 1]})`;
    const say = { 1: 'Home: completely at rest.', 2: 'A step above home; it could fall back to 1.', 3: 'Bright and stable: the middle of the home chord.', 4: 'It leans down toward 3, a half step below.', 5: 'Strong and open, but not home.', 6: 'Soft and warm, a step above 5.', 7: 'It aches to go up a half step to 8, home.', 8: 'Home again, an octave higher.' };
    return ask('First you hear the key, then one note. Which note of the scale is it?', label(n), set.map(label), `Note ${n}, ${SOLFA[n - 1]}. ${say[n]} To check, sing from it down or up to home and count.`, { notes: [...cadenceIn(k), k + MAJOR[n - 1]], gap: 0.75 });
  }

  // ---------- intervals and chords ----------
  const IVALS = [['Minor 2nd', 1], ['Major 2nd', 2], ['Minor 3rd', 3], ['Major 3rd', 4], ['Perfect 4th', 5], ['Tritone', 6], ['Perfect 5th', 7], ['Minor 6th', 8], ['Major 6th', 9], ['Minor 7th', 10], ['Major 7th', 11], ['Octave', 12], ['Minor 9th', 13], ['Major 9th', 14], ['Minor 10th', 15], ['Major 10th', 16]];
  const IV_SAY = { 1: 'two notes rubbing together; the start of “Für Elise,” back and forth', 2: 'one scale step; the start of “Frère Jacques”', 3: 'a small, darker skip; the start of “Greensleeves”', 4: 'a bright skip; the start of “Oh, When the Saints”', 5: 'the start of “Auld Lang Syne”', 6: 'restless: exactly half an octave', 7: 'open and hollow; the two “twinkles” of “Twinkle, Twinkle”', 8: 'wide and a little sad', 9: 'wide and warm; the start of “My Bonnie”', 10: 'wide and unsettled', 11: 'wide and biting, a half step short of the octave', 12: 'the same note, higher; the start of “Over the Rainbow”', 13: 'an octave and a half step: very wide, and it still rubs', 14: 'an octave and a whole step: wide and open', 15: 'a minor 3rd, an octave wider: dark, with a lot of air in it', 16: 'a major 3rd, an octave wider: bright and spacious' };
  // going down, an interval needs a different tune to remember it by
  const IV_DOWN = { 2: 'one scale step down; the start of “Mary Had a Little Lamb”', 3: 'a small, darker drop; “yoo-hoo,” or the start of “Hey Jude”', 4: 'a bright drop; the first one in Beethoven’s Fifth', 5: 'a firm drop; the start of “Eine kleine Nachtmusik”', 7: 'an open drop, from sol straight home to do', 9: 'wide and warm; the start of “Nobody Knows the Trouble I’ve Seen”', 12: 'the same note, lower' };
  //   o: { set: names, how: 'up' | 'down' | 'both' | 'together' }
  function interval(o = {}) {
    const set = IVALS.filter(x => (o.set || ['Major 2nd', 'Major 3rd', 'Perfect 5th', 'Octave']).includes(x[0])), [name, n] = rnd(set), how = o.how === 'both' ? rnd(['up', 'down']) : o.how || 'up', root = 55 + Math.floor(Math.random() * 10), hi = root + n;
    const notes = how === 'together' ? [[root, hi], root, hi, [root, hi]] : how === 'down' ? [hi, root, [root, hi]] : [root, hi, [root, hi]];
    return ask(how === 'together' ? 'Which interval is this? (You hear the two notes together, then one after the other.)' : `Which interval is this? (You hear the two notes going ${how}, then together.)`, name, set.map(x => x[0]),
      `A ${name.toLowerCase()}: ${n} half step${n === 1 ? '' : 's'} — ${(how === 'down' && IV_DOWN[n]) || IV_SAY[n]}.`.replace(/^A octave/, 'An octave'), { notes, gap: 0.9 });
  }
  const CHORDS = { Major: [[0, 4, 7], 'bright and settled: the lower 3rd is the big one'], Minor: [[0, 3, 7], 'darker: the lower 3rd is the small one'], Diminished: [[0, 3, 6], 'tight and tense: two small 3rds'], Augmented: [[0, 4, 8], 'dreamy and unresolved: two big 3rds'],
    'Dominant 7th': [[0, 4, 7, 10], 'a major chord with a restless minor 7th on top; it wants to move on'], 'Major 7th': [[0, 4, 7, 11], 'a major chord with a soft, glowing major 7th on top'], 'Minor 7th': [[0, 3, 7, 10], 'a minor chord with a minor 7th: mellow, not tense'],
    'Half-diminished 7th': [[0, 3, 6, 10], 'a diminished triad with a minor 7th: dark and wistful, not sharp'], 'Diminished 7th': [[0, 3, 6, 9], 'nothing but small 3rds: the chord of alarm in silent films'] };
  function chord(o = {}) {
    const set = o.set || ['Major', 'Minor'], name = rnd(set), [shape, say] = CHORDS[name], root = 55 + Math.floor(Math.random() * 10), ch = shape.map(x => root + x);
    return ask('Which kind of chord is this?', name, set, `${name}: ${say}.`, { notes: [ch, ...ch, ch], gap: 0.6 });
  }
  function mode() {
    const minor = Math.random() < 0.5, k = rnd(KEYNOTES), S = minor ? MINOR : MAJOR, t = rnd([[0, 1, 2, 0, 4, 3, 2, 1, 0], [4, 4, 3, 2, 1, 2, 0], [0, 2, 4, 2, 3, 2, 1, 0], [2, 1, 0, 1, 2, 4, 2, 0]]);
    return ask('Is this tune in a major or a minor key?', minor ? 'Minor' : 'Major', ['Major', 'Minor'], `${minor ? 'Minor: the 3rd note of the scale is the lower one, three half steps above home, and the tune sounds darker.' : 'Major: the 3rd note of the scale is the higher one, four half steps above home, and the tune sounds brighter.'} Listen for the 3rd, not for fast or slow: a quick tune can be minor.`,
      { line: [...t.map((s, i) => ({ midi: k + S[s], at: i, len: i === t.length - 1 ? 2 : 1, vol: 0.42 })), { midi: [k - 12, k - 12 + S[2], k - 5].map(x => x + 12), at: t.length + 1.5, len: 2.5, vol: 0.4 }], bpm: 116 });
  }
  // chords ending a phrase, in C
  const V = { I: [48, 64, 67, 72], IV: [53, 65, 69, 72], V: [43, 62, 67, 71], V7: [43, 65, 67, 71], vi: [45, 64, 69, 72] };
  const CAD = { 'Authentic (perfect): V – I': [['I', 'IV', 'V7', 'I'], 'V then I: like the period at the end of a sentence. The bass leaps to the home note.'], 'Half (imperfect): ends on V': [['I', 'vi', 'IV', 'V'], 'It stops on V: a comma, waiting for more.'], 'Plagal: IV – I': [['I', 'vi', 'IV', 'I'], 'IV then I: the soft “Amen” ending, without the pull of the leading tone.'], 'Deceptive (interrupted): V – vi': [['I', 'IV', 'V7', 'vi'], 'You expect I and get vi, a minor chord, instead: a surprise.'] };
  function cadence(o = {}) {
    const set = o.all ? Object.keys(CAD) : Object.keys(CAD).slice(0, 2), name = rnd(set), [ch, say] = CAD[name], t = rnd([-3, -1, 0, 2, 4]);
    return ask('How does this phrase end?', name, set, say, { line: ch.map((c, i) => ({ midi: V[c].map(x => x + t), at: i * 2, len: i === 3 ? 4 : 2, vol: 0.5 })), bpm: 92 });
  }
  function whichChord(o = {}) {
    const set = o.set || ['I', 'IV', 'V'], c = rnd(set), t = rnd([-3, -1, 0, 2, 4]);
    return ask('You hear the home chord, I. Which chord comes next?', c, set, { I: 'I again: nothing moved.', IV: 'IV: the home note stays in the chord, so the move is gentle. The bass goes up a 4th.', V: 'V: it contains the leading tone, a half step below home, so it pulls back to I.', vi: 'vi: a minor chord sharing two notes with I, so it sounds like a shadow of home.' }[c],
      { line: ['I', c, c === 'I' ? 'I' : 'I'].map((x, i) => ({ midi: V[x].map(y => y + t), at: i * 2, len: 2, vol: 0.5 })), bpm: 80 });
  }

  // ---------- rhythm, meter and change ----------
  function metre() {
    const three = Math.random() < 0.5, k = rnd([48, 50, 53]), n = three ? 3 : 2, bars = 4, roots = [0, 0, 7, 0], tri = [[4, 7], [4, 7], [2, 5], [4, 7]], line = [];
    for (let b = 0; b < bars; b++) { line.push({ midi: k + (roots[b] === 7 ? -5 : 0), at: b * n, len: 1, vol: 0.62 }); for (let j = 1; j < n; j++) line.push({ midi: tri[b].map(x => k + 12 + x), at: b * n + j, len: 0.6, vol: 0.3 }); }
    line.push({ midi: [k, k + 12, k + 16], at: bars * n, len: 1.5, vol: 0.6 });
    return ask('Is this in two time or three time? Tap your foot on the low, strong notes.', three ? 'Three time: ONE two three' : 'Two time: ONE two', ['Two time: ONE two', 'Three time: ONE two three'], three ? 'Each strong low note is followed by two light ones: ONE two three, like a waltz.' : 'Strong and light take turns: ONE two, ONE two, like a march.', { line, bpm: three ? 132 : 112 });
  }
  const RHY = { ta: ['x x x x', 'x x x/e x/e x', 'x x/e x/e x x', 'x/e x/e x x/e x/e x', 'x/e x/e x/e x/e x x', 'x x x r', 'x x/e x/e x r', 'x r x x'], 1: ['x x x x', 'x x x/h', 'x/h x x', 'x x/h x', 'x/h x/h', 'x/w'], 2: ['x x x/e x/e x', 'x/e x/e x x x', 'x x/e x/e x x', 'x/e x/e x/e x/e x/h', 'x x x/h', 'x/h x/e x/e x'], 3: ['x/q. x/e x x', 'x x/q. x/e x', 'x/h. x', 'x x/e x/e x/h', 'x/q. x/e x/h', 'x r x x'], 4: ['x/e x x/e x x', 'x/s x/s x/s x/s x x/h', 'x/e x/s x/s x x/h', 'x/s x/s x/e x x/h', 'x/e. x/s x x/h', 'x/q. x/e x/e x/e x'],
    5: ['x/et x/et x/et x x/e x/e x', 'x x/et x/et x/et x x', 'x/qt x/qt x/qt x x', 'x/e x x x x/e', 'x/s x/e x/s x x/h', 'x/s x/e. x x/e x/e x', 'x/et x/et x/et x/et x/et x/et x x', 'x/e. x/s x/e. x/s x x'], 6: ['r/e x/e r/e x/e x x', 'x/s x/s x/e r/e x/e x x', 'x/e x/e r/e x x/e x', 'x/s x/e x/s x/s x/e x/s x x', 'x/qt x/qt x/qt x/e x x/e', 'r/s x/s x/e x x/et x/et x/et x', 'x/e x/s x/s r/e x/e x/q. x/e', 'x/e r/e x/e x x/e x'] };
  const rhyLine = (str, name) => { const ev = C.seq(str).filter(e => !e.bar && !e.rest); return ev.map(e => ({ midi: name || 71, at: e.at, len: e.beats, vol: 0.45 })); };
  const pulse = (n, at = 0) => Array.from({ length: n }, (_, b) => ({ midi: 96, at: at + b, len: 0.12, vol: b % 4 === 0 ? 0.16 : 0.08, fixed: true, voice: 'piano' }));
  // How to count a rhythm aloud: every beat, and the parts of a beat that are used. What has no new note stands in parentheses: 1 (2) & 3 4
  function counted(str) {
    const ev = C.seq(str).filter(e => !e.bar), near = (x, y) => Math.abs(x - y) < 0.02, out = [], total = Math.round(Math.max(...ev.map(e => e.at + e.beats)));
    for (let b = 0; b < total; b++) {
      const here = ev.filter(e => e.at > b - 0.02 && e.at < b + 0.98), has = (...f) => here.some(e => f.some(x => near(e.at - b, x)));
      const parts = has(1 / 3, 2 / 3) ? [[1 / 3, 'trip'], [2 / 3, 'let']] : has(0.25, 0.75) ? [[0.25, 'e'], [0.5, '&'], [0.75, 'a']] : has(0.5) ? [[0.5, '&']] : [];
      [[0, b + 1], ...parts].forEach(([f, word]) => { const played = here.some(e => !e.rest && near(e.at - b, f)), last = out[out.length - 1]; if (!played && last && !last.played) last.words.push(word); else out.push({ played, words: [word] }); });
    }
    return out.map(x => (x.played ? x.words[0] : `(${x.words.join(' ')})`)).join(' ');
  }
  // Hear a one-bar rhythm over a quiet pulse, then find it on the page.
  function pickRhythm(o = {}) {
    const three = pick(RHY[o.level || 1], 3), all = shuffle(three), right = three[0], line = rhyLine(right).map(x => ({ ...x, at: x.at + 4 }));
    return { kind: 'mc', q: 'Four quiet clicks count you in. Which rhythm did you hear?', choices: all.map((r, k) => `<b>${'ABC'[k]}</b>${R.staff({ clef: 'none', time: '4/4', notes: C.seq(r).map(e => (e.rest ? { rest: true, dur: e.dur } : { name: 'B4', dur: e.dur })), gap: 32 })}`), tags: all.map((_, k) => 'rhythm ' + 'ABC'[k]), once: true, answer: all.indexOf(right),
      explain: `Counted: ${counted(right)}. Count aloud with the clicks${/\(/.test(counted(right)) ? '; the counts in parentheses have no new note' : ' and hear that every count has a new note'}.`, audio: { line: [...pulse(8), ...line], bpm: 84 } };
  }
  // A phrase twice, the second time with one thing changed.
  const TUNES = ['C4 E4 G4 E4 | F4 D4 C4/h', 'G4 G4 A4 G4 | E4 D4 C4/h', 'E4 F4 G4 E4 | D4 E4 C4/h', 'C4 D4 E4 C4 | G4 F4 C4/h', 'G4 E4 C4 E4 | D4 G4 C4/h'];
  const play2 = (a, b) => { const A = C.seq(a), B = C.seq(b), f = (ev, at) => ev.filter(e => e.midi != null).map(e => ({ midi: e.midi, at: e.at + at, len: e.beats, vol: 0.42 })); return [...f(A, 0), ...f(B, A.total + 2)]; };
  function change(o = {}) {
    const what = rnd(o.kinds || ['pitch']); let a = rnd(TUNES); const tk = a.split(' ');
    let b = a, right, wrongs, say;
    if (what === 'pitch') {
      const first = Math.random() < 0.5, at = first ? rnd([1, 2]) : rnd([5, 6]), p = M.parse(tk[at]), up = p.step < 33 ? 2 : -2, nn = M.stepName(p.step + (Math.random() < 0.5 ? up : -up));
      const swapped = M.parse(nn).midi < 59 ? M.stepName(p.step + 2) : nn;
      b = tk.map((t, k) => (k === at ? swapped + (t.includes('/') ? '/' + t.split('/')[1] : '') : t)).join(' ');
      if (o.where !== false && !(o.kinds && o.kinds.length > 1)) { right = first ? 'Near the beginning' : 'Near the end'; wrongs = ['Near the beginning', 'Near the end']; } else { right = 'A note is higher or lower'; }
      say = `${nm(tk[at])} became ${nm(swapped)}.`;
    } else if (what === 'rhythm') {
      const i = tk.findIndex((t, k) => k > 0 && k < 3);
      b = tk.map((t, k) => (k === i ? t + '/q.' : k === i + 1 ? t + '/e' : t)).join(' '); right = 'The rhythm'; say = 'One note was held longer and the next came late and short.';
    } else { right = 'Nothing: they were the same'; say = 'Both times were exactly the same.'; }
    a = forClef(o.clef, a); b = forClef(o.clef, b);
    if (!wrongs) wrongs = ['A note is higher or lower', 'The rhythm', ...(o.kinds && o.kinds.includes('none') ? ['Nothing: they were the same'] : [])];
    return ask(o.kinds && o.kinds.length > 1 ? 'You hear a phrase twice. What changed the second time?' : 'You hear a phrase twice, with one note changed the second time. Where was the change?', right, wrongs,
      `${say}<div class="muted">First time:</div>${beats(null, a, { clef: o.clef })}<div class="muted">Second time:</div>${beats(null, b, { clef: o.clef })}`, { line: play2(a, b), bpm: 104 });
  }
  // How it was played: loudness, touch and speed.
  function feature(o = {}) {
    const kind = rnd(o.kinds || ['loud', 'touch', 'swell', 'speed']), t = [0, 1, 2, 3, 4, 3, 2, 1, 0].map(s => 60 + MAJOR[s]), n = t.length;
    if (kind === 'loud') { const d = rnd(['Louder', 'Softer', 'The same']), v = { Louder: [0.16, 0.62], Softer: [0.62, 0.16], 'The same': [0.4, 0.4] }[d], p = t.slice(0, 5);
      return ask('You hear the phrase twice. The second time it is…', d, ['Louder', 'Softer', 'The same'], { Louder: 'From soft (<i>p</i>, piano) to loud (<i>f</i>, forte).', Softer: 'From loud (<i>f</i>, forte) to soft (<i>p</i>, piano).', 'The same': 'The same loudness both times.' }[d], { line: [0, 1].flatMap(r => p.map((m, i) => ({ midi: m, at: i + r * 7, len: 1, vol: v[r] }))), bpm: 120 }); }
    if (kind === 'touch') { const s = Math.random() < 0.5;
      return ask('Is this played smoothly or detached?', s ? 'Detached (staccato)' : 'Smooth (legato)', ['Smooth (legato)', 'Detached (staccato)'], s ? 'Staccato: each note is short, with a gap before the next.' : 'Legato: each note lasts until the next begins, with no gaps.', { line: t.map((m, i) => ({ midi: m, at: i, len: s ? 0.25 : 1.04, vol: 0.42 })), bpm: 116 }); }
    if (kind === 'swell') { const d = rnd(['Getting louder', 'Getting softer', 'Staying the same']);
      return ask('Listen to the loudness from beginning to end. It is…', d, ['Getting louder', 'Getting softer', 'Staying the same'], { 'Getting louder': 'A <b>crescendo</b>: each note a little louder than the last.', 'Getting softer': 'A <b>diminuendo</b> (or decrescendo): each note a little softer than the last.', 'Staying the same': 'One level all the way through.' }[d], { line: t.map((m, i) => ({ midi: m, at: i, len: 1, vol: d === 'Staying the same' ? 0.4 : 0.1 + 0.55 * (d === 'Getting louder' ? i / (n - 1) : 1 - i / (n - 1)) })), bpm: 116 }); }
    const d = rnd(['Getting faster', 'Getting slower', 'Staying steady']), at = [0];
    for (let i = 1; i <= n; i++) at.push(at[i - 1] + (d === 'Staying steady' ? 1 : d === 'Getting faster' ? 1.5 - (i / n) * 1.05 : 0.45 + (i / n) * 1.15));
    return ask('Listen to the speed. It is…', d, ['Getting faster', 'Getting slower', 'Staying steady'], { 'Getting faster': 'An <b>accelerando</b>: the notes come closer and closer together.', 'Getting slower': 'A <b>ritardando</b> (or rallentando): the notes spread out.', 'Staying steady': 'A steady <b>tempo</b> from start to finish.' }[d], { line: t.map((m, i) => ({ midi: m, at: at[i], len: (at[i + 1] - at[i]) * 0.98, vol: 0.42 })), bpm: 108 });
  }
  // A one-line melody with its rhythm, to find among three written ones: the first step of taking music down by ear.
  function dictation() {
    const T = shuffle(TUNES), a = T[0], tk = a.split(' '), idx = tk.map((t, k) => (/^[A-G]/.test(t) && k > 0 && k < tk.length - 1 ? k : -1)).filter(k => k > 0), alt = () => { const k = rnd(idx), [n, d] = tk[k].split('/'), st = M.parse(n).step + rnd([-2, -1, 1, 2]); return st < 28 || st > 35 ? null : tk.map((t, j) => (j === k ? M.stepName(st) + (d ? '/' + d : '') : t)).join(' '); };
    const set = new Set([a]); for (let t = 0; set.size < 3 && t < 100; t++) { const b = alt(); if (b) set.add(b); }
    const all = shuffle([...set]), pic = s => R.staff({ time: '4/4', notes: C.seq(s).map(e => (e.bar ? { bar: true } : { name: e.spelled, dur: e.dur })), gap: 30 });
    return { kind: 'mc', q: 'Which of these did you hear?', choices: all.map((s, k) => `<b>${'ABC'[k]}</b>${pic(s)}`), tags: all.map((_, k) => 'line ' + 'ABC'[k]), once: true, answer: all.indexOf(a),
      explain: `It was ${a.replace(/\|/g, '').split(/\s+/).map(t => nm(t.split('/')[0])).join(' ')}. Follow one picture with your eyes while it plays; the moment the sound and the page disagree, move to the next.`, audio: { line: C.seq(a).filter(e => e.midi != null).map(e => ({ midi: e.midi, at: e.at, len: e.beats, vol: 0.42 })), bpm: 92 } };
  }

  // ---------- loud and soft, long and short, fast and slow, without the Italian ----------
  // The same few notes twice.   o.mix: the change may be in the speed or in the loudness, which beginners like to confuse
  function pace(o = {}) {
    const p = rnd([[0, 2, 4, 2, 0], [4, 2, 0, 2, 4], [0, 4, 7, 4, 0]]), k = rnd([60, 62, 65]), kinds = o.mix ? ['Faster', 'Slower', 'Louder', 'Softer'] : ['Faster', 'Slower', 'The same speed'], w = rnd(kinds);
    const gap = { Faster: 0.5, Slower: 1.9 }[w] || 1, vol = { Louder: [0.16, 0.6], Softer: [0.6, 0.16] }[w] || [0.4, 0.4];
    return ask('You hear a little tune twice. How is it the second time?', w, kinds, { Faster: 'Faster: the beat was quicker. The notes were no louder.', Slower: 'Slower: the beat took more time. The notes were no softer.', Louder: 'Louder: more sound, but the beat kept its speed.', Softer: 'Softer: less sound, but the beat kept its speed.', 'The same speed': 'The same speed both times. Tap along: your hand never had to change.' }[w],
      { line: [...p.map((s, i) => ({ midi: k + s, at: i, len: 1, vol: vol[0] })), ...p.map((s, i) => ({ midi: k + s, at: 7 + i * gap, len: gap, vol: vol[1] }))], bpm: 126 });
  }
  function longer() {
    const w = rnd(['The first', 'The second', 'They are the same']), [a, b] = { 'The first': [3, 0.5], 'The second': [0.5, 3], 'They are the same': [1.5, 1.5] }[w], k = rnd([60, 64, 67, 69]);
    return ask('You hear two sounds. Which one lasts longer?', w, ['The first', 'The second', 'They are the same'], { 'The first': 'The first went on; the second was over at once.', 'The second': 'The first was over at once; the second went on.', 'They are the same': 'Both lasted equally long.' }[w] + ' Draw a line in the air while a sound lasts, and stop when it stops.',
      { line: [{ midi: k, at: 0, len: a, vol: 0.45 }, { midi: k, at: a + 1, len: b, vol: 0.45 }], bpm: 100 });
  }
  // Rhythm syllables: ta for one sound on a beat, ti-ti for two, sh for a silent beat.
  const TA = { ta: 'x', 'ti-ti': 'x/e x/e', sh: 'r' }, SYL = ['ta ta ti-ti ta', 'ta ti-ti ta ta', 'ti-ti ta ti-ti ta', 'ti-ti ti-ti ta ta', 'ta ta ta ta', 'ti-ti ta ta ta', 'ta ti-ti ti-ti ta', 'ta ta ta sh', 'ti-ti ta ta sh', 'ta ta ti-ti sh', 'ta sh ta ta', 'ta ti-ti ta sh'];
  function syllables(o = {}) {
    const three = pick(o.rests === false ? SYL.filter(s => !s.includes('sh')) : SYL, 3), right = three[0], line = rhyLine(right.split(' ').map(s => TA[s]).join(' ')).map(x => ({ ...x, at: x.at + 4 }));
    return ask('Four quiet clicks, then a rhythm. Which words fit it?', right.replace(/ /g, ' · '), three.map(s => s.replace(/ /g, ' · ')), `Beat by beat: ${right.split(' ').map((s, i) => `<b>${i + 1}</b> ${s}`).join(', ')}. One sound on a beat is <b>ta</b>, two are <b>ti-ti</b>, a silent beat is <b>sh</b>.${beats('B4', right.split(' ').map(s => TA[s]).join(' '), { time: '4/4', clef: 'none' })}`,
      { line: [...pulse(8), ...line], bpm: 84 });
  }
  // Calling tunes of sol, mi and la. First sol alone, then the tune.
  const CALLS = [['sol sol mi', 'sol mi sol', 'sol la sol', 'mi sol la', 'la sol mi', 'mi mi sol', 'sol mi mi'], ['sol mi sol mi', 'sol la sol mi', 'sol sol mi mi', 'mi sol la sol', 'sol la la sol', 'mi mi sol sol', 'la sol la mi']], CALL = { sol: 0, mi: -3, la: 2 };
  function calls(o = {}) {
    const list = CALLS[o.long ? 1 : 0].filter(s => o.la !== false || !s.includes('la')), three = pick(list, 3), right = three[0], k = rnd([64, 65, 67, 69]);
    return ask('First you hear <b>sol</b> by itself, then a short call. Which one is it?', right, three, `${right[0].toUpperCase() + right.slice(1)}. <b>Mi</b> is a skip below sol, <b>la</b> is one step above it.${written(right.split(' ').map(s => ({ sol: 'G4', mi: 'E4', la: 'A4' })[s]), { labels: right.split(' ') })}`,
      { line: [{ midi: k, at: 0, len: 1.6, vol: 0.45 }, ...right.split(' ').map((s, i) => ({ midi: k + CALL[s], at: 3 + i, len: 1, vol: 0.45 }))], bpm: 108 });
  }

  // ---------- the plan of a piece ----------
  // Three short sections that nobody could mix up: one climbs and stops, one runs down to home, one knocks on a single note.
  const PARTS = [[[0, 1], [4, 1], [7, 2]], [[7, 0.5], [5, 0.5], [4, 0.5], [2, 0.5], [0, 2]], [[4, 0.5], [4, 0.5], [4, 0.5], [4, 0.5], [4, 2]]], LOOK = ['climbs up and stops', 'runs down', 'knocks on one note'];
  const laid = (tunes, k, o = {}) => { let t = o.at || 0; return tunes.flatMap(tune => { const out = tune.map(([d, len]) => { const n = { midi: k + d, at: t, len, vol: 0.42 }; t += len; return n; }); t += o.gap == null ? 1 : o.gap; return out; }); };
  function again() {
    const same = Math.random() < 0.5, [a, b] = shuffle([0, 1, 2]), k = rnd([60, 62, 65]);
    return ask('You hear two short parts. Is the second one the same as the first, or new?', same ? 'The same again' : 'Something new', ['The same again', 'Something new'], same ? `The same again: both times it ${LOOK[a]}. That is A, A.` : `Something new: the first ${LOOK[a]}, the second ${LOOK[b]}. That is A, B.`, { line: laid([PARTS[a], PARTS[same ? a : b]], k, { gap: 1.5 }), bpm: 120 });
  }
  const PLANS = { AB: 'one part, then a new one. The first never came back.', ABA: 'a first part, something new, then the first part again. Musicians call this <b>ternary form</b>.', ABC: 'three different parts. Nothing came back.', AAB: 'the first part twice, then something new.', AABA: 'the first part twice, something new, then the first part again.', ABAB: 'two parts taking turns.', ABACA: 'the first part kept coming back, with something new in between each time: a <b>rondo</b>.', ABAC: 'the first part came back once, and then the piece ended with something new.' };
  function form(o = {}) {
    const set = o.set || ['AB', 'ABA'], plan = rnd(set), turn = shuffle([0, 1, 2]), k = rnd([60, 62, 65]), say = p => [...p].join(' ');
    return ask('Listen for the parts, with a little gap between them. Which plan do you hear?', say(plan), set.map(say), `${say(plan)}: ${PLANS[plan]} Here A ${LOOK[turn[0]]}${plan.includes('B') ? `, B ${LOOK[turn[1]]}` : ''}${plan.includes('C') ? `, C ${LOOK[turn[2]]}` : ''}.`, { line: laid([...plan].map(x => PARTS[turn['ABC'.indexOf(x)]]), k), bpm: 138 });
  }
  // A tune, then the tune again, perhaps with something added in front of it or behind it.
  const BUNS = [[4, 1], [2, 1], [0, 2], [4, 1], [2, 1], [0, 2]], FRONT = [[0, 0.5], [-5, 0.5], [0, 0.5], [-5, 0.5], [0, 1], [-5, 1]], BACK = [[7, 0.5], [4, 0.5], [7, 0.5], [4, 0.5], [0, 2]];
  function added() {
    const w = rnd(['An introduction', 'A coda', 'Nothing']), k = rnd([60, 62, 65]);
    return ask('You hear a tune. Then you hear it again. What was added the second time?', w, ['An introduction', 'A coda', 'Nothing'], { 'An introduction': 'An <b>introduction</b>: something new came first, and the tune followed.', 'A coda': 'A <b>coda</b>: the tune was over, and an extra ending followed.', Nothing: 'Nothing: the tune came again just as it was.' }[w],
      { line: laid([BUNS, [...(w === 'An introduction' ? FRONT : []), ...BUNS, ...(w === 'A coda' ? BACK : [])]], k, { gap: 2 }), bpm: 144 });
  }

  // ---------- who is playing ----------
  // Each instrument: its name, its family, the note its little tunes start from, and what gives it away. The recordings are fetched
  // when they are needed, and nothing is played without them (see Sound.ready).
  const PLAYERS = {
    violin: ['Violin', 'Strings', 72, 'bright and singing, and the sound goes on for as long as the bow moves'], viola: ['Viola', 'Strings', 55, 'like a violin, but lower, darker and a little husky'],
    cello: ['Cello', 'Strings', 43, 'warm, deep and singing'], bass: ['Double bass', 'Strings', 36, 'the lowest of the strings, round and heavy'],
    flute: ['Flute', 'Woodwinds', 76, 'clear and airy, with no buzz in it'], oboe: ['Oboe', 'Woodwinds', 69, 'thin, bright and a little nasal: two reeds buzzing against each other'],
    clarinet: ['Clarinet', 'Woodwinds', 60, 'smooth and round, and hollow when it is low'], bassoon: ['Bassoon', 'Woodwinds', 43, 'low and reedy, with a dry, grumbling edge'],
    trumpet: ['Trumpet', 'Brass', 67, 'brilliant, with a clear, hard edge to each note'], horn: ['French horn', 'Brass', 53, 'round and mellow, as if from the other side of a valley'],
    trombone: ['Trombone', 'Brass', 48, 'broad and strong, lower than a trumpet'], tuba: ['Tuba', 'Brass', 36, 'the lowest of the brass, wide and soft at the edges'],
    mallets: ['Xylophone', 'Percussion', 76, 'short, hard, wooden notes'], timpani: ['Timpani', 'Percussion', 48, 'deep drums, but each one plays a real note'], drum: ['Snare drum', 'Percussion', 60, 'a dry rattle, with no note that you could sing'],
    piano: ['Piano', 'Keyboard', 60, 'each note is struck, and then slowly dies away'], guitar: ['Guitar', 'Plucked', 52, 'each note is plucked, and then dies away'],
  };
  const FAMILIES = ['Strings', 'Woodwinds', 'Brass', 'Percussion'], BAND = Object.keys(PLAYERS).filter(k => FAMILIES.includes(PLAYERS[k][1])), MADE = { Strings: 'Strings are bowed or plucked.', Woodwinds: 'On a woodwind you blow across an edge or through a reed.', Brass: 'On a brass instrument your lips do the buzzing.', Percussion: 'Percussion is struck, shaken or scraped.' };
  // little tunes: [half steps above the start, beats]; the drums have their own. The recorded strings and the horn take a third of a
  // second or more to reach their full sound, so quick notes go to instruments that speak at once.
  const TUNELETS = [[[0, 1], [2, 1], [4, 1], [7, 1], [4, 1], [0, 2]], [[7, 1], [4, 1], [0, 1], [2, 1], [4, 1], [0, 2]], [[0, 1], [4, 1], [7, 1], [5, 1], [2, 1], [0, 2]]];
  const OWN = { timpani: [[0, 1], [-5, 1], [0, 0.5], [0, 0.5], [-5, 1], [0, 2]], drum: [[0, 1], [0, 0.5], [0, 0.5], [0, 1], [0, 0.5], [0, 0.5], [0, 1]] };
  // What one instrument plays.   o: { at, vol, from (another starting note), touch (1: joined, 0.3: short) }
  const by = (id, tune, o = {}) => { let t = o.at || 0; return (tune || OWN[id] || TUNELETS[0]).map(([d, len]) => { const f = o.from || PLAYERS[id][2], n = { midi: Array.isArray(d) ? d.map(x => f + x) : f + d, at: t, len: len * (o.touch || 1), vol: o.vol || 0.5, by: id }; t += len; return n; }); };
  const its = (id, inside) => { const [name, , , say] = PLAYERS[id], n = name.toLowerCase().replace('french', 'French'), a = name === 'Timpani' ? n : `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${n}`; return `${inside ? a : a[0].toUpperCase() + a.slice(1)}: ${say}.`; };      // inside: in the middle of a sentence
  function family(o = {}) {
    const fam = rnd(FAMILIES), id = rnd((o.who || BAND).filter(k => PLAYERS[k][1] === fam));
    return ask('Which family does this instrument belong to?', fam, FAMILIES, `${its(id)} ${MADE[fam]}`, { line: by(id, OWN[id] || rnd(TUNELETS)), bpm: 96 });
  }
  function player(o = {}) {
    const four = pick(o.set || BAND, 4), id = four[0];
    return ask('Which instrument is playing?', PLAYERS[id][0], four.map(k => PLAYERS[k][0]), its(id), { line: by(id, OWN[id] || rnd(TUNELETS)), bpm: 96 });
  }
  // The same tune on the same notes, by one instrument or by two: only the tone color can tell them apart.
  function samePlayer(o = {}) {
    const who = ['violin', 'flute', 'oboe', 'clarinet', 'trumpet', 'mallets'], a = rnd(who), same = Math.random() < 0.45, b = same ? a : rnd(who.filter(k => k !== a && (o.close || PLAYERS[k][1] !== PLAYERS[a][1]))), t = rnd(TUNELETS);
    return ask('You hear a tune twice. Is it the same instrument both times?', same ? 'The same instrument' : 'Two different instruments', ['The same instrument', 'Two different instruments'], same ? `The same one twice. ${its(a)}` : `The notes were the same, but not the sound of them. First ${its(a, true)} Then ${its(b, true)}`, { line: [...by(a, t, { from: 67 }), ...by(b, t, { from: 67, at: 8.5 })], bpm: 108 });
  }
  function howMany() {
    const n = rnd([1, 2, 4]), t = rnd(TUNELETS), hold = [[0, 4], [0, 3]], right = { 1: 'One', 2: 'Two', 4: 'A whole group' }[n], [top, low] = rnd([['flute', 'cello'], ['violin', 'bassoon'], ['oboe', 'horn'], ['trumpet', 'trombone']]);
    const line = n === 1 ? by(rnd(['flute', 'violin', 'trumpet', 'clarinet', 'cello', 'horn']), t) : n === 2 ? [...by(top, t, { from: 72 }), ...by(low, hold, { from: 48, vol: 0.4 })] : [...by('violin', t, { from: 72 }), ...by('clarinet', hold, { from: 64, vol: 0.3 }), ...by('horn', hold, { from: 55, vol: 0.3 }), ...by('cello', hold, { from: 48, vol: 0.35 }), ...by('timpani', [[0, 1], [0, 3], [0, 1], [0, 2]], { from: 48, vol: 0.4 })];
    return ask('How many are playing?', right, ['One', 'Two', 'A whole group'], n === 1 ? 'One player alone: a <b>solo</b>.' : n === 2 ? `Two players: a <b>duet</b>. ${PLAYERS[top][0]} on the tune, ${PLAYERS[low][0].toLowerCase().replace('french', 'French')} on the long notes.` : 'A whole group together: an <b>ensemble</b>. Violin, clarinet, French horn, cello and timpani.', { line, bpm: 96 });
  }

  // ---------- tunes in layers ----------
  const PENTA = [[[0, 1], [2, 1], [4, 1], [7, 1], [9, 1], [7, 1], [4, 2]], [[4, 1], [7, 1], [9, 1], [7, 1], [4, 1], [2, 1], [0, 2]], [[7, 1], [4, 1], [7, 1], [9, 1], [7, 1], [4, 1], [0, 2]]];      // five-note tunes: they fit over all of these
  const CHANGES = [[0, 7, 16], [-3, 4, 12], [-5, 2, 11], [0, 7, 16]];                  // C, A minor, G, C
  const UNDER = { 'One long, held note': [() => by('cello', [[0, 8]], { from: 48, vol: 0.6 }), 'A <b>drone</b>: the same low note lay underneath the whole time, as in a bagpipe.'], 'A little pattern, over and over': [() => by('bassoon', [[0, 1], [7, 1], [9, 1], [7, 1], [0, 1], [7, 1], [9, 1], [7, 1]], { from: 48, vol: 0.42 }), 'An <b>ostinato</b>: a short pattern that stubbornly repeats.'],
    'Chords that change': [() => by('guitar', CHANGES.map(c => [c, 2]), { from: 48, vol: 0.6 }), '<b>Chords</b>: several notes at once, and different ones as the tune goes on.'], 'Nothing: the tune is alone': [() => [], 'There was nothing underneath: one flute, all by itself.'] };
  function under() {
    const w = rnd(Object.keys(UNDER)), [make, say] = UNDER[w];
    return ask('A flute plays the tune. What is going on underneath it?', w, Object.keys(UNDER), say, { line: [...by('flute', rnd(PENTA), { from: 72, vol: 0.45 }), ...make()], bpm: 116 });
  }
  // Frère Jacques alone, with chords, as a round, and together with another tune (Three Blind Mice)
  const JACQUES = [0, 2, 4, 0, 0, 2, 4, 0].map(d => [d, 1]).concat([[4, 1], [5, 1], [7, 2], [4, 1], [5, 1], [7, 2]]), MICE = [[4, 1], [2, 1], [0, 2], [4, 1], [2, 1], [0, 2], [7, 1], [5, 0.5], [5, 0.5], [4, 2], [7, 1], [5, 0.5], [5, 0.5], [4, 2]];
  const LAYERS = { one: ['One tune by itself', 'Monophonic: one line alone', () => [], 'One flute, one tune, and nothing else.'], chords: ['A tune with chords', 'Homophonic: one tune with chords', () => by('guitar', Array.from({ length: 8 }, () => [[0, 7, 16], 2]), { from: 48, vol: 0.55 }), 'One tune on top, with chords that keep it company.'],
    round: ['A round: the same tune, starting later', 'Polyphonic: two tunes at once', () => by('clarinet', JACQUES.slice(0, 8), { from: 60, at: 8 }), 'The clarinet played what the flute had just played, while the flute went on: a <b>round</b>.'], partner: ['Two different tunes together', 'Polyphonic: two tunes at once', () => by('bassoon', MICE, { from: 48 }), 'The flute played “Frère Jacques” while the bassoon played “Three Blind Mice”: <b>partner songs</b>.'] };
  function layers(o = {}) {
    const set = o.set || Object.keys(LAYERS), w = rnd(set), L = LAYERS[w], col = o.names ? 1 : 0;
    return ask(o.names ? 'What kind of texture is this?' : 'What do you hear?', L[col], set.map(k => LAYERS[k][col]), L[3] + (o.names ? { one: ' One line without company is <b>monophonic</b>.', chords: ' That is <b>homophonic</b>.' }[w] || ' Independent tunes at once are <b>polyphonic</b>.' : ''), { line: [...by('flute', JACQUES, { from: 72, vol: 0.45 }), ...L[2]()], bpm: 152 });
  }

  // ---------- voices, stories and movements ----------
  // A chord of four voices, then one of them alone.   o.outer: only the top and the bottom
  const CHOIR = ['Bass: the lowest', 'Tenor: second from the bottom', 'Alto: second from the top', 'Soprano: the highest'], VOICED = [[48, 55, 64, 72], [50, 57, 65, 74], [45, 57, 64, 73], [43, 55, 62, 71]];
  function voicePart(o = {}) {
    const ch = rnd(VOICED), set = o.outer ? [0, 3] : [0, 1, 2, 3], w = rnd(set), all = v => ({ midi: ch, at: v, len: 2.5, vol: 0.5 });
    return ask('Four voices together, then one of them alone. Which voice is it?', CHOIR[w], set.map(i => CHOIR[i]).reverse(), `The ${CHOIR[w].split(':')[0].toLowerCase()}. From the top down: soprano, alto, tenor, bass (<b>SATB</b>).${o.outer ? '' : ' To find a middle voice, hum the top one first and count down through the chord.'}`, { line: [all(0), all(3), { midi: ch[w], at: 6.5, len: 2.5, vol: 0.5 }], bpm: 92 });
  }
  const roll = (id, n, from) => Array.from({ length: n }, (_, i) => ({ midi: from, at: i * 0.2, len: 0.2, vol: +(0.12 + 0.5 * Math.sin((Math.PI * (i + 0.5)) / n)).toFixed(3), by: id }));
  // Another listener may imagine something else, and be right. So each choice also says what the music does, and that is what is asked.
  const SCENES = {
    cuckoo: ['A cuckoo: one high note, one low note, then silence', () => [0, 3, 6].flatMap(t => by('clarinet', [[4, 0.6], [0, 1.2]], { from: 67, at: t })), 'The two notes are a falling 3rd.'], horse: ['A galloping horse: short, short, long, again and again', () => by('mallets', Array.from({ length: 5 }, () => [[0, 0.25], [0, 0.25], [4, 0.5]]).flat(), { from: 72, vol: 0.45 }), 'Composers like this rhythm for hooves.'],
    clock: ['A clock: two notes taking turns, always even', () => by('mallets', Array.from({ length: 10 }, (_, i) => [i % 2 ? 0 : 5, 0.75]), { from: 74, touch: 0.4 }), 'The pattern never changes, just like a machine.'], stairs: ['Somebody on the stairs: one step up at a time', () => by('bassoon', [0, 2, 4, 5, 7, 9, 11, 12].map(d => [d, 0.75]), { from: 43, touch: 0.6 }), 'The tune climbs by step, from low to high.'],
    thunder: ['Thunder, far away: a low roll that swells and fades', () => roll('timpani', 24, 41), 'Timpani, struck very fast.'], lullaby: ['A lullaby: soft and slow, rocking in three', () => by('oboe', [[7, 2], [4, 1], [7, 2], [4, 1], [5, 1], [4, 1], [2, 1], [0, 3]], { from: 65, vol: 0.28 }), 'Three beats to a measure, like rocking a cradle.'],
  };
  function scene(o = {}) {
    const four = pick(Object.values(SCENES), o.n || 3), [label, make, say] = four[0];
    return ask('Which description fits this music?', label, four.map(x => x[0]), `${label}. ${say} You may imagine something else: what counts is what you hear.`, { line: make(), bpm: 96 });
  }
  const MOVES = {
    'Slow and singing': [() => by('cello', [[0, 2], [4, 1], [7, 2], [5, 1], [4, 2]], { from: 48, vol: 0.42 }), 60, 'Long, singing notes, and plenty of time for each. The second movement of a symphony is often like this.'],
    'A dance in three': [() => [...by('oboe', [[7, 1], [4, 1], [5, 1], [7, 2], [4, 1], [2, 1], [4, 1], [2, 1], [0, 3]], { from: 72, vol: 0.42 }), ...[[0, [4, 7]], [0, [4, 7]], [-5, [5, 11]], [0, [4, 7]]].flatMap(([low, two], b) => [...by('piano', [[low, 1]], { from: 48, at: b * 3, vol: 0.6 }), ...by('piano', [[two, 1], [two, 1]], { from: 48, at: b * 3 + 1, vol: 0.3, touch: 0.6 })])], 126, 'ONE two three, ONE two three, at the speed of a dance. A minuet is like this, and it is often the third movement of a symphony.'],
    'Fast and running': [() => by('clarinet', [[0, 0.5], [2, 0.5], [4, 0.5], [5, 0.5], [7, 0.5], [9, 0.5], [7, 0.5], [5, 0.5], [4, 0.5], [7, 0.5], [4, 0.5], [2, 0.5], [0, 0.5], [4, 0.5], [2, 0.5], [7, 0.5], [0, 1]], { from: 72 }), 152, 'Quick notes that never stop for breath. The first and the last movement of a symphony are often fast.'],
  };
  function movement() {
    const w = rnd(Object.keys(MOVES)), [make, bpm, say] = MOVES[w];
    return ask('What is the character of this music?', w, Object.keys(MOVES), say, { line: make(), bpm });
  }

  // ---------- styles through the centuries ----------
  // A few measures in the manner of each time, written for this course. All are played on the piano, so that only the music gives it away.
  //   each: [name, when, [notes], beats a minute, what gives it away]     numbers are half steps above a key note chosen afresh
  const run = (list, o = {}) => { let t = o.at || 0; return list.flatMap(([d, len, touch]) => { const n = d == null ? [] : [{ midi: d, at: +t.toFixed(4), len: len * (touch || o.touch || 1), vol: o.vol || 0.42 }]; t += len; return n; }); };
  const STYLES = {
    chant: ['Plainchant', 'the Middle Ages', () => run([[0, 0.9], [3, 0.6], [2, 0.6], [0, 1.5], [-2, 0.6], [0, 0.6], [3, 0.6], [5, 0.8], [7, 1.6], [5, 0.7], [3, 0.6], [5, 0.6], [7, 0.9], [5, 0.6], [3, 0.6], [2, 0.8], [0, 2.4]]), 72, 'One line and nothing else, no regular beat, small steps in an old mode: monks singing a prayer.'],
    organum: ['Medieval organum', 'about 900 to 1200', () => run([0, 2, 3, 5, 3, 2, 3, 0, -2, 0].map((d, i) => [[d, d + 7, d + 12], i === 9 ? 3 : 1])), 60, 'A chant, doubled at the 5th and the octave. The voices move in parallel, which later centuries would forbid.'],
    renaissance: ['Renaissance polyphony', 'about 1450 to 1600', () => { const T = [[0, 2], [7, 2], [4, 1], [5, 1], [2, 1], [4, 1], [7, 1], [9, 1], [11, 1], [12, 1], [12, 1], [5, 1], [7, 1], [12, 3]], v = (at, up, n) => run(T.slice(0, n).map(([d, l]) => [d + up, l]), { at, vol: 0.34 }); return [...v(0, 12, 14), ...v(4, 0, 14), ...v(8, 12, 10), ...v(12, -12, 6)]; }, 92, 'The voices enter one after another with the same tune, all of them equal, and move smoothly like singers.'],
    baroque: ['Baroque', 'about 1600 to 1750', () => { const B = [0, 5, -1, 4, -3, 2, -5, 0], U = [[16, 19, 24], [17, 21, 24], [14, 17, 23], [16, 19, 23], [12, 16, 21], [14, 17, 21], [11, 14, 19], [12, 16, 19]]; return [...run([...U.flatMap(([a, b, c]) => [[c, 0.25], [b, 0.25], [a, 0.25], [b, 0.25]]), [[12, 16, 24], 2]]), ...run([...B.map(b => [b, 1]), [-12, 2]], { vol: 0.5, touch: 0.8 })]; }, 84, 'A motor of sixteenth notes that never stops, a bass that strides along, and one pattern carried down through a sequence of falling 5ths.'],
    classical: ['Classical', 'about 1750 to 1820', () => { const I_ = [0, 7, 4, 7], V_ = [-1, 7, 5, 7], a = [I_, I_, I_, V_, V_, V_, I_].flat().map(d => [d, 0.5]); return [...run([[28, 2], [24, 1], [28, 1], [31, 2], [29, 0.5], [28, 0.5], [26, 1], [29, 2], [26, 1], [29, 1], [28, 3]]), ...run([...a, [0, 1]], { vol: 0.26 })]; }, 116, 'A clear, balanced tune over broken chords in the left hand: low, high, middle, high, the Alberti bass.'],
    romantic: ['Romantic', 'about 1820 to 1900', () => { const w = (...a) => a.map(x => [x, 0.5]); return [...run([[31, 1.5], [32, 0.5], [31, 1], [30, 1], [29, 1.5], [31, 0.5], [29, 1], [27, 1], [26, 1], [32, 1.5], [31, 0.5], [29, 0.5], [26, 0.5], [27, 3]], { vol: 0.5 }), ...run([...w(-12, 0, 7, 15), ...w(-12, 0, 7, 15), ...w(-7, 0, 8, 17), ...w(-7, 0, 8, 17), ...w(-5, 2, 11, 17), ...w(-5, 2, 11, 17), ...w(-12, 0, 7, 15), [-12, 1]], { vol: 0.24 })]; }, 62, 'A long, sighing melody with notes from outside the key, over broken chords that sweep across two octaves and more.'],
    impressionist: ['Impressionist', 'about 1890 to 1920', () => [...run([0, 2, 4, 6, 4, 2, 0, -2, 0].map((d, i) => [[d + 12, d + 16, d + 20], i === 8 ? 3 : i % 4 === 3 ? 1.5 : 0.75]), { vol: 0.32 }), { midi: -12, at: 0, len: 5.5, vol: 0.4 }, { midi: -12, at: 6, len: 5, vol: 0.4 }], 66, 'Chords that glide up and down in parallel, whole tones only, and no pull toward any home: color instead of cadence.'],
    twelve: ['Twelve-tone music', 'from about 1920', () => run([[0, 1], [11, 0.5], [27, 1.5], [16, 0.5], [null, 0.5], [8, 0.5], [21, 1], [5, 0.5], [30, 1.5], [null, 0.5], [10, 0.5], [25, 1], [7, 0.5], [14, 2]], { vol: 0.46 }), 88, 'Wide leaps, no home note, no repeated pattern: every one of the twelve notes was heard once before any came back.'],
    ragtime: ['Ragtime', 'about 1895 to 1920', () => { const L = b => [[b, 0.5], [[b === 0 ? 12 : 11, b === 0 ? 16 : 17, 19], 0.5]]; return [...run([[28, 0.25], [31, 0.5], [28, 0.25], [36, 0.5], [31, 0.25], [28, 0.25], [29, 0.25], [31, 0.5], [29, 0.25], [35, 0.75], [null, 0.25], [28, 0.25], [31, 0.5], [28, 0.25], [36, 0.5], [31, 0.25], [28, 0.25], [26, 0.25], [29, 0.5], [35, 0.25], [36, 1]]), ...run([...L(0), ...L(0), ...L(7), ...L(7), ...L(0), ...L(0), ...L(7), [0, 1]], { vol: 0.34, touch: 0.6 })]; }, 76, 'A left hand that marches, bass and chord in turn, and a right hand that is always a little off the beat.'],
    bebop: ['Bebop', 'from about 1945', () => { const s = (...d) => d.map((x, i) => [x, i % 2 ? 1 / 3 : 2 / 3]); return [...run([...s(29, 26, 29, 33, 36, 35, 34, 33), ...s(31, 29, 35, 33, 32, 31, 29, 26), ...s(28, 24, 26, 27, 28, 31, 35, 33), [31, 1]]), ...run([2, 5, 9, 8, 7, 11, 14, 11, 12, 11, 9, 7, 12].map(d => [d - 12, 1]), { vol: 0.5, touch: 0.85 })]; }, 168, 'Quick, uneven eighth notes twisting through half steps, over a bass that walks one note to a beat.'],
    minimal: ['Minimalism', 'from about 1965', () => { const P = [0, 7, 9, 14, 7, 12], n = k => Array.from({ length: k }, () => P).flat(); return [...run(n(5).map(d => [d + 12, 0.25]), { vol: 0.32 }), ...run(n(3).map(d => [d + 12, 0.25]), { at: 4.75, vol: 0.32 })]; }, 126, 'One short pattern, repeated and repeated. Then a second player joins with the same pattern, a little out of step.'],
  };
  function style(o = {}) {
    const set = o.set || Object.keys(STYLES), four = pick(set, 4), id = four[0], [name, when, make, bpm, say] = STYLES[id], k = 48 + Math.floor(Math.random() * 7);
    return ask('A few measures, played on the piano. Which style is this?', name, four.map(x => STYLES[x][0]), `${name}, ${when}. ${say}`, { line: make().map(n => ({ ...n, midi: Array.isArray(n.midi) ? n.midi.map(x => x + k) : n.midi + k })).sort((a, b) => a.at - b.at), bpm });
  }

  // What the other courses ask by ear, growing with the unit: used by every “In time” lesson, the practice room and reviews.
  function forUnit(u, clef) {       // clef: the one the learner reads
    if (u > 12 && EAR.higher && Math.random() < 0.8) return EAR.higher(u - 13, clef);      // the upper units: see ear2.js
    const kinds = [() => hilo({ sizes: u < 4 ? [2, 4, 7] : [1, 2, 3, 4] }), () => contour(), ...(u >= 2 ? [() => move({ clef })] : []), ...(u >= 3 ? [metre, () => nameIt({ pool: ['C4', 'D4', 'E4'] })] : []),
      ...(u >= 4 ? [() => interval({ set: ['Major 2nd', 'Major 3rd', 'Perfect 5th', 'Octave'] }), () => change({ clef })] : []), ...(u >= 5 ? [() => chord(), finished] : []), ...(u >= 6 ? [() => interval({ set: ['Major 2nd', 'Major 3rd', 'Perfect 4th', 'Perfect 5th', 'Major 6th', 'Octave'] }), mode] : []),
      ...(u >= 8 ? [() => chord({ set: ['Major', 'Minor', 'Diminished'] }), () => degree()] : []), ...(u >= 10 ? [() => chord({ set: ['Major', 'Minor', 'Diminished', 'Dominant 7th', 'Major 7th'] }), () => cadence()] : [])];
    return rnd(u >= 6 ? kinds.slice(2) : kinds)();
  }

  return { same, hilo, contour, move, pickStaff, matches, nameIt, finished, degree, interval, chord, mode, cadence, whichChord, metre, pickRhythm, change, feature, dictation, pace, longer, syllables, calls, again, form, added, family, player, samePlayer, howMany, under, layers, voicePart, scene, movement, style, forUnit, SOLFA, by, PLAYERS,
    DEMO: { JACQUES, MICE, scene: n => ({ line: SCENES[n][1](), bpm: 96 }), move: n => ({ line: MOVES[n][0](), bpm: MOVES[n][1] }), style: n => ({ name: STYLES[n][0], when: STYLES[n][1], say: STYLES[n][4], bpm: STYLES[n][3], line: STYLES[n][2]().map(x => ({ ...x, midi: Array.isArray(x.midi) ? x.midi.map(y => y + 50) : x.midi + 50 })).sort((a, b) => a.at - b.at) }) } };
})();
