// Lesson registry + helpers and question generators used by the lesson files.
const LESSONS = [];
const C = (() => {
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a, n) => shuffle(a).slice(0, n);
  const add = l => LESSONS.push(l);
  // n questions from a maker (called with 0, 1, 2 …), none of them the same as another, or as one of those that are there already. Some makers
  // have only five or six different ones to give.
  const says = it => [it.q, it.choices[it.answer], it.visual || '', JSON.stringify(it.audio || it.hear || '')].join('|');
  const different = (n, make, there = []) => { const seen = new Set(there.map(says)), out = []; for (let i = 0; out.length < n && i < n * 10; i++) { const it = make(i), s = says(it); if (!seen.has(s)) { seen.add(s); out.push(it); } } return out; };
  // The levels a lesson can have, from first steps to the entrance examination of a music college.
  const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Conservatory'];
  // Lessons under their levels: [[level, its lessons], …]. Those of a course without levels stay together, under no name.
  const byLevel = ls => [...LEVELS, ''].map(lv => [lv, ls.filter(l => (l.level || '') === lv)]).filter(([, own]) => own.length);

  // Multiple-choice question; choices are shuffled every time.
  const q = (text, correct, wrongs, explain, visual) => {
    const choices = shuffle([correct, ...wrongs]);
    return { kind: 'mc', q: text, choices, answer: choices.indexOf(correct), explain, visual };
  };

  // "C4 D4 F#4" -> piano notes;  "6:0 5:2" (string:fret) -> guitar notes
  const pn = str => str.trim().split(/\s+/).map(s => ({ midi: M.parse(s).midi, name: M.pretty(s), spelled: s }));
  const gn = str => str.trim().split(/\s+/).map(s => {
    const [st, f] = s.split(':').map(Number), midi = M.TUNING[st] + f;
    return { midi, name: M.midiName(midi), s: st, f };
  });
  const playP = (title, notes, prompt, extra) => ({ kind: 'play', inst: 'piano', title, prompt, notes: pn(notes), extra });
  const playV = (title, notes, prompt, extra) => ({ kind: 'play', inst: 'violin', title, prompt, notes: pn(notes), extra });
  const playG = (title, notes, prompt, extra, inst = 'guitar') => ({ kind: 'play', inst, title, prompt, notes: gn(notes), extra });
  // Left-hand fingering for each guitar shape used in the lessons (string 6 → 1; 1 index … 4 pinky).
  const FING = { '022000': '-23---', 'x02210': '--231-', '022100': '-231--', '320003': '21---3', 'x32010': '-32-1-', 'xx0232': '---132',
    'x02220': '--123-', 'xx0231': '---231', '133211': '134211', '355433': '134211', '133111': '134111', 'x24432': '-13421', 'x13331': '-12341',
    'x35543': '-13421', 'x02020': '--2-3-', 'xx0212': '---213', '020100': '-2-1--', '022xxx': '-12---', 'x022xx': '--12--', '355xxx': '134---', 'x355xx': '-134--',
    'x24442': '-12341', 'x35553': '-12341', '355333': '134111', '577555': '134111', '131211': '131211',
    'xxx655': '---211', 'xxx775': '---341', 'xxx454': '---132' };
  const box = (name, shape) => `<figure>${R.chord(name, shape, FING[shape])}</figure>`;
  // Whole chords, judged as one sound. list = [['G','320003'], …] or for piano [['C','C4 E4 G4'], …]
  const strumG = (title, list, prompt, inst = 'guitar') => ({ kind: 'chords', inst, title,
    prompt: prompt || 'Strum once, slowly, and let it ring for a second. The app listens to the whole chord and tells you which string to fix.',
    chords: list.map(([name, shape]) => {
      const midis = [...shape].map((c, i) => (c === 'x' ? null : M.TUNING[6 - i] + parseInt(c, 36))).filter(m => m !== null);
      return { name, shape, midis, pcs: [...new Set(midis.map(m => m % 12))] };
    }) });
  const blockP = (title, list, prompt) => ({ kind: 'chords', inst: 'piano', title,
    prompt: prompt || 'Press all the notes at exactly the same moment and hold for a second.',
    chords: list.map(([name, str]) => {
      const keys = str.split(' '), midis = keys.map(k => M.parse(k).midi);
      return { name, keys, midis, pcs: [...new Set(midis.map(m => m % 12))] };
    }) });
  // Arpeggiate a chord shape ('x32010', string 6 → 1) one string at a time, low to high.
  const chordG = (name, shape, prompt, inst = 'guitar') => {
    const notes = [...shape].map((c, i) => (c === 'x' ? null : `${6 - i}:${parseInt(c, 36)}`)).filter(Boolean).join(' ');
    return playG(`${name} chord, one string at a time`, notes,
      prompt || `Hold the whole ${name} shape, then pick each string slowly from the lowest to the highest. Every string should ring clearly — a wrong or muted note tells you which finger to fix.`,
      box(name, shape) + PHOTOS.chordPhoto(name, 240, inst === 'eguitar'), inst);
  };

  // ---- sheet-music question generators ----
  // How to work the note out: from the nearest landmark, one letter for each line or space, as the reading lessons teach it.
  const LANDMARKS = { treble: [['G4', 'G, the line the clef curls round'], ['C5', 'C, in the third space'], ['C4', 'middle C, one ledger line below'], ['C6', 'high C, two ledger lines above']],
    bass: [['F3', 'F, the line between the clef’s dots'], ['C3', 'C, in the second space'], ['C4', 'middle C, one ledger line above'], ['C2', 'low C, two ledger lines below']],
    alto: [['C4', 'middle C, on the middle line']], tenor: [['C4', 'middle C, on the fourth line']], soprano: [['C4', 'middle C, on the lowest line']], mezzo: [['C4', 'middle C, on the second line']], baritone: [['C4', 'middle C, on the top line']] };
  const RHYME = { treble: ['Lines: E G B D F. ', 'Spaces: F A C E. '], bass: ['Lines: G B D F A. ', 'Spaces: A C E G. '], alto: ['Lines: F A C E G. ', 'Spaces: G B D F. '], tenor: ['Lines: D F A C E. ', 'Spaces: E G B D. '], soprano: ['Lines: C E G B D. ', 'Spaces: D F A C. '], mezzo: ['Lines: A C E G B. ', 'Spaces: B D F A. '], baritone: ['Lines: B D F A C. ', 'Spaces: C E G B. '] };
  function hint(clef, p) {
    const pos = p.step - ({ treble: 30, bass: 18, alto: 24, tenor: 22, soprano: 28, mezzo: 26, baritone: 20 }[clef] || 30), near = LANDMARKS[clef].map(([n, say]) => ({ d: p.step - M.parse(n).step, say })).sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0];
    const path = Array.from({ length: Math.abs(near.d) }, (_, k) => M.stepName(p.step - near.d + Math.sign(near.d) * (k + 1))[0]);
    return `This is <b>${p.letter}</b>: ${TEACH.placeOf(clef, p.letter + p.oct)}. ${pos >= 0 && pos <= 8 ? RHYME[clef][pos % 2] : ''}` +
      (near.d === 0 ? `It is one of the landmarks: ${near.say}.` : `Or count ${near.d > 0 ? 'up' : 'down'} from ${near.say}: ${path.join(', ')}.`);
  }
  // hear: the sound of the right answer, and of each choice, so that a wrong answer can be heard next to the right one.
  // For a choice given as a letter it is that letter's nearest note to the one shown.
  const nearLetter = (p, ch) => { const L = M.LETTERS, d = ((L.indexOf(ch[0]) - L.indexOf(p.letter) + 10) % 7) - 3; return M.parse(M.stepName(p.step + d)).midi + (/♯/.test(ch) ? 1 : /♭/.test(ch) ? -1 : 0); };
  const hearNote = (p, choices) => ({ notes: [p.midi], each: choices.map(ch => [nearLetter(p, ch)]) });
  const noteQ = (clef, name) => {
    const p = M.parse(name);
    return { kind: 'mc', hear: hearNote(p, [...'ABCDEFG']), q: `Which note is this? <span class="muted">(${clef === 'mezzo' ? 'mezzo-soprano' : clef} clef)</span>`, choices: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], answer: 'ABCDEFG'.indexOf(p.letter),
      explain: hint(clef, p), visual: R.staff({ clef, notes: [{ name, dur: 'w' }], width: 190 }) };
  };
  const noteQs = (clef, pool, n) => pick(pool, n).map(nm => noteQ(clef, nm));

  const accQ = (clef, name) => {
    const p = M.parse(name), L = p.letter, other = M.LETTERS[(M.LETTERS.indexOf(L) + 1) % 7];
    const correct = L + (p.acc > 0 ? '♯' : '♭');
    const it = q(`Which note is this? <span class="muted">(${clef === 'mezzo' ? 'mezzo-soprano' : clef} clef)</span>`, correct, [L, L + (p.acc > 0 ? '♭' : '♯'), other + (p.acc > 0 ? '♯' : '♭')],
      `The notehead sits on ${L}, and the ${p.acc > 0 ? 'sharp (♯) raises' : 'flat (♭) lowers'} it one half step: ${correct}.`,
      R.staff({ clef, notes: [{ name, dur: 'w' }], width: 190 }));
    return { ...it, hear: hearNote(p, it.choices) };
  };

  const BEATS = { w: '4', 'h.': '3', h: '2', 'q.': '1½', q: '1', e: '½', s: '¼' };
  const DNAME = { w: 'whole note', 'h.': 'dotted half note', h: 'half note', 'q.': 'dotted quarter note', q: 'quarter note', e: 'eighth note', s: 'sixteenth note' };
  const beatsQ = dur => q('How many beats does this note get in 4/4 time?', BEATS[dur], pick(Object.values(BEATS).filter(b => b !== BEATS[dur]), 3),
    `This is ${/^[aeiou]/.test(DNAME[dur]) ? 'an' : 'a'} ${DNAME[dur]}: ${{ e: 'half a beat', s: 'a quarter of a beat' }[dur] || `${BEATS[dur]} beat${BEATS[dur] === '1' ? '' : 's'}`} when the quarter note gets the beat.`,
    R.staff({ clef: 'none', notes: [{ name: 'B4', dur }], width: 170 }));

  const MAJ = ['C♭', 'G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯'];
  const MIN = ['A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];
  const keySigQ = (k, minor, clef = 'treble') => {
    const names = (minor ? MIN : MAJ).map(n => n + (minor ? ' minor' : ' major')), correct = names[k + 7];
    const rule = k === 0 ? 'No sharps or flats' : k > 0
      ? `${k} sharp${k > 1 ? 's' : ''}: the major key is a half step above the last sharp (${MAJ[k + 7]} major)`
      : `${-k} flat${k < -1 ? 's' : ''}: the major key is ${k === -1 ? 'F (the one to memorize)' : 'named by the second-to-last flat (' + MAJ[k + 7] + ' major)'}`;
    return q(`Which ${minor ? 'minor' : 'major'} key has this key signature?`, correct, pick(names.filter(n => n !== correct), 3),
      rule + (minor && k !== 0 ? `; its relative minor is three half steps lower: ${correct}.` : minor ? `. C major's relative minor is A minor.` : '.'),
      R.staff({ clef, keySig: k, notes: [], width: 170 }));
  };

  const IV = ['2nd', '3rd', '4th', '5th', '6th', '7th', 'Octave'];
  const intervalQ = () => {
    const lowStep = 28 + Math.floor(Math.random() * 6), n = 2 + Math.floor(Math.random() * 7);
    const a = M.stepName(lowStep), b = M.stepName(lowStep + n - 1);
    const lo = M.parse(a).midi, hi = M.parse(b).midi;
    return { kind: 'mc', q: 'What interval is this (count both notes)?', choices: IV, answer: n - 2, hear: { notes: [lo, hi, [lo, hi]] },
      explain: `Count letter names from ${a[0]} up to ${b[0]}, including both ends: that's ${n}, so it is ${n === 8 ? 'an octave' : 'a ' + IV[n - 2]}.`,
      visual: R.staff({ notes: [{ name: a, dur: 'w' }, { name: b, dur: 'w' }], width: 220 }) };
  };

  // ---------- rhythm-bearing sequences ----------
  // "E4 D4/h | r C4/e D4/e"  — note[/length]; lengths w h q e s, add '.' for dotted; r = rest; | = bar line.
  // Guitar notes may be written string:fret ("6:3/e"), with a finger of their own: "2:5:4/e", "3:0:i/e".
  // Notes joined by + are struck together: "C4+E4+G4/q", "6:0+1:3/e". The highest is the event itself, the others are in `also`.
  const BEAT = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, z: 0.125 };     // z = thirty-second note
  const SPELL = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function countLabel(at, barLen, eighths) {
    let p = ((at % barLen) + barLen) % barLen; if (barLen - p < 1e-6) p = 0;       // three thirds can come to a hair less than one
    if (eighths) return Math.abs(p / 0.5 - Math.round(p / 0.5)) < 0.01 ? String(Math.round(p / 0.5) + 1) : '&';
    const b = Math.floor(p + 1e-6), fr = p - b, near = v => Math.abs(fr - v) < 0.01;
    return near(0) ? String(b + 1) : near(0.5) ? '&' : near(0.25) ? 'e' : near(0.75) ? 'a' : near(1 / 3) ? 'trip' : near(2 / 3) ? 'let' : '·';
  }
  const gpos = m => { for (let st = 6; st >= 1; st--) if (m >= M.TUNING[st] && (st === 1 || m < M.TUNING[st - 1])) return { s: st, f: m - M.TUNING[st] }; return { s: 6, f: 0 }; };
  const fretted = p => { const [st, f, finger] = p.split(':'), midi = M.TUNING[+st] + +f; return { s: +st, f: +f, midi, name: M.midiName(midi), ...(finger ? { finger, ownFinger: true } : {}) }; };
  const spelledAt = (p, shift) => { const midi = M.parse(p).midi + (shift || 0), spelled = shift ? SPELL[midi % 12] + (Math.floor(midi / 12) - 1) : p; return { midi, spelled, name: M.pretty(spelled) }; };
  const struck = e => [e, ...(e.also || [])].map(n => n.midi).sort((a, b) => a - b).join('+');
  function seq(str, o = {}) {
    const barLen = o.barLen || 4, out = [];
    let at = 0, pend = null;
    str.trim().split(/\s+/).forEach(tok => {
      if (tok === '|') { out.push({ bar: true }); return; }
      // ( before a note starts a slur and ) after it ends one; ~ ties to the next note.
      const slurA = tok.startsWith('('), slurB = /\)~?$/.test(tok), clean = tok.replace(/^\(/, '').replace(')', '');
      const tie = clean.endsWith('~'), [p, dRaw = 'q'] = clean.replace('~', '').split('/'), d = dRaw || 'q';
      // lengths: w h q e s z, one or two dots, and a tuplet mark at the end: t (3 in the time of 2), 5 (5 in 4), 6 (6 in 4)
      const dots = (d.match(/\./g) || []).length, tup = d.endsWith('t') ? 2 / 3 : d.endsWith('5') ? 4 / 5 : d.endsWith('6') ? 2 / 3 : 1;
      const beats = BEAT[d[0]] * (dots === 2 ? 1.75 : dots ? 1.5 : 1) * tup;
      const ev = { dur: d, beats, at, count: countLabel(at, barLen, o.eighths) };
      if (slurA) ev.slur = 'start'; if (slurB) ev.slur = slurA ? null : 'end';
      if (p === 'r') ev.rest = true;
      else if (p === 'x' || p === 'm') { ev.midi = 71; ev.spelled = 'B4'; ev.name = 'tap'; if (p === 'm') ev.mute = true; }   // m = muted strum
      else if (p.includes('+')) { const all = p.split('+').map(one => (one.includes(':') ? fretted(one) : spelledAt(one, o.shift))).sort((a, b) => a.midi - b.midi), main = all.pop(); Object.assign(ev, main, { also: all }); if (main.spelled) ev.names = [...all, main].map(n => n.spelled); }
      else if (p.includes(':')) Object.assign(ev, fretted(p));
      else {
        const n = M.parse(p), m = n.midi + (o.shift || 0);
        ev.midi = m; ev.spelled = o.shift ? SPELL[m % 12] + (Math.floor(m / 12) - 1) : p; ev.name = M.pretty(ev.spelled); ev._src = p;
      }
      // A tied note is held over from the one before, not struck again. (Of a chord, every note is held or none.)
      if (pend && !ev.rest && struck(ev) === struck(pend)) { ev.tied = true; const root = pend.root || pend; root.hold = (root.hold || root.beats) + beats; ev.root = root; }
      pend = tie && !ev.rest ? ev : null;
      out.push(ev); at += beats;
    });
    if (o.shift) respell(out, o.shift);
    out.forEach(ev => delete ev._src);
    out.total = at;
    return out;
  }
  // A transposed tune keeps its spelling relationships: every note moves by the same number of letter names, and the
  // number of letters is the one that needs the fewest accidentals overall. So a tune moved into B♭ major is written
  // with B♭ and E♭, not A♯ and D♯, and an F♯ in G major becomes A natural when the tune moves to B♭.
  const LETTERS = 'CDEFGAB', NAT = [0, 2, 4, 5, 7, 9, 11];
  function respell(evs, shift) {
    const notes = evs.filter(e => e._src && /^[A-G]/.test(e._src));
    if (!notes.length) return;
    const parsed = notes.map(e => { const mm = /^([A-G])(##|x|bb|#|b|n)?(-?\d+)$/.exec(e._src); return mm ? { e, li: LETTERS.indexOf(mm[1]), oct: +mm[3] } : null; });
    if (parsed.some(x => !x)) return;
    let best = null;
    for (let k = 0; k < 7; k++) {
      let cost = 0, out = [];
      for (const { e, li, oct } of parsed) {
        const L = li + k, nl = L % 7, diff = e.midi - (12 * (oct + Math.floor(L / 7) + 1) + NAT[nl]), oa = Math.round(diff / 12), acc = diff - 12 * oa, no = oct + Math.floor(L / 7) + oa;
        if (Math.abs(acc) > 1) { cost = Infinity; break; }
        cost += Math.abs(acc); out.push(LETTERS[nl] + (acc === 1 ? '#' : acc === -1 ? 'b' : '') + no);
      }
      if (cost < (best ? best.cost : Infinity)) best = { cost, out };
    }
    if (best) parsed.forEach(({ e }, i) => { e.spelled = best.out[i]; e.name = M.pretty(e.spelled); });
  }

  // ---------- suggested fingering ----------
  // Piano: a finger is printed only where a pianist would have no doubt. A line that lies under the hand (at most five neighboring keys, the
  // outer two white) gets the finger that rests on each key; a whole scale, up or up and down, gets its usual fingers (js/advanced-piano.js).
  // Everything else, chords and passages that move the hand, is left to the player: the best finger depends on the hand and on what comes
  // next, and a wrong number is worse than none.
  function fingerLine(evs, left) {
    const ns = evs.filter(e => e.midi != null && !e.rest && !e.tied);
    if (ns.length < 2 || ns.some(e => e.also && e.also.length)) return;
    const put = list => ns.forEach((e, i) => { e.finger = list[i]; }), ms = ns.map(e => e.midi), lo = Math.min(...ms), hi = Math.max(...ms);
    const step = ns.map(e => M.parse(String(e.spelled || e.name).replace(/♯/g, '#').replace(/♭/g, 'b')).step), low = Math.min(...step), high = Math.max(...step), keyOf = {};
    if (ns.some((e, i) => i > 2 && e.beats <= 0.5 && ms[i] === ms[i - 1] && ms[i] === ms[i - 2] && ms[i] === ms[i - 3])) return;      // fast repeated notes: the fingers change, see the lesson about them
    if (high - low <= 4 && hi - lo <= 7 && !M.isBlack(lo) && !M.isBlack(hi) && step.every((s, i) => (keyOf[s] = keyOf[s] || ms[i]) === ms[i])) return put(step.map(s => (left ? 5 - (s - low) : s - low + 1)));
    const table = typeof ADV !== 'undefined' && ADV.pianoFingers; if (!table) return;
    const NAMES = { major: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'], minor: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'] };
    for (const [kind, steps] of [['major', [0, 2, 4, 5, 7, 9, 11]], ['minor', [0, 2, 3, 5, 7, 8, 11]]]) for (const n of [1, 2]) {
      const up = []; for (let o = 0; o < n; o++) steps.forEach(x => up.push(ms[0] + 12 * o + x)); up.push(ms[0] + 12 * n);
      const f = table(left ? 'L' : 'R', NAMES[kind][ms[0] % 12], kind, n); if (!f) continue;
      const down = a => a.slice(0, -1).reverse();
      for (const [keys, fingers] of [[up, f], [[...up, ...down(up)], [...f, ...down(f)]]]) if (keys.join() === ms.join()) return put(fingers);
    }
  }
  // Guitar: one finger per fret from the hand's position (index on the lowest fret in use).
  function fingerGuitar(evs) {
    const ns = evs.filter(e => e.f > 0 && !e.tied && !e.ownFinger);
    if (!ns.length || evs.some(e => e.ownFinger)) return;             // a line with fingers of its own keeps to them
    const held = e => [e, ...(e.also || [])].filter(x => x.f > 0).map(x => x.f), low = e => Math.min(...held(e));      // every fret held down at that moment
    const lo = Math.min(...ns.map(low)), hi = Math.max(...ns.flatMap(held));
    ns.forEach((e, i) => {
      const base = hi <= 4 ? 1 : e.also ? low(e) : hi - lo <= 3 ? lo : Math.min(...ns.slice(Math.max(0, i - 3), i + 4).map(low));
      e.finger = Math.max(1, Math.min(4, e.f - base + 1));
    });
  }
  // Guitar music that moves along the neck (units 16 and up) shows only the fingers that were written for it: which finger is right depends on
  // what is still held down, on barrés and on what comes next, and a calculated number was too often one that no guitarist would use.
  // The name of a pitch in a key, for guitar music, which is given by string and fret. ks: sharps (+) or flats (−). way: 'minor' for the
  // raised notes of a minor key (D♯ in A minor, not E♭), 'flat' for flats throughout, as in most jazz.
  const DEGREES = { major: [0, 7, 2, -3, 4, -1, 6, 1, 8, 3, -2, 5], minor: [0, 7, 2, 9, 4, -1, 6, 1, 8, 3, -2, 5], flat: [0, -5, 2, -3, 4, -1, -6, 1, -4, 3, -2, 5] };
  const spellIn = (midi, ks = 0, way = 'major') => { const p = DEGREES[way][(((midi - 7 * ks) % 12) + 12) % 12] + ks, acc = Math.floor((p + 1) / 7);
    return 'FCGDAEB'[(((p + 1) % 7) + 7) % 7] + (acc === 2 ? 'x' : acc > 0 ? '#' : 'b'.repeat(-acc)) + (Math.floor((midi - acc) / 12) - 1); };
  // A timed exercise: played with the metronome and graded on timing (and on pitch for instruments).
  //   o: { inst:'tap'|'piano'|'guitar'|'eguitar', pitch:false to grade timing only, bpm, time:'4/4', shift, keySig, clef, over, weight, prompt }
  function timed(title, str, o = {}) {
    const time = o.time || '4/4', [a, b] = time.split('/').map(Number), barLen = (a * 4) / b;
    const compound = b === 8 && a % 3 === 0 && a > 3, pulse = b === 8 ? (compound ? 1.5 : 0.5) : 1;
    const s = seq(str, { barLen, eighths: b === 8, shift: o.shift });
    const inst = o.inst || 'tap', pitch = o.pitch !== false && inst !== 'tap', tab = INSTRUMENTS.of(inst).fretted;
    if (tab && pitch) {
      const ms = s.filter(e => e.midi != null && e.s == null).map(e => e.midi);
      const drop = ms.length && Math.max(...ms) > 69 && Math.min(...ms) - 12 >= 40 ? 12 : 0;   // keep melodies low on the neck where possible
      s.forEach(e => { if (e.midi != null && e.s == null) { e.midi -= drop; Object.assign(e, gpos(e.midi)); e.name = M.midiName(e.midi); } });
    }
    // lh: a second (left-hand) line for piano; expr: dynamics/articulation to grade; byEar: notation hidden until after the attempt;
    // vanish: each measure disappears as it starts, to train reading ahead.
    const lh = o.lh ? seq(o.lh, { barLen, eighths: b === 8, shift: o.shift }) : null;
    if (pitch && inst === 'piano') { const ms = s.filter(e => e.midi != null).map(e => e.midi); fingerLine(s, !lh && (o.clef === 'bass' || ms.reduce((a, m) => a + m, 0) / (ms.length || 1) < 57.5)); if (lh) fingerLine(lh, true); }
    if (pitch && tab && !o.staffToo && !o.staffOnly) fingerGuitar(s);
    if (pitch && tab && (o.staffToo || o.staffOnly)) s.forEach(e => { if (e.midi == null) return; const nm = m => (o.spellAs && o.spellAs[m]) || spellIn(m, o.keySig, o.spell); e.spelled = nm(e.midi); e.name = M.pretty(e.spelled); if (e.also) { e.also.forEach(a => { a.spelled = nm(a.midi); a.name = M.pretty(a.spelled); }); e.names = [...e.also.map(a => a.spelled), e.spelled]; } });
    if (pitch && inst === 'violin') s.forEach(e => { const p = e.midi != null && INSTRUMENTS.of('violin').place(e.midi); if (p && p.finger) e.finger = p.finger; });
    return { kind: 'timed', inst, pitch, title, prompt: o.prompt || '', seq: s, lh, bpm: o.bpm || 72, time, barLen, pulse,
      totalBeats: Math.ceil(Math.max(s.total, lh ? lh.total : 0) / barLen - 1e-6) * barLen, countIn: barLen < 3 ? barLen * 2 : barLen,
      keySig: o.keySig, clef: o.clef, over: o.over, chords: o.chords, cshift: o.shift || 0, weight: o.weight, sight: o.sight, expr: o.expr, byEar: o.byEar, vanish: o.vanish, staffToo: o.staffToo, staffOnly: o.staffOnly, autoClef: o.autoClef };
  }
  // Split a sequence string into phrases of n measures.
  // (a single measure left over at the end belongs to the phrase before it)
  const phrases = (str, n = 4) => { const bars = str.split('|').map(b => b.trim()).filter(Boolean), out = []; for (let i = 0; i < bars.length; i += n) { if (i && bars.length - i === 1) out[out.length - 1] += ' | ' + bars[i]; else out.push(bars.slice(i, i + n).join(' | ')); } return out; };

  const fig = (svg, cap) => `<figure>${svg}<figcaption>${cap || ''}</figcaption></figure>`;
  return { LEVELS, byLevel, different, add, q, pick, shuffle, pn, gn, nearLetter, playP, playG, playV, chordG, strumG, blockP, box, seq, timed, phrases, gpos, spellIn, noteQ, noteQs, accQ, beatsQ, keySigQ, intervalQ, fig };
})();
