// Turns each of the 12 original lessons per track into a three-lesson unit:
//   part 0  Learn       — the original concept lesson
//   part 1  In time     — the same material with the metronome, plus sight-reading (no hints)
//   part 2  Piece       — a complete piece or study, then a cumulative review of every unit so far
(() => {
  const { q, pick, shuffle, timed, phrases, seq, strumG, blockP, fig } = C;
  const GEN = INSTRUMENTS.list().filter(d => d.gen || d.rhythmOnly).map(d => d.id);       // courses generated in orchestra.js
  const FLAT = ['ear', 'theory', 'perform'];                             // one lesson per unit: no “In Time” or piece lessons
  // Courses to prepare with. Any of their lessons may be the one somebody needs, so all are open from the start: there are no levels and no
  // order, and a lesson, its test and its exercises ask about nothing that was only in another one.
  const OPEN = ['perform'];
  const TRACKS = ['reading', 'ear', 'theory', 'perform', 'piano', 'guitar', 'eguitar', 'violin', ...GEN], tab = t => INSTRUMENTS.of(t).fretted;
  const base = {};
  TRACKS.forEach(t => {
    base[t] = LESSONS.filter(l => l.track === t);
    base[t].forEach((l, i) => { l.unit = i + 1; l.part = 0; });
  });
  const mcOf = L => L.practice().filter(x => x.kind === 'mc');
  const review = (t, u, n) => pick((Array.isArray(u) ? u.map(k => base[t][k - 1]) : base[t].slice(base[t][u - 1].adv ? Math.max(0, u - 9) : 0, u)).flatMap(mcOf), n);          // questions from every unit so far; in the upper units, from the last nine. A list of units: from those
  const playsOf = L => L.practice().filter(x => x.kind === 'play');
  const tok = (inst, n) => (tab(inst) ? `${n.s}:${n.f}` : n.spelled);
  const toX = str => str.replace(/\b[A-G](?:##|bb|[#bx])?\d\b/g, 'x');                         // keep the rhythm, drop the pitches

  const HOW_GRADED = `<p>Press <b>Start</b>: you get a count-in, then the notation lights up note by note. Each note you play is timed against the click:</p>
    <ul><li><b>Green</b> — within about a tenth of a second of the beat.</li><li><b>Amber</b> — noticeably early or late.</li><li><b>Red</b> — missed, far off, or the wrong note.</li></ul>
    <p>Afterward the app tells you whether you tend to <b>rush</b> (early) or <b>drag</b> (late) and names the exact measures to fix. In practice you can choose Slow, Medium or Full tempo and press “Listen first” to hear it; the test runs at full tempo and gives you two attempts, counting the better one.</p>
    <p class="muted">The first time, press <b>Calibrate timing</b> and play along with eight clicks — this measures the delay in your microphone or keyboard so it isn't held against you. Headphones for the click give the cleanest results.</p>`;
  // The first “In time” lesson of a course explains the grading in full; later ones keep it to hand, folded away.
  const grading = u => (u === 1 ? { h: 'How your timing is graded', body: () => HOW_GRADED } : { h: 'How your timing is graded', body: () => `<details class="more"><summary>Show the colors, the tempos and calibration again</summary>${HOW_GRADED}</details>` });
  const FIRST = `<p>Right notes at the wrong time are wrong notes. A metronome gives you an honest, steady beat to measure against, and it is the fastest way to find the spots where your hands hesitate. The rule that makes it work: <b>slow enough to be perfect</b>, then speed up — never the other way around. Each of these lessons adds one practice skill, and they build on one another.</p>`;
  const skillOf = u => TIME.skills[(u - 1) % TIME.skills.length], sightOf = u => ({ h: TIME.sight[(u - 1) % TIME.sight.length].h, body: () => TIME.sight[(u - 1) % TIME.sight.length].body });
  const skillQ = u => { const [a, b, c, d] = skillOf(u).ask; return q(a, b, c, d); }, earLevel = u => (u <= 2 ? 1 : u <= 5 ? 2 : u <= 9 ? 3 : u <= 25 ? 4 : u <= 27 ? 5 : 6);
  const troubleOf = t => ({ h: `What usually goes wrong on the ${INSTRUMENTS.of(t).name.replace(/\b(?!French|B♭|F\b)[A-Z]/g, c => c.toLowerCase())}`, body: () => TEACH.table(['If this happens', 'The usual cause', 'Try this'], TIME.trouble[t]) });

  // ---------- sight-reading (no highlighted keys, no note names) ----------
  const TREBLE = ['E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5'], BASS = ['G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3'];
  const READ_POOL = [TREBLE, BASS, TREBLE, ['C4', 'D4', ...TREBLE], ['A3', 'B3', 'C4', 'D4', 'E4', 'G5', 'A5', 'B5', 'C6'],
    ['F4', 'F#4', 'G4', 'A4', 'Bb4', 'B4', 'C5', 'C#5', 'D5', 'Eb5'], ['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G5'], ['C4', 'D4', ...TREBLE], TREBLE,
    ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G#5', 'A5'], [...BASS, 'B3', 'C4'], ['C4', 'D4', ...TREBLE, 'G5', 'A5'],
    ['F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4'],
    // units 14–25, the advanced half
    ['C4', 'D4', ...TREBLE, 'G5', 'A5'], ['F4', 'F#4', 'G4', 'A4', 'Bb4', 'B4', 'C5', 'C#5', 'D5', 'Eb5'], [...BASS, 'B3', 'C4'], ['A3', 'B3', 'C4', 'D4', ...TREBLE, 'G5', 'A5', 'B5', 'C6'],
    ['C4', 'D4', ...TREBLE, 'G5', 'A5'], ['E2', 'F2', ...BASS, 'B3', 'C4'], ['F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4'], ['D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4'],
    ['C4', 'D4', ...TREBLE, 'G5', 'A5'], [...BASS, 'B3', 'C4'], ['F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4'], ['C4', 'D4', ...TREBLE, 'G5', 'A5'],
    // units 26–30: far keys, the edges of the treble and bass staves, soprano and baritone clef
    ['F#4', 'G#4', 'A#4', 'C#5', 'D#5', 'F#5', 'Gb4', 'Ab4', 'Bb4', 'Db5', 'Eb5', 'E4', 'A4', 'B4', 'D5', 'E5', 'G5'], ['F3', 'G3', 'A3', 'B3', 'C4', 'A5', 'B5', 'C6', 'D6', 'E6'], ['C2', 'D2', 'E2', 'F2', 'G2', 'A3', 'B3', 'C4', 'D4', 'E4'],
    ['B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5'], ['A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4']];
  // which clef a reading unit's sight-reading uses
  const unitClef = u => ([2, 11, 16, 19, 23, 28].includes(u) ? 'bass' : [13, 20, 24].includes(u) ? 'alto' : u === 21 ? 'tenor' : u === 29 ? 'soprano' : u === 30 ? 'baritone' : 'treble');
  // the clef for one note out of a unit's list: the unit's own, or the bass clef for a note far below the treble staff
  const clefFor = (u, name) => (unitClef(u) !== 'treble' ? unitClef(u) : M.parse(name).midi < 57 ? 'bass' : 'treble');
  function sight(inst, pool, n, title, clef) {
    const out = [];
    while (out.length < n) { const x = pool[Math.floor(Math.random() * pool.length)]; if (x !== out[out.length - 1] || pool.length < 2) out.push(x); }
    const notes = tab(inst) ? C.gn(out.join(' ')) : C.pn(out.join(' '));
    return { kind: 'play', inst, title, sight: true, clef, notes,
      prompt: tab(inst) ? 'Read the tab and play each note. No fretboard hints this time.' : 'Read each note from the staff and play it. No highlighted keys and no letter names — this is real reading.' };
  }

  // ---------- generated rhythm lines for the reading track ----------
  const CELLS = [
    ['x x', 'x/h', 'x x'], ['x x', 'x/h', 'x/w'], ['x x', 'x/h', 'x/e x/e x', 'x x/e x/e'], ['x x', 'x r', 'r x', 'x/h', 'x/e x/e x'],
    ['x x', 'x r', 'x/e x/e x/e x/e', 'x/h', 'x/e x/e x'], ['x/h. x', 'x x', 'x/e x/e x', 'x/h', 'x r'], ['x/q. x/e', 'x x', 'x/e x/e x', 'x/h', 'x/q. x/e'],
    ['x/s x/s x/s x/s x', 'x/e x/s x/s x', 'x x', 'x/q. x/e', 'x/h'], ['x/e x x/e', 'x x', 'x/e x/e x', 'x/q. x/e', 'x r', 'x~ x/e x/e'],
    ['x/e x x/e', 'x/q. x/e', 'x/s x/s x/s x/s x', 'x r', 'x/e x/e x', 'x/h'], ['x/q.', 'x/e x/e x/e', 'x x/e'],
    ['x/e x x/e', 'x/q. x/e', 'x/s x/s x/s x/s x', 'x/e x/s x/s x', 'r x', 'x/e x/e x/e x/e', 'x/h. x', 'x/et x/et x/et x', 'x~ x/e x/e'],
    ['x x', 'x/h', 'x/e x/e x', 'x/q. x/e', 'x r', 'x/h. x'],
  ];
  const ADV = ['x/e x x/e', 'x/q. x/e', 'x/s x/s x/s x/s x', 'x/e x/s x/s x', 'r x', 'x/e x/e x/e x/e', 'x/h. x', 'x/et x/et x/et x', 'x~ x/e x/e', 'x/e. x/s x'];
  for (let k = 0; k < 12; k++) CELLS.push(ADV.filter((_, i) => (i + k) % 5 !== 0));       // units 14–25: every value, in changing mixes
  // unit 14 brings in the new values: double-dotted quarter + sixteenth, quintuplet sixteenths, thirty-second notes
  CELLS[13] = ['x/q.. x/s', 'x/s5 x/s5 x/s5 x/s5 x/s5', 'x/z x/z x/z x/z x/s x/s', 'x/e. x/s x', 'x x', 'x/et x/et x/et x'];
  [14, 18, 22, 24].forEach(u => CELLS[u].push('x/q.. x/s', 'x/z x/z x/z x/z x/s x/s'));
  // units 26–30: everything at speed; twos and threes; 7/8, in groups of 2 + 2 + 3; a rhythm to carry an unfamiliar clef; very short notes
  CELLS.push(['x/e x x/e', 'x/s x/s x/s x/s x', 'x/s x/e x/s x', 'x/e x/s x/s x/e x/e', 'r/e x/e x', 'x/q. x/e', 'x~ x/e x/e', 'x/e. x/s x/e x/e'], ['x/et x/et x/et x', 'x/e x/e x/et x/et x/et', 'x/qt x/qt x/qt', 'x/et x/et x/et x/e x/e', 'x x/et x/et x/et', 'x/e x/e x'],
    ['x', 'x/e x/e', 'r/e x/e', 'x/e x/s x/s'], ['x/e. x/s x', 'x x/e x/e', 'x/h', 'x/q. x/e', 'x/e x/e x', 'x/e x x/e'], ['x/s5 x/s5 x/s5 x/s5 x/s5', 'x/z x/z x/z x/z x/s x/s', 'x/q.. x/s', 'x x/e. x/s', 'x/s x/z x/z x/e x', 'x x', 'x/h']);
  const LONG7 = ['x/q.', 'x/e x/e x/e', 'x x/e', 'x/e x', 'r/e x/e x/e'];
  const R_BPM = [66, 66, 70, 70, 72, 72, 76, 60, 72, 80, 96, 84, 76, 56, 76, 80, 80, 84, 84, 88, 88, 92, 92, 96, 100, 104, 66, 84, 92, 52], rTime = u => (u === 11 ? '6/8' : u === 28 ? '7/8' : '4/4');
  function rhythmLine(u, bars = 4) {
    if (u === 28) return Array.from({ length: bars }, (_, b) => (b === bars - 1 ? 'x x x/q.' : `${pick(CELLS[27], 1)[0]} ${pick(CELLS[27], 1)[0]} ${pick(LONG7, 1)[0]}`)).join(' | ');
    const six8 = u === 11, cells = CELLS[u - 1].map(c => ({ c, b: seq(c).total })), len = six8 ? 3 : 4, out = [];
    for (let b = 0; b < bars - 1; b++) {
      let left = len; const bar = [];
      while (left > 1e-6) { const fit = cells.filter(x => x.b <= left + 1e-6 && (x.b < 4 || left === 4)); const x = fit[Math.floor(Math.random() * fit.length)]; bar.push(x.c); left -= x.b; }
      out.push(bar.join(' '));
    }
    out.push(six8 ? 'x/q. x/q.' : u < 3 ? 'x x x/h' : 'x/e x/e x x/h');
    return out.join(' | ');
  }
  const rhythmItem = (u, title, weight) => timed(title, rhythmLine(u), { inst: 'tap', bpm: R_BPM[u - 1], time: rTime(u), weight,
    prompt: 'Tap this rhythm with the metronome: Space bar, the Tap button, or clap with the microphone on. Count the numbers under the notes out loud.' });

  // What each "In time" lesson concentrates on.
  const FOCUS = {
    violin: ['Plucked open strings exactly on the click. Let each one ring; find the next string before its beat arrives.',
      'Whole bows on the click: the bow changes direction exactly on the beat, without a bump or a gap.',
      'First-finger notes in time: the finger lands a moment before the bow moves, never after.',
      'Fingers 1, 2 and 3 on the A string as even quarter notes, then two notes to a click.',
      'The A major scale in time. Crossing from the A string to the E string must not cost any time.',
      'D major in time, with the same finger pattern you already know from the A string.',
      'The G string: a heavier string that needs a slower, weightier bow to speak on time.',
      'Low second finger in time. Check each C and G against the open string below — it should sound settled, not sour.',
      'Slurs: two notes in one bow. The bow keeps its speed while the finger changes exactly on the half beat.',
      'Short and long strokes with a metronome: staccato notes still start exactly on the click.',
      'Minor keys in time. The low first finger sits right next to the nut; do not let it creep up.',
      'Two-octave scales and arpeggios in tempo, with every string crossing prepared early.'],
    reading: ['Feel the beat: a quarter note gets one tap per click; a half note is tapped once and held for two clicks.',
      'Add the whole note: one tap, then count “2, 3, 4” silently while it lasts.',
      'Eighth notes: two even taps per click, counted “1 &”.',
      'Rests: nothing happens on that count, but you still count it. A tap during a rest is an error.',
      'Longer mixed patterns. Keep your eyes one note ahead of your hand.',
      'Dotted half notes: one tap held for three counts.',
      'Dotted quarter plus eighth: “1 (2) &” — the short note falls on the “&”, halfway between beat 2 and beat 3.',
      'Sixteenth notes: four taps per click, “1 e & a.” The tempo is slower to make room.',
      'Syncopation: the long note starts on the “&”. Count every eighth note out loud.',
      'All the rhythm values mixed, at a faster tempo.',
      '6/8 time: the click is the dotted quarter, with three even eighth notes to each click.',
      'Everything together. Read the whole line through before you start.',
      'Steady rhythm while your eyes do something new: the sight-reading here is in alto clef, where the middle line is middle C.',
      'Sixteenth-note groups and dotted figures at a steady pulse: keep the beat in your foot and let the hands subdivide.',
      'Rhythm with your attention on the accidentals: each sharp or flat lasts to the bar line.',
      'Feel these lines in two rather than four: tap only beats 1 and 3 with your foot.',
      'Ties and long notes: the sound continues but you do not tap again. Count through every tie.',
      'Mixed values at a quicker tempo. Read a whole beat at a glance, not a note at a time.',
      'Bass-clef reading under a steady rhythm, as the cellos and basses would see it.',
      'Alto-clef reading: the viola line. Anchor on the middle line, middle C.',
      'Tenor-clef reading: the high cello, bassoon and trombone line. Middle C is the fourth line.',
      'Triplets against a steady beat, and dotted figures that must not turn into triplets.',
      'Bass-clef reading again, faster. Keep your eyes a measure ahead.',
      'Alto clef at speed. Recognize shapes — steps, skips, repeats — instead of naming every note.',
      'Everything together at a brisk tempo: the reading speed a real score asks for.',
      'Sixteenths and syncopation at a quick pulse. One look at each measure must be enough.',
      'Twos and threes by turns. The foot keeps the beat, and the hand divides it.',
      'Seven eighths to a measure, in groups of two, two and three. Lean on the first of each group.',
      'A familiar rhythm while your eyes read the soprano clef, where middle C stands on the lowest line.',
      'Very short notes in a slow beat, and lines in the baritone clef, where middle C stands on the top line.'],
    piano: ['Single notes exactly on the click. Let each note last until the next click arrives.',
      'Five-finger patterns as even quarter notes, then as eighth notes — two notes per click, counted “1 & 2 &”.',
      'The same for the left hand. It will want to rush; hold it to the right hand\'s standard.',
      'Scales in time: the thumb tuck must not cause a bump or a late note.',
      'Broken chords in steady quarters, then block chords landing together on the beat.',
      'Scales with black keys, evenly: a finger reaching for F♯ or B♭ tends to arrive late.',
      'Alberti bass in even eighth notes — the pattern only works if every note is the same length.',
      'Minor scales and chords at a steady tempo; keep the wide F–G♯ step in time.',
      'Arpeggios cover distance, so the thumb crossing is where time is lost. Slow tempo first.',
      'Seventh-chord arpeggios in time, four notes to a chord.',
      'Scales in new keys at one tempo. If one key is slower than the others, that is the one to practice.',
      'The blues scale and the Für Elise figure in strict time, before adding any swing or rubato.',
      'Minor and inverted arpeggios evenly, then the rolling left-hand pattern as steady eighth notes.',
      'Seventh-chord arpeggios in every quality, four even notes to a chord.'],
    guitar: ['Open strings on the click with clean downstrokes; let each ring until the next.',
      'Fretted notes in time: the finger must be down before the pick moves.',
      'Crossing strings without losing the beat. Use alternate picking for the eighth-note version.',
      'Chord tones picked evenly, then whole chords.',
      'G, C and D on the beat. Start moving to the next chord early so it lands on beat 1.',
      'Progressions with a steady pulse; the rhythm keeps going even if a chord is late.',
      'The pentatonic box in even quarters, then eighths with strict down-up picking.',
      'Bass notes and bass runs as even quarters, then driving eighths: all downstrokes, evenly spaced.',
      'Barre-chord arpeggios in time — if a note is late, that finger is still settling.',
      'Major-scale patterns with a metronome: the move from string to string must be seamless.',
      'Hammer-ons and pull-offs in time: the slurred note must last as long as the picked one.',
      'The Travis pattern relies on a metronomic thumb: bass notes exactly on the clicks.',
      'Barre shapes picked one string at a time in tempo; the change of shape must not cost a beat.',
      'Box 2 in time, then the crossing on string 3 without a gap as the hand shifts.',
      'Arpeggio patterns as perfectly even notes: the thumb on the beat, the fingers filling in.'],
    eguitar: ['Open strings on the click with clean downstrokes. Stop each string with a finger as the next one sounds.',
      'Fretted notes in time: the finger must be down before the pick moves.',
      'Crossing strings without losing the beat. Use alternate picking for the eighth-note version.',
      'Power-chord roots as driving eighth notes: all downstrokes, evenly spaced.',
      'Chord tones picked evenly, then whole chords.',
      'G, C and D on the beat. Start moving to the next chord early so it lands on beat 1.',
      'Progressions with a steady pulse; the rhythm keeps going even if a chord is late.',
      'The pentatonic box in even quarters, then eighths with strict down-up picking.',
      'The boogie riff in even eighths first, then as a shuffle: the ring finger lands exactly on the beat.',
      'Barre-chord arpeggios in time — if a note is late, that finger is still settling.',
      'Hammer-ons and pull-offs in time: the slurred note must last as long as the picked one, and a bend must arrive on the beat.',
      'Major-scale patterns with a metronome: the move from string to string must be seamless.',
      'Barre shapes picked one string at a time in tempo; the change of shape must not cost a beat.',
      'Box 2 in time, then the crossing on string 3 without a gap as the hand shifts.',
      'Three-string chords, one string at a time, with the change of shape hidden between two notes.'],
  };

  // Generated courses: a focus line and a piece for each unit, the piece chosen so that every note in it has been taught.
  // The hand-written lines and notes in orchestra-pieces.js replace the generic focus line and add a note to each piece.
  const ORDER = ['hotcross', 'mary', 'rhody', 'lightlyrow', 'twinkle', 'oldmac', 'auclair', 'frere', 'london', 'largo', 'ode', 'yankee', 'jingle', 'susanna', 'wenceslas', 'surprise', 'auldlang', 'sallygardens', 'deckhalls', 'silentnight', 'minuet', 'greensleeves', 'eganspolka', 'sakura'];
  const AUTO = {}, heard = {}, pitches = key => heard[key] || (heard[key] = seq(PIECES[key].notes).filter(e => e.midi != null).map(e => e.midi));      // the notes of a tune, worked out once
  GEN.forEach(t => {
    const I = INSTRUMENTS.of(t);
    FOCUS[t] = base[t].map((A, k) => (I.rhythmOnly ? 'Steady strokes against the click: the same height and the same sound from both hands.' : k < 3 ? 'Each note exactly on the click, held for its full length, with a clean start.' : k < 8 ? 'This unit\'s notes as even quarter notes, then two to a click. Keep the sound steady through every change of note.' : 'Scale patterns in tempo. Slow enough to be perfect, then one notch faster.'));
    const HW = typeof ORCHESTRA_PIECES !== 'undefined' ? ORCHESTRA_PIECES[t] : null;      // hand-written focus lines and piece notes
    if (HW && HW.focus) FOCUS[t] = FOCUS[t].map((f, k) => HW.focus[k] || f);
    base[t].forEach((A, k) => { if (A.adv && A.adv.focus) FOCUS[t][k] = A.adv.focus; });
    const withNote = (entry, k) => (HW && HW.piece && HW.piece[k] ? [entry[0], { ...(entry[1] || {}), note: HW.piece[k] }] : entry);
    if (I.rhythmOnly) { AUTO[t] = base[t].map((A, k) => { if (A.adv && A.adv.piece) return A.adv.piece; const [key, about, note] = (HW && HW.tunes && HW.tunes[k]) || [ORDER[k % ORDER.length]]; return [key, { about, note }]; }); return; }
    const used = new Set();
    AUTO[t] = base[t].map((A, k) => (A.adv && A.adv.piece ? A.adv.piece : withNote(pickPiece(A, k), k)));
    function pickPiece(A, k) {
      const u = k + 1;
      for (const key of ORDER) { if (used.has(key)) continue; const ms = pitches(key), s = I.fit(ms, u);
        if (s != null && (u > 2 || new Set(ms).size <= I.known(u).length)) { used.add(key); return [key, { shift: s || undefined }]; } }
      // nothing fits yet: a short study made from the notes learned so far
      const ns = [...new Set(I.known(u))].sort((a, b) => M.parse(a).midi - M.parse(b).midi), near = M.parse((I.units[k].split(/\s+/)[0]) || ns[ns.length - 1]).midi;
      const p = ns.slice().sort((a, b) => Math.abs(M.parse(a).midi - near) - Math.abs(M.parse(b).midi - near)).slice(0, 5).sort((a, b) => M.parse(a).midi - M.parse(b).midi), n = i => p[Math.min(p.length - 1, i)], sk = `${t}study${u}`;
      PIECES[sk] = { name: `Study ${u}`, by: 'written for this course', bpm: 66, study: true, lvl: 0, about: `A short study using only the notes learned so far: ${p.map(x => M.pretty(x)).join(', ')}.`,
        notes: `${n(0)} ${n(1)} ${n(2)} ${n(1)} | ${n(0)}/h ${n(2)}/h | ${n(1)} ${n(2)} ${n(3)} ${n(2)} | ${n(1)}/w | ${n(2)} ${n(3)} ${n(4)} ${n(3)} | ${n(2)}/h ${n(0)}/h | ${n(1)} ${n(2)} ${n(1)} ${n(0)} | ${n(0)}/w` };
      return [sk];
    }
  });

  // ---------- part 1: "In time" ----------
  // In the upper units it is built on the unit's own scales and studies (js/advanced.js) and a practice skill of that stage.
  function inTimeUpper(track, u) {
    const A = base[track][u - 1], V = A.adv, I = INSTRUMENTS.of(track), S = ADVANCED.SKILLS[V.k % ADVANCED.SKILLS.length], studies = () => V.studies().filter(it => !/, (right|left) hand$/.test(it.title)), many = V.count, tap = !!I.rhythmOnly;
    const nm = I.name.replace(/ in .*/, '').toLowerCase();
    return { id: `${track}-${u}b`, track, same: A.same && A.same + 'b', level: A.level, unit: u, part: 1, title: `${A.title} — In Time`,
      goal: tap ? 'Play this unit\'s patterns and studies in tempo, evenly and without stopping.' : 'Play this unit\'s scales, patterns and studies in tempo, evenly and from memory.',
      video: `${nm} ${tap ? 'rudiments' : 'scales and studies'} practice routine advanced`,
      warm: `<p>Go through ${tap ? 'the patterns' : 'the notes'} of the last lesson once without a click, slowly, listening to the sound and not to the speed. Then set the metronome to half the speed you are aiming for and begin.</p><p class="muted">Quick notes are followed by ear: play them clearly, keep the microphone close, and listen to the click on headphones if you can.</p>`,
      aims: [`play this unit's ${tap ? 'patterns' : 'scales and arpeggios'} at a steady ♩ = ${V.bpm}`, many ? `learn ${many === 1 ? 'a short study' : `${['', '', 'two', 'three', 'four'][many] || many} short studies`} written for this unit` : 'read new music at sight', `use a new practice skill: ${S.h.replace(/^.*?: /, '').toLowerCase()}`],
      learn: [{ h: 'This lesson\'s focus', body: () => `<p>${V.focus || FOCUS[track][u - 1]}</p>` },
        ...(many ? [{ h: many > 1 ? 'The studies' : 'The study', body: () => studies().map(it => `<h4>${it.title}</h4>${scoreHtml(it)}<p class="hsay">${TEACH.tuneBtn(it.str, 'Hear it at half speed', { bpm: Math.round(it.bpm / 2), time: it.time, click: true, lh: it.lhs })} ${TEACH.tuneBtn(it.str, 'Hear it in tempo', { bpm: it.bpm, time: it.time, click: false, lh: it.lhs })}</p>${it.why ? `<p>${it.why}</p>` : ''}`).join('') }] : []),
        S, { h: 'Building the speed', body: () => TEACH.table(['Day', 'Speed', 'How'], [['First', `♩ = ${Math.round(V.bpm * 0.5)}`, 'Every note separate. Three times running without a slip.'], ['Second', `♩ = ${Math.round(V.bpm * 0.65)}`, `${tap ? 'As written' : 'With the slurs or strokes as written'}. Record it once and listen.`], ['Third to sixth', `♩ = ${Math.round(V.bpm * 0.8)}`, 'Bursts of one beat at full speed, then the whole line at this one.'], ['After a week', `♩ = ${V.bpm}`, 'Cold, first thing in the day. If it holds, it is yours.']]) },
        ...(tap ? [] : [sightOf(u)]), troubleOf(track), { h: 'How your timing is graded', body: () => `<details class="more"><summary>Show the colors, the tempos and calibration</summary>${HOW_GRADED}</details>` }],
      slips: [S.slip], check: () => [q(...S.ask), EAR.pickRhythm({ level: V.k < 6 ? 5 : 6 }), EAR.pickRhythm({ level: V.k < 6 ? 5 : 6 })],
      practice: () => [...V.easy(), ...V.lines(), ...V.studies(), ...V.sight(1)],
      test: () => [...pick(V.lines(2), 1), ...pick(V.studies(2), 1), ...V.sight('test', 1), q(...S.ask), ...pick(mcOf(A), 2)] };
  }
  function inTime(track, u) {
    const A = base[track][u - 1], lv = A.level;
    if (A.adv) return inTimeUpper(track, u);
    if (INSTRUMENTS.of(track).rhythmOnly) {
      const bump = (t, w) => { const it = rhythmItem(u, t, w); return it; };
      return { id: `${track}-${u}b`, track, level: lv, unit: u, part: 1, title: `${A.title} — In Time`, goal: 'Play this unit\'s rhythms with a metronome, evenly and without stopping.',
        video: 'snare drum how to practice with a metronome beginner',
        warm: `<p>Set a slow pulse going in your foot and play eight strokes with each hand on it. Then alternate. Nothing else matters as much as that pulse.</p>`,
        aims: ['play this unit\'s rhythms evenly with the click', `use a new practice skill: ${skillOf(u).h.replace(/^.*?: /, '').toLowerCase()}`, 'recognize a rhythm by ear and find it on the page'],
        learn: [{ h: 'This lesson\'s focus', body: () => (u === 1 ? FIRST : '') + `<p>${FOCUS[track][u - 1]}</p>${TEACH.rhythm(rhythmLine(u, 2), { bpm: R_BPM[u - 1], time: u === 11 ? '6/8' : '4/4', label: 'Hear an example', say: 'The numbers under the notes are the counts to say out loud.' })}` }, skillOf(u), troubleOf(track), grading(u)],
        slips: [skillOf(u).slip], check: () => [EAR.pickRhythm({ level: earLevel(u) }), skillQ(u), EAR.pickRhythm({ level: earLevel(u) })],
        practice: () => [bump('Rhythm 1'), bump('Rhythm 2'), bump('Rhythm 3 — lead with the left hand'), bump('Rhythm 4'), bump('Rhythm 5')],
        test: () => [bump('Rhythm test 1', 2), bump('Rhythm test 2', 2), bump('Rhythm test 3', 2), ...pick(mcOf(A), 2)] };
    }
    if (track === 'reading') {
      const pool = READ_POOL[u - 1], clef = unitClef(u);
      const s = n => sight('piano', pool, 8, `Sight-reading ${n}`, clef);
      return { id: `reading-${u}b`, track, level: lv, unit: u, part: 1, title: `${A.title} — Rhythm & Sight-Reading`,
        goal: 'Tap written rhythms in time with a metronome and read notes without any hints.',
        video: 'how to count and clap rhythms with a metronome beginner',
        warm: `<p>Reading has two halves: <b>which</b> note and <b>when</b>. This lesson drills both. Set a slow click going in your head and tap your knee: “1, 2, 3, 4.”</p><p class="muted">You can tap with the Space bar or the on-screen button, or turn on the microphone and clap. For the sight-reading drills, name each note by tapping its letter (or typing it). No instrument needed.</p>`,
        aims: [TIME.reading[u - 1].aim, `read a line of notes at sight in the ${clef} clef`, 'name notes more quickly than last time'],
        learn: [...(u === 1 ? [{ h: 'Why tap with a metronome', body: () => FIRST.replace(' Each of these lessons adds one practice skill, and they build on one another.', '') }] : []), TIME.reading[u - 1],
          { h: 'This lesson\'s focus', body: () => `<p>${FOCUS.reading[u - 1]}</p>${TEACH.rhythm(rhythmLine(u, 2), { bpm: R_BPM[u - 1], time: rTime(u), beam: u === 28 ? [1, 1, 1.5] : undefined, label: 'Hear a line like the ones in Practice', say: 'The numbers under the notes are the counts to say out loud.' })}` }, sightOf(u), grading(u)],
        slips: [TIME.reading[u - 1].slip], check: () => [EAR.pickRhythm({ level: earLevel(u) }), EAR.pickRhythm({ level: earLevel(u) }), EAR.pickStaff({ clef, pool: pool.filter(x => !/[#b]/.test(x)), len: u < 6 ? 3 : 4 })],
        practice: () => [rhythmItem(u, 'Rhythm 1'), s(1), rhythmItem(u, 'Rhythm 2'), s(2), rhythmItem(u, 'Rhythm 3'), s(3)],
        test: () => [rhythmItem(u, 'Rhythm test 1', 2), rhythmItem(u, 'Rhythm test 2', 2), s('test 1'), s('test 2'), ...pick(mcOf(A), 2)] };
    }
    const inst = track, bpm = lv === 'Beginner' ? 60 : u <= 8 ? 72 : 84;
    const asTimed = (it, dur, weight) => {
      const per = dur === 'e' ? 8 : 4, out = [];
      it.notes.forEach((n, k) => { if (k && k % per === 0) out.push('|'); out.push(tok(inst, n) + (dur === 'q' ? '' : '/' + dur)); });
      return timed(`${it.title} — ${dur === 'e' ? 'eighth notes' : 'in time'}`, out.join(' '), { inst, bpm, weight,
        prompt: dur === 'e' ? 'Two notes per click, counted “1 & 2 &”. Keep them exactly even.' : 'One note per click. Start after the count-in and keep going whatever happens — never stop to fix a note.' });
    };
    const poolOf = () => { const seen = new Map(); playsOf(A).forEach(it => it.notes.forEach(n => seen.set(tok(inst, n), 1))); return [...seen.keys()]; };
    const s = n => sight(inst, poolOf(), 8, `Sight-reading ${n}`);
    return { id: `${track}-${u}b`, track, same: A.same && A.same + 'b', level: lv, unit: u, part: 1, title: `${A.title} — In Time`,
      goal: 'Play this unit\'s material with a metronome, evenly and without stopping.',
      video: `${tab(inst) ? INSTRUMENTS.of(inst).name.toLowerCase() : inst} how to practice with a metronome ${lv.toLowerCase()}`,
      warm: `<p>You know the notes from the last lesson; now they have to arrive <b>on time</b>. Play this unit's first exercise once from memory, slowly, counting “1, 2, 3, 4” out loud.</p><p class="muted">Set-up: microphone near the instrument, room quiet. If you can, listen to the click on headphones.</p>`,
      aims: ['play the last lesson\'s notes steadily, one and then two to a click', `use a new practice skill: ${skillOf(u).h.replace(/^.*?: /, '').toLowerCase()}`, 'read a short line at sight without stopping'],
      learn: [{ h: 'This lesson\'s focus', body: () => (u === 1 ? FIRST : '') + `<p>${FOCUS[track][u - 1]}</p>${TEACH.rhythm('x x x x | x/e x/e x/e x/e x/e x/e x/e x/e', { bpm, label: 'One note to a click, then two', say: 'This is the timing you are aiming for in Practice.' })}` }, skillOf(u), troubleOf(track), sightOf(u), grading(u)],
      slips: [skillOf(u).slip], check: () => [EAR.pickRhythm({ level: earLevel(u) }), skillQ(u), EAR.move({ clef: clefOf(track) })],
      practice: () => { const p = playsOf(A); return [...p.slice(0, 4).map(it => asTimed(it, 'q')), asTimed(p[0], 'e'), s(1), s(2), ...A.practice().filter(x => x.kind === 'chords').slice(0, 1)]; },
      test: () => [...pick(playsOf(A), 2).map(it => asTimed(it, 'q', 2)), s('test'), ...pick(mcOf(A), 2)] };
  }

  // ---------- part 2: piece + cumulative review ----------
  const strumT = (title, over, pattern, bars, bpm, weight, inst = 'guitar') => timed(title, Array(bars).fill(pattern).join(' | '), { inst, pitch: false, over, bpm, weight,
    prompt: 'Strum the chords in this rhythm with the metronome. Timing is graded here, not the chord itself — turn the microphone on, or tap along.' });
  const SETS = {
    violin: [['vopen'], ['vbow'], ['vfirst'],
      ['hotcross', { shift: 9, note: 'Played here in <b>A major</b> on the A string: C♯ (2nd finger), B (1st finger) and the open A.' }],
      ['twinkle', { shift: 9, note: 'In <b>A major</b>: it starts on the open A string, crosses to the open E string, and uses fingers 1, 2 and 3 on the A string but only the first on the E string.' }],
      ['mary', { shift: 2, note: 'In <b>D major</b> on the D string, with the open A string as its top note.' }],
      ['auclair', { note: 'Low on the instrument: back and forth between middle C on the G string and the D string, and down to the open G in the middle section.' }],
      ['ode', { shift: 7, note: 'In <b>G major</b>, an octave higher than the piano version: every C is C natural, the <b>low 2nd finger</b> on the A string.' }],
      ['frere', { shift: 7, note: 'In <b>G major</b>. The top note, E, can be the open E string or the 4th finger on the A string — try both.' }],
      ['minuet'], ['greensleeves'], ['bach', { note: 'Broken chords that cross strings on almost every note — keep the bow arm moving in small, smooth arcs.' }]],
    reading: [['hotcross', { shift: 7 }], ['mary', { shift: -12, clef: 'bass' }], ['twinkle'], ['auclair'], ['yankee'], ['greensleeves'], ['minuet'], ['ode'], ['frere'], ['furelise'], ['row'], ['birthday'], ['ode', { clef: 'alto', note: 'You read this tune in treble clef in unit 8. Here it is at exactly the same pitch, written in alto clef — the way a viola player would see it.' }],
      ['surprise'], ['mozart40'], ['largo', { shift: -12, clef: 'bass' }], ['nachtmusik'], ['spring'], ['canonbass', { clef: 'bass' }], ['wenceslas', { shift: -12, clef: 'alto', note: 'Written here in alto clef, an octave lower: the way a viola would read it.' }],
      ['auldlang', { shift: -12, clef: 'tenor', note: 'Written here in tenor clef, an octave lower: the way a cello or bassoon would read a high passage.' }], ['silentnight'], ['sakura'], ['deckhalls', { clef: 'alto' }], ['sym5'],
      ['gavotte', { up: [1, 2], note: 'Bach wrote it in E major. Here it stands a whole step higher, in F♯ major with six sharps: every note is sharp except B.' }], ['apres', { note: 'Triplets and pairs of eighths take turns, and the accompaniment, which you must imagine, beats steady eighths throughout.' }], ['promenade', { note: 'Read each measure as five beats and then six.' }],
      ['horn3', { clef: 'soprano', note: 'It is written in the soprano clef here, at the pitch of the horn part: middle C stands on the lowest line. Eighteenth-century singers would have read it like this.' }], ['faune', { note: 'The measure has nine eighths, and you should hardly feel any of them. Count exactly at first. Then let the counting disappear, and keep the lengths.' }]],
    piano: [['hotcross'], ['ode'], ['mary', { shift: -12, clef: 'bass', hand: 'Left hand, in the C position you learned in this unit.' }], ['twinkle'],
      ['jingle', { extra: () => [blockP('Chords that fit Jingle Bells', [['C', 'C4 E4 G4'], ['F', 'F4 A4 C5'], ['C', 'C4 E4 G4'], ['G', 'G4 B4 D5'], ['C', 'C4 E4 G4']], 'Block chords. Later, play these in the left hand (an octave lower) while the right hand plays the tune.')] }],
      ['minuet'], ['alberti', { hand: 'Left hand.' }], ['greensleeves'], ['bach'],
      ['iivi', { extra: () => [blockP('ii – V – I as block chords', [['Dm7', 'D4 F4 A4 C5'], ['G7', 'G3 B3 D4 F4'], ['Cmaj7', 'C4 E4 G4 B4']])] }],
      ['susanna', { shift: 2, note: 'Transposed up a whole step into <b>D major</b>, so every F is F♯ and every C is C♯.' }], ['furelise'], ['arp2'],
      ['sev2', { extra: () => [blockP('The circle of sevenths as block chords', [['Cmaj7', 'C4 E4 G4 B4'], ['Fmaj7', 'F3 A3 C4 E4'], ['Bm7♭5', 'B3 D4 F4 A4'], ['Em7', 'E3 G3 B3 D4'], ['Am7', 'A3 C4 E4 G4'], ['Dm7', 'D4 F4 A4 C5'], ['G7', 'G3 B3 D4 F4']])] }]],
    guitar: [['openstudy'], ['mary'], ['yankee'],
      ['frere', { extra: w => [strumT('Strum in time: Em and Am', 'Em | Am | Em | Am', 'x x x x', 4, 66, w)] }],
      ['jingle', { extra: w => [strumT('Strum in time: G – C – D – G', 'G | C | D | G', 'x x x x', 4, 72, w)] }],
      ['susanna', { extra: w => [strumT('Strumming pattern: G – D – Em – C', 'G | D | Em | C', 'x x/e x/e r/e x/e x/e x/e', 4, 72, w)] }],
      ['pentstudy'], ['powerriff'],
      ['london', { extra: w => [strumT('Barre chords in time: F – B♭ – F – G', 'F | B♭ | F | G (barre)', 'x x x x', 4, 66, w), strumG('Check the barre shapes', [['F', '133211'], ['B♭', 'x13331']])] }],
      ['minuet'], ['bluessolo'], ['travis', { extra: w => [strumT('Blues shuffle feel: A7 – D7 – A7 – E7', 'A7 | D7 | A7 | E7', 'x x/e x/e x x/e x/e', 4, 76, w)] }],
      ['barre2', { extra: w => [strumT('Barre chords in time: F – B♭ – C – F', 'F | B♭ | C | F', 'x x/e x/e x x/e x/e', 4, 66, w)] }], ['lead2'], ['finger2']],
    eguitar: [['openstudy'], ['mary'], ['yankee'], ['powerriff'],
      ['frere', { extra: w => [strumT('Strum in time: Em and Am', 'Em | Am | Em | Am', 'x x x x', 4, 66, w, 'eguitar')] }],
      ['jingle', { extra: w => [strumT('Strum in time: G – C – D – G', 'G | C | D | G', 'x x x x', 4, 72, w, 'eguitar')] }],
      ['susanna', { extra: w => [strumT('Strumming pattern: G – D – Em – C', 'G | D | Em | C', 'x x/e x/e r/e x/e x/e x/e', 4, 72, w, 'eguitar')] }],
      ['pentstudy'], ['boogie', { extra: w => [strumT('Blues rhythm: A7 – D7 – A7 – E7', 'A7 | D7 | A7 | E7', 'x x/e x/e x x/e x/e', 4, 76, w, 'eguitar')] }],
      ['london', { extra: w => [strumT('Barre chords in time: F – B♭ – F – G', 'F | B♭ | F | G (barre)', 'x x x x', 4, 66, w, 'eguitar'), strumG('Check the barre shapes', [['F', '133211'], ['B♭', 'x13331']], undefined, 'eguitar')] }],
      ['bluessolo'], ['minuet'], ['barre2', { extra: w => [strumT('Barre chords in time: F – B♭ – C – F', 'F | B♭ | C | F', 'x x/e x/e x x/e x/e', 4, 66, w, 'eguitar')] }], ['lead2'],
      ['smallstudy', { extra: w => [strumT('Funk rhythm: A – D – A – E', 'A | D | A | E', 'x/e m/e x/e x/e m/e x/e x/e m/e', 4, 72, w, 'eguitar')] }]],
  };
  Object.assign(SETS, AUTO);
  TRACKS.forEach(t => base[t].forEach((A, k) => { if (A.adv && SETS[t]) SETS[t][k] = A.adv.piece; }));      // the upper units name their own piece (js/repertoire.js)
  // Two hands on two staves, a few measures to a line (as in the exercise itself: see timedItem in app.js)
  function twoStaves(it) {
    const evs = s => s.filter(x => !x.bar), rh = evs(it.seq), lh = evs(it.lh), min = Math.min(...[...rh, ...lh].map(e => e.beats)), ppb = Math.max(40, Math.min(104, 22 / min)), bars = Math.round(it.totalBeats / it.barLen), per = Math.max(1, Math.floor(640 / (it.barLen * ppb))), out = [];
    for (let b = 0; b < bars; b += per) { const from = b * it.barLen, to = Math.min(bars, b + per) * it.barLen, part = list => R.between(list, from, to).map(({ finger, ...e }) => e);
      out.push(`<div class="scroll">${R.grandStaff({ rh: part(rh), lh: part(lh), from, to, barLen: it.barLen, ppb, time: b ? null : it.time, meter: it.time, keySig: it.keySig, autoClef: it.autoClef })}</div>`); }
    return out.join('');
  }
  const clefOf = track => (/^(tap|piano|reading)$/.test(track) ? undefined : INSTRUMENTS.of(track).clef);      // the clef a player of this instrument reads
  function scoreHtml(it) {
    if (it.lh) return twoStaves(it);
    const g = tab(it.inst) && it.pitch, lines = [];
    let cur = [];
    it.seq.forEach(x => { if (x.bar) { if (cur.filter(y => !y.bar).length >= 12) { lines.push(cur); cur = []; } else cur.push(x); } else cur.push(x); });
    if (cur.length) lines.push(cur);
    R.carry(lines);
    const avg = it.seq.filter(e => e.midi).reduce((a, e, _, arr) => a + e.midi / arr.length, 0);
    const clef = it.inst === 'tap' ? 'none' : it.clef || (it.inst && clefOf(it.inst)) || (avg < 57.5 ? 'bass' : 'treble');      // (a viola reads alto clef, however high or low the tune is)
    const lineClef = ln => { if (!it.autoClef) return clef; const ms = ln.filter(x => x.midi != null).map(x => x.midi); return ms.reduce((a, m) => a + m, 0) / (ms.length || 1) >= 60 ? 'treble' : 'bass'; };
    return lines.map((ln, li) => `<div class="scroll">${g ? INSTRUMENTS.of(it.inst).seqLine(ln.map(x => (x.bar ? x : { ...x, label: x.count })), x => (it.staffToo ? x.finger : null), { ...it, first: li === 0 })
      : R.staff({ clef: lineClef(ln), keySig: it.keySig, time: li === 0 ? it.time : null, gap: 38, beam: /\/8$/.test(it.time || '') ? 1.5 : 1, notes: ln.map(x => (x.bar ? x : x.rest ? { rest: true, dur: x.dur } : { name: x.spelled, names: x.names, dur: x.dur, slur: x.slur, tied: x.tied, tieOn: x.tieOn })) })}</div>`).join('');
  }
  // A piece moved to suit an instrument, with every note still spelled as a musician would write it: up = [letters, half steps]
  const lifted = (P, [l, h]) => { const to = s => s && SC.moveLine(s, l, h), [tonic, mode] = (P.home || '').split(' ');
    return { ...P, notes: to(P.notes), lh: to(P.lh), keySig: P.keySig + 7 * h - 12 * l, home: P.home && `${SC.move(tonic + '4', l, h).replace(/\d$/, '')} ${mode}` }; };
  const quoted = n => (/“/.test(n) ? n : `“${n}”`);           // (some names hold a nickname in quotation marks)
  function piece(track, u) {
    const A = base[track][u - 1], [key, o = {}] = SETS[track][u - 1], P0 = o.up ? lifted(PIECES[key], o.up) : PIECES[key], P = track === 'piano' && P0.rh ? { ...P0, notes: P0.rh } : P0, reading = track === 'reading' || !!INSTRUMENTS.of(track).rhythmOnly, drum = reading && track !== 'reading';
    const inst = reading ? 'piano' : track, clef = o.clef || (drum && /(^|\s)x(\/|\s|$)/.test(P.notes) ? 'none' : A.adv && !reading ? INSTRUMENTS.of(track).clef : undefined), opts = { inst, bpm: P.bpm, time: P.time, shift: o.shift, keySig: P.keySig, clef, chords: P.chords, spell: P.spell };
    const both = P.lh && inst === 'piano' && !reading ? P.lh : null, more = { autoClef: !!both || undefined, staffToo: !!A.adv && tab(inst) || undefined };
    const whole = weight => timed(`${P.name} — complete`, P.notes, { ...opts, ...more, weight, lh: weight ? undefined : both || undefined, prompt: 'The whole piece, start to finish, with the metronome. Keep going through any slip.' });
    const bare = /\bposition\b/.test(`${o.note || ''} ${o.about || ''}`);      // the words say where the hand goes; the range then names no other place
    const moved = () => (drum ? 0 : whole().seq.find(e => e.midi != null).midi - timed('', P.notes, { inst: tab(inst) ? inst : 'piano', time: P.time }).seq.find(e => e.midi != null).midi);      // half steps this instrument plays it above or below the original
    let per = P.time === '3/8' || key === 'bach' ? 2 : 4, parts = phrases(P.notes, per);
    if (P.notes.split('|').length <= 2 * per) { per = 2; parts = phrases(P.notes, 2); }          // a very short piece: practice it two measures at a time
    if (parts.length < 2) { per = 0; parts = [P.notes, P.notes]; }
    const chordsOf = k => (P.chords ? (per ? P.chords.split('|').slice(k * per, k === parts.length - 1 ? undefined : (k + 1) * per).join('|') : P.chords) : undefined);     // the chords under one phrase
    const tapOf = (str, title, weight) => timed(title, toX(str), { inst: 'tap', bpm: P.bpm, time: P.time, weight, prompt: 'Tap the rhythm of the melody with the metronome, counting out loud.' });
    const readOf = (str, title) => { const ev = seq(str, { shift: o.shift }).filter(e => e.midi != null); return { kind: 'play', inst: 'piano', title, sight: true, clef: o.clef, notes: ev.map(e => ({ midi: e.midi, name: e.name, spelled: e.spelled })), prompt: 'Now the pitches: read each note and name it. No hints.' }; };
    const extra = o.extra || (() => []);
    // A phrase is played with the fingers of the whole piece, where that has finger numbers (see fingerLine in curriculum-core.js).
    const alike = its => { const all = whole(), of = line => { const m = {}; (line || []).forEach(e => { if (e.finger) m[e.midi] = e.finger; }); return Object.keys(m).length ? m : null; }, R = of(all.seq), L = of(all.lh);
      const wear = (line, m) => { if (m && line) line.forEach(e => { if (e.midi != null && !e.rest && !e.tied) e.finger = m[e.midi]; }); }; if (inst === 'piano') its.forEach(it => { const low = / left hand$/.test(it.title); wear(it.seq, low ? L : R); wear(it.lh, L); }); return its; };
    return { id: `${track}-${u}c`, track, same: A.same && A.same + 'c', level: A.level, unit: u, part: 2, title: `Piece: ${P.name}`,
      goal: drum ? `Play the rhythm of ${quoted(P.name)} in time from start to finish, then pass a review of everything so far.` : reading ? `Read ${quoted(P.name)} — rhythm and pitch — then pass a review of everything so far.` : `Play ${quoted(P.name)} in time from start to finish, then pass a review of everything so far.`,
      // what to look for on YouTube. The first tunes have no search: it would find them in any key. The app plays those itself (watch).
      video: A.adv ? `${P.name} ${P.short || ''} ${INSTRUMENTS.of(track).name.replace(/ in .*/, '').toLowerCase()} masterclass`.replace(/ +/g, ' ') : reading && u > 25 ? `${P.name} ${P.short || ''} score` : '',
      warm: `<p>This lesson puts the unit to work on real music. When you know how it goes, look through the whole score without playing: find the highest and lowest notes, any repeated measures, and the hardest-looking spot.</p>`,
      watch: () => ({ ...(drum ? tapOf(P.notes, P.name) : whole()), watch: true }),      // shown and played on the warm-up page, with the very notes of the lesson
      aims: drum ? [`play the rhythm of ${quoted(P.name)} from start to finish with the metronome`, 'find the measures that repeat and the measure that is hardest', 'show that you remember the units so far'] : [reading ? `read ${quoted(P.name)}, first its rhythm and then its notes` : `play ${quoted(P.name)} from start to finish with the metronome`, 'find what repeats, the widest jump and the busiest measure before you begin', reading ? 'show that you remember the units so far' : 'shape the tune, not only its notes'],
      learn: [
        { h: `About ${quoted(P.name)}`, body: () => `<p><i>${P.by[0].toUpperCase()}${P.by.slice(1)}.</i> ${o.about || P.about || ''}</p>${o.hand ? `<p>${o.hand}</p>` : ''}${o.note ? `<p>${o.note}</p>` : ''}` },
        { h: 'Listen first', body: () => { const sh = moved(), src = drum ? toX(P.notes) : P.notes, o2 = { bpm: P.bpm, time: P.time, shift: drum ? undefined : sh || undefined, click: drum };
            o2.lh = both || undefined;
            return `<p>${drum ? 'Hear the rhythm' : 'Hear the tune'} before you ${reading && !drum ? 'read' : 'play'} it, so that your ear knows where it is going.</p><p class="hsay">${TEACH.tuneBtn(src, 'The whole piece', o2)}${parts.length > 1 && per ? parts.slice(0, 6).map((ph, k) => ' ' + TEACH.tuneBtn(drum ? toX(ph) : ph, `Phrase ${k + 1}`, { ...o2, lh: both ? phrases(both, per)[k] : undefined })).join('') : ''}</p>`; } },
        { h: 'What to notice', body: () => TEACH.study(whole(), { track, tap: drum, home: P.home, flats: P.flats, shift: moved(), bare }).html },
        { h: 'The score', body: () => scoreHtml(whole()) + (tab(inst) && !reading ? '<p class="muted">Numbers on the lines are frets; the numbers underneath are the counts. Wider spacing means a longer note.</p>' : '') },
        { h: 'A plan for this piece', body: () => TEACH.study(whole(), { track, tap: drum, home: P.home, flats: P.flats, shift: moved(), bare }).plan + (reading && !drum ? '<p>In this course you name the notes; nothing has to be played. If you do play an instrument, try the tune on it afterward.</p>' : '') },
        A.adv ? { h: ADVANCED.MUSIC[A.adv.k % 12].h, body: () => ADVANCED.MUSIC[A.adv.k % 12].body } : { h: TIME.music[(u - 1) % TIME.music.length].h, body: () => TIME.music[(u - 1) % TIME.music.length].body }],
      check: () => [...pick(review(track, u, 6), 2), drum ? EAR.pickRhythm({ level: earLevel(u) }) : EAR.change({ kinds: u < 5 ? ['pitch'] : ['pitch', 'rhythm'], clef: clefOf(track) })],
      practice: () => (reading
        ? [...parts.slice(0, 4).flatMap((ph, k) => [tapOf(ph, `Phrase ${k + 1}: ${drum ? 'play' : 'tap'} the rhythm`), ...(drum ? [] : [readOf(ph, `Phrase ${k + 1}: read the notes`)])]), tapOf(P.notes, `Whole piece: ${drum ? 'play' : 'tap'} the rhythm`)]
        : both
        ? [...parts.slice(0, 3).flatMap((ph, k) => { const low = phrases(both, per || 99)[k], one = (title, str, o3) => timed(`${P.name}: phrase ${k + 1}, ${title}`, str, { ...opts, ...more, chords: undefined, ...o3 });
            const rh = /[A-G]/.test(ph), lh = /[A-G]/.test(low);      // (a hand that only waits has nothing to practice)
            return alike([...(rh ? [one('right hand', ph, { prompt: 'The right hand alone, until it needs no attention.' })] : []), ...(lh ? [one('left hand', low, { clef: 'bass', prompt: 'The left hand alone. In most music it is the one that keeps the time.' })] : []), ...(rh && lh ? [one('both hands', ph, { lh: low, prompt: 'Together, slowly. One beat plus one note is enough at first.' })] : [])]); }), whole(), ...extra()]
        : [...alike(parts.map((ph, k) => timed(`${P.name}: phrase ${k + 1}`, ph, { ...opts, ...more, chords: chordsOf(k), prompt: 'One phrase at a time. Use Slow until every note is green.' }))), whole(), ...extra()]),
      test: () => (reading
        ? [...review(track, u, 4), tapOf(P.notes, `${P.name}: ${drum ? 'play' : 'tap'} the whole rhythm`, 3), ...(drum ? [tapOf(parts[0], `${P.name}: the opening again`, 2)] : [readOf(parts.slice(0, 2).join(' | '), `${P.name}: read the opening`)])]
        : [...review(track, u, 4), whole(4), ...extra(2).filter(x => x.kind === 'timed')]) };
  }

  // Shared with the Practice room generators.
  // How hard the practice material may be after unit u: lessons that joined the listening course later don't count.
  const depth = (t, u) => (t === 'ear' ? Math.max(1, base[t].slice(0, u).filter(l => !l.added).length) : u);
  C.gen = { FLAT, OPEN, depth, CELLS, R_BPM, READ_POOL, unitClef, clefFor, sight, rhythmItem, review, strumT, toX, scoreHtml, mcOf: (t, u) => mcOf(base[t][u - 1]), unitTitle: (t, u) => base[t][u - 1].title };
  TRACKS.filter(t => !FLAT.includes(t)).forEach(t => { for (let u = 1; u <= base[t].length; u++) LESSONS.push(inTime(t, u), piece(t, u)); });
  LESSONS.sort((a, b) => TRACKS.indexOf(a.track) - TRACKS.indexOf(b.track) || a.unit - b.unit || a.part - b.part);
})();
