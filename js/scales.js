// Scales, arpeggios and studies for the upper half of the instrument courses, spelled the way a musician writes them:
// one letter for each step of a scale, so G♯ minor has an F double sharp and D♭ major a G♭. Everything returns note
// names as C.pn and C.seq read them ("F#4", "Bb3", "Fx5"), low to high unless a function says otherwise.
//   SC.scale('D', 'major', 4, 2)             two octaves up from D4
//   SC.round('A', 'melodic', 3, 1)           up and back down (the melodic minor comes down in its natural form)
//   SC.arp('G', 'dom7', 3, 2)                a chord played one note at a time
//   SC.line(names, 's', { slur: [4] })       the same notes as a timed line in the C.seq notation, measures and slurs included
//   SC.study({ … })                          a short study on a chord progression, written for this course
const SC = (() => {
  const LET = 'CDEFGAB', NAT = [0, 2, 4, 5, 7, 9, 11], SIGN = { '-2': 'bb', '-1': 'b', 0: '', 1: '#', 2: 'x' };
  const midi = n => M.parse(n).midi;
  const KIND = {                                            // half steps above the first note, one entry for each letter
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 11], melodic: [0, 2, 3, 5, 7, 9, 11], natural: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10],
    lydianb7: [0, 2, 4, 6, 7, 9, 10], altered: [0, 1, 3, 4, 6, 8, 10],
  };
  const NAMES = { major: 'major', minor: 'minor (harmonic)', melodic: 'minor (melodic)', natural: 'minor (natural)', dorian: 'Dorian', phrygian: 'Phrygian', lydian: 'Lydian', mixolydian: 'Mixolydian', locrian: 'Locrian', lydianb7: 'Lydian dominant', altered: 'altered' };
  // chords: [letters above the root, half steps above the root]
  const CHORD = { major: [[0, 2, 4], [0, 4, 7]], minor: [[0, 2, 4], [0, 3, 7]], dim: [[0, 2, 4], [0, 3, 6]], aug: [[0, 2, 4], [0, 4, 8]], sus4: [[0, 3, 4], [0, 5, 7]],
    dom7: [[0, 2, 4, 6], [0, 4, 7, 10]], maj7: [[0, 2, 4, 6], [0, 4, 7, 11]], min7: [[0, 2, 4, 6], [0, 3, 7, 10]], hdim7: [[0, 2, 4, 6], [0, 3, 6, 10]], dim7: [[0, 2, 4, 6], [0, 3, 6, 9]], six: [[0, 2, 4, 5], [0, 4, 7, 9]], min6: [[0, 2, 4, 5], [0, 3, 7, 9]] };

  // the note `letters` letters and `half` half steps above tonic + octave, spelled with that letter
  function above(tonic, oct, letters, half) {
    const i = LET.indexOf(tonic[0]) + letters, L = ((i % 7) + 7) % 7, o = oct + Math.floor(i / 7), want = midi(tonic + oct) + half, acc = want - ((o + 1) * 12 + NAT[L]);
    if (SIGN[acc] === undefined) throw new Error(`${tonic}${oct}: ${letters} letters and ${half} half steps up cannot be written`);
    return LET[L] + SIGN[acc] + o;
  }
  // a note, or every note of a line in the C.seq notation, moved by an interval and still spelled right: (-4 letters, -7 half steps) is a fifth down
  const move = (name, letters, half) => { const m = /^([A-G](?:##|bb|[#bx])?)(\d)$/.exec(name); return above(m[1], +m[2], letters, half); };
  const moveLine = (str, letters, half) => str.replace(/[A-G](?:##|bb|[#bx])?\d/g, n => move(n, letters, half));
  const ladder = (tonic, oct, octaves, letters, halves) => { const out = []; for (let k = 0; k < octaves; k++) letters.forEach((l, i) => out.push(above(tonic, oct, l + 7 * k, halves[i] + 12 * k))); out.push(above(tonic, oct, 7 * octaves, 12 * octaves)); return out; };
  const scale = (tonic, kind = 'major', oct = 4, octaves = 1) => ladder(tonic, oct, octaves, [0, 1, 2, 3, 4, 5, 6], KIND[kind]);
  const arp = (root, chord = 'major', oct = 4, octaves = 1) => ladder(root, oct, octaves, ...CHORD[chord]);
  const back = up => up.slice(0, -1).reverse();
  const round = (tonic, kind = 'major', oct = 4, octaves = 1) => { const up = scale(tonic, kind, oct, octaves); return [...up, ...back(kind === 'melodic' ? scale(tonic, 'natural', oct, octaves) : up)]; };
  const roundArp = (root, chord, oct, octaves = 1) => { const up = arp(root, chord, oct, octaves); return [...up, ...back(up)]; };
  // every half step, with sharps going up and flats coming down
  const UPN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], DOWNN = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  const chrom = (from, to) => { const a = midi(from), b = midi(to), n = (m, T) => T[m % 12] + (Math.floor(m / 12) - 1), out = []; if (a <= b) for (let m = a; m <= b; m++) out.push(m === a ? from : m === b ? to : n(m, UPN)); else for (let m = a; m >= b; m--) out.push(m === a ? from : m === b ? to : n(m, DOWNN)); return out; };
  const roundChrom = (from, to) => [...chrom(from, to), ...chrom(to, from).slice(1)];
  const whole = (tonic, oct, octaves = 1) => { const out = []; for (let k = 0; k < octaves; k++) [[0, 0], [1, 2], [2, 4], [3, 6], [4, 8], [5, 10]].forEach(([l, h]) => out.push(above(tonic, oct, l + 7 * k, h + 12 * k))); out.push(above(tonic, oct, 7 * octaves, 12 * octaves)); return out; };      // six letters, so one is skipped on the way to the octave

  // ---------- patterns on a scale (any list of names) ----------
  // figure: positions in the list counted from each starting note, e.g. [0, 2] = broken thirds, [0, 1, 2, 3] = groups of four
  const figure = (list, fig, step = 1) => { const top = Math.max(...fig), out = []; for (let i = 0; i + top < list.length; i += step) fig.forEach(f => out.push(list[i + f])); return out; };
  const thirds = list => [...figure(list, [0, 2]), list[list.length - 1]];
  const roundFigure = (list, fig, step = 1) => { const up = figure(list, fig, step), down = figure([...list].reverse(), fig, step); return [...up, ...down, list[0]]; };

  // ---------- where a scale fits ----------
  // The lowest octave in which `octaves` octaves of it lie between two notes; null when it does not fit.
  const octaveFor = (tonic, octaves, lo, hi) => { for (let o = 0; o < 9; o++) { const m = midi(tonic + o); if (m >= lo && m + 12 * octaves <= hi) return o; } return null; };

  // ---------- timed lines ----------
  const LEN = { w: 4, 'h.': 3, h: 2, 'q.': 1.5, q: 1, 'e.': 0.75, e: 0.5, s: 0.25, z: 0.125, et: 1 / 3, qt: 2 / 3, st: 1 / 6 }, near = (a, b) => Math.abs(a - b) < 1e-6;
  const named = beats => { const hit = Object.keys(LEN).find(k => near(LEN[k], beats)); return hit || null; };
  // Splits a length into notes tied together, so that no length has to be invented.
  const tiedTo = beats => { const out = []; let left = beats; for (const k of ['w', 'h.', 'h', 'q.', 'q', 'e.', 'e', 's']) while (left > LEN[k] - 1e-6 && out.length < 4) { out.push(k); left -= LEN[k]; if (left < 1e-6) return out; } return out; };
  //   dur   the length of every note;   o: { time, slur: group sizes, over and over (1 = tongued or bowed by itself), last: the least length of the final note, first: length of the first note }
  // The first note is lengthened, if need be, so that the last one lands on a beat, and the last is held to the end of its measure.
  function line(names, dur, o = {}) {
    // (time is counted in 96ths of a beat: three thirds added up can come to a hair less than one, and a bar line would be lost)
    const tick = x => Math.round(x * 96) / 96, [a, b] = (o.time || '4/4').split('/').map(Number), bar = (a * 4) / b, beat = b === 8 && a % 3 === 0 ? 1.5 : b === 8 ? 0.5 : 1, d = LEN[dur], n = names.length;
    let pad = o.first ? LEN[o.first] - d : (beat - (((n - 1) * d) % beat)) % beat; if (near(pad, beat) || near(pad, 0)) pad = 0;
    while (!named(d + pad) && pad < 4) pad += beat;         // a length that can be written
    const out = [], groups = o.slur || null; let at = 0, g = 0, left = 0, size = 0;
    names.forEach((nm, i) => {
      if (i && near(at % bar, 0)) out.push('|');
      const len = i === 0 ? d + pad : d, last = i === n - 1;
      let open = '', close = '';
      if (groups && !last) { if (!left) { size = groups[g++ % groups.length]; left = Math.min(size, n - 1 - i); size = left; } if (size > 1 && left === size) open = '('; left--; if (size > 1 && !left) close = ')'; }
      if (!last) {
        // a note may not cross a bar line: cut it there and tie it over
        const room = bar - (at % bar);
        if (len > room + 1e-6) { const p = tiedTo(room), q = tiedTo(len - room); out.push(...p.map((k, j) => `${j ? '' : open}${nm}/${k}~`), '|', ...q.map((k, j) => `${nm}/${k}${j === q.length - 1 ? close : '~'}`)); }
        else out.push(`${open}${nm}/${named(len) || 'q'}${close}`);
        at = tick(at + len);
      } else {
        const rest = bar - (at % bar), p = tiedTo(rest);
        out.push(...p.map((k, j) => `${nm}/${k}${j === p.length - 1 ? '' : '~'}`)); at += rest;
      }
    });
    return out.join(' ');
  }

  // ---------- chords of a key ----------
  // Roman numerals to [letters above the key note, half steps, kind of chord]
  const NUM = {
    major: { I: [0, 0, 'major'], ii: [1, 2, 'minor'], iii: [2, 4, 'minor'], IV: [3, 5, 'major'], V: [4, 7, 'major'], V7: [4, 7, 'dom7'], vi: [5, 9, 'minor'], 'vii°': [6, 11, 'dim'], 'vii°7': [6, 11, 'dim7'], ii7: [1, 2, 'min7'], IV7: [3, 5, 'maj7'], I7: [0, 0, 'maj7'], vi7: [5, 9, 'min7'],
      'V7/V': [1, 2, 'dom7'], 'V7/IV': [0, 0, 'dom7'], 'V7/vi': [2, 4, 'dom7'], 'V7/ii': [5, 9, 'dom7'], iv: [3, 5, 'minor'], N: [1, 1, 'major'] },
    minor: { i: [0, 0, 'minor'], 'ii°': [1, 2, 'dim'], 'iiø7': [1, 2, 'hdim7'], III: [2, 3, 'major'], iv: [3, 5, 'minor'], V: [4, 7, 'major'], V7: [4, 7, 'dom7'], VI: [5, 8, 'major'], VII: [6, 10, 'major'], 'vii°7': [6, 11, 'dim7'], N: [1, 1, 'major'], 'V7/III': [6, 10, 'dom7'], 'V7/iv': [0, 0, 'dom7'], 'V7/V': [1, 2, 'dom7'], I: [0, 0, 'major'] },
  };
  // every note of a chord between two pitches, spelled in the key
  function chordTones(key, mode, numeral, lo, hi) {
    const x = NUM[mode][numeral]; if (!x) throw new Error(`no chord ${numeral} in ${mode}`);
    const root = above(key, 4, x[0], x[1]).replace(/-?\d+$/, ''), [ls, hs] = CHORD[x[2]], out = [];
    for (let o = -1; o < 9; o++) ls.forEach((l, i) => { let n; try { n = above(root, o, l, hs[i]); } catch (e) { return; } if (!/-/.test(n) && midi(n) >= lo && midi(n) <= hi) out.push(n); });
    return out.sort((p, q) => midi(p) - midi(q));
  }
  // A study: one figure carried through a chord progression, each chord starting near where the last one was, and the key note to finish.
  //   { key: 'G', mode: 'major', prog: 'I IV V7 I', fig: [0, 1, 2, 1], times: how often the figure is played on each chord,
  //     dur: 's', lo: 'G3', hi: 'D5', start: 'B3' (about where to begin), time, slur, end: 'G4' }
  function study(o) {
    const mode = o.mode || 'major', lo = midi(o.lo), hi = midi(o.hi), out = []; let near_ = midi(o.start || o.lo);
    o.prog.split(' ').forEach(num => {
      const T = chordTones(o.key, mode, num, lo, hi), reach = Math.max(...o.fig), low = Math.min(...o.fig), ok = T.map((_, i) => i).filter(i => i + reach < T.length && i + low >= 0);
      if (!ok.length) throw new Error(`${o.key} ${mode}: the figure does not fit on ${num} between ${o.lo} and ${o.hi}`);
      const at = ok.reduce((p, i) => (Math.abs(midi(T[i]) - near_) < Math.abs(midi(T[p]) - near_) ? i : p), ok[0]); near_ = midi(T[at]);
      for (let k = 0; k < (o.times || 1); k++) o.fig.forEach(f => out.push(T[at + f]));
    });
    const home = o.end || (() => { const T = chordTones(o.key, mode, mode === 'minor' ? 'i' : 'I', lo, hi).filter(n => n.replace(/-?\d+$/, '') === o.key), last = midi(out[out.length - 1]); return T.reduce((p, n) => (Math.abs(midi(n) - last) < Math.abs(midi(p) - last) ? n : p), T[0]); })();
    return line([...out, home], o.dur || 's', { time: o.time, slur: o.slur });
  }

  // ---------- key signatures ----------
  // sharps (or flats, below 0) of the major key on a note, and how many fewer or more its other scales have: A major 3, A Dorian 1, A minor 0
  const SHARPS = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 }, LESS = { major: 0, lydian: 1, mixolydian: -1, dorian: -2, minor: -3, melodic: -3, natural: -3, phrygian: -4, locrian: -5 };
  // (a scale that no signature fits, such as the altered one, has its signs beside the notes)
  const signature = (tonic, kind = 'major') => { if (LESS[kind] === undefined) return 0; const n = SHARPS[tonic[0]] + 7 * ({ '#': 1, b: -1 }[tonic[1]] || 0) + LESS[kind]; return Math.abs(n) <= 7 ? n : undefined; };
  const MAJORS = ['C', 'G', 'F', 'D', 'Bb', 'A', 'Eb', 'E', 'Ab', 'B', 'Db', 'F#'], MINORS = ['A', 'E', 'D', 'B', 'G', 'F#', 'C', 'C#', 'F', 'G#', 'Bb', 'Eb'];
  const title = (tonic, kind = 'major') => `${M.pretty(tonic)} ${NAMES[kind]}`;

  return { midi, KIND, CHORD, NAMES, above, move, moveLine, scale, arp, back, round, roundArp, chrom, roundChrom, whole, figure, thirds, roundFigure, octaveFor, line, chordTones, study, signature, title, MAJORS, MINORS, NUM, LEN };
})();
