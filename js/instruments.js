// Instrument definitions. The exercise code asks a definition how to show a note, where to find it on the
// instrument and what to say when it is wrong, so adding an instrument is mostly a matter of adding an entry here
// (plus its lessons). Fields:
//   course      true once the instrument has its own lesson track
//   transpose   semitones from the written note to the one that sounds (B♭ clarinet: -2). Notation, names and
//               on-screen diagrams use written pitch; the microphone and MIDI are converted on the way in.
//   intonation  true when playing in tune is part of the skill (no frets or keys): the cents of each note are graded
//   fretted     true for guitars: a note is a string and a fret, and lessons are written in tab
//   head        which headstock the tuner draws first; at: the unit that teaches each family of chords, strings 5 and 6 up to fret 12 (low), and sixteenth-note strumming
//   strings     [{ name, midi }] open strings, low to high, used for intonation feedback
//   clef        the instrument's usual clef; left out, it is chosen from the range of the notes
const INSTRUMENTS = (() => {
  const defs = {}, order = [];
  const pl = n => (n === 1 ? '' : 's');
  const base = {
    course: false, transpose: 0, voice: 'piano', inputName: 'keys', fretted: false, tab: false, strums: false, chords: false, tuner: false, intonation: false, clef: null, strings: null,
    clefFor(notes, asked) {
      if (asked) return asked;
      if (this.clef) return this.clef;
      return notes.reduce((a, n) => a + n.midi, 0) / (notes.length || 1) < 57.5 ? 'bass' : 'treble';
    },
    where() { return ''; },                                  // extra words saying where a note is on the instrument
    // o: { notes, at, labels, clef }
    notation(o) { return R.staff({ clef: o.clef, notes: o.notes.map((n, k) => ({ name: n.spelled, state: k < o.at ? 'done' : k === o.at ? 'cur' : '', label: o.labels ? n.name : '' })) }); },
    seqLine: null,                                           // own notation for a line of a timed exercise (guitar tab); null = the staff
    // o: { all: every note of the exercise, cur: the note(s) to show now, labels, frets }
    diagram(o) {
      const ms = o.all.map(n => n.midi).filter(m => m != null); if (!ms.length) return '';
      const from = Math.floor(Math.min(...ms) / 12) * 12, to = Math.max(from + 23, Math.ceil((Math.max(...ms) + 1) / 12) * 12 - 1);
      return R.keyboard({ from, to, highlight: o.cur.map(n => n.midi), labels: o.labels });
    },
    // The name this instrument's learner knows a sounded note by: B♭ where the course teaches B♭, not A♯.
    say(midi) {
      if (!this.known) return M.midiName(midi);
      const taught = this.taught || (this.taught = this.known(99).map(n => [n, M.parse(n).midi])), hit = taught.find(x => x[1] === midi) || taught.find(x => x[1] % 12 === midi % 12);
      return hit ? M.pretty(hit[0]).replace(/-?\d+$/, '') + (Math.floor(midi / 12) - 1) : M.midiName(midi);
    },
    stringOf(midi) { if (!this.strings) return null; let s = null; this.strings.forEach(x => { if (midi >= x.midi) s = x; }); return s; },
    octaveTip(tgt, got, d) { return `Play the ${M.pc(got)} ${d > 0 ? 'below' : 'above'} it.`; },
    guidance(tgt, got) {
      const d = got - tgt.midi, n = Math.abs(d);
      if (d % 12 === 0) return `Right note name (${M.pc(got)}), wrong octave — you're ${n / 12} octave${n > 12 ? 's' : ''} too ${d > 0 ? 'high' : 'low'}. ` + this.octaveTip(tgt, got, d);
      return this.wrongNote(tgt, got, d, n);
    },
    wrongNote(tgt, got, d, n) { const w = this.where(tgt); return `You played <b>${this.say(got)}</b>, which is ${n} half step${pl(n)} too ${d > 0 ? 'high' : 'low'}. The target is <b>${tgt.name}</b>${w ? ': ' + w : ''}.`; },
    centsTip() { return 'that\'s the instrument\'s tuning, not your playing.'; },
  };
  // like: the id of an existing definition to inherit from (viola and cello build on the violin's)
  const add = d => { defs[d.id] = Object.assign(Object.create(d.like ? defs[d.like] : base), d); if (!order.includes(d.id)) order.push(d.id); return defs[d.id]; };

  add({ id: 'piano', name: 'Piano', icon: '🎹', course: true, chords: true, blurb: 'Any acoustic piano or keyboard with speakers.',
    octaveTip(tgt, got, d) { return `Move ${d > 0 ? 'left' : 'right'} to the next ${M.pc(got)}.`; },
    wrongNote(tgt, got, d, n) {
      return `You played <b>${M.midiName(got)}</b>, but the target is <b>${tgt.name}</b>. Move ${n} key${pl(n)} to the ${d > 0 ? 'left (lower)' : 'right (higher)'}` +
        (n === 1 ? ' — it\'s the very next key, counting black keys too.' : ', counting black and white keys.') +
        (M.isBlack(tgt.midi) ? ' The target is a black key.' : M.isBlack(got) ? ' You hit a black key; the target is white.' : '');
    } });

  const fretOf = n => (n.f ? 'fret ' + n.f : 'open');
  // There is no emoji of an acoustic guitar (🎸 is an electric one), so it is drawn: round sound hole, waisted body.
  const ACOUSTIC = '<svg class="gico" viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(45 16 16)"><rect x="14.4" y="-3" width="3.2" height="16" fill="#5a3a24"/><rect x="13" y="-6" width="6" height="5" rx="1" fill="#7d4c2b"/><path d="M16 10.5c4.400 0 6 2.400 6 4.900 0 2.200-1.300 2.700-1.300 4.200 0 1.700 3 2.700 3 6.700 0 4.600-3.500 7.200-7.700 7.200s-7.700-2.600-7.700-7.200c0-4 3-5 3-6.700 0-1.500-1.300-2-1.300-4.200 0-2.500 1.600-4.900 6-4.900z" fill="#d99a4e" stroke="#7a4d24" stroke-width="1"/><circle cx="16" cy="19" r="2.700" fill="#2a1c12"/><rect x="12.600" y="26.500" width="6.800" height="1.800" rx=".6" fill="#5a3a24"/></g></svg>';
  add({ id: 'guitar', name: 'Acoustic guitar', icon: ACOUSTIC, head: 'acoustic', at: { low: 8, first: 4, three: 5, prog: 6, sevenths: 12, barre: 9, barre2: 13, sixteenths: 9 }, course: true, chords: true, voice: 'guitar', inputName: 'fretboard', fretted: true, tab: true, strums: true, tuner: true,
    tuning: [[40, '6th', 'E', 'thickest'], [45, '5th', 'A', ''], [50, '4th', 'D', ''], [55, '3rd', 'G', ''], [59, '2nd', 'B', ''], [64, '1st', 'E', 'thinnest']],
    tuneText: 'Standard tuning, thickest string to thinnest: E A D G B E. Pluck one open string and let it ring, then turn its tuning peg until the needle sits in the middle.',
    blurb: 'Steel or nylon strings, no amp needed: chords, songs and fingerstyle.',
    where(n) { return `string ${n.s}, ${fretOf(n)}`; },
    notation(o) { return R.tab(o.notes, o.at, o.labels); },
    // it: the exercise; with staffToo the line is written in notes above the tab as well, with staffOnly in notes alone (to read at sight)
    seqLine(line, fin, it = {}) { const items = line.map(x => (x.bar ? x : { ...x, finger: fin(x) })), o = { keySig: it.keySig, time: it.first ? it.time : null, beam: /\/8$/.test(it.time || '') ? 1.5 : 1 };
      return it.staffOnly ? R.guitarStaff(items, o) : it.staffToo ? R.staffTab(items, o) : R.tabSeq(items); },
    // Music that stays high on the neck shows only that part of it.
    diagram(o) { const fs = o.all.map(n => n.f || 0).filter(f => f > 0), hi = Math.max(0, ...fs), lo = Math.min(99, ...fs), from = hi > 12 ? Math.max(0, lo - 2) : 0;
      return R.fretboard({ from, frets: hi <= 5 ? 5 : Math.max(12, hi + 1), dots: o.cur.filter(c => c.s).map(c => ({ s: c.s, f: c.f, label: M.pc(c.midi), cur: true })) }); },
    octaveTip(tgt) { return `Check which string you're on: the target is ${this.where(tgt)}.`; },
    wrongNote(tgt, got, d, n) {
      const gotName = M.midiName(got), sameString = got - M.TUNING[tgt.s];
      if (sameString === 0 && tgt.f > 0) return `That sounded like string ${tgt.s} played open (${gotName}). Press down firmly just behind fret ${tgt.f} before you pick.`;
      if (sameString >= 0 && sameString <= 15 && n <= 4) return `You played <b>${gotName}</b> — that's ${sameString ? 'fret ' + sameString : 'the open string'} on string ${tgt.s}. Move ${n} fret${pl(n)} ${d > 0 ? 'down (toward the headstock)' : 'up (toward the body)'} to ${tgt.f ? 'fret ' + tgt.f : 'the open string'}.`;
      for (let s = 1; s <= 6; s++) if (s !== tgt.s && M.TUNING[s] + tgt.f === got)
        return `Right fret, wrong string — you played string ${s} (${gotName}). The target is ${this.where(tgt)}, the ${s < tgt.s ? 'thicker' : 'thinner'} string ${Math.abs(s - tgt.s) === 1 ? 'next to it' : Math.abs(s - tgt.s) + ' strings over'}.`;
      return `You played <b>${gotName}</b>, which is ${n} half step${pl(n)} too ${d > 0 ? 'high' : 'low'}. The target is <b>${tgt.name}</b>: ${this.where(tgt)}.`;
    },
    centsTip() { return 'check that string\'s tuning, and press just behind the fret without bending the string.'; } });
  // The same strings, frets and notes, so everything else about playing it is the acoustic guitar's.
  add({ id: 'eguitar', like: 'guitar', name: 'Electric guitar', icon: '🎸', head: 'electric', voice: 'electric', at: { low: 4, first: 5, three: 6, prog: 7, sevenths: 9, barre: 10, barre2: 13, sixteenths: 15 },
    blurb: 'Through an amp or straight into this device: riffs, blues, rock rhythm and solos.' });

  const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th', '13th', '14th'];
  // Violin in first position: each string gives its open note and the seven half steps above it.
  const V_TEXT = ['open', 'low 1st finger', '1st finger', 'low 2nd finger', 'high 2nd finger', '3rd finger', 'high 3rd finger', '4th finger'];
  const V_NUM = [0, 1, 1, 2, 2, 3, 3, 4], V_ROW = ['', 'low 1', '1', 'low 2', 'high 2', '3', 'high 3', '4'];
  add({ id: 'violin', name: 'Violin', icon: '🎻', course: true, single: true, family: 'Strings', range: [55, 83], span: 7, fingerText: V_TEXT, fingerNum: V_NUM, rowText: V_ROW, clef: 'treble', intonation: true, voice: 'bowed', tuner: true, fineTuners: true, inputName: 'fingerboard chart',
    blurb: 'Four strings tuned G D A E and no frets, so playing in tune is part of the skill.',
    strings: [{ name: 'G', midi: 55 }, { name: 'D', midi: 62 }, { name: 'A', midi: 69 }, { name: 'E', midi: 76 }],
    tuning: [[55, '4th', 'G', 'lowest'], [62, '3rd', 'D', ''], [69, '2nd', 'A', ''], [76, '1st', 'E', 'highest']],
    tuneText: 'Lowest string to highest: G D A E. Pluck or bow one open string at a time. Use the <b>fine tuners</b> at the tailpiece for small changes; the pegs move the pitch a long way very quickly, and an over-tightened string can snap — ask ' + EDITION.expert + ' or a violin shop to show you the pegs the first time.',
    // where a note is played in first position: { string, semi (half steps above the open string), finger 0–4, text }
    place(midi) { const st = this.stringOf(midi); if (!st) return null; const semi = midi - st.midi; return semi > this.span ? null : { string: st.name, semi, finger: this.fingerNum[semi], text: this.fingerText[semi] }; },
    // Above first position, on the highest string. Violinists and violists count positions by letters: a note n letters above the
    // open string is played by finger n − p + 1 in position p, whatever the key. A note is given here in an odd-numbered position. (D sharp and E flat are different letters, so the name matters.)
    highSpan: 24,
    high(midi, name) { const st = this.strings[this.strings.length - 1], semi = midi - st.midi; if (semi <= this.span || semi > this.highSpan) return null;
      const n = name ? M.parse(name).step - M.parse(M.midiName(st.midi)).step : [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6][semi % 12] + 7 * Math.floor(semi / 12), p = Math.max(3, 2 * Math.floor((n - 1) / 2) - 1);
      return { string: st.name, semi, ...this.inPosition(st.name, p, n - p + 1) }; },
    inPosition(string, pos, finger) { return { string, pos, finger, text: `${ORDINAL[pos]} position, ${ORDINAL[finger]} finger` }; },
    // the finger for a spelled note on a named string in a position, and how many half steps up the string it lies
    inPos(name, string, pos) { const st = this.strings.find(x => x.name === string), p = M.parse(name), open = M.parse(M.midiName(st.midi)), finger = p.step - open.step - pos + 1;
      return finger >= 1 && finger <= 4 ? { ...this.inPosition(string, pos, finger), semi: p.midi - st.midi, at: [this.strings.indexOf(st), p.midi - st.midi] } : null; },
    posRows: { 2: '1st', 4: '2nd', 5: '3rd', 7: '4th', 9: '5th', 11: '6th', 12: '7th', 14: '8th', 16: '9th', 17: '10th', 19: '11th', 21: '12th', 23: '13th' },
    reaches(m) { return !!(this.place(m) || this.high(m)); },
    where(n) { if (n.spot) return n.spot; const p = this.place(n.midi), h = p ? null : this.high(n.midi, n.spelled || n.name); return p ? (p.semi ? `${p.string} string, ${p.text}` : `open ${p.string} string`) : h ? `${h.string} string, ${h.text}` : ''; },
    // Fingerboard chart, seen as the player sees it: scroll at the top, G string on the left.
    //   o: { cur: [midi] highlighted, dots: [midi] shown with finger numbers, alt: [[string index, half steps]] extra highlighted places, labels,
    //        span: how many half steps up the string to show (more than first position: the rows are then named by position),
    //        spots: [[string index, half steps, what to print]] places marked with a finger number of their own }
    chart(o = {}) {
      const N = o.span || this.span, far = N > this.span, dy = N > 14 ? 18 : 25, r = N > 14 ? 8 : 10, X = i => 62 + i * 40, Y = semi => (semi ? 27 + dy + semi * dy : 30), H = 42 + dy + N * dy, cur = o.cur || [], dots = o.dots || [], alt = o.alt || [], spots = o.spots || [], last = this.strings.length - 1;
      let g = `<rect class="vb" x="42" y="46" width="160" height="${H - 56}" rx="5"/><line class="vnut" x1="42" y1="48" x2="202" y2="48"/>`;
      for (let semi = 1; semi <= N; semi++) g += `<text class="vrow" x="36" y="${Y(semi) + 4}" text-anchor="end">${far ? this.posRows[semi] || '' : this.rowText[semi]}</text>`;
      this.strings.forEach((st, i) => {
        g += `<text class="vname" x="${X(i)}" y="13" text-anchor="middle">${st.name}</text><line class="vstr" x1="${X(i)}" y1="46" x2="${X(i)}" y2="${H - 10}" stroke-width="${3 - i * 0.6}"/>`;
        for (let semi = 0; semi <= N; semi++) {
          const midi = st.midi + semi, first = this.place(midi), own = first ? first.string === st.name : i === last, isAlt = alt.some(a => a[0] === i && a[1] === semi), spot = spots.find(a => a[0] === i && a[1] === semi);
          const on = (own && cur.includes(midi)) || isAlt, dot = (own && dots.includes(midi)) || !!spot;
          g += `<circle class="vslot${on ? ' cur' : dot ? ' dot' : semi ? '' : ' open'}" data-midi="${midi}" data-st="${i}" cx="${X(i)}" cy="${Y(semi)}" r="${r}"><title>${M.midiName(midi)}</title></circle>`;
          if (on || dot) g += `<text class="vlab${on ? ' cur' : ''}" x="${X(i)}" y="${Y(semi) + 4}" text-anchor="middle">${spot ? spot[2] : o.labels === false ? (first && semi <= this.span ? this.fingerNum[semi] : (this.high(midi) || {}).finger || '') : M.pc(midi)}</text>`;
        }
      });
      return `<svg class="vboard" width="214" height="${H}" viewBox="0 0 214 ${H}" role="img" aria-label="${this.name} fingerboard chart, ${o.title || (far ? 'with the higher positions' : 'first position')}">${g}</svg>`;
    },
    // A note may say where it is played: at = [string index, half steps]. Otherwise it is in first position, or on the top string above it.
    // (In timed music `at` is the beat, and the place is kept in at_.)
    diagram(o) { const at = n => n.at_ || (Array.isArray(n.at) ? n.at : null), top = this.strings[this.strings.length - 1].midi, far = Math.max(0, ...o.all.filter(n => n.midi != null).map(n => (at(n) ? at(n)[1] : this.place(n.midi) ? 0 : n.midi - top)));
      return this.chart({ cur: o.cur.filter(n => !at(n)).map(n => n.midi), alt: o.cur.filter(at).map(at), labels: o.labels, ...(far > this.span ? { span: far + 1 } : {}) }); },
    wrongNote(tgt, got, d, n) {
      const here = tgt.spot ? null : this.place(tgt.midi), there = this.place(got), w = this.where(tgt);
      if (here && there && here.string !== there.string && here.semi === there.semi) return `Right finger, wrong string — that was <b>${this.say(got)}</b> on the ${there.string} string. The target is <b>${tgt.name}</b>: ${w}.`;
      if (here && there && here.string === there.string && n <= 2) return `You played <b>${this.say(got)}</b> (${there.text}); the target is <b>${tgt.name}</b>, ${here.text} — ${n === 1 ? 'a half step' : 'a whole step'} ${d > 0 ? 'lower, toward the scroll' : 'higher, toward the bridge'}.`;
      return `You played <b>${this.say(got)}</b>, which is ${n} half step${pl(n)} too ${d > 0 ? 'high' : 'low'}. The target is <b>${tgt.name}</b>${w ? ': ' + w : ''}.`;
    },
    centsTip(c, n) { return n && this.strings.some(x => x.midi === n.midi) ? 'that is an open string, so the string itself needs tuning.' : c > 0 ? 'move that finger a touch back toward the scroll.' : 'move that finger a touch toward the bridge.'; } });
  return { of: id => defs[id] || defs.piano, has: id => !!defs[id], list: () => order.map(id => defs[id]), add };
})();
