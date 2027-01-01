// Reading sheet music, advanced half (units 14–25): the notation, vocabulary and score-reading skills needed to
// follow an orchestral score, ending with the opening of Beethoven's Fifth Symphony.
// The app teaches reading and understanding here; nothing in these units has to be played.
// READING holds what the last units (lessons-reading3.js) use too.
const READING = (() => {
  const { add, q, pick, shuffle, seq } = C, { compare, rhythm, tune, tuneBtn, steps, table } = TEACH, S = R.staff, rnd = a => a[Math.floor(Math.random() * a.length)];
  const fig = (o, cap) => `<div class="scroll">${S(o)}</div>${cap ? `<p class="muted">${cap}</p>` : ''}`;
  const N = (name, dur, extra) => ({ name, dur: dur || 'q', ...(extra || {}) });

  // ---------- score excerpts ----------
  // Each part is written as the player reads it. `t` is the transposition (half steps from written to sounding).
  // marks: { index of the note or rest within the part: { ferm, dyn, above } }
  const P = (label, clef, keySig, str, o = {}) => ({ label, clef, keySig, str, t: o.t || 0, marks: o.marks || {}, sample: o.sample, short: o.short || label });
  const SCORES = {
    duet: { name: 'Ode to Joy, in two parts', time: '4/4', bpm: 96, note: 'Beethoven\'s melody with a bass line written for this lesson.',
      parts: [P('Melody', 'treble', 0, 'E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4/q. D4/e D4/h', { sample: 'flute', marks: { 0: { dyn: 'mf' } } }),
        P('Bass', 'bass', 0, 'C3/h G3/h | G2/h G3/h | C3/h G3/h | G2/h G2/h', { sample: 'cello' })] },
    quartet: { name: 'Canon in D, for string quartet', time: '4/4', bpm: 72, note: 'After Pachelbel: the two violin lines and the bass are his; the viola part was written for this lesson.',
      parts: [P('Violin I', 'treble', 2, 'F#5/h E5/h | D5/h C#5/h | B4/h A4/h | B4/h C#5/h', { sample: 'violin', marks: { 0: { dyn: 'p' } } }),
        P('Violin II', 'treble', 2, 'D5/h C#5/h | B4/h A4/h | G4/h F#4/h | G4/h E4/h', { sample: 'violin' }),
        P('Viola', 'alto', 2, 'A3/h A3/h | F#3/h F#3/h | G3/h F#3/h | G3/h E3/h', { sample: 'viola' }),
        P('Cello', 'bass', 2, 'D3/h A2/h | B2/h F#2/h | G2/h D2/h | G2/h A2/h', { sample: 'cello' })] },
    // Beethoven, Symphony No. 5, first movement, measures 1–5: the instruments that play (strings and clarinets).
    // Checked against the Breitkopf & Härtel full score (ed. Clive Brown, 1995): clarinets sound with the first violins,
    // violas an octave below, cellos two octaves below. The double bass has its own staff, written an octave above the
    // cello, so it sounds in unison with the cellos.
    fifth: { name: 'Beethoven: Symphony No. 5, measures 1–5', time: '2/4', bpm: 126, firstBar: 1, note: 'The opening is played by the strings and the clarinets only, all on the same notes in different octaves. The other winds, the brass and the timpani have rests.',
      parts: [P('Clarinets in B♭', 'treble', -1, 'r/e A4/e A4/e A4/e | F4/h | r/e G4/e G4/e G4/e | E4/h~ | E4/h', { t: -2, sample: 'clarinet', short: 'Cl.', marks: { 1: { dyn: 'ff' }, 4: { ferm: 1 }, 10: { ferm: 1 } } }),
        P('Violin I', 'treble', -3, 'r/e G4/e G4/e G4/e | Eb4/h | r/e F4/e F4/e F4/e | D4/h~ | D4/h', { sample: 'violin', marks: { 1: { dyn: 'ff' }, 4: { ferm: 1 }, 10: { ferm: 1 } } }),
        P('Violin II', 'treble', -3, 'r/e G4/e G4/e G4/e | Eb4/h | r/e F4/e F4/e F4/e | D4/h~ | D4/h', { sample: 'violin', marks: { 1: { dyn: 'ff' }, 4: { ferm: 1 }, 10: { ferm: 1 } } }),
        P('Viola', 'alto', -3, 'r/e G3/e G3/e G3/e | Eb3/h | r/e F3/e F3/e F3/e | D3/h~ | D3/h', { sample: 'viola', marks: { 1: { dyn: 'ff' }, 4: { ferm: 1 }, 10: { ferm: 1 } } }),
        P('Cello', 'bass', -3, 'r/e G2/e G2/e G2/e | Eb2/h | r/e F2/e F2/e F2/e | D2/h~ | D2/h', { sample: 'cello', marks: { 1: { dyn: 'ff' }, 4: { ferm: 1 }, 10: { ferm: 1 } } }),
        P('Double bass', 'bass', -3, 'r/e G3/e G3/e G3/e | Eb3/h | r/e F3/e F3/e F3/e | D3/h~ | D3/h', { t: -12, sample: 'bass', short: 'Cb.', marks: { 1: { dyn: 'ff' }, 4: { ferm: 1 }, 10: { ferm: 1 } } })] },
    // Pachelbel's Canon for full strings: the quartet above plus a double bass doubling the cello an octave lower.
    strings: { name: 'Canon in D, for full string section', time: '4/4', bpm: 72, note: 'The quartet arrangement with the double basses added: they read the cello line and sound an octave lower.',
      parts: [] },
    // A brass chorale written for these lessons: four measures in B♭ major (concert pitch), I–V–vi–IV–I–V–I.
    brass: { name: 'Brass chorale in B♭', time: '4/4', bpm: 66, note: 'Written for these lessons. The trumpet and horn parts are transposing: what sounds is a whole step (trumpet) and a fifth (horn) below what is written.',
      parts: [P('Trumpet in B♭', 'treble', 0, 'E5/h D5/h | C5/h C5/h | E5/h D5/h | C5/w', { t: -2, sample: 'trumpet', short: 'Tpt.', marks: { 0: { dyn: 'mf' } } }),
        P('Horn in F', 'treble', -1, 'C5/h E5/h | D5/h D5/h | C5/h C5/h | C5/w', { t: -7, sample: 'horn', short: 'Hn.' }),
        P('Trombone', 'bass', -2, 'Bb3/h A3/h | Bb3/h Bb3/h | Bb3/h A3/h | Bb3/w', { sample: 'trombone', short: 'Tbn.' }),
        P('Tuba', 'bass', -2, 'Bb2/h F2/h | G2/h Eb2/h | F2/h F2/h | Bb1/w', { sample: 'tuba', short: 'Tba.', marks: { 7: { ferm: 1 } } })] },
  };
  // Measures 6–13: the motif handed from second violins to violas to first violins over a held C, then answered again.
  // Measures 59–66: the horn call that announces the second theme, then the theme itself in E♭ major.
  // Every part checked measure by measure against the Breitkopf & Härtel full score (ed. Clive Brown, 1995). First transcribed
  // from F. Schneider's piano-duet arrangement and a part-by-part MIDI transcription (Project Gutenberg #117).
  SCORES.fifthimit = { name: 'Beethoven: Symphony No. 5, measures 6–13', time: '2/4', bpm: 126, firstBar: 6,
    note: 'Quietly now (p): the motif enters in the second violins, then the violas, then the first violins, each entering higher than the last. Each holds its final note, and those notes (E♭, G, C) pile up into a C minor chord over the C that the cellos sustain. In measure 10 it starts again.',
    parts: [P('Violin I', 'treble', -3, 'r/h | r/h | r/e Eb5/e Eb5/e Eb5/e | C5/h~ | C5/q r/q | r/h | r/e F5/e F5/e F5/e | D5/h', { sample: 'violin', marks: { 3: { dyn: 'p' } } }),
      P('Violin II', 'treble', -3, 'r/e G4/e G4/e G4/e | Eb4/h~ | Eb4/h~ | Eb4/h~ | Eb4/e G4/e G4/e G4/e | D4/h~ | D4/h | G4/h', { sample: 'violin', marks: { 1: { dyn: 'p' } } }),
      P('Viola', 'alto', -3, 'r/h | r/e Ab4/e Ab4/e Ab4/e | G4/h~ | G4/h~ | G4 r | r/e Ab4/e Ab4/e Ab4/e | G4/h | D4/h', { sample: 'viola', marks: { 2: { dyn: 'p' } } }),
      P('Cello', 'bass', -3, 'r/h | C4/h~ | C4/h~ | C4/h~ | C4/h | B3/h~ | B3/h~ | B3/h', { sample: 'cello', marks: { 1: { dyn: 'p' } } }),
      P('Double bass', 'bass', -3, 'r/h | r/h | r/h | r/h | r/h | r/h | r/h | r/h', { t: -12, sample: 'bass', short: 'Cb.' })] };
  SCORES.fifththeme = { name: 'Beethoven: Symphony No. 5, measures 59–66', time: '2/4', bpm: 126, firstBar: 59,
    note: 'The horns alone, fortissimo, play the motif’s rhythm on new notes: the call that moves the music to E♭ major. Then the first violins sing the gentle second theme, and in measure 65 the cellos and basses mutter the motif underneath it. The horns are in E♭: they sound a major sixth below what is written.',
    parts: [P('Horns in E♭', 'treble', 0, 'r/e G5/e G5/e G5/e | C5/h | D5/h | G4/h~ | G4/h~ | G4/h~ | G4/h~ | G4/h', { t: -9, sample: 'horn', short: 'Cor.', marks: { 1: { dyn: 'ff', above: 'a 2' }, 4: { dyn: 'sf' }, 5: { dyn: 'sf' }, 6: { dyn: 'sf' } } }),
      P('Violin I', 'treble', -3, 'r/h | r/h | r/h | r/h | Bb4 Eb5 | D5 Eb5 | F5 C5 | C5 Bb4', { sample: 'violin', marks: { 4: { dyn: 'p', above: 'dolce' } } }),
      P('Violin II', 'treble', -3, 'r/h | r/h | r/h | r/h | G4/h | Ab4/h | Ab4/h | G4/h', { sample: 'violin', marks: { 4: { dyn: 'p' } } }),
      P('Viola', 'alto', -3, 'r/h | r/h | r/h | r/h | Eb4/h | F4/h | D4/h | Eb4/h', { sample: 'viola', marks: { 4: { dyn: 'p' } } }),
      P('Cello', 'bass', -3, 'r/h | r/h | r/h | r/h | r/h | r/h | r/e Bb2/e Bb2/e Bb2/e | Eb3 r', { sample: 'cello', marks: { 7: { dyn: 'p' } } }),
      P('Double bass', 'bass', -3, 'r/h | r/h | r/h | r/h | r/h | r/h | r/e Bb2/e Bb2/e Bb2/e | Eb3 r', { t: -12, sample: 'bass', short: 'Cb.', marks: { 7: { dyn: 'p' } } })] };
  SCORES.strings.parts = [...SCORES.quartet.parts, P('Double bass', 'bass', 2, SCORES.quartet.parts[3].str, { t: -12, sample: 'bass', short: 'Cb.' })];
  // The Fifth as it appears on the page of a full score: every instrument has a staff, and those not playing have rests.
  SCORES.fifthfull = { name: 'Beethoven: Symphony No. 5, measures 1–5 (full score page)', time: '2/4', bpm: 126, firstBar: 1,
    note: 'The page as a full score prints it: winds, brass and timpani are silent (rests) while clarinets and strings play. Horns in E♭ and trumpets in C, as Beethoven wrote them.',
    parts: [P('Flutes', 'treble', -3, 'r/h | r/h | r/h | r/h | r/h', { short: 'Fl.' }), P('Oboes', 'treble', -3, 'r/h | r/h | r/h | r/h | r/h', { short: 'Ob.' }), SCORES.fifth.parts[0],
      P('Bassoons', 'bass', -3, 'r/h | r/h | r/h | r/h | r/h', { short: 'Fg.' }), P('Horns in E♭', 'treble', 0, 'r/h | r/h | r/h | r/h | r/h', { short: 'Cor.' }), P('Trumpets in C', 'treble', 0, 'r/h | r/h | r/h | r/h | r/h', { short: 'Tr.' }),
      P('Timpani', 'bass', 0, 'r/h | r/h | r/h | r/h | r/h', { short: 'Timp.' }), ...SCORES.fifth.parts.slice(1)] };
  // Questions answered by clicking the page: a measure (mode 'bar') or a staff (mode 'staff'). answer = measure index from 0, or staff index.
  const POINT = {
    duet: [['bar', 'Click the measure where the melody has a dotted rhythm.', 3, 'Measure 4: a dotted quarter and an eighth.'], ['staff', 'Click the staff that has the melody.', 0, 'The upper staff; the bass moves in half notes underneath.']],
    quartet: [['staff', 'Click the staff written in alto clef.', 2, 'The viola.'], ['staff', 'Click the staff with the lowest line.', 3, 'The cello, in bass clef.'], ['bar', 'Click the measure whose first chord is B minor (bass note B).', 1, 'Measure 2: B in the cello, with D and F♯ above.'], ['staff', 'Click the part that was written for these lessons rather than by Pachelbel.', 2, 'The viola line.']],
    strings: [['staff', 'Click the staff that sounds an octave lower than written.', 4, 'The double bass.'], ['staff', 'Click the second violins.', 1, 'Second staff from the top.']],
    brass: [['staff', 'Click the staff that sounds a fifth lower than written.', 1, 'Horn in F.'], ['staff', 'Click the staff with no transposition and the lowest notes.', 3, 'The tuba sounds as written.'], ['bar', 'Click the measure with the final chord.', 3, 'Measure 4: the whole notes, with a fermata in the tuba.'], ['staff', 'Click the staff whose key signature shows the key the music actually sounds in, with the melody... no: click the trumpet part.', 0, 'The top staff.']],
    fifth: [['staff', 'Click the staff written in a different key signature from the strings.', 0, 'The clarinets in B♭: one flat, because they are written a whole step higher.'], ['staff', 'Click the staff in alto clef.', 3, 'The viola.'], ['bar', 'Click the measure with the first fermata.', 1, 'Measure 2: the held E♭.'], ['bar', 'Click the measure that is tied into the next one.', 3, 'Measure 4: the D tied into measure 5.'], ['staff', 'Click the staff that sounds an octave below what is written.', 5, 'The double bass.']],
    fifthfull: [['staff', 'Click the timpani.', 6, 'Below the brass and above the strings: timpani come after the brass in score order.'], ['staff', 'Click the bassoons.', 3, 'The lowest woodwind staff, after the clarinets.'], ['staff', 'Click the first staff of the brass section.', 4, 'Horns come first in the brass, above the trumpets.'], ['staff', 'Click the clarinets — the only woodwind playing.', 2, 'Third staff from the top.']],
  };
  POINT.fifthimit = [['staff', 'Click the staff where the motif enters first.', 1, 'The second violins, in measure 6.'], ['bar', 'Click the measure where the violas enter.', 1, 'Measure 7: the violas, on A♭.'], ['bar', 'Click the measure where the first violins enter.', 2, 'Measure 8, on E♭.'], ['staff', 'Click the instrument that holds one long note under the others.', 3, 'The cellos: a C held for four measures, then B♮.'], ['staff', 'Click the staff that is silent throughout.', 4, 'The double basses rest in these measures.']];
  POINT.fifththeme = [['staff', 'Click the instrument that plays the call announcing the second theme.', 0, 'The horns, alone, in measures 59–62.'], ['bar', 'Click the measure where the second theme begins.', 4, 'Measure 63, in the first violins.'], ['bar', 'Click the measure where the cellos and basses bring back the motif\'s rhythm.', 6, 'Measure 65: three eighth notes and a quarter, under the theme.'], ['staff', 'Click the staff that sounds a major sixth below what is written.', 0, 'The horns in E♭.'], ['staff', 'Click the staff with the melody of the second theme.', 1, 'The first violins.']];
  POINT.brass[3] = ['staff', 'Click the trumpet part.', 0, 'The top staff: trumpets are written above horns in a brass group of this kind.'];
  C.scores_point = POINT;
  // Turn an excerpt into what the score renderer and the player need.
  function build(key, only) {
    const sc = SCORES[key], [a, b] = sc.time.split('/').map(Number), barLen = (a * 4) / b;
    const parts = sc.parts.filter((p, k) => !only || only.includes(k));
    const staves = parts.map(p => { const ev = seq(p.str, { barLen }).filter(x => !x.bar).map((e, i) => ({ ...e, ...(p.marks[i] || {}) })); return { label: p.label, clef: p.clef, keySig: p.keySig, ev, t: p.t, sample: p.sample }; });
    const total = Math.max(...staves.map(t => t.ev.reduce((m, e) => Math.max(m, e.at + e.beats), 0))), bars = Math.round(total / barLen);
    return { key, name: sc.name, note: sc.note, time: sc.time, barLen, bars, bpm: sc.bpm, staves, total: bars * barLen, firstBar: sc.firstBar || 1 };
  }
  const draw = (key, o = {}) => { const b = build(key, o.only); return `<div class="scroll">${R.system({ staves: b.staves, from: 0, to: b.total, barLen: b.barLen, time: b.time, ppb: o.ppb || (b.barLen === 2 ? 74 : 46), firstBar: b.firstBar })}</div>`; };
  // The notes of an excerpt at the pitch they sound, each part with its own instrument.
  const notesOf = (sc, beats = sc.total, vol = 0.2) => sc.staves.flatMap(t => t.ev.filter(e => !e.rest && !e.tied && e.at < beats - 1e-6).map(e => ({ midi: e.midi + (t.t || 0), at: e.at, len: Math.min(e.hold || e.beats, beats - e.at), fixed: true, sample: t.sample, voice: 'bowed', vol })));
  C.scores = { build, draw, notes: notesOf, list: SCORES, point: POINT };
  // an excerpt on a Learn page, with a button to hear it (all of it, or only some staves)
  const scoreBtn = (key, label, only) => `<button type="button" class="btn ghost small hear" data-score="${key}"${only ? ` data-only="${only.join(' ')}"` : ''}>▶ ${label}</button>`;
  const score = (key, o = {}) => `<div class="hs">${draw(key, o)}<p class="hsay">${scoreBtn(key, 'Hear it', o.only)} <span>${o.say || SCORES[key].note}</span></p></div>`;
  const pointQ = (key, n = 3) => ({ kind: 'scoreq', score: key, qs: pick(POINT[key], Math.min(n, POINT[key].length)), title: `Find it on the page: ${SCORES[key].name}`, prompt: 'Each question asks you to click a measure or a staff of the score.' });
  const follow = (key, title, rounds) => ({ kind: 'follow', score: key, rounds: rounds || 3, title: title || `Follow the score: ${SCORES[key].name}`,
    prompt: 'Press Play and follow the score with your eyes — a line moves across it in time. The music will stop somewhere before the end: click the measure where it stopped. Use “Hear it all” first as often as you like.' });

  const L = d => add({ ...d, track: 'reading', level: 'Advanced',
    practice: () => shuffle([...d.pool(), ...(d.gen ? d.gen(6) : [])]).concat(d.ear ? many(2, ...d.ear) : [], d.extra ? d.extra() : []),
    test: () => shuffle([...pick(d.pool(), d.gen ? 6 : 8), ...(d.gen ? d.gen(3) : [])]).concat(d.ear ? many(1, ...d.ear) : [], d.extra ? d.extra().slice(0, 1) : []) });
  const many = (n, ...fns) => Array.from({ length: n }, (_, i) => fns[i % fns.length]());

  // ===== 14 =====
  L({ id: 'reading-14', title: 'Shorter Notes, Double Dots and Tuplets', goal: 'Read thirty-second notes, double-dotted notes and any tuplet, and hear how each one fills the beat.',
    video: 'thirty second notes double dotted notes tuplets explained music theory',
    warm: `<p>You can read down to sixteenth notes. Fast orchestral music goes one step further, and slow music stretches notes in ways a single dot cannot. Say the note-value chain aloud: whole, half, quarter, eighth, sixteenth — each half the one before.</p>`,
    aims: ['carry the chain of note values on to thirty-second notes', 'work out a double-dotted note', 'play any tuplet by feeling the space it fills, not by arithmetic'],
    learn: [
      { h: 'Thirty-second notes', body: () => `<p>A <b>thirty-second note</b> has three flags (or three beams) and lasts half a sixteenth: <b>eight of them fill one quarter-note beat</b>. They look alarming but are often played no faster than ordinary sixteenths, because they appear mostly in slow movements, where the beat itself is long.</p>${fig({ notes: [N('B4', 'q', { label: '1 beat' }), N('B4', 'e', { label: '½' }), N('B4', 's', { label: '¼' }), N('B4', 'z', { label: '⅛' })], gap: 60 }, 'Quarter, eighth, sixteenth, thirty-second: each flag halves the length.')}${rhythm('x x/e x/e x/s x/s x/s x/s x/z x/z x/z x/z x/z x/z x/z x/z', { bpm: 40, gapPx: 30, label: 'One beat at a time: 1, 2, 4, then 8 notes', say: 'Four slow clicks. The number of notes inside each beat doubles every time.' })}` },
      { h: 'How to count them', body: () => `${steps(['Set the metronome to click <b>eighth notes</b> instead of quarters. Now a thirty-second is only a quarter of a click, just like a sixteenth in ordinary time.', 'Look at the beams. The outer beam holds one beat together; the inner ones show the subdivisions.', 'When it is even, go back to quarter-note clicks and keep the same finger speed.'])}` },
      { h: 'The double dot', body: () => `<p>One dot adds half the note's value. A <b>second dot adds half of what the first dot added</b>. So a double-dotted quarter is 1 + ½ + ¼ = <b>1¾ beats</b>, nearly always followed by a single sixteenth to complete two beats. A double-dotted half note is 2 + 1 + ½ = 3½ beats.</p>${fig({ time: '2/4', notes: [N('B4', 'q..', { label: '1¾' }), N('B4', 's', { label: '¼' })], gap: 70 })}
        ${rhythm('x/q. x/e x/q. x/e', { bpm: 56, label: 'Single dots', say: 'Long, short: the short note is on the “&”.' })}${rhythm('x/q.. x/s x/q.. x/s', { bpm: 56, label: 'Double dots', say: 'The short note is later and shorter: it snaps into the next beat. This is the sound of a stately French overture.' })}` },
      { h: 'Tuplets', body: () => `<p>A triplet puts three even notes in the time of two. The same idea works with any number, written over the group:</p>${table(['Name', 'Means', 'Found in'], [['Duplet', '2 in the time of 3', 'compound time'], ['Triplet', '3 in the time of 2', 'simple time'], ['Quadruplet', '4 in the time of 3', 'compound time'], ['Quintuplet', '5 in the time of 4', 'simple time'], ['Sextuplet', '6 in the time of 4', 'simple time'], ['Septuplet', '7 in the time of 4', 'simple time']])}
        <p>You do not need arithmetic. Find the beat where the group starts and the beat where it ends, then place that many <b>even</b> notes between. A word helps: “u-ni-ver-si-ty” for five.</p>${rhythm('x x/s5 x/s5 x/s5 x/s5 x/s5 x x/s x/s x/s x/s', { bpm: 54, gapPx: 34, label: 'Five on beat 2, four on beat 4', say: 'Both groups fill exactly one click.' })}` },
    ],
    slips: [['rush because the page looks black', 'Check the tempo mark first. In a slow movement these notes are unhurried.'], ['play a quintuplet as 3 + 2', 'All five are equal. Accent only the first.'], ['treat the second dot as decoration', 'It adds a further quarter of the note\'s basic length.']],
    words: [['Thirty-second note', 'an eighth of a beat (British: demisemiquaver)'], ['Double-dotted note', 'a note lengthened by three quarters of its value'], ['Tuplet', 'any group squeezed or stretched into a space it does not normally fill']],
    recap: ['Three flags: eight to a beat.', 'Second dot = half of the first dot.', 'Tuplets are even notes between two beats you already feel.'],
    check: () => [q('A double-dotted half note is followed by one note that completes four beats. That note is…', 'an eighth note', ['a quarter note', 'a sixteenth note', 'a half note'], '3½ + ½ = 4.'), EAR.pickRhythm({ level: 4 }), q('Six even notes in the time of four are a…', 'sextuplet', ['triplet', 'quintuplet', 'duplet'], 'Like two triplets side by side.')],
    ear: [() => EAR.pickRhythm({ level: 4 })],
    pool: () => [
      q('How many thirty-second notes fill one quarter-note beat?', '8', ['4', '16', '6'], 'Two per sixteenth, four sixteenths per beat.'),
      q('How many flags does a thirty-second note have?', 'Three', ['Two', 'Four', 'One'], 'Eighth one, sixteenth two, thirty-second three.'),
      q('A double-dotted quarter note lasts…', '1¾ beats', ['1½ beats', '2 beats', '1¼ beats'], '1 + ½ + ¼.'),
      q('What does the second dot add?', 'Half of what the first dot added', ['Another half of the note', 'A full beat', 'Nothing — it is decoration'], 'Each dot is half the one before.'),
      q('A quintuplet is…', 'Five even notes in the time of four', ['Five notes in the time of five', 'Four notes in the time of five', 'Five beats in a measure'], 'The number over the group says how many share the space.'),
      q('A double-dotted half note lasts…', '3½ beats', ['3 beats', '3¾ beats', '2½ beats'], '2 + 1 + ½.'),
      q('Which note is this?', 'A thirty-second note', ['A sixteenth note', 'An eighth note', 'A sixty-fourth note'], 'Three flags.', S({ notes: [N('B4', 'z')], width: 150 })),
      q('In a sextuplet, six notes take the time of…', 'Four of the same kind', ['Six of the same kind', 'Three of the same kind', 'Eight of the same kind'], 'Like two triplets side by side.'),
    ], gen: n => many(n, () => C.beatsQ(rnd(['s', 'e', 'q.', 'h.']))) });

  // ===== 15 =====
  L({ id: 'reading-15', title: 'Double Sharps, Double Flats and How Accidentals Behave', goal: 'Read double accidentals and know exactly how long any accidental lasts.',
    video: 'double sharps double flats courtesy accidentals rules music theory',
    warm: `<p>In C♯ minor the seventh note is B, and raising it gives B♯. In G♯ minor the seventh note is already F♯ — so what do you write when that is raised?</p>`,
    aims: ['read a double sharp and a double flat, and say why they exist', 'apply the four rules for how long an accidental lasts', 'recognize a courtesy accidental and not be thrown by it'],
    learn: [
      { h: 'Double sharps and double flats', body: () => `<p>A <b>double sharp</b> (written as a small ×) raises a note <b>two</b> half steps; a <b>double flat</b> (♭♭) lowers it two. So F double-sharp sounds the same as G, and B double-flat the same as A.</p>${fig({ notes: [N('F#4', 'w', { label: 'F♯' }), N('Fx4', 'w', { label: 'F double-sharp' }), N('Bb4', 'w', { label: 'B♭' }), N('Bbb4', 'w', { label: 'B double-flat' })], gap: 86 })}
        ${compare([['F♯, then F double-sharp', 'F#4 G4', 'Up a half step: the second sounds like G.'], ['B♭, then B double-flat', 'Bb4 A4', 'Down a half step: the second sounds like A.']])}` },
      { h: 'Why not just write G?', body: () => `<p>Because spelling carries meaning. A scale uses each letter once, and the raised 7th leads up to home from the letter below it. In G♯ minor, home is G♯, so the note below must be some kind of F. Written as G, the page would show G, then G♯: two notes on one line that look like a repeat, not a step.</p><p>It is the same reason “their” and “there” are spelled differently although they sound alike.</p>${steps(['See a double sharp? Find the plain letter first: F.', 'Up a half step: F♯. Up another: that is the key.', 'Read the <i>line</i> as usual: it moves by step, as it looks.'])}` },
      { h: 'How long an accidental lasts', body: () => `<ol><li>It applies to <b>that line or space only</b>, not to the same letter in another octave.</li><li>It lasts <b>until the next bar line</b>.</li><li>A note <b>tied</b> across a bar line keeps its accidental for as long as it is held; the next new note of that pitch does not.</li><li>A <b>natural</b> cancels a sharp or flat, including one from the key signature, for the rest of that measure.</li></ol>${tune('F#4 F4/h. | F4 Fn4/h.', { sounds: 'F#4 F#4/h. | F4 F4/h.', labels: 'F♯ still F F♮', carried: [2], gapPx: 58, bpm: 80, label: 'Listen', say: 'First bar: both notes are F♯. Second bar: both are plain F; the printed natural only makes sure.' })}` },
      { h: 'Courtesy accidentals', body: () => `<p>Editors often print a reminder, a <b>courtesy</b> (or cautionary) accidental, sometimes in parentheses, in the measure after a note was altered or in another octave. The rules already say the same thing. It changes nothing; it is there to stop a mistake.</p>` },
    ],
    slips: [['read × as “multiply” or “leave out”', 'It is a sharp and another sharp: up a whole step.'], ['carry a sharp into the next measure', 'Only a tie can do that.'], ['wonder what a bracketed natural changes', 'Nothing. It is a reminder.']],
    words: [['Double sharp', 'raises a note two half steps'], ['Double flat', 'lowers a note two half steps'], ['Courtesy accidental', 'a printed reminder that changes nothing']],
    recap: ['× up two half steps, ♭♭ down two.', 'Spelling shows direction and scale, not only sound.', 'One line, one measure, unless tied.'],
    check: () => [q('C double-sharp sounds the same as…', 'D', ['C♯', 'D♯', 'B'], 'Two half steps above C.'), q('Measure 1 has a B♭ (with an accidental), tied into measure 2. The next new B in measure 2 is…', 'B natural', ['B♭', 'B double-flat', 'silent'], 'The tie carries only the held note.'), EAR.interval({ set: ['Minor 2nd', 'Major 2nd'] })],
    ear: [() => EAR.interval({ set: ['Minor 2nd', 'Major 2nd', 'Minor 3rd'] })],
    pool: () => [
      q('A double sharp raises a note by…', 'Two half steps', ['One half step', 'Three half steps', 'An octave'], 'A whole step.'),
      q('F double-sharp sounds the same as…', 'G', ['F♯', 'G♯', 'E'], 'Two half steps above F.'),
      q('B double-flat sounds the same as…', 'A', ['B♭', 'A♭', 'C'], 'Two half steps below B.'),
      q('How long does an accidental last?', 'Until the next bar line', ['For that note only', 'Until the end of the piece', 'For two measures'], 'Then the key signature takes over again.'),
      q('Does a sharp on the F in the first space also sharpen the F on the top line?', 'No — only that line or space', ['Yes, every F', 'Only in bass clef', 'Only if it is tied'], 'Each octave needs its own accidental.'),
      q('A courtesy accidental…', 'Is only a reminder and changes nothing', ['Raises the note twice', 'Lasts for the whole piece', 'Cancels the key signature'], 'It confirms what the rules already say.'),
      q('Why do double sharps exist?', 'So every scale can use each letter name once', ['To make music louder', 'Because some notes are missing from the piano', 'For decoration'], 'The raised seventh of G♯ minor has to be an F of some kind.'),
      q('Which accidental is this?', 'A double sharp', ['A sharp', 'A natural', 'A double flat'], 'A small × before the note.', S({ notes: [N('Fx4', 'w')], width: 150 })),
      q('A note with an accidental is tied over the bar line. In the new measure, the tied note is…', 'Still altered', ['Back to the key signature', 'A natural', 'Silent'], 'The tie carries the accidental across; later notes in that measure need a new one.'),
    ] });

  // ===== 16 =====
  L({ id: 'reading-16', title: 'Cut Time, Feeling the Beat and Changing Meter', goal: 'Read 2/2, 3/8, 5/4, 7/8 and other meters, and follow changes of time signature and tempo.',
    video: 'cut time alla breve 2/2 explained changing time signatures tempo changes',
    warm: `<p>Tap four steady beats, then keep the same speed of notes but tap only on 1 and 3. The music has not changed; the <b>beat</b> has. Choosing which note is the beat is what a time signature really does.</p>`,
    aims: ['read meters whose beat is a half note or an eighth note', 'count irregular meters such as 5/4 and 7/8 by grouping them', 'follow changes of meter and speed without losing your place'],
    learn: [
      { h: 'Any note can be the beat', body: () => `<p>The bottom number names the note you count. Until now it has usually been a quarter note, but it need not be. (In 6/8, 9/8 and 12/8 three of them make one beat, a dotted quarter.)</p>${table(['Sign', 'The beat is', 'Beats', 'Often used for'], [['2/2 or ₵', 'a half note', '2', 'marches, fast classical movements'], ['3/2', 'a half note', '3', 'hymns, slow Baroque pieces'], ['4/2', 'a half note', '4', 'church music'], ['3/8', 'an eighth note', '3', 'quick dances, “Für Elise”']])}` },
      { h: 'Cut time', body: () => `<p><b>2/2</b>, also written as a C with a line through it and called <b>cut time</b> or <i>alla breve</i>, looks just like 4/4 on the page. The difference is in the body: two beats to a measure, not four, so the music moves on lightly.</p>${fig({ time: '2/2', notes: [N('G4', 'h', { label: '1' }), N('B4', 'h', { label: '2' }), { bar: true }, N('A4', 'q', { label: '1' }), N('B4', 'q', { label: '&' }), N('C5', 'h', { label: '2' })], gap: 56 })}<p>To switch from 4/4 to cut time, keep the notes at the same speed and halve your foot-taps.</p>` },
      { h: 'Irregular meters: 5 and 7', body: () => `<p>Some measures have a number of beats that will not divide evenly. The secret is to <b>add twos and threes</b>. 5/4 is 3 + 2 or 2 + 3; 7/8 is most often 2 + 2 + 3. The beams, or accents, show which.</p>${rhythm('x x x x x', { time: '5/4', bpm: 120, label: '5/4 as 3 + 2', say: 'Say <b>ONE</b> two three <b>ONE</b> two. “Take Five” and the second movement of Tchaikovsky\'s Sixth Symphony are in five.' })}${rhythm('x/e x/e x/e x/e x/e x/e x/e', { time: '7/8', bpm: 100, beam: [1, 1, 1.5], label: '7/8 as 2 + 2 + 3', say: 'Say <b>ONE</b> two <b>ONE</b> two <b>ONE</b> two three. The last beat is longer: it has a limp, and that is its charm.' })}` },
      { h: 'Felt in one', body: () => `<p>Fast music is often counted with fewer beats than the time signature shows. The first movement of Beethoven's Fifth is in <b>2/4</b> but so fast that conductors beat <b>one to a measure</b>; a fast 3/4 scherzo is in one as well. The clue is the tempo marking, not the time signature: <i>Allegro con brio</i>, <i>Presto</i>, or a metronome mark given for a whole measure.</p>` },
      { h: 'When the meter or tempo changes', body: () => `<p>A new time signature can appear at any bar line and stays until the next one. Unless you are told otherwise, the <i>shortest common note</i> (usually the eighth) keeps its speed across the change. Tempo changes are written in words above the staff:</p>${table(['Word', 'Means'], [['rit. / rall.', 'gradually slower'], ['accel.', 'gradually faster'], ['a tempo', 'back to the speed before'], ['Tempo primo (Tempo I)', 'back to the speed of the beginning'], ['più mosso / meno mosso', 'more motion / less motion: faster / slower, at once'], ['L\'istesso tempo', 'the beat stays the same across a change of meter'], ['rubato', 'with some freedom, pushing on and holding back'], ['attacca', 'go straight on to the next movement without a break']])}` },
    ],
    slips: [['beat cut time in four', 'Two taps to a measure. If it feels rushed, check that you have halved the taps and not doubled the notes.'], ['make 7/8 even by stretching a beat', 'Keep every eighth note equal; let the <i>beats</i> be unequal, 2 + 2 + 3.'], ['treat “a tempo” as a speed', 'It means “the speed you were at before.”']],
    words: [['Cut time (alla breve)', '2/2: two half-note beats in a measure'], ['Irregular meter', 'a meter such as 5/4 or 7/8, made of twos and threes'], ['Rubato', 'flexible time, for expression'], ['Attacca', 'go on without a break']],
    recap: ['Bottom number = the note you count: 2 is a half note, 8 an eighth. In 6/8, 9/8 and 12/8 the beat is three of them.', 'Fives and sevens are twos and threes added together.', 'How a measure <i>feels</i> depends on the tempo as well as the sign.'],
    check: () => [q('7/8 is most easily counted as…', '2 + 2 + 3', ['7 equal beats, always', '4 + 4', '3 + 3 + 3'], 'Groups of two and three.'), q('How many quarter notes fill a measure of 3/2?', '6', ['3', '2', '4'], 'Three half-note beats, two quarters in each.'), EAR.metre(), EAR.feature({ kinds: ['speed'] })],
    ear: [() => EAR.metre(), () => EAR.feature({ kinds: ['speed'] })],
    pool: () => [
      q('In 2/2 (cut time), which note gets the beat?', 'The half note', ['The quarter note', 'The whole note', 'The eighth note'], 'Two half-note beats in a measure.'),
      q('Cut time is also called…', 'Alla breve', ['Common time', 'Compound time', 'Rubato'], 'Common time is 4/4.'),
      q('“A tempo” means…', 'Return to the earlier speed', ['Slow down', 'Speed up', 'Hold the note'], 'After a rit. or accel.'),
      q('“Attacca” at the end of a movement means…', 'Go straight on without a pause', ['Repeat the movement', 'Play loudly', 'Stop'], 'Beethoven\'s Fifth joins its third and fourth movements this way.'),
      q('“Più mosso” means…', 'More motion — faster', ['Less motion — slower', 'Louder', 'Smoother'], 'Meno mosso is the opposite.'),
      q('A fast 2/4 movement “felt in one” has how many beats per measure for the listener?', 'One', ['Two', 'Four', 'Eight'], 'Each measure is a single pulse.'),
      q('A new time signature in the middle of a piece lasts…', 'Until another one replaces it', ['For one measure', 'For that line only', 'Until the next rest'], 'Like a key signature.'),
      q('“Accelerando” means…', 'Gradually faster', ['Gradually slower', 'Suddenly loud', 'Accented'], 'Abbreviated accel.'),
    ], gen: n => many(n, () => C.beatsQ(rnd(['w', 'h', 'h.', 'q']))) });

  // ===== 17 =====
  L({ id: 'reading-17', title: 'Ornaments and Shorthand', goal: 'Recognize trills, turns, mordents, grace notes, tremolo, octave signs and the abbreviations that save space in a part.',
    video: 'music ornaments explained trill grace note tremolo 8va multi measure rest',
    warm: `<p>Composers and copyists dislike writing the same thing twice. Much of what looks mysterious on an orchestral page is shorthand for something you can already read.</p>`,
    aims: ['know what each common ornament asks you to play, and hear it', 'tell the two kinds of small note apart', 'read the abbreviations for repeated notes, repeated measures and long rests'],
    learn: [
      { h: 'Ornaments: small notes with a sign', body: () => `<p>An <b>ornament</b> decorates a note without changing the beat. Each sign stands for a short pattern around the written note. Here the written note is always C.</p>
        ${compare([['Trill (tr)', 'D5 C5 D5 C5 D5 C5 D5 C5', 'Rapid alternation with the note above. In Baroque music it usually begins on the upper note; from the Romantic period on, usually on the written one.', 0.11], ['Upper mordent', 'C5 D5 C5', 'The note, the one above, the note: a quick flick. The sign is a short zigzag.', 0.11], ['Lower mordent', 'C5 B4 C5', 'The same with the note below. The zigzag has a line through it.', 0.11], ['Turn', 'D5 C5 B4 C5', 'Above, the note, below, the note: once round. The sign is an S lying on its side.', 0.13]])}
        ${fig({ notes: [N('D5', 'h', { above: 'tr', label: 'trill' }), N('C5', 'q', { grace: 'D5', label: 'grace note' }), N('B4', 'q', { ferm: 1, label: 'fermata' })], gap: 86 })}` },
      { h: 'Two kinds of small note', body: () => `<ul><li>With a <b>slash</b> through its stem it is an <b>acciaccatura</b>, usually called a <b>grace note</b>: crushed in as quickly as possible just before the main note.</li><li><b>Without</b> a slash it is an <b>appoggiatura</b>, a leaning note: it takes real time from the main note, often half of it, and is played with a little weight.</li></ul>${compare([['Grace note, then C', 'D5 C5', 'So quick that you hear one note with a click on the front.', 0.09], ['Appoggiatura, then C', 'D5 C5', 'Two equal notes; the first leans, the second gives way.', 0.6]])}` },
      { h: 'Tremolo and repeated notes', body: () => `<p>Slashes through a note's stem mean “repeat this note”: one slash = eighth notes, two = sixteenths, three = thirty-seconds, or simply “as fast as possible” — a <b>tremolo</b>, the shimmering string sound. A slash with two dots filling a measure means <b>repeat the previous measure</b>.</p>${fig({ notes: [N('G4', 'h', { trem: 3, label: 'tremolo' }), { bar: true }, { rest: true, simile: true, label: 'repeat the measure' }], gap: 96 })}` },
      { h: 'Octave signs and long rests', body: () => `<ul><li><b>8va</b> with a dotted line above the staff: play an octave higher than written, until the line ends (<i>loco</i> = back to normal). <b>8vb</b> below: an octave lower.</li><li>A <b>multi-bar rest</b> — a thick bar with a number — tells an orchestral player to count that many measures of silence. Count “<b>1</b> 2 3 4, <b>2</b> 2 3 4, <b>3</b> 2 3 4…,” changing the first number each measure.</li><li><b>Cue notes</b>: small notes showing what another instrument plays just before your entry.</li></ul>${fig({ notes: [{ rest: true, multirest: 12, label: '12 measures rest' }, { bar: true }, N('C5', 'q', { above: '8va', label: 'sounds C6' })], gap: 100 })}` },
    ],
    slips: [['add time for an ornament', 'It borrows its time from the note it decorates. The beat does not wait.'], ['play every small note quickly', 'Look for the slash. Without one, lean on it.'], ['count a long rest as one lump', 'Number the measures as they pass.']],
    words: [['Trill', 'rapid alternation with the note above'], ['Mordent', 'one quick flick to a neighbor and back'], ['Turn', 'four notes that circle the written one'], ['Acciaccatura', 'a crushed grace note, with a slash'], ['Appoggiatura', 'a leaning note, without a slash, that takes real time'], ['Tremolo', 'very fast repetition']],
    recap: ['Ornaments circle or flick around the written note, inside its own time.', 'Slash = crushed. No slash = leaning.', 'Slashes on a stem repeat the note; a slash with two dots repeats the measure.'],
    check: () => [q('A small note without a slash, before a half note, usually lasts…', 'about half of the main note', ['no time at all', 'longer than the main note', 'exactly one measure'], 'It is an appoggiatura.'), q('Written C, played D–C–B–C. The ornament is a…', 'turn', ['trill', 'mordent', 'tremolo'], 'Above, note, below, note.'), EAR.contour()],
    pool: () => [
      q('<i>tr</i> above a note means…', 'Trill: alternate quickly with the note above', ['Play three times', 'Turn the page', 'Triplet'], 'A rapid alternation.'),
      q('A grace note…', 'Is played very quickly and takes no counted time', ['Lasts a full beat', 'Is optional', 'Is played an octave higher'], 'It is crushed in just before the main note.'),
      q('Three slashes through a stem usually mean…', 'Tremolo: repeat the note as fast as possible', ['Play three notes', 'A triplet', 'Three beats rest'], 'The shimmering string effect.'),
      q('“8va” above the staff means…', 'Play an octave higher than written', ['Play eight times', 'Play an octave lower', 'Eight measures rest'], 'Ottava.'),
      q('A thick bar with “12” above it means…', 'Rest for 12 measures', ['Play 12 notes', 'Repeat 12 times', 'Measure number 12'], 'A multi-bar rest.'),
      q('“Loco” after an 8va passage means…', 'Back to the written octave', ['Play crazily', 'Slow down', 'Repeat'], 'Italian for “in place.”'),
      q('What is this sign?', 'Repeat the previous measure', ['A rest of one measure', 'A tremolo', 'The end of the piece'], 'A slash with two dots.', S({ notes: [{ rest: true, simile: true }], width: 150 })),
      q('Cue notes in an orchestral part are…', 'Small notes showing another instrument\'s line before your entry', ['Notes you must play softly', 'Optional ornaments', 'Mistakes left by the copyist'], 'They help you come in after a long rest.'),
      q('What does this sign tell the player to do?', 'Hold the note longer than written', ['Play it short', 'Repeat it', 'Play it an octave higher'], 'A fermata.', S({ notes: [N('B4', 'h', { ferm: 1 })], width: 150 })),
    ] });

  // ===== 18 =====
  L({ id: 'reading-18', title: 'The Language of the Score', goal: 'Understand the Italian (and a little German and French) that tells players how to play.',
    video: 'italian musical terms dynamics tempo markings explained sforzando',
    warm: `<p>The first page of Beethoven's Fifth says <i>Allegro con brio</i> at the top and <i>ff</i> under the first note. Before a sound is heard, you already know the speed, the character and the volume.</p>`,
    aims: ['read dynamics beyond <i>p</i> and <i>f</i>', 'build the meaning of a tempo marking from its parts', 'follow the instructions written for particular instruments'],
    learn: [
      { h: 'Beyond p and f', body: () => `${table(['Sign', 'Means'], [['<i>sf</i>, <i>sfz</i>', 'sforzando: a sudden strong accent on that note'], ['<i>ffz</i>', 'the same, stronger: a very forceful accent'], ['<i>fp</i>', 'loud, then immediately soft'], ['<i>fff</i>, <i>ppp</i>', 'as loud as possible; as soft as possible'], ['<i>cresc. poco a poco</i>', 'grow louder little by little'], ['<i>dim.</i>, <i>decresc.</i>', 'gradually softer'], ['<i>morendo</i>', 'dying away'], ['<i>sempre</i>', 'always (sempre f = keep it loud)'], ['<i>subito</i>', 'suddenly (subito p = suddenly soft)']])}
        ${fig({ notes: [N('G4', 'q', { dyn: 'p' }), N('A4'), N('B4', 'q', { dyn: 'sf', accent: 1 }), N('C5', 'q', { dyn: 'fp' })], gap: 64 })}${fig({ notes: [N('C4', 'q', { hair: 'cresc-start', slur: 'start' }), N('D4'), N('E4'), N('F4', 'q', { hair: 'end' }), N('G4', 'h', { slur: 'end', dyn: 'f' })], gap: 58 }, 'A slur over five notes, with a crescendo hairpin (gradually louder) underneath.')}` },
      { h: 'Tempo and character', body: () => `<p>From slow to fast: <b>Largo, Adagio, Andante, Moderato, Allegretto, Allegro, Vivace, Presto</b>. A second word shapes the character. Learn the small words and you can read almost any marking:</p>${table(['Little words', 'Meaning'], [['con', 'with (con brio, with vigor; con moto, with movement; con fuoco, with fire)'], ['ma non troppo', 'but not too much'], ['molto, assai', 'very'], ['poco, un poco', 'a little'], ['più, meno', 'more, less'], ['quasi', 'almost, as if'], ['senza', 'without']])}
        <p>Character words: <i>dolce</i> (sweetly), <i>espressivo</i> (with expression), <i>cantabile</i> (singing), <i>maestoso</i> (majestic), <i>giocoso</i> (playful), <i>agitato</i> (restless), <i>tranquillo</i> (calm), <i>leggiero</i> (light), <i>pesante</i> (heavy).</p>
        <p><b>Worked example.</b> <i>Allegro ma non troppo, un poco maestoso</i>, the opening of Beethoven's Ninth: fast – but not too much – a little – majestic.</p>` },
      { h: 'Instructions to the players', body: () => `${table(['Marking', 'Means'], [['pizz. / arco', 'strings: pluck / go back to the bow'], ['div. / unis.', 'a section divides into two or more lines / plays together again'], ['a 2', 'both players of a wind pair play the same line'], ['1. / 2. / solo', 'only the first player / only the second / one player alone'], ['con sord. / senza sord.', 'with mute / without mute'], ['con ped. / una corda / tre corde', 'piano: with the right pedal / left pedal down / left pedal up'], ['tutti', 'everyone'], ['tacet', 'silent for the whole movement or section']])}` },
      { h: 'A little German and French', body: () => `${table(['German', '', 'French', ''], [['langsam', 'slow', 'lent', 'slow'], ['mäßig', 'moderate', 'modéré', 'moderate'], ['bewegt', 'moving along', 'animé', 'lively'], ['schnell', 'fast', 'vite', 'fast'], ['sehr', 'very', 'très', 'very'], ['etwas', 'somewhat', 'un peu', 'a little'], ['immer', 'always', 'toujours', 'always'], ['mit / ohne', 'with / without', 'avec / sans', 'with / without']])}` },
    ],
    slips: [['read <i>sf</i> as “keep it loud”', 'It is one accent. The dynamic before it continues.'], ['take <i>Andante</i> for “slow”', 'It means going, walking. It should not drag.'], ['take <i>assai</i> for “enough”', 'In a tempo marking it means “very”: <i>Allegro assai</i> is very fast.']],
    words: [['Sforzando (sf, sfz)', 'a sudden accent on one note'], ['Pizzicato / arco', 'plucked / with the bow'], ['Tutti', 'everyone'], ['Sempre', 'always'], ['Subito', 'suddenly']],
    recap: ['Speed word + small words + character word: read a marking piece by piece.', 'An accent belongs to a note; a dynamic lasts until the next one.', 'Players\' instructions apply until canceled: pizz. until arco.'],
    check: () => [EAR.feature({ kinds: ['loud'] }), q('“Andante con moto” means…', 'at a walking pace, with movement', ['slow and sad', 'very fast', 'walking, but quieter'], 'con moto = with motion.'), EAR.feature({ kinds: ['swell'] }), q('“senza sord.” tells a violinist to…', 'take the mute off', ['put the mute on', 'pluck', 'play louder'], 'senza = without.')],
    ear: [() => EAR.feature()],
    pool: () => [
      q('<i>sf</i> or <i>sfz</i> means…', 'A sudden strong accent', ['Gradually softer', 'Very soft', 'Smoothly'], 'Sforzando.'),
      q('<i>fp</i> means…', 'Loud, then immediately soft', ['Fairly soft', 'Fast and playful', 'Very loud'], 'Forte-piano.'),
      q('“Allegro con brio” means…', 'Fast, with vigor', ['Slow and sad', 'At a walking pace', 'Fast but quiet'], 'The marking of the Fifth\'s first movement.'),
      q('“pizz.” in a string part means…', 'Pluck the string', ['Use the bow', 'Play very softly', 'Use a mute'], 'Arco cancels it.'),
      q('“a 2” in a wind part means…', 'Both players play the same line', ['Play twice', 'Two measures rest', 'The second player only'], 'A due.'),
      q('“div.” means…', 'The section divides into two or more lines', ['Play divinely', 'Gradually softer', 'Detached'], 'Unis. brings them back together.'),
      q('“Ma non troppo” means…', 'But not too much', ['Much more', 'Without the bow', 'Very slowly'], 'Allegro ma non troppo: fast, but not too fast.'),
      q('Which is the slowest tempo?', 'Largo', ['Andante', 'Allegretto', 'Vivace'], 'Largo, Adagio, Andante, Moderato, Allegro, Presto.'),
      q('“Con sord.” means…', 'With a mute', ['With sorrow', 'With the bow', 'With vibrato'], 'Con sordino.'),
      q('“Subito piano” means…', 'Suddenly soft', ['Always soft', 'Gradually soft', 'Very soft'], 'Subito = suddenly.'),
      q('“Tacet” in a part means…', 'Do not play', ['Play tactfully', 'Keep the beat', 'Play together'], 'The player is silent for that movement or section.'),
    ] });

  // ===== 19 =====
  L({ id: 'reading-19', title: 'Two Lines at Once', goal: 'Read two voices on one staff, follow two staves together, and hear each line separately.',
    video: 'how to read two voices on one staff stems up stems down grand staff reading',
    warm: `<p>Until now you have read one line at a time. A score asks your eyes to move <b>down</b> as well as across. Start small: two lines.</p>`,
    aims: ['tell two voices apart when they share a staff', 'read two staves in vertical sweeps', 'follow the lower line by ear while the upper one plays'],
    learn: [
      { h: 'Two voices on one staff', body: () => `<p>When two players share a staff — the two flutes, the two horns — their lines are told apart by the <b>stems</b>: the upper voice has stems <b>up</b>, the lower voice stems <b>down</b>, whatever the pitch. Each voice has its own rests and must add up to a full measure by itself.</p><div class="scroll">${R.system({ staves: [{ label: 'Flutes 1, 2', clef: 'treble', keySig: 0, ev: seq('E5/h D5/h | C5/w', { barLen: 4 }).filter(x => !x.bar), ev2: seq('C5 B4 A4 B4 | G4/w', { barLen: 4 }).filter(x => !x.bar) }], from: 0, to: 8, barLen: 4, time: '4/4', ppb: 52 })}</div><p class="muted">Stems up: flute 1. Stems down: flute 2.</p>${compare([['Flute 1 alone', 'E5 D5 C5', 'Three long notes stepping down.', 1], ['Flute 2 alone', 'C5 B4 A4 B4 G4', 'More movement, underneath.', 0.55]])}` },
      { h: 'Two staves', body: () => `<p>Notes lined up <b>vertically</b> sound at the same moment. Read a two-staff system in sweeps: glance down a beat, then move on. Do not read one line to the end and come back for the other.</p>${score('duet')}<p>Now each line by itself. When you play them together again, try to keep hearing the bass.</p><p class="hsay">${scoreBtn('duet', 'Melody only', [0])} ${scoreBtn('duet', 'Bass only', [1])}</p>` },
      { h: 'How the ear follows a lower line', body: () => `<p>The ear is drawn to the <b>highest</b> line, and to whatever is <b>moving</b>. To hear a lower part, sing or hum along with it a few times on its own, then listen for it in the full sound. It is a skill, not a gift, and it is exactly what a conductor, a pianist's left hand and a choir singer rely on.</p>` },
      { h: 'How two lines move together', body: () => `${table(['Motion', 'What happens'], [['Parallel', 'both go the same way by the same distance'], ['Similar', 'both go the same way, by different distances'], ['Contrary', 'they go opposite ways: one up, one down'], ['Oblique', 'one stays while the other moves']])}<p>In the duet, look at measure 1, beat 3: the melody has been rising while the bass leaps up too. In measure 2 the melody falls. Seeing the <i>motion</i> is faster than naming every note.</p>` },
      { h: 'Where to look', body: () => `<p>The line with the <b>tune</b> gets most of your attention; the others you take in as shapes: moving or still, rising or falling. Before following any score, look for who has the melody and who is accompanying.</p>` },
    ],
    slips: [['read the lower voice\'s rests as belonging to both', 'Each voice has its own. A rest low on the staff is for the lower voice.'], ['finish one staff, then the other', 'Sweep down each beat, then across.']],
    words: [['Voice', 'one independent line of music, sung or played'], ['System', 'all the staves that sound together, joined at the left'], ['Contrary motion', 'two lines moving in opposite directions']],
    recap: ['Stems up: upper voice. Stems down: lower voice.', 'What lines up vertically sounds together.', 'Learn a lower line alone before listening for it in the whole.'],
    check: () => [q('One line holds a note while the other steps up. This is…', 'oblique motion', ['parallel motion', 'contrary motion', 'similar motion'], 'One stays, one moves.'), q('In the duet, which line moves in half notes throughout?', 'the bass', ['the melody', 'both', 'neither'], 'Two notes to a measure.'), EAR.pickStaff({ len: 4 })],
    pool: () => [
      q('When two voices share a staff, the upper voice has its stems…', 'Up', ['Down', 'On the right', 'Either way'], 'And the lower voice has stems down.'),
      q('Notes aligned vertically in a score…', 'Sound at the same time', ['Are played one after another', 'Are alternatives', 'Belong to the same instrument'], 'Left to right is time; top to bottom is who.'),
      q('In a shared staff, each voice must…', 'Add up to a full measure by itself', ['Share its beats with the other voice', 'Avoid rests', 'Use the same rhythm'], 'Each has its own notes and rests.'),
      q('What is the best way to read two staves?', 'In vertical sweeps, a beat at a time', ['One whole line, then the other', 'Bottom line only', 'Right to left'], 'Keep the lines together in time.'),
      q('In this two-part excerpt, which part has the melody?', 'The upper part', ['The bass', 'Both equally', 'Neither'], 'The bass moves in slow half notes underneath.', C.scores.draw('duet')),
      q('In measure 1 of this excerpt, the bass plays…', 'Two half notes', ['Four quarter notes', 'One whole note', 'A rest'], 'C then G.', C.scores.draw('duet')),
    ], extra: () => [follow('duet'), pointQ('duet', 2)] });

  // ===== 20 =====
  L({ id: 'reading-20', title: 'How a Score Is Laid Out', goal: 'Find any instrument on an orchestral page and understand the order they are printed in.',
    video: 'how to read an orchestral score layout instrument order explained',
    warm: `<p>Open any orchestral score and the page looks crowded. It is in fact rigidly organized, in much the same way in nearly every score of the last two hundred years.</p>`,
    aims: ['name the four families in the order they are printed', 'use brackets and bar lines to find your way', 'recognize instrument names in Italian and German', 'read the layout of a choir or a string quartet'],
    learn: [
      { h: 'Four families', body: () => `<p>The families are grouped by how the sound is made.</p>${table(['Family', 'How it sounds', 'Members'], [['Woodwind', 'a column of air set moving by blowing across an edge (flute) or through a reed', 'flutes, oboes, clarinets, bassoons'], ['Brass', 'the player\'s lips buzz in a cup or funnel mouthpiece', 'horns, trumpets, trombones, tuba'], ['Percussion', 'something is struck, shaken or scraped', 'timpani, drums, cymbals, xylophone and many more'], ['Strings', 'a string is bowed or plucked', 'violins, violas, cellos, double basses; the harp is plucked']])}` },
      { h: 'Score order', body: () => `<p>Families are printed from top to bottom in this order: <b>woodwind, brass, percussion, strings</b>. A soloist, a choir, a harp or a piano goes just above the strings.</p><ol><li><b>Woodwind</b>: flutes, oboes, clarinets, bassoons</li><li><b>Brass</b>: horns, trumpets, trombones, tuba</li><li><b>Percussion</b>: timpani, then the rest</li><li><b>Strings</b>: violin I, violin II, viola, cello, double bass</li></ol><p>Within a family the order is roughly high to low. There is one well-known exception: the <b>horns</b> stand above the trumpets, although they usually sound lower. In older scores they worked closely with the woodwind, and the habit stayed.</p><p>The strings are always at the bottom, so the last five staves are the place to look first: they play almost all the time.</p>` },
      { h: 'Systems, brackets and bar lines', body: () => `<p>One sweep of all the staves across the page is a <b>system</b>. A <b>bracket</b> at the left joins each family, and the <b>bar lines run unbroken through a family</b> and stop between families, so the page is visibly divided. Measure numbers or rehearsal letters appear above the top staff.</p>${score('quartet')}<p>Hear one line at a time:</p><p class="hsay">${scoreBtn('quartet', 'Violin I', [0])} ${scoreBtn('quartet', 'Violin II', [1])} ${scoreBtn('quartet', 'Viola', [2])} ${scoreBtn('quartet', 'Cello', [3])}</p>` },
      { h: 'Voices and smaller groups', body: () => `${table(['Voice', 'Range', 'Usual clef'], [['Soprano', 'high female or child', 'treble'], ['Alto (contralto)', 'low female', 'treble'], ['Tenor', 'high male', 'treble with a small 8 below: sounds an octave lower'], ['Bass', 'low male', 'bass']])}<p>A mezzo-soprano lies between soprano and alto, a baritone between tenor and bass. In <b>open score</b> each voice has its own staff; in <b>short score</b> soprano and alto share the treble staff, tenor and bass the bass staff, told apart by their stems.</p><p>A <b>string quartet</b> is two violins, viola and cello. There is no double bass.</p>` },
      { h: 'Names on the page', body: () => `${table(['English', 'Italian', 'German', 'Abbrev.'], [['Flute', 'Flauto', 'Flöte', 'Fl.'], ['Oboe', 'Oboe', 'Oboe / Hoboe', 'Ob.'], ['Clarinet', 'Clarinetto', 'Klarinette', 'Cl.'], ['Bassoon', 'Fagotto', 'Fagott', 'Fg.'], ['Horn', 'Corno', 'Horn', 'Cor.'], ['Trumpet', 'Tromba', 'Trompete', 'Tr.'], ['Trombone', 'Trombone', 'Posaune', 'Trb.'], ['Timpani', 'Timpani', 'Pauken', 'Timp.'], ['Violin', 'Violino', 'Violine', 'Vl.'], ['Viola', 'Viola', 'Bratsche', 'Vla.'], ['Cello', 'Violoncello', 'Violoncell', 'Vc.'], ['Double bass', 'Contrabbasso', 'Kontrabass', 'Cb.']])}<p class="muted">Italian plurals mostly end in -i: <i>Flauti</i>, <i>Corni</i>, <i>Violini</i>. “Fagotto” is the bassoon — not a flute.</p>` },
    ],
    slips: [['look for the horns under the trumpets', 'They are the first brass staff.'], ['take “Tr.” for trombone', 'In Italian scores Tr. or Tbe. is trumpet; trombones are Trb. or Tbn.'], ['call the saxophone a brass instrument', 'It is made of brass but has a reed, so it belongs to the woodwind. The flute is a woodwind too, although it is now made of metal.']],
    words: [['System', 'all the staves played at once'], ['Bracket', 'the line at the left that joins a family'], ['SATB', 'soprano, alto, tenor, bass: a mixed choir'], ['Rehearsal letter', 'a letter or number everyone can start from']],
    recap: ['Woodwind, brass, percussion, strings.', 'Bar lines run through a family and break between families.', 'Horns first in the brass. Strings at the bottom.'],
    check: () => [q('An instrument\'s family is decided by…', 'how its sound is made', ['what it is made of', 'how high it plays', 'where the player sits'], 'That is why a metal flute is a woodwind.'), q('Which voice sings between alto and bass?', 'tenor', ['soprano', 'mezzo-soprano', 'treble'], 'Soprano, alto, tenor, bass.'), q('Which staff is directly above the timpani in a classical score with no trombones?', 'trumpets', ['horns', 'bassoons', 'first violins'], 'Horns, then trumpets, then timpani.')],
    pool: () => [
      q('Which family is printed at the top of an orchestral score?', 'Woodwind', ['Strings', 'Brass', 'Percussion'], 'Woodwind, brass, percussion, strings.'),
      q('Which family is at the bottom of the page?', 'Strings', ['Woodwind', 'Brass', 'Percussion'], 'Violin I down to double bass.'),
      q('Within the woodwind, the order from the top is…', 'Flutes, oboes, clarinets, bassoons', ['Bassoons, clarinets, oboes, flutes', 'Clarinets, flutes, oboes, bassoons', 'Oboes, flutes, bassoons, clarinets'], 'High to low.'),
      q('“Fagotti” in a score are…', 'Bassoons', ['Flutes', 'Trumpets', 'Violas'], 'Fagotto = bassoon.'),
      q('“Corni” are…', 'Horns', ['Cornets', 'Clarinets', 'Cellos'], 'Corno = horn.'),
      q('“Posaune” is German for…', 'Trombone', ['Bassoon', 'Timpani', 'Trumpet'], 'Pauken are the timpani.'),
      q('“Bratsche” is German for…', 'Viola', ['Double bass', 'Violin', 'Horn'], 'From the Italian viola da braccio.'),
      q('One sweep of all the staves across a page is called…', 'A system', ['A staff', 'A phrase', 'A bracket'], 'A page may hold one or several.'),
      q('Where do the bar lines break on an orchestral page?', 'Between instrument families', ['Between every staff', 'Nowhere', 'Only at repeats'], 'They run unbroken through each family.'),
      q('In this string-quartet score, which instrument reads alto clef?', 'Viola', ['Violin II', 'Cello', 'Violin I'], 'The third staff down.', C.scores.draw('quartet')),
      q('In this score, which instrument has the lowest line?', 'Cello', ['Viola', 'Violin II', 'Violin I'], 'Printed at the bottom, in bass clef.', C.scores.draw('quartet')),
    ], extra: () => [follow('quartet'), pointQ('quartet'), pointQ('fifthfull'), pointQ('strings', 2)] });

  // ===== 21 =====
  L({ id: 'reading-21', title: 'Transposing Parts and Clefs in the Score', goal: 'Work out what actually sounds from a clarinet, horn or trumpet line, and read the viola and tenor-clef lines in context.',
    video: 'how to read transposing instruments in an orchestral score clarinet in B flat horn in F',
    warm: `<p>Look at the top line of the Beethoven excerpt in this lesson: the clarinets appear to be playing A while the violins play G, in a different key signature. They are playing the same note.</p>`,
    aims: ['turn a written note into the note that sounds, for the common transposing instruments', 'explain why their key signature differs from everyone else\'s', 'write a short line for a transposing player', 're-anchor quickly when a C clef appears'],
    learn: [
      { h: 'Reading a transposing line', body: () => `<p>The rule: <b>the instrument's name tells you what you hear when it plays a written C</b>. “Clarinet in B♭”: written C sounds B♭, so everything sounds a <b>whole step lower</b> than written.</p>${table(['Part', 'Sounds', 'Written A sounds as'], [['Clarinet in B♭, trumpet in B♭', 'a whole step lower', 'G'], ['Clarinet in A', 'a minor 3rd lower', 'F♯'], ['Horn in F, English horn', 'a 5th lower', 'D'], ['Horn in E♭, alto saxophone', 'a major 6th lower', 'C'], ['Trumpet in C', 'as written', 'A'], ['Double bass', 'an octave lower', 'A, an octave down'], ['Piccolo', 'an octave higher', 'A, an octave up']])}
        ${compare([['Written C D E for B♭ clarinet', 'Bb3 C4 D4', 'What you hear: B♭ C D.'], ['Written C D E for horn in F', 'F3 G3 A3', 'What you hear: F G A.'], ['Written C D E for piano', 'C4 D4 E4', 'What you hear is what is written.']])}` },
      { h: 'Working it out, both ways', body: () => `<p><b>From page to sound:</b> go down by the instrument's interval.</p>${steps(['Horn in F, written E.', 'Down a 5th: E D C B A.', 'It sounds <b>A</b>.'])}<p><b>From sound to page:</b> go up by the same interval, and move the key signature too.</p>${steps(['A tune in concert F major, for B♭ trumpet.', 'Everything goes up a whole step, so the key becomes G major: one sharp.', 'The first note, a sounding C, is written <b>D</b>.'])}` },
      { h: 'Different key signatures on one page', body: () => `<p>Because their notes are written higher, transposing instruments have a <b>different key signature</b> from everyone else. In C minor (three flats), clarinets in B♭ are written in D minor (one flat): always two flats fewer, or two sharps more. Classical horn and trumpet parts usually have <b>no key signature at all</b> and are written in C, with the key given in the instrument's name.</p>${score('fifth', { only: [0, 1], say: 'Clarinets (written A, one flat) and first violins (G, three flats): the same sounding notes.' })}` },
      { h: 'C clefs in context', body: () => `<p>The <b>viola</b> staff is in alto clef: the middle line is middle C. <b>Bassoons, trombones and cellos</b> move into tenor clef when their part goes high: the fourth line is middle C. When your eye reaches one of those staves, re-anchor on middle C before reading a single note.</p>${score('fifth', { only: [3, 4], say: 'Violas and cellos, an octave apart.' })}` },
    ],
    slips: [['transpose the wrong way', 'Test yourself with C: a B♭ instrument\'s written C must come out as B♭.'], ['move the notes but not the key signature', 'Both move by the same interval.'], ['expect the double bass to sound where it is written', 'It sounds an octave lower.']],
    words: [['Transposing instrument', 'one whose written notes sound at a different pitch'], ['Concert pitch', 'the pitch that actually sounds'], ['In B♭, in F', 'the note you hear for a written C']],
    recap: ['The name gives the sound of written C.', 'Page to sound: down for most, up for the piccolo. Sound to page: the other way. Move the key as well.', 'New clef: find middle C first.'],
    check: () => [q('A tune sounds in E♭ major. A B♭ clarinet part is written in…', 'F major', ['E♭ major', 'D♭ major', 'C major'], 'Up a whole step.'), q('Horn in F, written G. What sounds?', 'C', ['D', 'F', 'B♭'], 'Down a 5th: G F E D C.'), EAR.interval({ set: ['Major 2nd', 'Perfect 5th', 'Octave'] })],
    pool: () => [
      q('A clarinet in B♭ plays a written A. What sounds?', 'G', ['A', 'B', 'F'], 'A whole step lower.'),
      q('A horn in F plays a written C. What sounds?', 'The F below', ['The G above', 'C', 'B♭'], 'A fifth lower.'),
      q('What does “in B♭” in an instrument\'s name tell you?', 'A written C sounds as B♭', ['It can only play in B♭ major', 'Its lowest note is B♭', 'It is tuned flat'], 'The name gives the sound of a written C.'),
      q('The orchestra is in C minor (three flats). The clarinets in B♭ have a key signature of…', 'One flat', ['Three flats', 'Five flats', 'No sharps or flats'], 'Written a whole step higher: D minor.'),
      q('The double bass sounds…', 'An octave lower than written', ['As written', 'An octave higher', 'A fifth lower'], 'To keep its notes on the staff.'),
      q('Classical horn and trumpet parts usually have…', 'No key signature', ['The same key signature as the strings', 'Seven sharps', 'Two key signatures'], 'They are written in C; the instrument\'s name gives the key.'),
      q('On the viola staff, middle C is…', 'The middle line', ['The bottom line', 'A ledger line below', 'The top space'], 'Alto clef.'),
      q('A horn in E♭ plays a written C. What sounds?', 'E♭', ['C', 'A', 'B♭'], 'The instrument\'s name is the answer.'),
      q('In this excerpt, the clarinets and violins are playing…', 'The same sounding notes', ['A whole step apart', 'Different tunes', 'A third apart'], 'The clarinet part is written a whole step higher so that it sounds with the violins.', C.scores.draw('fifth', { only: [0, 1] })),
    ], extra: () => [pointQ('brass'), pointQ('fifth', 2)], gen: n => many(n, () => C.noteQ('alto', rnd(['F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4'])), () => C.noteQ('tenor', rnd(['D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4', 'D4', 'E4']))) });

  // ===== 22 =====
  L({ id: 'reading-22', title: 'Harmony on the Page', goal: 'Find the key, the chords and the cadences in a score, and notice, by eye and ear, when the music changes key.',
    video: 'how to analyze harmony in a score find the key chords cadences modulation',
    warm: `<p>A full score has a dozen lines but only three or four different notes sounding at any moment. Seeing through the page to that chord is what turns reading into understanding.</p>`,
    aims: ['decide the key of a passage from its evidence', 'reduce any beat of a score to one chord', 'recognize cadences, and signs that the key is changing'],
    learn: [
      { h: 'Finding the key', body: () => `${steps(['Read the <b>key signature</b> on a non-transposing staff, such as the strings.', 'It gives two candidates: a major key and its relative minor.', 'Decide by the <b>last bass note</b>, the first and last chords, and any <b>raised 7th</b>: B naturals in three flats mean C minor, not E♭ major.'])}` },
      { h: 'Reading a chord down the page', body: () => `<p>Take one beat and collect the notes from every staff, converting any transposing parts. Remove the duplicates and stack what is left in 3rds: that is the chord. The <b>bass line</b>, cellos and double basses, tells you which note is at the bottom.</p>${score('quartet')}<p><b>Measure 1, beat 1.</b> From the bottom: D, A, D, F♯. Without the repeat: D F♯ A, a <b>D major</b> chord. <b>Beat 3.</b> A, A, C♯, E: <b>A major</b>. With D as home, those are I and V.</p>
        ${compare([['Beat 1: D major', 'D3,A3,D5,F#5', 'Home.', 1.8], ['Beat 3: A major', 'A2,A3,C#5,E5', 'Leaning away from home, ready to go back.', 1.8]])}` },
      { h: 'The whole progression', body: () => `<p>Do the same for every half measure and you find one of the most used chord patterns in music:</p>${table(['Measure', '1', '1', '2', '2', '3', '3', '4', '4'], [['Bass', 'D', 'A', 'B', 'F♯', 'G', 'D', 'G', 'A'], ['Chord', 'D', 'A', 'Bm', 'F♯m', 'G', 'D', 'G', 'A'], ['Number', 'I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V']])}<p>It ends on V, so it cannot stop there: it turns around and begins again. That is why the canon can go on as long as the players like.</p>` },
      { h: 'Cadences and changes of key', body: () => `<p>Phrases end with <b>cadences</b>. The strongest is V to I, with the bass falling a 5th or rising a 4th to the home note.</p>${compare([['V to I', 'G2,F4,G4,B4 C3,E4,G4,C5', 'Finished.', 1.3], ['I to V', 'C3,E4,G4,C5 G2,D4,G4,B4', 'Unfinished: a comma.', 1.3]])}<p>When the <b>same accidental keeps returning</b>, measure after measure, the music is <b>modulating</b> to a new key, and a cadence in that key confirms it. New sharps usually point to the dominant, one step clockwise on the circle of fifths. A longer stay may bring a new key signature: the finale of Beethoven's Fifth changes from C minor to <b>C major</b>, three flats to none.</p>` },
    ],
    slips: [['name the chord by the top note', 'The top note is the tune. Stack the notes in 3rds to find the root.'], ['forget to convert the horns and clarinets', 'Change them to sounding pitch first, or leave them out.'], ['call every accidental a change of key', 'One passing sharp is color. A pattern, confirmed by a cadence, is a modulation.']],
    words: [['Cadence', 'the chords that end a phrase'], ['Modulation', 'a change of key within a piece'], ['Dominant', 'the 5th note of the scale and the chord built on it (V)'], ['Harmonic rhythm', 'how often the chord changes']],
    recap: ['Collect, remove repeats, stack in 3rds.', 'The bass tells you most.', 'Repeated accidentals plus a cadence = a new key.'],
    check: () => [EAR.cadence(), q('The notes sounding are G, E, C, G. The chord is…', 'C major', ['G major', 'E minor', 'A minor'], 'Without the repeat: C E G.'), EAR.cadence({ all: true })],
    ear: [() => EAR.cadence(), () => EAR.whichChord()],
    pool: () => [
      q('A key signature of three flats with frequent B naturals suggests…', 'C minor', ['E♭ major', 'A♭ major', 'F minor'], 'B natural is the raised seventh of C minor.'),
      q('Which instruments usually tell you the bottom note of the chord?', 'Cellos and double basses', ['Flutes', 'First violins', 'Trumpets'], 'The bass line.'),
      q('The same accidental appearing measure after measure usually means…', 'The music is changing key', ['A printing mistake', 'A louder passage', 'A tempo change'], 'A modulation.'),
      q('On which staves should you read the key signature of the piece?', 'A non-transposing one, such as the strings', ['The clarinets', 'The horns', 'Any staff — they are all the same'], 'Transposing parts show a different signature.'),
      q('To find the chord on a beat, you…', 'Collect the notes from every staff, remove duplicates and stack them in thirds', ['Read the top line only', 'Count the instruments', 'Look at the time signature'], 'Converting transposing parts first.'),
      q('The finale of Beethoven\'s Fifth moves from C minor to…', 'C major', ['G major', 'E♭ major', 'A minor'], 'Darkness to light: three flats to none.'),
      q('In measure 1 of this excerpt, the first chord is…', 'D major', ['A major', 'B minor', 'G major'], 'D in the bass, with F♯ and A above.', C.scores.draw('quartet')),
      q('In measure 2 of this excerpt, the first chord (bass note B) is…', 'B minor', ['B major', 'D major', 'G major'], 'B, D, F♯.', C.scores.draw('quartet')),
    ], gen: n => many(n, () => C.keySigQ(rnd([-4, -3, -2, -1, 1, 2, 3, 4]), Math.random() < 0.5)) });

  // ===== 23 =====
  L({ id: 'reading-23', title: 'Sonata Form and the Life of a Motif', goal: 'Follow the plan of a symphonic first movement and recognize a motif, by eye and ear, as it is developed.',
    video: 'sonata form explained exposition development recapitulation Beethoven 5 motif',
    warm: `<p>Tap “short-short-short-<b>long</b>.” Those four notes are the seed of an entire movement — some 500 measures — in Beethoven's Fifth. This lesson is about how that is possible.</p>`,
    aims: ['describe the three parts of sonata form and what each is for', 'name the ways a composer can change a motif, and hear them', 'find both in a real score'],
    learn: [
      { h: 'Sonata form', body: () => `${table(['Section', 'What happens'], [['Exposition', 'The themes are stated: a <b>first theme</b> in the home key, a bridge that changes key, a contrasting <b>second theme</b> in a new key, and a closing section. Usually repeated.'], ['Development', 'The themes are broken up, combined and taken through many keys. The most unstable part.'], ['Recapitulation', 'The exposition returns, but now <b>both themes are in the home key</b>.'], ['Coda', 'A closing section that confirms the ending; in Beethoven, often a second development.']])}<p>Think of it as a journey in keys: home, away, further away, home for good. On the page, look for the <b>repeat sign</b> at the end of the exposition, a run of <b>accidentals</b> in the development, and the first theme returning as at the start.</p>` },
      { h: 'What can happen to a motif', body: () => `<p>A <b>motif</b> is a short, recognizable idea. Composers build with it by changing one thing at a time. Hear each change:</p>
        <p class="hsay">${tuneBtn('r/e G4/e G4/e G4/e | Eb4/h', 'The motif', { bpm: 108, time: '2/4', click: false })} <span>Three short, one long: a repeated note, then a drop.</span></p>
        <p class="hsay">${tuneBtn('r/e F4/e F4/e F4/e | D4/h', 'Sequence', { bpm: 108, time: '2/4', click: false })} <span>The same shape, starting on another note.</span></p>
        <p class="hsay">${tuneBtn('r/e G4/e G4/e G4/e | B4/h', 'Inversion', { bpm: 108, time: '2/4', click: false })} <span>Upside down: the drop becomes a rise.</span></p>
        <p class="hsay">${tuneBtn('r G4 | G4 G4 | Eb4/h~ | Eb4/h', 'Augmentation', { bpm: 108, time: '2/4', click: false })} <span>Every note twice as long. (Twice as short is diminution.)</span></p>
        <p class="hsay">${tuneBtn('r/e G4/e G4/e G4/e | r/e G4/e G4/e G4/e', 'Fragmentation', { bpm: 108, time: '2/4', click: false })} <span>Only part of it, repeated.</span></p><p>When different instruments pass it from one to another, that is <b>imitation</b>.</p>${fig({ time: '2/4', keySig: -3, notes: [{ rest: true, dur: 'e' }, N('G4', 'e'), N('G4', 'e'), N('G4', 'e'), { bar: true }, N('Eb4', 'h', { ferm: 1 }), { bar: true }, { rest: true, dur: 'e' }, N('F4', 'e'), N('F4', 'e'), N('F4', 'e'), { bar: true }, N('D4', 'h', { ferm: 1 })], gap: 44 }, 'The motif, then the same shape one step lower: a sequence.')}` },
      { h: 'The Fifth\'s first movement', body: () => `<p>The first theme is the motif itself, in C minor. A horn call announces the lyrical second theme in E♭ major, and underneath it the cellos and basses keep muttering the motif's rhythm. The development hands the rhythm between winds and strings until only two notes, then one, are left. In the recapitulation a solo <b>oboe</b> interrupts with a short free cadenza, one of the most famous single measures in the repertoire.</p>` },
      { h: 'On the page', body: () => `<p>Here are the horn call and the start of the second theme as the score shows them. Find the motif's rhythm twice: in the horns, on new notes, and in measure 65 in the cellos and basses, under the tune.</p>${score('fifththeme')}<p>And here is <b>imitation</b> from early in the movement: one rhythm, entering staff by staff.</p>${score('fifthimit')}` },
    ],
    slips: [['think the development brings new tunes', 'It usually works with pieces of the old ones.'], ['expect the second theme to be in the same key both times', 'In the recapitulation it comes home. That is the point of the form.']],
    words: [['Motif', 'a short, recognizable musical idea (also: motive)'], ['Exposition, development, recapitulation', 'the three parts of sonata form'], ['Sequence', 'a shape repeated at another pitch'], ['Imitation', 'one part copying another a moment later'], ['Texture', 'how the lines combine: one line (monophonic), tune with chords (homophonic), several tunes at once (polyphonic)']],
    recap: ['Home, away, further away, home.', 'Sequence, inversion, augmentation, fragmentation, imitation: one idea, many uses.', 'Rhythm often identifies a motif more surely than pitch.'],
    check: () => [q('A motif is played again a 3rd higher with the same shape. This is…', 'a sequence', ['an inversion', 'augmentation', 'a coda'], 'Same shape, new starting note.'), q('In which section would you expect the most accidentals?', 'the development', ['the exposition', 'the recapitulation', 'the first theme'], 'It travels through many keys.'), EAR.change({ kinds: ['pitch', 'rhythm'] })],
    ear: [() => EAR.change({ kinds: ['pitch', 'rhythm', 'none'] })],
    pool: () => [
      q('The three main sections of sonata form are…', 'Exposition, development, recapitulation', ['Verse, chorus, bridge', 'Theme, variation, coda', 'Prelude, fugue, finale'], 'Often followed by a coda.'),
      q('In the exposition, the second theme is…', 'In a different key from the first', ['In the same key as the first', 'Always slower', 'Played only by the brass'], 'The contrast of keys is the point.'),
      q('In the recapitulation, both themes are…', 'In the home key', ['In new keys', 'Played backward', 'Left out'], 'The conflict of keys is resolved.'),
      q('Which section travels through the most keys?', 'The development', ['The exposition', 'The recapitulation', 'The coda'], 'Look for runs of accidentals.'),
      q('Playing a motif upside down is called…', 'Inversion', ['Augmentation', 'Sequence', 'Imitation'], 'Rises become falls.'),
      q('The same shape repeated starting on a different note is a…', 'Sequence', ['Fermata', 'Cadence', 'Tremolo'], 'Measures 3–5 of the Fifth answer measures 1–2 this way.'),
      q('Augmentation means the motif appears…', 'In longer note values', ['In shorter note values', 'Louder', 'In a higher octave'], 'Diminution is the opposite.'),
      q('What usually marks the end of the exposition on the page?', 'A repeat sign', ['A fermata', 'A key change to C major', 'The word “Fine”'], 'The exposition is traditionally repeated.'),
      q('In the Fifth\'s first movement, what do the cellos and basses play under the gentle second theme?', 'The rhythm of the opening motif', ['Long held notes only', 'Nothing', 'A new melody'], 'The motif never goes away.'),
      q('Which instrument has a short solo cadenza in the recapitulation of the Fifth\'s first movement?', 'Oboe', ['Trumpet', 'Timpani', 'Double bass'], 'A single slow measure marked Adagio.'),
    ], extra: () => [follow('fifththeme', 'Follow the score: the horn call and the second theme', 3), pointQ('fifththeme', 3), pointQ('fifthimit', 2)] });

  // ===== 24 =====
  L({ id: 'reading-24', title: 'Following a Score', goal: 'Keep your place in a score while the music plays.',
    video: 'how to follow an orchestral score while listening tips for beginners',
    warm: `<p>Everything so far has been done with the music standing still. Now it moves. The skill is not reading every note — nobody can — but <b>never losing your place</b>.</p>`,
    aims: ['step from bar line to bar line with the beat', 'choose a line to follow and use the rest as landmarks', 'find your place again without going back'],
    learn: [
      { h: 'Before you press play', body: () => `${steps(['<b>Time and tempo.</b> How many beats, and how fast? Tap a measure or two.', '<b>Who starts?</b> Find the first staff with notes in it.', '<b>Route.</b> Repeats, endings, D.C.: trace them with a finger.', '<b>Landmarks.</b> Pick three places you cannot miss: a long rest, a loud chord, the entry of the brass.'])}` },
      { h: 'Count measures, not notes', body: () => `<p>Feel the beat, and let your eyes move one <b>measure</b> at a time. Bar lines are your handrail. In fast music felt in one, each measure is a single tap; your eye simply steps from bar line to bar line. Use a finger or a pencil if it helps. Professionals do.</p>` },
      { h: 'Follow one line, glance at the rest', body: () => `<p>Choose the line you can hear most clearly, usually the first violins or whoever has the tune, and follow that. Play this excerpt three times: first with your eyes on the violins, then on the cello, then letting your eyes sweep down the page.</p>${score('quartet')}` },
      { h: 'When you get lost', body: () => `<p>You will. Do not go back. Look <b>ahead</b> for the next landmark — a fermata, a change of dynamics, a new instrument entering, a measure full of fast notes — and wait for the sound to arrive there. Then carry on.</p><p>Repeats, first and second endings and page turns are where most people lose their place: check for them before you press play.</p>` },
      { h: 'What to try next', body: () => `<p>Start with small groups and slow movements: a string quartet's slow movement, then a Haydn or Mozart symphony, then Beethoven. Scores of music this old are free to download from libraries such as the International Music Score Library Project (IMSLP).</p>` },
    ],
    slips: [['try to read every instrument', 'Follow one line; let the others be shapes.'], ['go back when you are lost', 'The music has gone. Wait at a landmark ahead.'], ['watch the notes and forget the beat', 'Keep a small pulse going in a finger or foot throughout.']],
    words: [['Full score', 'every part, one above another, for the conductor'], ['Miniature (study) score', 'the same, printed small'], ['Part', 'one player\'s music alone'], ['Reduction', 'a score squeezed onto two staves for piano']],
    recap: ['Feel the measure; step along the bar lines.', 'One line for the ear, landmarks for the eye.', 'Lost? Look ahead, never back.'],
    check: () => [q('The page suddenly empties to a single staff. This is…', 'a good landmark', ['a printing error', 'the end of the piece', 'a sign to stop'], 'You can see it and hear it.'), q('You have lost your place. First…', 'keep the beat going and look ahead', ['stop the recording', 'start again', 'read faster'], 'Then join in at the next landmark.'), EAR.metre()],
    pool: () => [
      q('What is the main aim when following a score?', 'Never losing your place', ['Reading every single note', 'Memorizing the page', 'Watching the bass line only'], 'Nobody reads every note at speed.'),
      q('When you lose your place, you should…', 'Look ahead for a landmark and wait for it', ['Go back to the start', 'Stop the music at once', 'Read the last measure'], 'The music will arrive there.'),
      q('Which line is usually the easiest to follow?', 'Whoever has the tune — often the first violins', ['The timpani', 'The second bassoon', 'The violas'], 'Follow what you can hear.'),
      q('Which of these makes a good landmark?', 'A fermata or a sudden change of dynamics', ['A quarter note', 'A bar line', 'The clef'], 'Something you can both see and hear.'),
      q('In fast music felt in one, your eye should move…', 'One measure per beat', ['One note at a time', 'One page per beat', 'Only at the fermatas'], 'From bar line to bar line.'),
      q('Before pressing play, it is wise to look for…', 'Repeats, endings and page turns', ['The composer\'s birthday', 'The longest note', 'The smallest note'], 'They are where places are lost.'),
    ], extra: () => [follow('duet', null, 3), follow('quartet', null, 3), follow('brass', null, 3), follow('strings', null, 3)] });

  // ===== 25 =====
  L({ id: 'reading-25', title: 'Capstone: The Opening of Beethoven\'s Fifth', goal: 'Read the first page of Beethoven\'s Fifth Symphony and explain everything on it.',
    video: 'Beethoven symphony 5 first movement score analysis opening explained',
    warm: `<p>You now have everything this page needs: clefs, key signatures, transposing parts, rests, fermatas, ties, dynamics, score order and the idea of a motif. Read it slowly, one thing at a time.</p>`,
    aims: ['read a full orchestral page without help', 'explain each sign on it and why it is there', 'follow three passages from the movement as they play'],
    learn: [
      { h: 'The page', body: () => `${score('fifthfull')}` },
      { h: 'Reading it line by line', body: () => `<ul><li><b>Time and tempo</b>: 2/4, <i>Allegro con brio</i>, felt one to a measure.</li><li><b>Key</b>: three flats and a first long note of E♭ could be E♭ major. It is C minor, as the following measures confirm; for five measures the listener cannot be sure.</li><li><b>The first thing in the measure is a rest.</b> The three eighth notes are an upbeat to the long note; the motif begins off the beat.</li><li><b>Fermatas</b> on measures 2 and 5: the conductor decides how long to hold them. The second is longer on the page, a half note <b>tied</b> to another.</li><li><b>ff</b>: everyone who plays, plays loudly.</li><li><b>Clarinets</b>: written A and F in one flat, sounding G and E♭ with the strings.</li><li><b>Viola</b> in alto clef. The <b>double bass</b> has its own staff, written an octave above the cello; since basses sound an octave lower than written, the two play in unison.</li></ul>` },
      { h: 'What it means', body: () => `<p>Measures 3–5 repeat the shape of measures 1–2 a step lower: a <b>sequence</b>. Everyone who plays is in <b>unison and octaves</b>, with no harmony at all, which is why the key is unclear and the gesture so stark. From measure 6 the motif is passed, quietly, from second violins to violas to first violins: <b>imitation</b>. You are now reading the way a conductor does: notes, then who plays them, then why.</p>` },
      { h: 'Turning the page: measures 6–13', body: () => `${score('fifthimit')}<p>Read it by <b>entries</b>: find the first note after a rest in each staff and you have the order: measure 6, 7, 8, then again in measures 10, 11, 12. Each voice holds its last note, so the held notes pile up into a chord: by measure 9 you have C, E♭, G and C, <b>C minor</b>, finally spelled out. That is the answer to the question the unison opening left open.</p><p class="muted">Checked measure by measure against the Breitkopf &amp; Härtel full score.</p>` },
      { h: 'The second theme: measures 59–66', body: () => `${score('fifththeme')}<p>What to notice on the page: the <b>horns have no key signature</b> (classical horns are written in C), so the written G–C–D–G is really B♭–E♭–F–B♭. The <b>dynamics drop from ff to p</b> as the theme arrives, and the marking <i>dolce</i> (sweetly) tells the violins how to play it. And the <b>three eighth notes and a quarter</b> in the cellos and basses: the motif never goes away, even under the gentlest tune of the movement.</p><p class="muted">Checked measure by measure against the Breitkopf &amp; Härtel full score.</p>` },
      { h: 'How far you have come', body: () => `<p>You began by finding G on the second line. You can now open a symphony and say what is happening on the page, who is playing it and how it is put together. Keep going with the Ear Training and Music Theory courses, follow a score whenever you listen, and read something new every day, even if it is only a line.</p>` },
    ],
    slips: [['call the opening “three notes and a long one on the beat”', 'The three short notes come after a rest: the weight falls on the long note.'], ['read the clarinets as playing different notes from the violins', 'They are written a whole step higher so that they sound the same.']],
    words: [['Unison', 'everyone on the same note'], ['Sequence', 'a shape repeated at another pitch'], ['Imitation', 'the same idea entering in one part after another'], ['Dolce', 'sweetly']],
    recap: ['Read in layers: signs at the front, who plays, what they play, why.', 'Unison opening, imitation next, a horn call, then a song over the motif.'],
    check: () => [q('Why can a listener not be sure of the key in measures 1–5?', 'Everyone plays the same notes, with no chords', ['There is no key signature', 'The clarinets are in another key', 'It is too fast'], 'Without a chord, G–E♭–F–D fits both E♭ major and C minor.'), q('In measures 6–13, the word for the motif passing from staff to staff is…', 'imitation', ['inversion', 'tremolo', 'cadence'], 'One rhythm, entering part by part.')],
    pool: () => [
      q('What is the time signature of the first movement of Beethoven\'s Fifth?', '2/4', ['4/4', '3/4', '6/8'], 'Felt one to a measure.'),
      q('What is the very first thing written in measure 1?', 'An eighth rest', ['A loud chord', 'A half note', 'A fermata'], 'The three eighth notes come after it, as an upbeat.'),
      q('Which instruments play the opening measures?', 'Strings and clarinets', ['The full orchestra', 'Brass and timpani', 'Strings alone'], 'Everyone else has rests.'),
      q('The opening is written in three flats. The key is…', 'C minor', ['E♭ major', 'A♭ major', 'F minor'], 'The measures that follow settle on C minor.'),
      q('The clarinets in B♭ play a written A in measure 1. What sounds?', 'G', ['A', 'B', 'F'], 'The same note as the violins.'),
      q('What do the signs over measures 2 and 5 mean?', 'Hold the note longer than written', ['Play it short', 'Repeat the measure', 'Play it softly'], 'Fermatas.'),
      q('Why is the second held note longer than the first on the page?', 'It is a half note tied to another half note', ['It has two dots', 'The tempo changes', 'It is a whole note'], 'Measure 4 is tied into measure 5.'),
      q('Measures 3–5 repeat the shape of measures 1–2 a step lower. This is called…', 'A sequence', ['An inversion', 'A cadence', 'A coda'], 'Same shape, new starting note.'),
      q('How many different pitch names sound in measure 1?', 'One', ['Two', 'Three', 'Four'], 'Every instrument plays G, in different octaves.'),
      q('What does <i>ff</i> under the first notes mean?', 'Very loud', ['Very fast', 'Very soft', 'Suddenly accented'], 'Fortissimo.'),
      q('Here the double bass is written an octave above the cello. What do you hear?', 'Basses and cellos in unison', ['Basses an octave above the cellos', 'Basses an octave below the cellos', 'Basses a fifth below'], 'The double bass sounds an octave lower than written, which brings it down to the cellos\' pitch.'),
      q('In this excerpt, which staff is in alto clef?', 'Viola', ['Violin II', 'Cello', 'Clarinets'], 'The fourth staff down.', C.scores.draw('fifth')),
      q('From measure 6, the motif is played first by…', 'The second violins', ['The first violins', 'The cellos', 'The horns'], 'Then violas, then first violins.', C.scores.draw('fifthimit')),
      q('Which instrument announces the second theme with a loud call?', 'The horns', ['The trumpets', 'The timpani', 'The oboes'], 'Measures 59–62, alone and fortissimo.'),
      q('The horns in E♭ play a written G. What sounds?', 'B♭', ['G', 'E♭', 'C'], 'A major sixth lower.'),
      q('What do the cellos and basses play under the second theme in measure 65?', 'The rhythm of the motif', ['A long held note', 'The theme itself', 'Nothing'], 'Three eighth notes and a quarter.', C.scores.draw('fifththeme')),
    ], extra: () => [follow('fifthfull', 'Follow the score: the opening of Beethoven\'s Fifth', 3), follow('fifthimit', null, 3), follow('fifththeme', null, 3), pointQ('fifth', 3), pointQ('fifthfull', 2), pointQ('fifthimit', 3), pointQ('fifththeme', 3)] });
  return { L, fig, N, many };
})();
