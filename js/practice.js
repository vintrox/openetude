// Practice room: fresh, generated material for every track and unit, plus an importer for ABC-notation tunes.
const PRACTICE = (() => {
  const { pick, shuffle, timed, seq, strumG, blockP, noteQ, accQ, keySigQ, intervalQ, beatsQ } = C;
  const G = C.gen;
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  // ---------- melody generator ----------
  // pool: note tokens from low to high ("C4" or "2:1"); tonics: indexes of the home note; lvl: rhythm vocabulary (index into the rhythm cells).
  // One measure of rhythm from the level's vocabulary. 6/8 uses its own cells (two dotted-quarter beats to the measure).
  function fillBar(lvl, time = '4/4') {
    const six = time === '6/8', len = six ? 3 : time === '3/4' ? 3 : 4;
    const cells = (six ? G.CELLS[10] : G.CELLS[lvl]).map(c => ({ c, b: seq(c).total })).filter(c => six || Math.abs(c.b - Math.round(c.b)) < 1e-6), out = [];
    let left = len;
    while (left > 1e-6) { const fit = cells.filter(c => c.b <= left + 1e-6 && (c.b < 4 || left === 4)); if (!fit.length) { out.push('x'); left -= 1; continue; } const x = rnd(fit); out.push(...x.c.split(' ')); left -= x.b; }
    return out;
  }
  // Harmony a simple tune might follow (scale degrees of the chord roots), ending V–I.
  const PROG4 = [[0, 3, 4, 0], [0, 4, 4, 0], [0, 5, 4, 0]], PROG8 = [[0, 3, 0, 4, 0, 3, 4, 0], [0, 0, 3, 4, 0, 5, 4, 0], [0, 4, 0, 4, 3, 0, 4, 0]];
  // melody(pool, tonics, lvl, measures, { time, dia })
  //   dia: the pool is a run of consecutive scale notes, so the tune can follow chords — chord notes on the strong beats,
  //   passing notes between — and close with a proper cadence. Other pools (pentatonic, blues, open strings) wander by step.
  function melody(pool, tonics, lvl, bars, o = {}) {
    const time = o.time || '4/4', six = time === '6/8', top = pool.length - 1, t0 = tonics[0], dia = !!o.dia && pool.length >= 5;
    const clamp = i => Math.max(0, Math.min(top, i)), near = i => tonics.reduce((a, t) => (Math.abs(t - i) < Math.abs(a - i) ? t : a), tonics[0]);
    const deg = i => (((i - t0) % 7) + 7) % 7, prog = dia ? rnd(bars <= 4 ? PROG4 : PROG8) : null;
    const chordNear = (i, r) => { let best = i, bd = 99; for (let j = clamp(i - 3); j <= clamp(i + 3); j++) { if ([r, (r + 2) % 7, (r + 4) % 7].includes(deg(j)) && Math.abs(j - i) < bd) { bd = Math.abs(j - i); best = j; } } return best; };
    let idx = rnd(tonics);
    const step = () => clamp(idx + rnd([-2, -1, -1, -1, 1, 1, 1, 2, 0]));
    const strong = p => (six ? Math.abs(p % 1.5) < 0.01 : time === '3/4' ? p < 0.01 : Math.abs(p % 2) < 0.01);
    function realise(rh, barNo, first) {
      let p = 0, held = false;
      return rh.map((t, k) => {
        const b = seq(t)[0].beats, note = { t };
        if (t[0] !== 'r') { if (!held && !(first && k === 0)) idx = dia && strong(p) ? chordNear(step(), prog[barNo]) : step(); note.i = idx; held = t.endsWith('~'); }
        p += b;
        return note;
      });
    }
    const shift = (bar, n) => bar.map(x => (x.i == null ? x : { ...x, i: clamp(x.i + n) }));
    const vary = bar => { const out = bar.map(x => ({ ...x })), last = out.filter(x => x.i != null).pop(); if (last) last.i = clamp(last.i + rnd([-1, 1])); return out; };
    // Closing bar: step down (or up) onto the home note and hold it.
    const cadence = () => { const t = near(idx); idx = t; if (time !== '4/4') return [{ t: 'x/h.', i: t }]; const a = t + 2 <= top ? [t + 2, t + 1, t] : [clamp(t - 2), clamp(t - 1), t]; return ['x', 'x', 'x/h'].map((tk, k) => ({ t: tk, i: a[k] })); };
    // The measure before the cadence leans on the dominant, so the ending sounds like an arrival.
    const lead = (bar, barNo) => { if (!dia) return bar; const out = bar.map(x => ({ ...x })), last = out.filter(x => x.i != null).pop(); if (last) { last.i = chordNear(last.i, 4); idx = last.i; } return out; };
    const rA = fillBar(lvl, time), rB = fillBar(lvl, time), bA = realise(rA, 0, true);
    let out;
    if (bars <= 4) { const bB = Math.random() < 0.4 ? shift(bA, rnd([1, -1])) : realise(rB, 1); out = [bA, bB, lead(vary(bA), 2), cadence()]; }
    else {
      const bB = realise(rB, 1), half = lead(realise(six ? ['x/q.', 'x/q.'] : time === '3/4' ? ['x', 'x/h'] : ['x', 'x', 'x/h'], 3), 3);
      const bC = realise(fillBar(lvl, time), 4), bD = Math.random() < 0.5 ? shift(bC, rnd([1, -1])) : realise(rB, 5);
      out = [bA, bB, vary(bA), half, bC, bD, lead(vary(bA), 6), cadence()];
    }
    return out.map(bar => bar.map(n => (n.i == null ? n.t : pool[n.i] + n.t.slice(1))).join(' ')).join(' | ');
  }

  // ---------- note pools per unit ----------
  const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], FL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const STEPS = { major: [2, 2, 1, 2, 2, 2, 1], hmin: [2, 1, 2, 2, 1, 3, 1], blues: [3, 2, 1, 1, 3, 2] };
  function scale(tonic, mode, n) {
    const flat = /^(F|Bb|Eb|Ab)\d/.test(tonic) && mode === 'major' || mode === 'blues', names = flat ? FL : SH, st = STEPS[mode], out = [];
    let m = M.parse(tonic).midi;
    for (let k = 0; k < n; k++) { out.push(names[m % 12] + (Math.floor(m / 12) - 1)); m += st[k % st.length]; }
    return out;
  }
  const PIANO_U = [
    { keys: ['C4'], n: 3, lvl: 0 }, { keys: ['C4'], n: 5, lvl: 0 }, { keys: ['C3'], n: 5, lvl: 0 }, { keys: ['C4'], n: 8, lvl: 2 }, { keys: ['C4'], n: 8, lvl: 2 },
    { keys: ['G4', 'F4'], n: 8, lvl: 2 }, { keys: ['C4', 'G4', 'F4'], n: 8, lvl: 4 }, { keys: ['A3'], n: 8, lvl: 6, mode: 'hmin' }, { keys: ['C4', 'G3', 'F4'], n: 10, lvl: 4 },
    { keys: ['C4', 'F4', 'G3'], n: 10, lvl: 6 }, { keys: ['D4', 'A3', 'E4', 'Bb3', 'Eb4'], n: 8, lvl: 6 }, { keys: ['C4'], n: 7, lvl: 7, mode: 'blues' },
    { keys: ['A3', 'D4', 'E4'], n: 10, lvl: 6, mode: 'hmin' }, { keys: ['C4', 'G3', 'F4'], n: 10, lvl: 6 }];      // 13 arpeggios II, 14 seventh chords II
  const pianoPool = u => { const c = PIANO_U[Math.min(u, PIANO_U.length) - 1], mode = c.mode || 'major', key = rnd(c.keys), pool = scale(key, mode, c.n), per = STEPS[mode].length;
    return { pool, dia: mode !== 'blues', tonics: pool.map((_, i) => i).filter(i => i % per === 0), lvl: c.lvl, key: M.pretty(key.replace(/\d/, '')) + (mode === 'hmin' ? ' minor' : mode === 'blues' ? ' blues' : ' major') }; };
  const gt = s => s.split(' ');
  const PENT = gt('6:5 6:8 5:5 5:7 4:5 4:7 3:5 3:7 2:5 2:8 1:5 1:8'), BLUES = gt('6:5 6:8 5:5 5:6 5:7 4:5 4:7 3:5 3:7 3:8 2:5 2:8 1:5 1:8');
  const OPEN_C = gt('5:3 4:0 4:2 4:3 3:0 3:2 2:0 2:1 2:3 1:0 1:1 1:3'), HIGH = gt('3:0 3:2 2:0 2:1 2:3 1:0 1:1 1:3');
  const GUITAR_U = [
    { pool: gt('6:0 5:0 4:0 3:0 2:0 1:0'), tonics: [0, 5], lvl: 0, key: 'open strings' }, { pool: gt('2:0 2:1 2:3 1:0 1:1 1:3'), tonics: [1], lvl: 0, key: 'strings 1 and 2' },
    { pool: OPEN_C.slice(0, 8), tonics: [0, 7], lvl: 2, key: 'C major', dia: true }, { pool: HIGH, tonics: [3], lvl: 2, key: 'C major', dia: true }, { pool: HIGH, tonics: [3], lvl: 2, key: 'C major', dia: true }, { pool: HIGH, tonics: [3], lvl: 4, key: 'C major', dia: true },
    { pool: PENT, tonics: [0, 5, 10], lvl: 4, key: 'A minor pentatonic' }, { pool: gt('6:0 6:1 6:3 5:0 5:2 5:3 4:0 4:2'), tonics: [0, 7], lvl: 4, key: 'low strings' },
    { pool: OPEN_C, tonics: [0, 7], lvl: 6, key: 'C major', dia: true }, { pool: gt('6:3 6:5 5:2 5:3 5:5 4:2 4:4 4:5 3:2 3:4 3:5 2:3 2:5 1:2 1:3'), tonics: [0, 7, 14], lvl: 6, key: 'G major', dia: true },
    { pool: BLUES, tonics: [0, 6, 12], lvl: 6, key: 'A blues' }, { pool: BLUES, tonics: [0, 6, 12], lvl: 7, key: 'A blues' },
    { pool: OPEN_C, tonics: [0, 7], lvl: 6, key: 'C major', dia: true },                                                    // 13 barre chords II
    { pool: gt('6:8 6:10 5:7 5:10 4:7 4:10 3:7 3:9 2:8 2:10 1:8 1:10'), tonics: [4, 9], lvl: 6, key: 'A minor pentatonic, box 2' },   // 14 lead II
    { pool: OPEN_C, tonics: [0, 7], lvl: 4, key: 'C major', dia: true }];                                                   // 15 fingerstyle II
  // the electric course has its units in another order, and two of its own
  const [EG, LOW] = [GUITAR_U, GUITAR_U[7]], RIFF = { pool: gt('6:0 6:4 5:0 5:2 5:4 4:0 4:2 4:4 3:2 3:4'), tonics: [2, 8], lvl: 4, key: 'A blues riff notes' };
  const EGUITAR_U = [EG[0], EG[1], EG[2], { ...LOW, lvl: 2 }, EG[3], EG[4], EG[5], EG[6], RIFF, EG[8], EG[10], EG[9], EG[12], EG[13],
    { pool: gt('3:4 3:6 3:7 2:5 2:7 1:4 1:5 1:7'), tonics: [6], lvl: 6, key: 'A major, frets 4 to 7', dia: true }];
  const TABS = { guitar: GUITAR_U, eguitar: EGUITAR_U };
  const VIOLIN_U = [
    { pool: ['G3', 'D4', 'A4', 'E5'], tonics: [1, 2], lvl: 0, key: 'open strings' }, { pool: ['G3', 'D4', 'A4', 'E5'], tonics: [1, 2], lvl: 0, key: 'open strings' },
    { pool: ['D4', 'E4', 'A4', 'B4', 'E5', 'F#5'], tonics: [0, 2], lvl: 0, key: 'open strings and first finger' },
    { pool: ['A4', 'B4', 'C#5', 'D5', 'E5'], tonics: [0], lvl: 0, key: 'A major, A string', dia: true },
    { pool: ['A4', 'B4', 'C#5', 'D5', 'E5', 'F#5', 'G#5', 'A5'], tonics: [0, 7], lvl: 2, key: 'A major', dia: true },
    { pool: ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5'], tonics: [0, 7], lvl: 2, key: 'D major', dia: true },
    { pool: ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4', 'G4'], tonics: [0, 7], lvl: 2, key: 'G major', dia: true },
    { pool: ['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G5'], tonics: [0, 7], lvl: 4, key: 'G major, upper octave', dia: true },
    { pool: ['D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5', 'E5'], tonics: [0, 7], lvl: 4, key: 'D major', dia: true },
    { pool: ['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5'], tonics: [0, 7], lvl: 4, key: 'G major', dia: true },
    { pool: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'], tonics: [0, 7], lvl: 6, key: 'D minor', dia: true },
    { pool: ['A3', 'B3', 'C#4', 'D4', 'E4', 'F#4', 'G#4', 'A4', 'B4', 'C#5', 'D5', 'E5'], tonics: [0, 7], lvl: 6, key: 'A major', dia: true }];
  const DEF = inst => INSTRUMENTS.of(inst), tab = inst => DEF(inst).fretted, single = inst => INSTRUMENTS.has(inst) && !!DEF(inst).single;
  const poolFor = (inst, u) => (tab(inst) ? TABS[inst][Math.min(u, TABS[inst].length) - 1] : inst === 'violin' ? VIOLIN_U[Math.min(u, VIOLIN_U.length) - 1] : DEF(inst).gen ? DEF(inst).pool(u) : pianoPool(u));
  // Violin: move a piece up by octaves until it clears the open G string; null if it then runs above first position.
  const vShift = (P, inst = 'violin', u) => { const ms = seq(P.notes).filter(e => e.midi != null).map(e => e.midi); if (DEF(inst).gen) return DEF(inst).fit(ms, u);
    let sh = 0; while (Math.min(...ms) + sh < 55) sh += 12; return Math.max(...ms) + sh <= 83 ? sh : null; };
  const bpmFor = u => (u <= 4 ? 66 : u <= 8 ? 76 : 84);

  const melodyItem = (inst, u, bars, n) => {
    const p = poolFor(inst, u);
    const time = u >= 9 && Math.random() < 0.2 ? '6/8' : u >= 6 && Math.random() < 0.35 ? '3/4' : '4/4';
    return timed(`New melody ${n} — ${p.key}${time === '4/4' ? '' : ', in ' + time}`, melody(p.pool, p.tonics, p.lvl, bars, { time, dia: p.dia }), { inst, time, bpm: time === '6/8' ? 96 : bpmFor(u),
      prompt: 'Freshly generated, so you have never seen it before. Look it through once, then play it with the metronome.' });
  };
  const sightItem = (inst, u, n) => { const p = poolFor(inst, u); return G.sight(inst, p.pool, 8, `Sight-reading ${n}`); };

  // ---------- technique: scales, arpeggios, runs ----------
  const KEYS = u => (u < 4 ? [] : u < 6 ? [['C4', 'major']] : u < 8 ? [['C4', 'major'], ['G4', 'major'], ['F4', 'major']]
    : u < 11 ? [['C4', 'major'], ['G4', 'major'], ['F4', 'major'], ['A3', 'hmin']] : [['C4', 'major'], ['G4', 'major'], ['F4', 'major'], ['A3', 'hmin'], ['D4', 'major'], ['A3', 'major'], ['E4', 'major'], ['Bb3', 'major'], ['Eb4', 'major']]);
  const e8 = a => a.map(x => x + '/e').join(' ');
  const inBars = (a, n) => { const bars = []; for (let i = 0; i < a.length; i += n) bars.push(a.slice(i, i + n).join(' ')); return bars.join(' | '); };
  const upDown = pool => { const run = [...pool, ...pool.slice(0, -1).reverse()], bars = []; for (let i = 0; i < run.length; i += 8) bars.push(e8(run.slice(i, i + 8))); return bars.join(' | '); };
  function technique(inst, u) {
    if (single(inst)) { const p = poolFor(inst, u);
      return [timed(`${p.key}: up and down`, u < 3 ? inBars([...p.pool, ...p.pool.slice(0, -1).reverse(), p.pool[1]], 4) : upDown(p.pool), { inst, bpm: bpmFor(u) - 10, prompt: u < 3 ? 'One note per click, from the lowest to the highest and back.' : 'Even eighth notes, each one started cleanly. Slow first, listening to every note.' }),
        timed(`${p.key}: long notes`, inBars([...p.pool].reverse().map(x => x + '/h'), 2), { inst, bpm: bpmFor(u), prompt: 'Coming down in half notes, each held for its full length with an even sound.' })]; }
    if (tab(inst)) { const p = TABS[inst][Math.min(u, TABS[inst].length) - 1];
      return [timed(`Run: ${p.key}, up and down`, upDown(p.pool), { inst, bpm: bpmFor(u) - 10, prompt: 'Even eighth notes, strict down-up picking. Slow first.' }),
        timed(`Run in quarters: ${p.key}`, inBars([...p.pool].reverse(), 4), { inst, bpm: bpmFor(u), prompt: 'Coming down, one note per click.' })]; }
    const keys = KEYS(u);
    if (!keys.length) { const p = pianoPool(u); return [timed('Five-finger pattern in time', upDown(p.pool), { inst, bpm: 60, prompt: 'Up and back down as even eighth notes.' })]; }
    return pick(keys, 2).flatMap(([k, mode]) => {
      const s = scale(k, mode, 8), name = M.pretty(k.replace(/\d/, '')) + (mode === 'hmin' ? ' harmonic minor' : ' major');
      return [timed(`${name} scale`, `${e8(s)} | ${e8(s.slice(1, 7).reverse())} ${s[0]}`, { inst, bpm: bpmFor(u) - 8, prompt: 'One octave up and down in eighth notes, with the scale fingering.' }),
        timed(`${name} arpeggio`, `${s[0]} ${s[2]} ${s[4]} ${s[7]} | ${s[4]} ${s[2]} ${s[0]}/h`, { inst, bpm: bpmFor(u), prompt: 'Root, third, fifth, octave — and back.' })];
    });
  }

  // ---------- chord progressions ----------
  const G_SHAPES = { 'B♭': 'x13331', B: 'x24442', Fm: '133111', Gm: '355333', F7: '131211', Em: '022000', Am: 'x02210', E: '022100', G: '320003', C: 'x32010', D: 'xx0232', A: 'x02220', Dm: 'xx0231', F: '133211', Bm: 'x24432', A7: 'x02020', D7: 'xx0212', E7: '020100' };
  const G_KNOWN = (u, inst = 'guitar', at = DEF(inst).at) => ['Em', 'Am', 'E', ...(u >= at.three ? ['G', 'C', 'D'] : []), ...(u >= at.prog ? ['A', 'Dm'] : []), ...(u >= at.barre ? ['F', 'Bm'] : []), ...(u >= at.sevenths ? ['A7', 'D7', 'E7'] : []), ...(u >= at.barre2 ? ['B♭', 'Fm', 'Gm', 'F7'] : [])];
  const G_PROG = ['Em Am Em Am', 'Am E Am E', 'Em Am E Am', 'G C D G', 'G D C G', 'G C G D', 'C G D G', 'Em C G D', 'G D Em C', 'C G Am Em', 'Am G C E', 'Em G D Em',
    'A D E A', 'D G A D', 'Am Dm E Am', 'D A G D', 'Em G D A', 'C Am Dm G', 'C G Am F', 'Am F C G', 'C Am F G', 'D A Bm G', 'F C G Am', 'A7 D7 A7 E7', 'E7 A7 E7 D7', 'F B♭ C F', 'Fm B♭ C Fm', 'Gm C F B♭', 'F7 B♭ C F'];
  const G_PAT = ['x x x x', 'x x/e x/e x x/e x/e', 'x x/e x/e r/e x/e x/e x/e', 'x/e x/e x/e x/e x x'];
  const P_ROOT = { C: 'C4 E4 G4', F: 'F4 A4 C5', G: 'G4 B4 D5', Am: 'A3 C4 E4', Dm: 'D4 F4 A4', E: 'E4 G#4 B4', Em: 'E4 G4 B4', G7: 'G3 B3 D4 F4', Dm7: 'D4 F4 A4 C5', Cmaj7: 'C4 E4 G4 B4' };
  const P_CLOSE = { ...P_ROOT, F: 'C4 F4 A4', G: 'B3 D4 G4', Am: 'C4 E4 A4', E: 'B3 E4 G#4', Em: 'B3 E4 G4' };
  const P_PROG = u => ['C F G C', 'C G F C', 'C F C G', 'F G C C', ...(u >= 8 ? ['C Am F G', 'C G Am F', 'Am F C G', 'Am Dm E Am', 'C Am Dm G', 'Am Em F G'] : []), ...(u >= 10 ? ['Dm7 G7 Cmaj7 Cmaj7', 'Cmaj7 Am Dm7 G7', 'Dm7 G7 C Am'] : [])];
  function chords(inst, u) {
    if (tab(inst)) {
      const known = G_KNOWN(u, inst), ok = G_PROG.filter(p => p.split(' ').every(c => known.includes(c)));
      return pick(ok, 2).flatMap(p => { const names = p.split(' ');
        return [strumG(`Chord changes: ${names.join(' → ')}`, names.map(c => [c, G_SHAPES[c]]), 'One slow strum per chord; the app checks every chord and moves on when it is right.', inst),
          G.strumT(`In rhythm: ${names.join(' – ')}`, names.join(' | '), u >= DEF(inst).at.three ? rnd(G_PAT) : G_PAT[0], 4, bpmFor(u), undefined, inst)]; });
    }
    const voic = u >= 7 ? P_CLOSE : P_ROOT;
    return pick(P_PROG(u), 3).map(p => { const names = p.split(' ');
      return blockP(`Progression: ${names.join(' → ')}`, names.map(c => [c, voic[c]]), u >= 7 ? 'Block chords in close position — follow the staff for which note goes on the bottom.' : 'Block chords, all notes together.'); });
  }

  // ---------- public-domain themes ----------
  function themes(track, u, n) {
    const max = u <= 4 ? 1 : u <= 8 ? 2 : 3, inst = track === 'reading' ? 'piano' : track;
    const fits = k => { const P = PIECES[k]; if (P.study || P.lvl > max) return false;
      if (single(inst)) return vShift(P, inst, DEF(inst).gen ? u : undefined) != null;
      if (!tab(inst)) return true;
      const ms = seq(P.notes).filter(e => e.midi != null).map(e => e.midi), lo = Math.min(...ms), hi = Math.max(...ms);
      return (hi > 69 && lo - 12 >= 40 ? hi - 12 : hi) <= 76 && lo >= 40; };
    const tapOnly = INSTRUMENTS.of(track).rhythmOnly, chosen = pick(Object.keys(PIECES).filter(tapOnly ? k => !PIECES[k].study && PIECES[k].lvl <= max : fits), n);
    if (!chosen.length && !tapOnly) return [melodyItem(inst, u, 8, 1)];      // nothing fits the notes learned so far: a generated tune instead
    return chosen.flatMap(k => { const P = PIECES[k], o = { inst, bpm: P.bpm, time: P.time, keySig: P.keySig, chords: P.chords, shift: single(inst) ? vShift(P, inst, DEF(inst).gen ? u : undefined) || undefined : undefined };
      const title = `${P.name} — ${P.by}`;
      if (tapOnly) return [timed(`Play the rhythm: ${P.name}`, G.toX(P.notes), { inst: 'tap', bpm: P.bpm, time: P.time, prompt: `${P.by}. Play the rhythm of the melody with the metronome, alternating hands.` })];
      if (track === 'reading') { const ev = seq(P.notes).filter(e => e.midi != null);
        return [timed(`Tap the rhythm: ${P.name}`, G.toX(P.notes), { inst: 'tap', bpm: P.bpm, time: P.time, prompt: `${P.by}. Tap the rhythm of the melody with the metronome.` }),
          { kind: 'play', inst: 'piano', sight: true, title: `Read the notes: ${P.name}`, notes: ev.slice(0, 24).map(e => ({ midi: e.midi, name: e.name, spelled: e.spelled })), prompt: 'Read each note and play it on the keyboard. No hints.' }]; }
      return [timed(title, P.notes, { ...o, prompt: 'A real theme, chosen at random for your level. Use Slow first; the whole thing with the metronome.' })]; });
  }

  // ---------- reading-track question sets ----------
  function noteNaming(u, n) {
    return Array.from({ length: n }, (_, k) => { const uu = 1 + Math.floor(Math.random() * u), pool = G.READ_POOL[uu - 1], name = rnd(pool), clef = G.clefFor(uu, name);
      return /[#b]/.test(name) ? accQ(clef, name) : noteQ(clef, name); });
  }
  const theory = (track, u, n) => G.review(track, u, n);

  // ---------- what each track offers ----------
  // u: the unit somebody has reached. In an open course, which has no order: the lesson to practice, or a list of lessons (by unit).
  function types(track, u) {
    const inst = track;
    if (G.FLAT.includes(track)) {
      // theory, ear training and performing: each lesson has its own question maker, so a set can be new every time
      const open = G.OPEN.includes(track), own = [].concat(u), ls = LESSONS.filter(l => l.track === track && (open ? own.includes(l.unit) : l.unit <= u)), fresh = n => (open ? C.different(n, () => rnd(ls).more()) : Array.from({ length: n }, (_, k) => (k % 2 ? ls[ls.length - 1] : rnd(ls)).more())), listen = n => Array.from({ length: n }, () => earQ(Math.max(4, Math.ceil(u / 2))));
      const d = G.depth(track, u);
      if (track === 'ear') return [
        { key: 'technique', label: 'Listening drill', desc: 'Eight new questions to answer by ear, half of them from your latest lesson.', make: () => fresh(8) },
        { key: 'melody', label: 'Name what you hear', desc: 'Short phrases to work out note by note, starting from a note you are given.', make: () => [1, 2, 3].map(() => earPlay(track, Math.min(12, d))) },
        { key: 'rhythm', label: 'Rhythm by ear', desc: 'Listen to a rhythm, then tap it back in time.', make: () => [1, 2, 3].map(() => earRhythm(Math.min(8, d))) },
        { key: 'themes', label: 'Mixed quiz', desc: 'Eight questions drawn from every lesson so far.', make: () => theory(track, u, 8) },
        { key: 'mixed', label: 'Mixed session', desc: 'A bit of everything: questions, a phrase to name and a rhythm to tap.', make: () => [...fresh(5), earPlay(track, Math.min(12, d)), earRhythm(Math.min(8, d))] },
      ];
      const heard = [() => EAR.shaped(), () => EAR.strict(), () => EAR.together(), () => EAR.style(), () => EAR.tuned({ cents: [35, 25] }), () => EAR.feature()];
      const about = ls.length === 1 ? `“${ls[0].title}”` : 'the lessons you have taken';
      if (track === 'perform') return [
        { key: 'technique', label: 'Listening to performances', desc: 'Eight questions by ear: who shapes the phrase, who keeps time, who is together, and in which style.', make: () => C.different(8, k => heard[k % heard.length]()) },
        { key: 'drill', label: 'Skill drill', desc: `Ten freshly made questions on ${about}.`, make: () => fresh(10) },
        { key: 'themes', label: 'Mixed quiz', desc: `Eight questions drawn from ${about}.`, make: () => theory(track, own, 8) },
        { key: 'mixed', label: 'Mixed session', desc: `Questions on ${about}, and performances to listen to.`, make: () => { const asked = theory(track, own, 6), four = pick(heard, 4); return [...asked, ...C.different(4, k => four[k % 4](), asked)]; } },
      ];
      return [
        { key: 'technique', label: 'Ear training', desc: 'Eight things to identify by sound.', make: () => listen(8) },
        { key: 'drill', label: 'Skill drill', desc: 'Ten freshly made questions, half of them on your latest lesson.', make: () => fresh(10) },
        { key: 'themes', label: 'Mixed quiz', desc: 'Eight questions drawn from every lesson so far.', make: () => theory(track, u, 8) },
        { key: 'theory', label: 'Theory quiz', desc: '10 questions drawn from every lesson so far.', make: () => theory(track, u, 10) },
        { key: 'mixed', label: 'Mixed session', desc: 'Questions and listening together.', make: () => [...theory(track, u, 6), ...listen(4)] },
      ];
    }
    if (INSTRUMENTS.of(track).rhythmOnly) return [
      { key: 'technique', label: 'Rhythm reading', desc: 'Four new rhythm lines to play with the metronome.', make: () => [1, 2, 3, 4].map(n => G.rhythmItem(1 + Math.floor(Math.random() * u), `Rhythm ${n}`)) },
      { key: 'themes', label: 'Real rhythms', desc: 'The rhythm of two well-known melodies, picked at random.', make: () => themes(track, u, 2) },
      { key: 'theory', label: 'Theory quiz', desc: '10 questions drawn from every unit so far.', make: () => theory(track, u, 10) },
      { key: 'mixed', label: 'Mixed session', desc: 'Rhythm lines, a real rhythm and a few questions.', make: () => [G.rhythmItem(u, 'Rhythm 1'), G.rhythmItem(Math.max(1, u - 1), 'Rhythm 2'), ...themes(track, u, 1), ...theory(track, u, 3)] },
    ];
    if (track === 'reading') return [
      { key: 'place', label: 'Place the notes', desc: 'You are given note names and click where each belongs on the staff — writing, not just reading.', make: () => [...[1, 2, 3].map(k => place(1 + Math.floor(Math.random() * u), 5, `Place the notes ${k}`)), ...(u >= 7 ? [placeKey(u), placeKey(u)] : [])] },
      ...(u >= 19 && C.scores ? [{ key: 'follow', label: 'Follow a score', desc: 'A score excerpt plays and stops; you click the measure where it stopped.', make: () => Object.keys(C.scores.list).filter(k => u >= 25 || !/^fifth/.test(k)).map(k => ({ kind: 'follow', score: k, rounds: 3, title: `Follow the score: ${C.scores.list[k].name}`, prompt: 'Press Play and follow the moving line with your eyes. The music will stop before the end: click the measure where it stopped.' })) }] : []),
      { key: 'notes', label: 'Note naming', desc: '10 notes to name, from every clef and range you have covered.', make: () => noteNaming(u, 10) },
      { key: 'rhythm', label: 'Rhythm tapping', desc: 'Four new rhythm lines to tap with the metronome.', make: () => [1, 2, 3, 4].map(n => G.rhythmItem(1 + Math.floor(Math.random() * u), `Rhythm ${n}`)) },
      { key: 'sight', label: 'Sight-reading', desc: 'Read new note sequences and play them on the keyboard, with no hints.', make: () => [1, 2, 3, 4].map(n => { const uu = 1 + Math.floor(Math.random() * u); return G.sight('piano', G.READ_POOL[uu - 1], 8, `Sight-reading ${n}`, G.unitClef(uu)); }) },
      { key: 'themes', label: 'Real themes', desc: 'Two well-known melodies picked at random: tap the rhythm, then read the notes.', make: () => themes(track, u, 2) },
      ...(u >= 7 ? [{ key: 'keys', label: 'Key signatures', desc: '8 key signatures to identify.', make: () => shuffle([-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]).slice(0, 8).map((k, i) => keySigQ(k, u >= 10 && i % 2 === 1, i % 3 === 2 ? 'bass' : 'treble')) }] : []),
      ...(u >= 9 ? [{ key: 'intervals', label: 'Intervals', desc: '8 intervals to recognize on the staff.', make: () => Array.from({ length: 8 }, intervalQ) }] : []),
      { key: 'theory', label: 'Theory quiz', desc: '10 questions drawn from every unit so far.', make: () => theory(track, u, 10) },
      { key: 'mixed', label: 'Mixed session', desc: 'A bit of everything.', make: () => [...noteNaming(u, 4), G.rhythmItem(u, 'Rhythm'), G.sight('piano', G.READ_POOL[u - 1], 8, 'Sight-reading', G.unitClef(u)), ...themes(track, u, 1), ...theory(track, u, 3)] },
    ];
    return [
      { key: 'melody', label: 'New melodies', desc: `Three freshly generated tunes ${tab(inst) ? 'in tab' : 'on the staff'}, played with the metronome.`, make: () => [melodyItem(inst, u, 4, 1), melodyItem(inst, u, 8, 2), melodyItem(inst, u, 8, 3)] },
      { key: 'sight', label: 'Sight-reading', desc: 'Four new note sequences with no hints and no clock.', make: () => [1, 2, 3, 4].map(n => sightItem(inst, u, n)) },
      { key: 'technique', label: tab(inst) ? 'Scale runs' : inst === 'violin' ? 'Scales & long bows' : single(inst) ? 'Runs & long notes' : 'Scales & arpeggios', desc: inst !== 'piano' ? 'This unit\'s notes as timed runs.' : 'Scales and arpeggios in keys you have learned, chosen at random.', make: () => technique(inst, u) },
      ...(inst === 'mallets' && u >= 3 ? [{ key: 'dyads', label: 'Two-note chords', desc: 'Thirds and sixths played with both mallets at once, built from the bars you know.', make: () => dyads(u) }] : []),
      ...(single(inst) && u >= 4 ? [{ key: 'chords', label: 'Broken chords', desc: 'Chords played one note at a time, built from the notes you know.', make: () => arps(inst, u) }] : []),
      ...(!single(inst) && (tab(inst) ? u >= DEF(inst).at.first : u >= 5) ? [{ key: 'chords', label: 'Chord progressions', desc: 'Random progressions built from the chords you know.', make: () => chords(inst, u) }] : []),
      { key: 'themes', label: 'Real themes', desc: 'Two public-domain melodies picked at random for your level.', make: () => themes(track, u, 2) },
      { key: 'theory', label: 'Theory quiz', desc: '10 questions drawn from every unit so far.', make: () => theory(track, u, 10) },
      { key: 'mixed', label: 'Mixed session', desc: 'A melody, sight-reading, technique, a theme and a few questions.', make: () => [melodyItem(inst, u, 8, 1), sightItem(inst, u, 1), technique(inst, u)[0], ...themes(track, u, 1), ...theory(track, u, 3)] },
    ];
  }

  // ---------- ABC notation importer ----------
  // Handles the common subset: headers T M L K Q, notes with accidentals and octave marks, lengths, rests, bar lines,
  // ties, dotted pairs (> <), triplets, repeats with first and second endings, and chords (top line only).
  const KEY_SH = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7, 'G#': 8, 'D#': 9, 'A#': 10, Fb: -8 };
  const MODE = { m: -3, min: -3, aeo: -3, dor: -2, mix: -1, maj: 0, ion: 0, lyd: 1, phr: -4, loc: -5 };
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const LENS = [[4, 'w'], [3, 'h.'], [2, 'h'], [1.5, 'q.'], [1, 'q'], [0.75, 'e.'], [0.5, 'e'], [0.375, 's.'], [0.25, 's']];
  const TRIPS = [[4 / 3, 'ht'], [2 / 3, 'qt'], [1 / 3, 'et'], [1 / 6, 'st']];
  // A tune starts with “X:1”, which to Safari looks like a web address. Copied with a page's own Copy button on an iPhone or iPad (ChatGPT, Google) it is
  // pasted as one: x:1%0AT:My%20Tune%0A…, with a small x. (js/app.js asks for the proper text first; this is for when it can't be had.) In ABC a % starts a
  // comment, and nearly the whole tune would be skipped. readable() gives such text its spaces and line breaks back, also when it is part of the
  // address of a page. Ordinary ABC, comments and all, stays as it is: an address has no spaces in it, so only a line
  // without any, with a coded line break or several other codes, is taken for one.
  const coded = s => s.split('\n').some(l => !/\s/.test(l.trim()) && (/%0[AD]/i.test(l) || (l.match(/\S%[2-7][0-9A-F](?=\S)/gi) || []).length >= 3));
  const uncode = s => { try { return decodeURIComponent(s); } catch (e) { return s.replace(/(?:%[0-9A-F]{2})+/gi, x => { try { return decodeURIComponent(x); } catch (e2) { return x.replace(/%(..)/g, (_, h) => String.fromCharCode(parseInt(h, 16))); } }); } };
  function readable(text) {
    let t = String(text).replace(/[\uFEFF\u200B-\u200D\u2060]/g, ''); const was = coded(t);
    for (let k = 0; k < 3 && coded(t); k++) {
      const link = /^\s*(?:https?:\/\/|data:)\S*?(X(?::|%3A)[^\s&]*)/i.exec(t);
      if (link) t = link[1];
      if (!/\s|%20/.test(t.trim())) t = t.replace(/\+/g, ' ');                // the other way of writing a space in an address
      t = uncode(t);
    }
    if (was) t = t.replace(/^\s*[a-z]:(?!\/\/)/, x => x.toUpperCase());              // the first letter of an address is made small
    if (/&(?:amp|quot|lt|gt|nbsp|#\d+);/i.test(t)) t = t.replace(/&(amp|quot|lt|gt|nbsp|#\d+);/gi, (_, n) => (n[0] === '#' ? String.fromCharCode(+n.slice(1)) : { amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ' }[n.toLowerCase()]));
    return t.replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/\u00A0/g, ' ').replace(/[“”]/g, '"');
  }
  function abc(text) {
    const hdr = {}, music = [];
    let first = '', other = false;
    text = readable(text);
    if (/^\s*https?:\/\/\S/i.test(text) && !/^K:/m.test(text)) throw new Error('That is the address of a page, not the tune itself. Open the page, copy the ABC text there (it starts with “X:”), and paste that.');
    const starts = [...text.matchAll(/^X:/gm)].map(m => m.index), more = Math.max(0, starts.length - 1);      // several tunes at once: the first one
    if (more) text = text.slice(0, starts[1]);
    text.split('\n').forEach(raw => { const line = raw.replace(/%.*$/, '').trim(); if (!line) return;
      const m = /^([A-Za-z]):(?!\|)\s*(.*)$/.exec(line), body = 'K' in hdr, v = body && (m && m[1] === 'V' ? m[2] : (/^\[V:\s*([^\]]*)\]/.exec(line) || [])[1]);
      if (v) { const id = v.split(/\s/)[0]; first = first || id; other = id !== first; }                 // several voices: only the first is the tune
      if (m) { if (body && m[1] === 'K') { if (!other) music.push(`[K:${m[2]}]`); } else if (!(m[1] in hdr)) hdr[m[1]] = m[2].trim(); }
      else if (!other) music.push(line); });
    if (!('K' in hdr)) throw new Error('This does not look like ABC notation: there is no “K:” (key) line. Copy the whole tune, starting from its “X:” or “T:” line.');
    if (!music.length) throw new Error('No notes found. Paste the whole tune, including the lines after “K:”.');
    let [a, b] = [4, 4];
    const M_ = (hdr.M || '4/4').trim();
    if (M_ === 'C|') [a, b] = [2, 2]; else if (/^\d+\/\d+$/.test(M_)) [a, b] = M_.split('/').map(Number);
    if (!a || !b) throw new Error('The time signature (the “M:” line) of this tune cannot be right.');
    const lm = /^(\d+)\/(\d+)$/.exec(hdr.L || ''), L = lm && +lm[1] && +lm[2] ? lm[1] / lm[2] : a / b < 0.75 ? 1 / 16 : 1 / 8;
    const keyOf = k => { const km = /^([A-G])([#b]?)\s*([A-Za-z]*)/.exec(k || 'C') || ['', 'C', '', ''], mode = km[3].toLowerCase().slice(0, 3);
      return Math.max(-7, Math.min(7, (KEY_SH[km[1] + km[2]] || 0) + (mode === 'maj' ? 0 : mode[0] === 'm' && mode !== 'mix' ? -3 : MODE[mode] || 0))); };
    const accOf = n => Object.fromEntries((n > 0 ? 'FCGDAEB'.slice(0, n) : 'BEADGCF'.slice(0, -n)).split('').map(l => [l, Math.sign(n)]));
    const ks = keyOf(hdr.K);
    let keyAcc = accOf(ks);
    // tempo in quarter notes a minute: “3/8=116” counts dotted quarters, “1/4 1/8=80” the sum of both, a bare “120” quarters
    const Q = (hdr.Q || '').replace(/"[^"]*"/g, ''), qv = +(/=\s*(\d+)/.exec(Q) || /^\s*(\d+)\s*$/.exec(Q) || [])[1], qu = (Q.split('=')[0].match(/\d+\/[1-9]\d*/g) || []).reduce((t, f) => t + f.split('/')[0] / f.split('/')[1], 0);
    const quarters = !qv ? 90 : /=/.test(Q) && qu ? qv * qu * 4 : qv, barLen = (a * 4) / b;
    const body = music.join(' ').replace(/"[^"]*"/g, '').replace(/![^!]*!/g, '').replace(/\{[^}]*\}/g, '').replace(/\+[a-z]+\+/gi, '').replace(/\[(?!K:)[A-Za-z]:[^\]]*\]/g, '');
    const re = /(\|\]|\|\||\[\||\|:|:\||::|\|[12]?|\[[12])|(\(\d(?::\d*){0,2})|(\[(?!K:))|(\])|([\^_=]*)([A-Ga-gzx])([,']*)(\d*)(\/*)(\d*)|(>+|<+)|(-)|([ZX])(\d*)|\[K:([^\]]*)\]/g;
    const ev = [];
    let m, barAcc = {}, inChord = false, chordSeen = false, tie = false, nextMul = 1, trip = 0;
    while ((m = re.exec(body))) {
      if (m[1]) { const b = m[1], rep = b === '|:' ? 'start' : b === ':|' ? 'end' : b === '::' ? 'both' : /1$/.test(b) ? 'v1' : /2$/.test(b) ? 'v2' : null;
        if (rep || (ev.length && !ev[ev.length - 1].bar)) ev.push({ bar: true, rep }); barAcc = {}; trip = 0; }
      else if (m[2]) { const [p, q, r] = m[2].slice(1).split(':'); if (p !== '3' || (q && q !== '2')) throw new Error('This tune uses a tuplet other than a triplet, which the importer does not support.'); trip = +r || 3; }
      else if (m[3]) { inChord = true; chordSeen = false; }
      else if (m[4]) inChord = false;
      else if (m[6]) {
        if (inChord && chordSeen) continue;
        chordSeen = true;
        const num = m[8] ? +m[8] : 1, den = m[9] ? (m[10] ? +m[10] : Math.pow(2, m[9].length)) : 1;
        if (!num || !den) throw new Error(`One note has a length that cannot be right: “${m[0]}”.`);
        const beats = L * 4 * (num / den) * nextMul * (trip > 0 ? 2 / 3 : 1); nextMul = 1; if (trip > 0) trip--;
        if (/[zx]/.test(m[6])) { ev.push({ rest: true, beats }); tie = false; continue; }
        const letter = m[6].toUpperCase(), oct = (m[6] === letter ? 4 : 5) + (m[7].match(/'/g) || []).length - (m[7].match(/,/g) || []).length;
        let acc;
        if (m[5]) { acc = m[5].includes('=') ? 0 : m[5].split('').reduce((s, c) => s + (c === '^' ? 1 : -1), 0); barAcc[letter + oct] = acc; }
        else acc = barAcc[letter + oct] != null ? barAcc[letter + oct] : keyAcc[letter] || 0;
        const midi = (oct + 1) * 12 + SEMI[letter] + acc, last = ev[ev.length - 1], prev = last && last.bar ? ev[ev.length - 2] : last;
        if (tie && prev && prev.midi === midi) { prev.beats += beats; prev.part = beats; }       // tied: one longer note (part: what > and < work on)
        else ev.push({ midi, beats, name: letter + (acc > 0 ? '#' : 'b').repeat(Math.abs(acc)) + oct });
        tie = false;
      } else if (m[11]) { const last = ev[ev.length - 1], small = Math.pow(2, -m[11].length), big = 2 - small, up = m[11][0] === '>'; if (last && !last.bar) { last.beats += (last.part || last.beats) * ((up ? big : small) - 1); nextMul = up ? small : big; } }      // A>B, and A>>B for the double-dotted kind
      else if (m[12]) tie = true;
      else if (m[13]) { ev.push({ rest: true, beats: barLen * (+m[14] || 1) }); tie = false; }                  // Z4: four measures of rest
      else if (m[15] != null) { keyAcc = accOf(keyOf(m[15])); barAcc = {}; }                                    // the key changes on the way
    }
    // Play repeats: |: … :| twice, taking the first ending the first time and the second ending the second.
    const flat = [];
    let secStart = 0, v1 = -1;
    const pushBar = () => { if (flat.length && !flat[flat.length - 1].bar) flat.push({ bar: true }); };
    ev.forEach((e, i) => {
      if (!e.bar) { flat.push(e); return; }
      if (e.rep === 'start') { pushBar(); secStart = i + 1; v1 = -1; }
      else if (e.rep === 'v1') { pushBar(); v1 = i; }
      else if (e.rep === 'end' || e.rep === 'both') {
        // Many tunes end a repeated section with a short measure whose missing beat is the pickup to the NEXT section.
        // Going back to a section that has no such pickup, fill the gap with a rest so the measures stay aligned.
        const span = (from, to) => { let t = 0; for (let k = from; k < to; k++) { if (ev[k].bar) break; t += ev[k].beats; } return t; };
        let j = i; while (j > 0 && !ev[j - 1].bar) j--;
        const lastBar = span(j, i), firstBar = span(secStart, ev.length), pick = firstBar < barLen - 1e-6 ? firstBar : 0, over = (lastBar + pick) % barLen;
        if (lastBar < barLen - 1e-6 && over > 1e-6 && barLen - over > 1e-6) flat.push({ rest: true, beats: barLen - over });
        pushBar(); ev.slice(secStart, v1 >= 0 ? v1 : i).forEach(x => (x.bar ? pushBar() : flat.push({ ...x }))); pushBar(); if (e.rep === 'both') secStart = i + 1; v1 = -1; }
     
      else pushBar();
    });
    ev.length = 0; ev.push(...flat);
    const notes = ev.filter(e => e.midi != null);
    if (notes.length < 2) throw new Error('Could not read any notes from that text. Is it ABC notation?');
    if (notes.length > 400) throw new Error('That tune is very long (over 400 notes). Paste one section at a time.');
    const firstBar = ev.findIndex(e => e.bar), pickup = firstBar < 0 ? 0 : ev.slice(0, firstBar).reduce((s, e) => s + e.beats, 0);
    if (pickup > 1e-6 && pickup < barLen - 1e-6) ev.unshift({ rest: true, beats: barLen - pickup });
    // Write the notes out, with bar lines by counting beats, so that a repeat that returns to a pickup still lines up with the metronome. A note
    // held over a bar line, or longer than any single note, becomes two or more joined by ties (~).
    const toks = [], near = (x, y) => Math.abs(x - y) < 1e-6;
    let at = 0;                                            // beats since the last bar line
    ev.filter(e => !e.bar).forEach(e => {
      const name = e.rest ? 'r' : e.name, step = b => { at += b; if (near(at, barLen) || at > barLen) { at = near(at, barLen) ? 0 : at % barLen; toks.push('|'); } };
      const trip3 = b => TRIPS.find(([v]) => Math.abs(v - b) < 0.01), mix = !trip3(e.beats) && LENS.find(([v]) => v < e.beats && trip3(e.beats - v)), tr = trip3(mix ? e.beats - mix[0] : e.beats);      // mix: a triplet note tied to a plain one
      if (tr) { if (mix) { toks.push(name + '/' + mix[1] + (e.rest ? '' : '~')); step(mix[0]); } toks.push(name + '/' + tr[1]); step(tr[0]); return; }
      let left = e.beats;
      while (left > 1e-6) {
        const fit = LENS.find(([v]) => v <= Math.min(left, barLen - at) + 1e-6);
        if (!fit) throw new Error('This tune has a note length the importer cannot write (shorter than a sixteenth, or a tuplet).');
        left -= fit[0]; toks.push(name + (fit[1] === 'q' ? '' : '/' + fit[1]) + (left > 1e-6 && !e.rest ? '~' : '')); step(fit[0]);
      }
    });
    while (toks[toks.length - 1] === '|') toks.pop();
    return { title: (hdr.T || 'Imported tune').replace(/</g, '‹').replace(/>/g, '›'), more, time: `${a}/${b}`, bpm: Math.max(40, Math.min(200, Math.round(quarters))), notes: toks.join(' '), keySig: ks, count: notes.length, lo: Math.min(...notes.map(n => n.midi)), hi: Math.max(...notes.map(n => n.midi)) };
  }
  // Turn an imported tune into exercises for a track.
  function fromAbc(track, text) {
    if (G.FLAT.includes(track)) track = 'reading';
    const t = abc(text), inst = track === 'reading' ? 'piano' : track;
    let shift = 0, beyond = '';
    if (single(inst)) { const [lo, hi] = DEF(inst).range; while (t.lo + shift < lo) shift += 12; while (t.hi + shift > hi && t.lo + shift - 12 >= lo) shift -= 12;
      const ms = seq(t.notes).filter(e => e.midi != null).map(e => e.midi), can = k => ms.every(m => (DEF(inst).playable ? DEF(inst).playable(m + k) : DEF(inst).place ? !!DEF(inst).place(m + k) : true));      // the nearest octave that has a fingering for every note
      const fits = [shift, shift - 12, shift + 12, shift - 24, shift + 24].find(can); if (fits != null) shift = fits; else beyond = ' Some of its notes lie outside what this course teaches.'; }
    if (tab(inst)) { while (t.lo + shift < 40) shift += 12; while (t.hi + shift > 76 && t.lo + shift - 12 >= 40) shift -= 12; }
    if (track === 'reading') { const evs = seq(t.notes).filter(e => e.midi != null && !e.tied);
      return { title: t.title, more: t.more, items: [timed(`Tap the rhythm: ${t.title}`, G.toX(t.notes), { inst: 'tap', bpm: t.bpm, time: t.time, prompt: 'Tap the rhythm with the metronome.' }),
        { kind: 'play', inst: 'piano', sight: true, title: `Read the notes: ${t.title}`, notes: evs.slice(0, 32).map(e => ({ midi: e.midi, name: e.name, spelled: e.spelled })), prompt: 'Read each note and play it. No hints.' }] }; }
    return { title: t.title, more: t.more, items: [timed(t.title, t.notes, { inst, bpm: t.bpm, time: t.time, keySig: t.keySig, shift: shift || undefined, prompt: `Imported tune, ${t.count} notes, with its repeats played out.${beyond} Use Slow first.` })] };
  }
  const SAMPLE = 'X:1\nT:Sample Tune\nM:4/4\nL:1/8\nQ:1/4=90\nK:G\nD2 | G2 G2 B2 d2 | c2 A2 A4 | B2 G2 A2 F2 | G6 |]';

  // =====================================================================================
  // Roadmap phase 2: ear training, read-ahead, fluency, dynamics and touch, hands together, strumming
  // =====================================================================================
  // ---- 2.1 ear training: identify what you hear (the questions are made in ear.js) ----
  const earQ = (u, track) => EAR.forUnit(u, !track || /^(piano|reading|ear|theory|perform)$/.test(track) ? undefined : INSTRUMENTS.of(track).clef);      // (its music stands in the clef of the instrument)
  // ---- 2.2 play it back, and rhythm dictation ----
  const SH_C = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
  function earPlay(track, u) {
    const names = track === 'reading' || track === 'ear', inst = names ? 'piano' : track, pool = track === 'ear' ? SH_C.slice(0, u < 5 ? 3 : u < 8 ? 5 : 8) : poolFor(inst, names ? Math.min(u, 5) : u).pool;
    const n = u < 3 ? 3 : u < 7 ? 4 : 5, top = pool.length - 1, line = [];
    let i = Math.floor(Math.random() * pool.length);
    for (let k = 0; k < n; k++) { line.push(pool[i]); i = Math.max(0, Math.min(top, i + rnd(u < 4 ? [-1, 1, 1, -1, 0] : [-2, -1, -1, 1, 1, 2]))); }
    return { kind: 'play', inst, byEar: true, title: 'Play it back', notes: tab(inst) ? C.gn(line.join(' ')) : C.pn(line.join(' ')),
      prompt: 'You are given the starting note. Listen to the phrase, then find the rest by ear.' };
  }
  function earRhythm(u) {
    const lvl = Math.min(u, 10) - 1;
    return timed('Rhythm by ear', fillBar(lvl).join(' ') + ' | x x x/h', { inst: 'tap', bpm: G.R_BPM[lvl], byEar: true,
      prompt: 'Two measures. Listen to the rhythm against the click, then tap it back in time.' });
  }
  const earSet = (track, u) => [earQ(u, track), earQ(u, track), earQ(u, track), earPlay(track, u), earQ(u, track), earQ(u, track), earRhythm(u), earPlay(track, u)];

  // ---- 2.6 reading ahead, and the note-naming sprint ----
  function ahead(track, u, n) {
    const inst = track === 'reading' ? 'piano' : track, p = poolFor(inst, track === 'reading' ? Math.min(u, 7) : u);
    return timed(`Read ahead ${n}`, melody(p.pool, p.tonics, Math.min(p.lvl, 2), 4, { dia: p.dia }), { inst, bpm: track === 'reading' ? 52 : 60, vanish: true,
      prompt: 'Each measure disappears the moment it starts, so your eyes must already be on the next one. Read the first measure during the count-in.' });
  }
  function fluency(u, seconds) {
    const seen = new Map();
    G.READ_POOL.slice(0, Math.min(u, 25)).forEach((pool, k) => pool.forEach(nm => { if (!/[#b]/.test(nm)) seen.set(nm + (k === 12 ? 'a' : k === 1 || k === 10 ? 'b' : 't'), { name: nm, clef: k === 12 ? 'alto' : k === 1 || k === 10 || M.parse(nm).midi < 55 ? 'bass' : 'treble' }); }));
    return { kind: 'fluency', key: 'reading', title: `Note-naming sprint (${seconds} seconds)`, seconds, target: u <= 2 ? 20 : u <= 6 ? 30 : 40, pool: [...seen.values()],
      prompt: 'Name as many notes as you can before the time runs out — click a letter or press A–G on your keyboard. Your best notes-per-minute is kept.' };
  }

  // ---- 2.5 dynamics and articulation (graded from a MIDI keyboard) ----
  function touch(u) {
    const pool = pianoPool(u).pool, top = pool.length - 1, z = [];
    for (let k = 0, i = 0, d = 1; k < 8; k++) { z.push(pool[i]); if (i + d > top || i + d < 0) d = -d; i += d; }
    const two = inBars(z, 4), four = `${two} | ${inBars(z.slice(0, 4), 4)} | ${z[4]} ${z[5]} ${z[6]}/h`, o = { inst: 'piano', bpm: 66 };
    return [
      timed('Soft, then loud', four, { ...o, expr: { type: 'pf', split: 8 }, prompt: 'Measures 1–2 piano (soft), measures 3–4 forte (loud). The notes repeat; only the volume changes.' }),
      timed('Crescendo', two, { ...o, expr: { type: 'cresc' }, prompt: 'Start soft and grow a little on every note.' }),
      timed('Diminuendo', two, { ...o, expr: { type: 'dim' }, prompt: 'Start strong and fade a little on every note.' }),
      timed('Staccato', two, { ...o, expr: { type: 'staccato' }, prompt: 'Every note short and detached: the key bounces straight back up.' }),
      timed('Legato', two, { ...o, expr: { type: 'legato' }, prompt: 'Every note joined to the next: hold each key until the next one goes down.' }),
    ];
  }

  // ---- 2.4 hands together ----
  const HT = { 4: 'twinkle', 5: 'jingle', 6: 'minuet', 7: 'alberti', 8: 'greensleeves', 9: 'bach', 10: 'iivi', 11: 'susanna', 12: 'furelise' };
  function hands(u, key) {
    key = key || HT[u];
    const P = PIECES[key], shift = key === 'susanna' ? 2 : undefined, o = { inst: 'piano', bpm: Math.round(P.bpm * 0.85), time: P.time, keySig: P.keySig, shift };
    return [
      timed(`${P.name}: left hand alone`, P.lh, { ...o, clef: 'bass', prompt: 'The left-hand part by itself, until it needs no thought. This one is graded by microphone or MIDI as usual.' }),
      timed(`${P.name}: hands together`, P.rh || P.notes, { ...o, lh: P.lh, prompt: 'Both hands. Use Slow, and let the left hand be the quieter of the two. Notes that line up vertically are played at the same instant.' }),
    ];
  }
  const grandHtml = it => { const rh = it.seq.filter(x => !x.bar), lh = it.lh.filter(x => !x.bar), minDur = Math.min(...[...rh, ...lh].map(e => e.beats)), ppb = Math.max(40, Math.min(104, 22 / minDur));
    const nBars = Math.round(it.totalBeats / it.barLen), per = Math.max(1, Math.floor(640 / (it.barLen * ppb))), out = [];
    for (let b = 0; b < nBars; b += per) { const from = b * it.barLen, to = Math.min(nBars, b + per) * it.barLen, f = e => e.at >= from - 1e-6 && e.at < to - 1e-6;
      out.push(`<div class="scroll">${R.grandStaff({ rh: rh.filter(f), lh: lh.filter(f), from, to, barLen: it.barLen, ppb, time: b === 0 ? it.time : null, keySig: it.keySig, meter: it.time })}</div>`); }
    return out.join(''); };

  // ---- 2.7 strumming direction and muting ----
  const STRUMS = (u, inst) => [['All down-strokes', 'x x x x'], ['Down, down-up', 'x x/e x/e x x/e x/e'], ['The universal pattern', 'x x/e x/e r/e x/e x/e x/e'], ['Steady eighths, down-up', 'x/e x/e x/e x/e x/e x/e x/e x/e'],
    ...(u >= 8 ? [['Muted backbeat', 'x/e x/e m/e x/e x/e x/e m/e x/e']] : []), ...(u >= DEF(inst).at.sixteenths ? [['Sixteenth-note strum', 'x/e x/s x/s x/e x/s x/s x/e x/s x/s x/e x/s x/s']] : [])];
  function strums(u, n, inst) {
    const known = G_KNOWN(u, inst), ok = G_PROG.filter(p => p.split(' ').every(c => known.includes(c)));
    return pick(STRUMS(u, inst), n).map(([name, pat]) => { const prog = rnd(ok).split(' ');
      const it = G.strumT(`${name}: ${prog.join(' – ')}`, prog.join(' | '), pat, 4, pat.includes('/s') ? 60 : bpmFor(u), undefined, inst);
      it.prompt = 'Follow the arrows: ↓ is a down-stroke toward the floor, ↑ an up-stroke. Faint arrows are silent swings — the hand keeps moving but misses the strings.' + (pat.includes('m/') ? ' ✕ marks a muted strum: relax the fretting hand, so that its fingers touch the strings without pressing them, and strum as usual.' : '');
      return it; });
  }

  // ---- 3.4 repertoire: complete pieces with a left hand (piano) or chords (guitar) ----
  const ROOTS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const chordParts = c => { const m = /^([A-G])([#b♭♯]?)(.*)$/.exec(c); return { pc: (ROOTS[m[1]] + (/[#♯]/.test(m[2]) ? 1 : /[b♭]/.test(m[2]) ? 11 : 0)) % 12, rest: m[3] }; };
  const moveChord = (c, n) => { if (c === '-') return c; const x = chordParts(c); return ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][(x.pc + n + 120) % 12] + x.rest; };
  // A simple left hand from the chord chart: the root of each chord, held for its share of the measure.
  function bassFromChords(chords, time, lvl) {
    const D = { '4/4': ['w', 'h', 'h'], '3/4': ['h.', 'h', 'q'], '2/4': ['h', 'q', 'q'], '6/8': ['h.', 'q.', 'q.'] }[time || '4/4'];
    const note = c => FL[chordParts(c).pc] + (chordParts(c).pc >= 9 ? 2 : 3);
    if (lvl) {
      // A fuller left hand: the notes of each chord broken up across the measure, instead of one held bass note.
      const t = time || '4/4', nm = m => FL[m % 12] + (Math.floor(m / 12) - 1);
      const tones = c => { const p = chordParts(c), r = (p.pc >= 9 ? 36 : 48) + p.pc; return { R: nm(r), T: nm(r + (/^m(?!aj)/.test(p.rest) ? 3 : 4)), F: nm(r + 7) }; };
      return chords.split('|').map(b => b.trim().split(/\s+/)).map(b => {
        if (b[0] === '-') return 'r/' + D[0];
        const a = tones(b[0]), z = b.length > 1 && b[1] !== '-' ? tones(b[1]) : null;
        if (z) return t === '4/4' ? `${a.R} ${a.F} ${z.R} ${z.F}` : t === '3/4' ? `${a.R}/h ${z.R}` : t === '6/8' ? `${a.R}/q. ${z.R}/q.` : `${a.R} ${z.R}`;
        return t === '4/4' ? (lvl >= 2 ? `${a.R} ${a.F} ${a.T} ${a.F}` : `${a.R}/h ${a.F}/h`) : t === '3/4' ? (lvl >= 2 ? `${a.R} ${a.T} ${a.F}` : `${a.R}/h ${a.F}`) : t === '6/8' ? `${a.R}/q. ${a.F}/q.` : `${a.R} ${a.F}`;
      }).join(' | ');
    }
    return chords.split('|').map(b => b.trim().split(/\s+/)).map(b => (b[0] === '-' ? 'r/' + D[0] : b.length === 1 ? `${note(b[0])}/${D[0]}` : `${note(b[0])}/${D[1]} ${note(b[1])}/${D[2]}`)).join(' | ');
  }
  const repList = track => G.FLAT.includes(track) ? [] : Object.entries(PIECES).filter(([, P]) => P.full && (!single(track) || vShift(P, track) != null)).map(([key, P]) => {
    const sh = tab(track) ? (P.gshift != null ? P.gshift : P.key === 'F' ? 2 : -5) : 0;
    return { key, name: P.name, by: P.by, lvl: P.lvl || 1, chords: [...new Set(P.chords.split(/[\s|]+/).filter(c => c && c !== '-').map(c => moveChord(c, sh)))].join(', ') };
  });
  // ---- the second part: a harmony line under the melody, for the learner to play while the app plays the tune ----
  function harmonyItem(track, P, shift) {
    if (!P.chords) return null;
    const time = P.time || '4/4', [a, b] = time.split('/').map(Number), barLen = (a * 4) / b, mel = seq(P.notes, { barLen, shift });
    const spans = [];
    P.chords.split('|').forEach((bar, n) => { const cs = bar.trim().split(/\s+/); cs.forEach((c, j) => { if (c === '-') return; const p = chordParts(c), minor = /^m(?!aj)/.test(p.rest), sev = /7/.test(p.rest) && !/maj7/.test(p.rest);
      spans.push({ at: n * barLen + (j * barLen) / cs.length, pcs: [0, minor ? 3 : 4, 7, ...(sev ? [10] : [])].map(x => (p.pc + x + (shift || 0) + 120) % 12) }); }); });
    if (!spans.length) return null;
    const names = (P.keySig || 0) < 0 ? FL : SH, toks = [];
    let prev = null, last = null;
    mel.forEach(e => {
      if (e.bar) { toks.push('|'); return; }
      if (e.rest) { toks.push('r/' + e.dur); return; }
      if (e.tied && last != null) { toks[toks.length - (toks[toks.length - 1] === '|' ? 2 : 1)] += '~'; toks.push(names[last % 12] + (Math.floor(last / 12) - 1) + '/' + e.dur); return; }
      let sp = spans[0]; spans.forEach(x => { if (x.at <= e.at + 1e-6) sp = x; });
      const c = []; for (let m = e.midi - 9; m <= e.midi - 3; m++) if (sp.pcs.includes(m % 12)) c.push(m);
      const want = prev == null ? e.midi - 4 : prev, pickN = c.length ? c.sort((x, y) => Math.abs(x - (e.midi - 4)) + 0.3 * Math.abs(x - want) - (Math.abs(y - (e.midi - 4)) + 0.3 * Math.abs(y - want)))[0] : e.midi - 12;
      prev = last = pickN; toks.push(names[pickN % 12] + (Math.floor(pickN / 12) - 1) + '/' + e.dur);
    });
    const inst = track === 'reading' ? 'piano' : track, it = timed(`${P.name}: play the harmony part`, toks.join(' '), { inst, bpm: Math.round(P.bpm * 0.9), time, keySig: P.keySig,
      prompt: 'The second part: a harmony line a few notes below the tune. The app plays the melody with you — listen to how the two lines fit. Use Slow first.' });
    it.accomp = mel.filter(e => !e.bar && !e.rest && !e.tied).map(e => ({ midi: e.midi, at: e.at, len: e.hold || e.beats, vol: 0.3 }));
    const can = m => (DEF(inst).playable ? DEF(inst).playable(m) : DEF(inst).place ? !!DEF(inst).place(m) : true);
    if (single(inst) && it.seq.some(e => e.midi != null && !can(e.midi))) return null;
    return it;
  }
  function repItems(track, key) {
    const P = PIECES[key], o = { bpm: P.bpm, time: P.time, keySig: P.keySig, chords: P.chords };
    if (INSTRUMENTS.of(track).rhythmOnly) return [timed(`Play the rhythm: ${P.name}`, G.toX(P.notes), { ...o, inst: 'tap', prompt: 'Play the rhythm of the whole melody with the metronome, alternating hands.' })];
    if (single(track)) { const shift = vShift(P, track) || undefined, parts = C.phrases(P.notes, 4);
      return [...parts.slice(0, 6).map((ph, k) => timed(`${P.name}: phrase ${k + 1}`, ph, { ...o, inst: track, shift, chords: P.chords && P.chords.split('|').slice(k * 4, k === parts.length - 1 ? undefined : (k + 1) * 4).join('|'), prompt: 'One phrase at a time. Slow first; listen to every note.' })),
        timed(`${P.name}: complete`, P.notes, { ...o, inst: track, shift, prompt: 'The whole melody with the metronome. Plan your breaths or bowing before you start.' }), ...[harmonyItem(track, P, shift || 0)].filter(Boolean)]; }
    if (track === 'reading') { const ev = seq(P.notes).filter(e => e.midi != null && !e.tied);
      return [timed(`Tap the rhythm: ${P.name}`, G.toX(P.notes), { ...o, inst: 'tap', prompt: 'Tap the rhythm of the whole melody with the metronome.' }),
        { kind: 'play', inst: 'piano', sight: true, title: `Read the notes: ${P.name}`, notes: ev.map(e => ({ midi: e.midi, name: e.name, spelled: e.spelled })), prompt: 'Read each note and play it on the keyboard. No hints.' }]; }
    if (track === 'piano') { const lh = P.lh || bassFromChords(P.chords, P.time, P.lvl || 1), hp = harmonyItem('piano', P, 0);
      return [...(hp ? [hp] : []), timed(`${P.name}: melody`, P.notes, { ...o, inst: 'piano', prompt: 'The right hand alone, with the suggested fingering.' }),
        timed(`${P.name}: left hand`, lh, { ...o, inst: 'piano', clef: 'bass', prompt: 'The left hand alone: the bass note of each chord.' }),
        timed(`${P.name}: hands together`, P.notes, { ...o, inst: 'piano', lh, prompt: 'Both hands. Slow first; graded from a USB/MIDI keyboard.' })]; }
    const sh = P.gshift != null ? P.gshift : P.key === 'F' ? 2 : -5, bars = P.chords.split('|').map(b => b.trim().split(/\s+/).map(c => moveChord(c, sh)));
    const names = [...new Set(bars.flat().filter(c => c !== '-'))], t = P.time || '4/4', beat = t === '3/4' ? 'x x x' : t === '6/8' ? 'x/q. x/q.' : t === '2/4' ? 'x x' : 'x x x x';
    return [timed(`${P.name}: melody`, P.notes, { ...o, inst: track, shift: sh || undefined, prompt: 'The melody in tab, with fretting-hand fingers shown above.' }),
      ...(names.every(c => G_SHAPES[c]) ? [strumG(`${P.name}: the chords`, names.map(c => [c, G_SHAPES[c]]), 'Check each chord shape rings clearly before you strum the song.', track)] : []),
      timed(`${P.name}: strum along`, bars.map(b => (b[0] === '-' ? (t === '3/4' ? 'r/h.' : t === '6/8' ? 'r/h.' : 'r/w') : beat)).join(' | '), { ...o, inst: track, pitch: false, over: bars.map(b => b.join(' ')).join(' | '),
        prompt: 'Strum the chord chart in time, one strum per beat. Where a measure has two chords, change halfway through. Sing or hum the tune over it.' })];
  }

  const baseTypes = types;
  // ---- mallets: two notes struck together (a double stop), a third or a sixth apart ----
  function dyads(u) {
    const ns = [...new Set(DEF('mallets').known(u))].map(n => M.parse(n).midi).sort((x, y) => x - y), have = new Set(ns), out = [];
    ns.forEach(m => [[3, 'minor third'], [4, 'major third'], [8, 'minor sixth'], [9, 'major sixth']].forEach(([d, nm]) => { if (have.has(m + d)) out.push([m, m + d, nm]); }));
    if (!out.length) return [sightItem('mallets', u, 1)];
    const list = pick(out, Math.min(5, out.length)).map(([x, y, nm]) => { const a = M.midiName(x).replace('♯', '#'), b = M.midiName(y).replace('♯', '#'); return [`${M.midiName(x).replace(/\d/, '')}–${M.midiName(y).replace(/\d/, '')} (${nm})`, `${a} ${b}`]; });
    const it = C.blockP('Two notes together', list, 'Strike both bars at exactly the same moment, one mallet on each. Listen for one sound, not two.');
    it.inst = 'mallets';
    return [it];
  }
  // ---- chords for instruments that play one note at a time: broken chords (arpeggios) from the notes learned so far ----
  function arps(inst, u) {
    const names = inst === 'violin' ? [...new Set(VIOLIN_U.slice(0, u).flatMap(x => x.pool))] : [...new Set(DEF(inst).known(u))], by = {};
    names.forEach(n => (by[M.parse(n).midi] = n));
    const found = [];
    Object.keys(by).map(Number).forEach(r => [[4, 'major'], [3, 'minor']].forEach(([third, q]) => { const L = n => 'CDEFGAB'.indexOf(n[0]); if (by[r + third] && by[r + 7] && (L(by[r + third]) - L(by[r]) + 7) % 7 === 2 && (L(by[r + 7]) - L(by[r]) + 7) % 7 === 4) found.push({ r, q, n: [by[r], by[r + third], by[r + 7], by[r + 12]] }); }));
    if (!found.length) return [sightItem(inst, u, 1)];
    return pick(found, Math.min(3, found.length)).map(c => { const [a, b, d, o] = c.n, nm = M.pretty(a).replace(/\d/, '') + ' ' + c.q;
      return timed(`${nm}: broken chord`, o ? `${a} ${b} ${d} ${o} | ${d} ${b} ${a}/h` : `${a} ${b} ${d} ${b} | ${a} ${d} ${a}/h`, { inst, bpm: bpmFor(u) - 8, prompt: `The notes of the ${nm} chord, one at a time: root, third, fifth${o ? ' and octave' : ''}. Listen for how they belong together.` }); });
  }
  // ---- making music up: free improvisation on a few notes, and question-and-answer phrases ----
  function create(inst, u) {
    const p = poolFor(inst, u), toks = p.pool.slice(0, Math.min(p.pool.length, u <= 3 ? 3 : 5));
    const notes = tab(inst) ? C.gn(toks.join(' ')) : C.pn(toks.join(' ')), home = notes[0], bpm = bpmFor(u) - 6;
    const q = [0, 1, 2, 1, 2, Math.min(2, notes.length - 1), 1].map(i => notes[Math.min(i, notes.length - 1)]), ql = [1, 1, 1, 1, 1, 1, 2];
    let at = 0; const question = q.map((n, k) => { const x = { midi: n.midi, at, len: ql[k] }; at += ql[k]; return x; });
    return [{ kind: 'improv', inst, title: `Improvise with ${notes.length} notes`, notes, home, bars: 4, bpm, prompt: `Four measures over the backing. Use only the notes shown, in any order and any rhythm you like. Repeat ideas, leave gaps, and finish on <b>${home.name}</b>, the home note.` },
      { kind: 'improv', inst, title: 'Question and answer', notes, home, bars: 4, bpm, question, prompt: `You will hear a two-bar musical question. Answer it with two measures of your own, using the same notes and ending on <b>${home.name}</b> so that it sounds finished.` }];
  }
  // The upper units (js/advanced.js) bring scales, patterns and studies of their own: here they come mixed, the latest unit first.
  function upperTypes(track, u) {
    const up = LESSONS.filter(l => l.track === track && l.adv && l.unit <= u), some = n => Array.from({ length: n }, (_, i) => (i ? rnd(up) : up[up.length - 1])), drum = INSTRUMENTS.of(track).rhythmOnly;
    if (!up.length) return [];
    return [{ key: 'scales', label: drum ? 'Rudiments and patterns' : 'Scales in every key', desc: `Four ${drum ? 'patterns' : 'scales, arpeggios or patterns'} in tempo, from all the upper units you have reached.`, make: () => some(4).flatMap(l => pick(l.adv.lines(), 1)) },
      { key: 'studies', label: 'Studies and sight-reading', desc: 'Two short studies from your upper units, and two lines you have never seen.', make: () => [...some(6).flatMap(l => pick(l.adv.studies(), 1)).filter((it, i, a) => a.findIndex(x => x.title === it.title) === i).slice(0, 2), ...some(2).flatMap((l, i) => l.adv.sight(i + 1))] }];
  }
  const allTypes = (track, u) => {
    if (INSTRUMENTS.of(track).rhythmOnly) { const t = baseTypes(track, u), mixed = t.pop(); return [...t, ...upperTypes(track, u), mixed]; }
    if (G.FLAT.includes(track)) return baseTypes(track, u);
    const t = baseTypes(track, u), mixed = t.pop();
    t.push(...upperTypes(track, u));
    if (track !== 'reading') t.push({ key: 'create', label: 'Make it up', desc: 'Improvise with a handful of notes over a drum-and-bass backing, and answer a musical question with a phrase of your own.', make: () => create(track, u) });
    t.push({ key: 'ear', label: 'Ear training', desc: 'Identify intervals and chords by sound, play a phrase back by ear, and tap a rhythm you have only heard.', make: () => earSet(track, u) });
    t.push({ key: 'ahead', label: 'Read ahead', desc: 'Sight-reading where each measure vanishes as it starts, to train your eyes to stay in front of your hands.', make: () => [ahead(track, u, 1), ahead(track, u, 2), ahead(track, u, 3)] });
    if (track === 'reading') t.push({ key: 'fluency', label: 'Note-naming sprint', desc: 'How many notes can you name in 60 seconds? Your best notes-per-minute is recorded.', make: () => [fluency(u, 60)] });
    if (track === 'piano' && u >= 2) t.push({ key: 'touch', label: 'Dynamics & touch', desc: 'Soft and loud, crescendo, staccato and legato. Graded from a USB/MIDI keyboard.', make: () => touch(u) });
    if (track === 'piano' && u >= 4) t.push({ key: 'hands', label: 'Hands together', desc: 'A piece with a left-hand part: left hand alone, then both hands on the grand staff.', make: () => hands(u, rnd(Object.entries(HT).filter(([k]) => +k <= u).map(x => x[1]))) });
    if (tab(track) && u >= DEF(track).at.first) t.push({ key: 'strum', label: 'Strumming patterns', desc: 'Down- and up-stroke patterns with arrows that light up in time with the metronome.', make: () => strums(u, 3, track) });
    t.push(mixed);
    return t;
  };

  // ---- writing notes: "place C, D, A, F, G on the staff" (reading track) ----
  // The learner clicks the line or space for each note named. Any octave of the letter is accepted, except in the
  // ledger-line unit, where the exact note is asked for.
  function place(u, n = 5, title) {
    const clef = G.unitClef(u), exact = u === 5, pool = shuffle(G.READ_POOL[u - 1].filter(x => !/[#b]/.test(x))), seen = new Set(), targets = [];
    pool.forEach(x => { const key = exact ? x : x[0]; if (targets.length < n && !seen.has(key)) { seen.add(key); targets.push(x); } });
    // from the accidentals unit on, some of the notes are asked for as sharps or flats
    const acc = u >= 6, SHARP_OK = 'CDFGA', FLAT_OK = 'DEGAB';
    if (acc) targets.forEach((x, k) => { const r = Math.random(); if (r < 0.22 && SHARP_OK.includes(x[0])) targets[k] = x[0] + '#' + x.slice(1); else if (r < 0.44 && FLAT_OK.includes(x[0])) targets[k] = x[0] + 'b' + x.slice(1); });
    if (acc && !targets.some(x => /[#b]/.test(x))) { const k = targets.findIndex(x => SHARP_OK.includes(x[0])); if (k >= 0) targets[k] = targets[k][0] + '#' + targets[k].slice(1); }
    return { kind: 'place', unit: u, clef, exact, acc, targets, title: title || 'Place the notes on the staff',
      prompt: acc ? `Choose ♮, ♯ or ♭ first, then click the line or space where the note belongs. This is the ${clef} clef.${exact ? ' These are exact notes: the number is the octave, and C4 is middle C.' : ''}` : exact ? 'Click the staff where each note belongs. These are exact notes — the number is the octave, and C4 is middle C — so ledger lines matter.' : `Click the line or space where each note belongs, in the order given. This is the ${clef} clef.` };
  }
  // "Write the key signature of D major": the learner places each sharp or flat, in order, then says when it is complete.
  const KS_MAJ = { 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', '-1': 'F', '-2': 'B♭', '-3': 'E♭', '-4': 'A♭', '-5': 'D♭' }, KS_MIN = { 1: 'E', 2: 'B', 3: 'F♯', 4: 'C♯', '-1': 'D', '-2': 'G', '-3': 'C', '-4': 'F' };
  function placeKey(u, title) {
    const minor = u >= 10 && Math.random() < 0.4, k = rnd(minor ? [1, 2, 3, 4, -1, -2, -3, -4] : u < 9 ? [1, 2, 3, -1, -2, -3] : [1, 2, 3, 4, 5, -1, -2, -3, -4, -5]);
    const name = (minor ? KS_MIN[k] + ' minor' : KS_MAJ[k] + ' major'), clef = Math.random() < 0.3 ? 'bass' : 'treble';
    return { kind: 'placekey', unit: u, clef, key: k, name, title: title || `Write the key signature of ${name}`,
      prompt: `Choose ♯ or ♭, then click the line or space of each one <b>in the order they are written</b>. When the key signature is complete, press “That's all of them.” This is the ${clef} clef.` };
  }
  // ---- put the new material into the lessons ----
  LESSONS.forEach(l => {
    const u = l.unit, p = l.practice, add = fn => { const q = l.practice; l.practice = () => [...q(), ...fn()]; };
    if (l.track === 'reading' && l.part === 0) { add(() => [place(u, 5)]); const t = l.test; l.test = () => [...t(), place(u, 4, 'Write the notes')]; }
    if (l.track === 'reading' && l.part === 1) add(() => [place(u, 5, 'Place the notes on the staff')]);
    if (l.track === 'reading' && u >= 7 && l.part <= 1) { add(() => [placeKey(u)]); if (l.part === 0) { const t2 = l.test; l.test = () => [...t2(), placeKey(u)]; } }
    if (l.track === 'theory' && l.writeKeys) add(() => [placeKey(l.writeKeys === 'minor' ? 10 : 9)]);
    if (l.part === 1) add(() => [earQ(u, l.track), earQ(u, l.track)]);
    if (l.track === 'reading' && l.part === 1) {
      add(() => [fluency(u, 30)]);
      l.learn.splice(-1, 0, { h: 'Reading fluency', body: () => (u === 1 ? `<p>Knowing a note after working it out is not the same as <b>recognizing</b> it. Fluent readers name around 40 notes a minute without thinking, which leaves attention free for rhythm and for looking ahead. This lesson's practice ends with a 30-second <b>note-naming sprint</b>; the Practice room has the full 60-second version and keeps your best score.</p>` : `<p>The sprint at the end of Practice draws on every note you have met so far. The target at this stage is <b>${u <= 2 ? 20 : u <= 6 ? 30 : 40} a minute</b>. Go for no mistakes first; the speed follows. If one note keeps catching you, find its nearest landmark and look at the two together until they feel like neighbors.</p>`) });
    }
    if (l.track === 'piano' && l.part === 1 && u >= 2) {
      add(() => [touch(u)[(u - 2) % 5]]);
      l.learn.push({ h: 'Dynamics and touch', body: () => `<p>How a note is played matters as much as which note it is.</p><ul><li><b>Dynamics</b> — <i>p</i> (soft) to <i>f</i> (loud), <i>crescendo</i> (growing) and <i>diminuendo</i> (fading). On a piano, loudness comes from how <b>fast</b> the key goes down, not how hard you push at the bottom.</li><li><b>Staccato</b> (a dot on the note) — short and detached. <b>Legato</b> — each note held until the next begins.</li></ul><div class="scroll">${R.staff({ notes: ['C4', 'D4', 'E4', 'F4'].map((n, k) => ({ name: n, stacc: true, label: k ? '' : 'staccato' })) })}</div><p class="muted">The practice section includes one touch exercise. It is graded when you play from a USB/MIDI keyboard, which reports how hard and how long each key is pressed; a microphone cannot measure that reliably, so by microphone only the notes and timing are scored.</p>` });
    }
    if (l.track === 'piano' && l.part === 2 && HT[u]) {
      add(() => hands(u));
      l.learn.push({ h: 'Hands together', body: () => `<p>Here is the same piece with a left-hand part, on the <b>grand staff</b>: right hand on the upper staff, left hand on the lower. Notes that are lined up vertically are played at the same instant.</p>${grandHtml(hands(u)[1])}<ol><li>Learn the left hand alone until you can play it while talking.</li><li>Put the hands together at Slow, one measure at a time (use the measure loop).</li><li>Keep the left hand quieter than the melody.</li></ol><p class="muted">Both hands at once can only be graded from a USB/MIDI keyboard. With a microphone the app hears one note at a time, so the graded test for this lesson stays on the melody.</p>` });
    }
    if (tab(l.track) && l.part === 1 && u >= DEF(l.track).at.first) {
      add(() => strums(u, 2, l.track));
      l.learn.push({ h: 'Strumming direction', body: () => `<p>Your strumming arm is the metronome: it swings <b>down on every beat and up on every “&”</b>, without ever stopping. A pattern is made by choosing which swings touch the strings.</p><div class="scroll">${R.strumSeq(seq('x x/e x/e r/e x/e x/e x/e'))}</div><p class="muted">The universal pattern: down, down-up, (miss), up-down-up. The faint arrow is a silent swing.</p>${u >= 8 ? `<p><b>Muted strums:</b> for a strum marked ✕, relax the fretting hand so that the fingers still touch the strings but no longer press them, and strum as usual. No pitch rings: you hear a short, percussive “chick.” It usually falls on beats 2 and 4.</p><div class="scroll">${R.strumSeq(seq('x/e x/e m/e x/e x/e x/e m/e x/e'))}</div>` : ''}<p class="muted">In the exercises the arrows light up in time with the click. Timing is graded; direction and muting are yours to watch.</p>` });
    }
  });

  return { types: allTypes, place, placeKey, abc, fromAbc, readable, coded, melody, SAMPLE, shapes: G_SHAPES, known: G_KNOWN, earQ, fluency, hands, touch, strums, repertoire: repList, repItems, bassFromChords, earPlay, earRhythm };
})();
