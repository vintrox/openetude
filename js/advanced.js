// The upper half of the instrument courses: twelve units that lead from where the first course ends to a conservatory audition.
// Six are marked Advanced and six Conservatory. What they cover was set against published syllabuses and audition lists, which the
// About page names (tools/sources.json); the lessons, studies and wording are our own.
//
//   ADV.topics('strings', { key: { … } })        teaching that a whole family shares
//   ADV.course('violin', { units: [ … ] })       the twelve units of one instrument; each names a shared topic and adds its own
// A unit (all fields but t, g and mat are optional):
//   t, g          title and goal                       find   what to search for when the lesson has no video of its own
//   top           shared topic, or several: 'shift+vibrato'
//   nn            new notes, 'C#6 D6': added to the instrument's own list of notes
//   own           [[heading, html or () => html]]      what is particular to this instrument
//   mat           ['G major 2', 'arp G major 2', …]    scales and arpeggios of the unit; see material() below
//   art           [[4], [1], [2, 1, 1]]                slur patterns for the timed lines (1 = by itself)
//   bpm           speed of the unit's timed lines, in quarter notes
//   st            studies: { name, … } for SC.study, or { name, seq, time, ks }
//   play          [[title, 'notes', what to do]]       extra untimed exercises
//   stops         [[title, [['E4','G4'], …], what to do]]   two strings at once
//   extra         () => [exercises]                    ready-made ones, such as chords for four mallets
//   qs            [[question, answer, [wrong, wrong, wrong], why]]
//   slips, words, recap                                as in every lesson
//   focus         what to listen for in the “In time” lesson
//   piece         [key in PIECES, { shift, clef, note, about }]
//   works         [[composer, work, what it teaches]]  music to learn beside the unit
const ADV = (() => {
  const { add, q, pick, shuffle, pn, timed, noteQ } = C, { staff, meet, compare, table, hear, tuneBtn } = TEACH;
  const midi = SC.midi, pretty = n => M.pretty(n), plain = n => M.pretty(n).replace(/-?\d/, ''), rnd = a => a[Math.floor(Math.random() * a.length)];
  const TOPICS = {}, COURSES = {}, ORDER = [];
  const topics = (family, defs) => Object.assign((TOPICS[family] = TOPICS[family] || {}), defs);
  const LEVELS = ['Advanced', 'Conservatory'], levelOf = k => LEVELS[k < 6 ? 0 : 1];
  // Roughly where each unit stands on a scale of ten steps, with a performance diploma after the tenth. Our own estimate; the About page says how it was made.
  const STEPS = ['3', '4', '5', '5 to 6', '6', '7', '7 to 8', '8', '9', '9 to 10', '10'];
  const stage = (k, lead = '', like = '') => `<p class="muted">Where this puts you: ${lead}${STEPS[k] ? `about step${/to/.test(STEPS[k]) ? 's' : ''} ${STEPS[k]} of 10${like}. Step 10 comes just before a performance diploma.`
    : `the level of a performance diploma${like}, and of the audition at a music college.`} <a href="${EDITION.about('steps')}" target="_blank" rel="noopener">How we count the steps</a></p>`;

  // ---------- scales, arpeggios and patterns named in a few words ----------
  //   'G major 3'  'A melodic 2'  'E minor 2'       three octaves of G major, and so on (minor = harmonic)
  //   'arp D major 2'  'arp B dim 1'                a chord, one note at a time
  //   'dom7 C 2'  'dim7 A 2'                        the dominant seventh of C major, the diminished seventh of A minor
  //   'thirds D major 1'  'fours D major 1'         broken thirds, groups of four      'chrom G3 G5'   every half step
  //   'whole C 2'                                   whole tones
  // Added at the end: '>D5' starts there, and '@A3' plays it from the A string in third position (bowed strings).
  function material(I, spec, lo, hi) {
    const extra = {}, w = spec.split(' ').filter(x => { const m = /^([>@])(.+)$/.exec(x); if (m) extra[m[1]] = m[2]; return !m; });
    const PATTERN = { arp: 1, dom7: 1, dim7: 1, thirds: 1, fours: 1, chrom: 1, whole: 1, sixths: 1 }, kind = PATTERN[w[0]] ? w.shift() : 'scale';
    const from = (t, n) => { if (extra['>']) return +/-?\d+$/.exec(extra['>'])[0]; const o = SC.octaveFor(t, n, lo, hi); if (o == null) throw new Error(`${I.id}: “${spec}” does not fit between ${M.midiName(lo)} and ${M.midiName(hi)}`); return o; };
    const oct = n => (n === 1 ? 'one octave' : n === 2 ? 'two octaves' : n === 3 ? 'three octaves' : 'four octaves'); let up, all, title, dur = 'e', ks = 0, n = 1;
    if (kind === 'chrom') { up = SC.chrom(w[0], w[1]); all = SC.roundChrom(w[0], w[1]); title = `Chromatic scale from ${pretty(w[0])} to ${pretty(w[1])}`; dur = 's'; }
    else if (kind === 'whole') { n = +w[1] || 1; up = SC.whole(w[0], from(w[0], n), n); all = [...up, ...SC.back(up)]; title = `Whole-tone scale from ${plain(w[0] + 4)}, ${oct(n)}`; }
    else if (kind === 'dom7' || kind === 'dim7') { n = +w[1] || 1; const dom = kind === 'dom7', root = (dom ? SC.above(w[0], 4, 4, 7) : SC.above(w[0], 4, 6, 11)).replace(/-?\d+$/, ''), o = from(root, n); up = SC.arp(root, kind, o, n); all = SC.roundArp(root, kind, o, n); title = `${dom ? 'Dominant seventh' : 'Diminished seventh'} of ${plain(w[0] + 4)} ${dom ? 'major' : 'minor'}, ${oct(n)}`; ks = SC.signature(w[0], dom ? 'major' : 'minor'); }
    else {
      const [t, k] = w; n = +w[2] || 1; const o = from(t, n);
      if (kind === 'arp') { up = SC.arp(t, k, o, n); all = SC.roundArp(t, k, o, n); title = `${plain(t + 4)} ${{ dim: 'diminished', aug: 'augmented', maj7: 'major seventh', min7: 'minor seventh', dom7: 'dominant seventh', hdim7: 'half-diminished seventh' }[k] || k} arpeggio, ${oct(n)}`; dur = up.length === 3 * n + 1 ? 'et' : 'e'; ks = ['major', 'minor'].includes(k) ? SC.signature(t, k) : 0; }
      else { const sc = SC.scale(t, k, o, n); ks = SC.signature(t, k); const nm = `${plain(t + 4)} ${SC.NAMES[k]}`;
        if (kind === 'thirds') { up = SC.thirds(sc); all = [...SC.figure(sc, [0, 2]), ...SC.figure([...sc].reverse(), [0, 2]), sc[0]]; title = `${nm} in broken thirds, ${oct(n)}`; }
        else if (kind === 'sixths') { up = [...SC.figure(sc, [0, 5]), sc[sc.length - 1]]; all = [...SC.figure(sc, [0, 5]), ...SC.figure([...sc].reverse(), [0, 5]), sc[0]]; title = `${nm} in broken sixths, ${oct(n)}`; }
        else if (kind === 'fours') { up = [...SC.figure(sc, [0, 1, 2, 3]), sc[sc.length - 1]]; all = [...SC.figure(sc, [0, 1, 2, 3]), ...SC.figure([...sc].reverse(), [0, 1, 2, 3]), sc[0]]; title = `${nm} in groups of four, ${oct(n)}`; dur = 's'; }
        else { up = sc; all = SC.round(t, k, o, n); title = `${nm[0].toUpperCase()}${nm.slice(1)}, ${oct(n)}`; } }
    }
    const notes = names => place(I, pn(names.join(' ')), extra['@']);
    return { spec, kind, title, up, all, dur, ks, octaves: n, at: extra['@'], notes };
  }

  // ---------- bowed strings: which string, position and finger ----------
  // '@A3': start on the A string in third position and carry on to the next string in the same position.
  function place(I, notes, at) {
    if (!I.strings || I.fretted) return notes;
    if (at && I.inPos) { const m = /^([A-G])(\d+)$/.exec(at), pos = +m[2], names = I.strings.map(s => s.name), first = names.indexOf(m[1]);
      return notes.map(n => { for (let i = first; i < names.length; i++) { const x = I.inPos(n.spelled, names[i], pos); if (x) return { ...n, at: x.at, finger: x.finger, spot: `${names[i]} string, ${x.text}` }; } throw new Error(`${I.id}: ${n.spelled} is not in position ${pos} from the ${m[1]} string`); }); }
    return notes;
  }
  // The hand on the fingerboard: the notes of `names` where they lie from string and position '@A3', each with its finger.
  function handFig(I, at, names, caption) {
    const ns = place(I, pn(names), at.replace('@', '')), span = Math.max(I.span + 1, ...ns.map(n => n.at[1] + 1));
    return `<div class="figs"><figure>${I.chart({ span, spots: ns.map(n => [...n.at, n.finger]), title: caption.replace(/<[^>]+>/g, '') })}<figcaption>${caption}</figcaption></figure></div>`;
  }
  // Fingers for a scale that runs up the top string of a violin or viola: groups of two with the shift on the first finger, and four at the top.
  function topFingers(I, evs) {
    if (!I.inPos || !['violin', 'viola'].includes(I.id)) return;
    const st = I.strings[I.strings.length - 1], open = M.parse(M.midiName(st.midi)).step, ns = evs.filter(e => e.midi != null && !e.tied), high = ns.filter(e => e.midi > st.midi), N = Math.max(0, ...high.map(e => M.parse(e.spelled).step - open));
    const f = {}; if (N <= 4) for (let k = 1; k <= N; k++) f[k] = k; else { const last = N % 2 ? 3 : 4; let k = 1; for (; k <= N - last; k += 2) { f[k] = 1; f[k + 1] = 2; } for (let j = 1; k <= N; k++, j++) f[k] = j; }
    ns.forEach(e => { if (e.midi > st.midi) e.finger = f[M.parse(e.spelled).step - open]; else { const p = I.place(e.midi); if (p && p.finger) e.finger = p.finger; } });
  }
  // The two adjacent strings on which a pair of notes lies most comfortably: [[string, half steps], [string, half steps]]
  function stopPlaces(I, a, b) {
    const [x, y] = [midi(a), midi(b)].sort((p, r) => p - r), S = I.strings, ok = [];
    for (let i = 0; i + 1 < S.length; i++) { const p = x - S[i].midi, r = y - S[i + 1].midi; if (p >= 0 && r >= 0 && p <= 24 && r <= 24) ok.push([Math.max(p, r) + (Math.abs(p - r) > 7 ? 9 : 0), [[i, p], [i + 1, r]]]); }
    if (!ok.length) throw new Error(`${I.id}: ${a} and ${b} do not lie on two neighboring strings`);
    return ok.sort((p, r) => p[0] - r[0])[0][1];
  }
  const stops = (I, title, list, prompt) => ({ kind: 'chords', inst: I.id, title, prompt: prompt || 'Set both fingers, let the bow lie on both strings with equal weight, and hold for a second. The app tells you how each note is tuned.',
    chords: list.map(pair => { const [a, b] = [...pair].sort((p, r) => midi(p) - midi(r)), ms = [midi(a), midi(b)]; return { name: `${pretty(a)} and ${pretty(b)}`, keys: [a, b], midis: ms, pcs: [...new Set(ms.map(m => m % 12))], at: stopPlaces(I, a, b) }; }) });

  // ---------- exercises ----------
  // High and low passages are written in the clef a player would meet them in: tenor or treble clef for a cello, treble for a viola. But not
  // before the unit that teaches it (clefFrom); until then they stand in the nearest clef the learner knows.
  const clefOf = (I, names) => { if (!I.advClef) return I.clef; const ms = names.map(midi), from = I.clefFrom || {};
    return [I.advClef(ms.reduce((a, m) => a + m, 0) / (ms.length || 1), Math.max(...ms)), 'tenor', I.clef].find(c => c === I.clef || (from[c] && (I.unit || 99) >= from[c])); };
  const playItem = (I, title, notes, prompt) => ({ kind: 'play', inst: I.id, title, prompt, notes, clef: clefOf(I, notes.map(n => n.spelled)) });
  // Sixteenths need the run to come out on a beat: a small turn at the top does it.
  const evenOut = (all, up, dur) => { const per = dur === 's' ? 4 : 1; if (per === 1 || (all.length - 1) % 4 !== 2) return all; const t = up.length - 1; return [...all.slice(0, t + 1), all[t - 1], all[t], ...all.slice(t + 1)]; };
  const WORD = a => (a.length === 1 && a[0] === 1 ? 'each note separate' : a.length === 1 ? `slurred in ${{ 2: 'twos', 3: 'threes', 4: 'fours', 6: 'sixes', 8: 'eights' }[a[0]] || a[0]}` : a.map(x => (x === 1 ? 'one separate' : `${{ 2: 'two', 3: 'three', 4: 'four' }[x] || x} slurred`)).join(', '));
  function timedLine(I, m, o) {
    const dur = o.dur || m.dur, names = evenOut(m.all, m.up, dur), slur = o.slur, it = timed(`${m.title}${o.tag ? ` — ${o.tag}` : ''}`, SC.line(names, dur, { slur }), { inst: I.id, bpm: o.bpm, keySig: m.ks, clef: clefOf(I, names), weight: o.weight,
      prompt: o.prompt || `${{ e: 'Two notes', et: 'Three notes', s: 'Four notes' }[dur] || 'Notes'} to a click${slur && !I.strikes ? `, ${WORD(slur)}` : ''}. ${rnd(['Same sound from bottom to top.', 'Listen to the join at the top.', 'Think in groups, not in single notes.', 'Keep the way down as clean as the way up.'])}` });
    if (m.at) { const byName = {}; m.notes(m.all).forEach(n => (byName[n.spelled] = n)); it.seq.forEach(e => { const n = e.midi != null && byName[e.spelled]; if (n) { e.at_ = n.at; e.finger = n.finger; } }); } else if (I.inPos) topFingers(I, it.seq);
    return it;
  }
  function studyItem(I, s, bpm, weight) {
    const str = s.seq || SC.study(s), names = (str.match(/\b[A-G](?:##|bb|[#bx])?\d/g) || []);
    const it = timed(s.name, str, { inst: I.id, bpm: s.bpm || bpm, time: s.time, keySig: s.ks != null ? s.ks : s.key ? SC.signature(s.key, s.mode === 'minor' ? 'minor' : 'major') : 0, clef: s.clef || clefOf(I, names), weight, prompt: s.say || 'Written for this course. Find the pattern first; then let it run.' });
    it.str = str; it.why = s.why; if (I.inPos) topFingers(I, it.seq); return it;
  }
  // Sight-reading, new every time: four measures in one of the unit's keys, moving mostly by step and ending at home.
  const CELLS = { 1: ['q q', 'e e q', 'q e e', 'h', 'q. e'], 2: ['e e q', 'q. e', 'e e e e', 'q s s s s', 'e. s q', 'e q e'], 3: ['s s s s e e', 'e. s e e', 'et et et q', 'e s s e e', 'q. s s', 'e q e', 's s e e s s'] };
  function sightLine(I, key, kind, lo, hi, level, title, weight, bpm) {
    const tonics = []; for (let o = 0; o < 9; o++) if (midi(key + o) >= lo && midi(key + o) + 12 <= hi) tonics.push(o);
    const o = tonics.length ? tonics[Math.floor((tonics.length - 1) / 2) + (tonics.length > 2 && Math.random() < 0.5 ? 1 : 0)] : null; if (o == null) return null;
    const sc = [...SC.scale(key, kind, o, 1), ...SC.scale(key, kind, o, 2 * (midi(key + o) + 24 <= hi)).slice(8, 11)], out = []; let i = 0, dir = 1;
    for (let b = 0; b < 4; b++) { if (b) out.push('|');
      if (b === 3) { const near = i > 5 ? 7 : 0, walk = near === 7 ? [6, 7] : [1, 0]; out.push(`${sc[walk[0] + (near ? 0 : 1)]}/q`, `${sc[walk[0]]}/q`, `${sc[near]}/h`); break; }
      for (let h = 0; h < 2; h++) rnd(CELLS[level]).split(' ').forEach(d => { out.push(`${sc[i]}/${d}`); if (Math.random() < 0.28) dir = -dir; const step = Math.random() < 0.72 ? 1 : 2; i += dir * step; if (i < 0) { i = Math.min(2, -i); dir = 1; } if (i >= sc.length) { i = 2 * sc.length - 2 - i; dir = -1; } }); }
    return timed(title, out.join(' '), { inst: I.id, bpm, keySig: SC.signature(key, kind), clef: clefOf(I, sc), weight, sight: true, prompt: `New every time: four measures in ${plain(key + 4)} ${SC.NAMES[kind].replace(' (harmonic)', '').replace(' (melodic)', '')}. Take ten seconds to look, hear the first measure, then play it once without stopping.` });
  }

  // ---------- a course ----------
  const merge = (I, fam, spec) => (spec ? spec.split('+') : []).map(k => { const t = (TOPICS[fam] || {})[k]; if (!t) throw new Error(`${I.id}: no advanced topic “${fam}/${k}”`); return t; });
  const get = (list, f, I, ctx) => list.flatMap(t => (typeof t[f] === 'function' ? t[f](I, ctx) : t[f]) || []);
  const sameFinger = I => `In the pictures a filled circle is ${I.id === 'trombone' ? 'the place of the slide' : /Brass/i.test(I.family || '') ? 'a valve pressed down' : 'a hole covered or a key pressed down'}.`;

  function course(id, def) {
    const I = INSTRUMENTS.of(id), fam = def.family, had = LESSONS.filter(l => l.track === id).length, first = def.first || had + 1;
    if (I.units && I.units.length === had) { def.units.forEach(U => I.units.push(U.nn || '')); I.taught = null; }
    const begins = def.range || I.range; let lo = begins[0], hi = begins[1];
    COURSES[id] = { first, units: def.units }; ORDER.push(id);
    def.units.forEach((U, k) => {
      const u = first + k, at = Object.create(I, { unit: { value: u } }), level = levelOf(k), neu = (U.nn || '').split(/\s+/).filter(Boolean);
      neu.forEach(n => { lo = Math.min(lo, midi(n)); hi = Math.max(hi, midi(n)); });
      const [L, H] = [U.lo ? midi(U.lo) : lo, U.hi ? midi(U.hi) : hi], T = merge(I, fam, U.top), ctx = { k, u, lo: L, hi: H, I };
      const mats = (U.mat || []).map(s => material(I, s, L, H)), bpm = U.bpm || 60 + 2 * k, arts = U.art || [[2], [4], [1]];
      const Q = a => q(a[0], a[1], [...new Set(a[2])].filter(w => w !== a[1]).slice(0, 3), a[3]), allQs = [...get(T, 'qs', I, ctx), ...(U.qs || [])];
      const body = b => () => (typeof b === 'function' ? b(I, ctx) : /^\s*</.test(b) ? b : `<p>${b}</p>`), wrap = list => list.map(([h, b]) => ({ h, body: body(b) }));
      const figs = ns => (I.figure ? `<div class="figs">${ns.map(n => `<figure>${I.figure(midi(n))}<figcaption><b>${pretty(n)}</b> — ${I.fingering(midi(n))}</figcaption></figure>`).join('')}</div>` : '');
      const where = n => (I.brief ? I.brief(midi(n)) : I.where ? I.where({ midi: midi(n), name: n }) || (I.fingering && I.fingering(midi(n), n)) || '' : '');
      const newSec = !neu.length ? [] : [{ h: `New note${neu.length > 1 ? 's' : ''}: ${neu.map(pretty).join(', ')}`, body: () => `${meet(neu, { clef: clefOf(at, neu), where })}${figs(neu)}${I.figure ? `<p class="muted">${sameFinger(I)}</p>` : ''}${U.newSay ? `<p>${U.newSay}</p>` : ''}` }];
      const matSec = !mats.length ? [] : [{ h: 'Scales and patterns for this unit', body: () => { const m = mats[0], show = m.kind === 'scale' && /melodic/.test(m.spec) ? m.all : m.up;
        return `${staff(show.join(' '), { clef: clefOf(at, show), keySig: m.ks, gap: 0.3, labels: show.length <= 16 ? show.map(plain) : undefined, label: `Hear ${m.title.replace(/,.*/, '').replace(/^Dominant|^Diminished|^Chromatic|^Whole/, x => 'the ' + x.toLowerCase())}`, say: 'Play along slowly, then alone.' })}
          ${table(['Learn it by heart', 'Aim for', 'Hear it'], mats.map(x => [x.title, `♩ = ${bpm}, ${{ s: 'four notes to a beat', et: 'three notes to a beat' }[x.dur === 'e' && k > 2 ? 's' : x.dur] || 'two notes to a beat'}`, hear(x.all, 'Hear it', { gap: 0.2 })]))}
          <p>Begin at half that speed. A scale is ready when you can play it three times running without a slip, then again the next morning.</p>${stage(k)}`; } }];
      const worksSec = !(U.works || []).length ? [] : [{ h: 'Music to learn beside this unit', body: () => `${table(['Composer', 'Work', 'What it gives you'], U.works)}<p class="muted">Choose one, not all, and live with it for some weeks. Old music is out of copyright, and can be found free in public libraries of scores such as IMSLP: in most countries once its composer has been dead for 70 years, in the United States once it was published 95 years ago. A good printed edition has fewer mistakes and better advice. Newer music, marked or not, has to be bought or borrowed.</p>` }];
      const plays = () => [
        ...(neu.length ? [playItem(at, 'The new notes', pn([...neu, ...neu.slice(0, -1).reverse(), ...(neu.length < 2 ? [neu[0], neu[0]] : [])].slice(0, 16).join(' ')), 'Each one slowly, held until it is steady and in tune.')] : []),
        ...mats.slice(0, 3).map((m, j) => playItem(at, m.title, m.notes(m.octaves > 2 || m.all.length > 31 ? m.up : m.all), j ? 'No click yet. Every note the same length and the same sound.' : 'No click yet. Hear each note before you play it.')),
        ...(U.play || []).map(([t, ns, say, pos]) => playItem(at, t, place(I, pn(ns), pos), say)),
        ...(U.stops || []).map(([t, list, say]) => stops(I, t, list, say)), ...(U.extra ? U.extra() : [])];
      const noteQs = () => (I.clef ? pick([...new Set(mats.flatMap(m => m.up))].filter(n => !/[#bx]/.test(n)), 2).map(n => noteQ(clefOf(at, [n]), n)) : []);
      const keyQ = () => { const ms = mats.filter(m => m.kind === 'scale' && /^\S+ (major|minor|melodic)/.test(m.spec)); if (!ms.length) return []; const m = rnd(ms), minor = !/ major/.test(m.spec); return [C.keySigQ(m.ks, minor, I.clef || 'treble')]; };
      const earQ = () => EAR.higher(k, I.clef);          // see js/ear2.js
      add({ id: `${id}-${u}`, track: id, level, title: U.t, goal: U.g, video: U.find || `${I.name.replace(/ in .*/, '')} ${U.t.toLowerCase()} masterclass`,
        warm: U.warm || `<p>Warm up as you would every day from now on: long, easy notes in the middle of the instrument, then one scale you know well, slowly, then the hardest pattern of the last unit once. ${I.tuner ? 'Tune first. ' : ''}Five minutes, no more.</p><p class="muted">The app hears your notes, your timing${I.intonation ? ', your tuning' : ''} and your speed. It cannot hear a beautiful tone or see a tight shoulder. At this level have ${EDITION.expert} listen as often as you can.</p>`,
        aims: [U.g.replace(/\.$/, '').replace(/^./, c => c.toLowerCase()), ...(neu.length ? [`add ${neu.length === 1 ? 'a new note' : 'new notes'} to your range: ${neu.map(pretty).join(', ')}`] : []), ...(mats.length ? [`play ${mats.slice(0, 2).map(m => m.title.replace(/^(Dominant|Diminished|Chromatic|Whole)/, x => 'the ' + x.toLowerCase()).replace(/, (\w+ octaves?)$/, ' ($1)')).join(' and ')} from memory`] : []), ...(U.aims || [])],
        learn: [...wrap(get(T, 'more', I, ctx)), ...wrap(U.own || []), ...newSec, ...matSec, ...worksSec],
        slips: [...get(T, 'slips', I, ctx), ...(U.slips || [])], words: [...get(T, 'words', I, ctx), ...(U.words || [])].filter(([w], i, a) => a.findIndex(x => x[0] === w) === i), recap: [...get(T, 'recap', I, ctx), ...(U.recap || [])],
        check: () => [...pick(allQs, 2).map(Q), ...pick([...keyQ(), ...noteQs()], 1), earQ()],
        practice: () => [...plays(), ...shuffle(allQs).slice(0, 6).map(Q), ...keyQ(), earQ()],
        test: () => [...pick([...allQs.map(Q), ...keyQ()], 3), ...pick(plays().filter(x => x.kind === 'play'), 2), ...pick(plays().filter(x => x.kind === 'chords'), 1)],
        adv: { k, focus: U.focus, bpm, get piece() { return U.piece || (typeof REPERTOIRE !== 'undefined' && REPERTOIRE.of[id] && REPERTOIRE.of[id][k]) || null; },      // see js/repertoire.js
          // the timed lines of the “In time” lesson
          lines: weight => { const out = []; mats.forEach((m, j) => { const quick = m.dur === 's' || (k > 2 && m.dur === 'e'); out.push(timedLine(at, m, { dur: quick ? 's' : m.dur, slur: m.dur === 'et' ? [3] : arts[j % arts.length], bpm: quick ? bpm : m.dur === 'et' ? Math.round(bpm * 0.9) : bpm + 12, weight })); }); return out; },
          easy: () => (mats.length ? [timedLine(at, mats[0], { dur: 'e', slur: arts[0], bpm: Math.max(52, bpm - 6), tag: 'two to a click' })] : []),
          count: (U.st || []).length, studies: weight => (U.st || []).map(s => studyItem(at, s, bpm, weight)),      // count: how many there are, known without writing them out
          sight: (n, weight) => { const ms = mats.filter(m => m.kind === 'scale' && /^\S+ (major|minor|melodic)/.test(m.spec)), m = ms.length ? rnd(ms) : null; if (!m) return []; const [t, kd] = m.spec.split(' '), it = sightLine(at, t, kd === 'melodic' ? 'minor' : kd, Math.max(L, begins[0]), Math.min(H, begins[1] + 5), k < 4 ? 1 : k < 8 ? 2 : 3, `Sight-reading ${n}`, weight, Math.max(56, bpm - 4)); return it ? [it] : []; } } });
    });
  }
  // ---------- piano and guitars ----------
  // They read two staves or tab and play chords, so their exercises are made in their own files. units: t, g, find, own, top, qs, slips,
  // words, recap, focus, works, bpm as above.  kit: { family, warm, page(U, k) => more sections, plays(U, k), lines(U, k, weight), easy(U, k),
  // studies(U, k, weight), sight(n, weight, U, k), quiz(U, k) => questions made fresh each time }
  function build(id, units, kit) {
    const I = INSTRUMENTS.of(id), first = LESSONS.filter(l => l.track === id).length + 1; COURSES[id] = { first, units: [], count: units.length }; ORDER.push(id);
    units.forEach((U, k) => { const u = first + k, bpm = U.bpm || 60 + 2 * k, T = merge(I, kit.family, U.top), ctx = { k, u, I }, Q = a => q(a[0], a[1], pick(a[2].filter(w => w !== a[1]), 3), a[3]), allQs = [...get(T, 'qs', I, ctx), ...(U.qs || [])];
      const body = b => () => (typeof b === 'function' ? b(I, ctx) : /^\s*</.test(b) ? b : `<p>${b}</p>`), wrap = list => list.map(([h, b]) => ({ h, body: body(b) }));
      const worksSec = !(U.works || []).length ? [] : [{ h: 'Music to learn beside this unit', body: () => `${table(['Composer', 'Work', 'What it gives you'], U.works)}<p class="muted">Choose one, not all, and live with it for some weeks. Old music is out of copyright, and can be found free in public libraries of scores such as IMSLP: in most countries once its composer has been dead for 70 years, in the United States once it was published 95 years ago. A good printed edition has fewer mistakes and better advice. Newer music, marked or not, has to be bought or borrowed.</p>` }];
      add({ id: `${id}-${u}`, track: id, level: levelOf(k), title: U.t, goal: U.g, video: U.find, warm: U.warm || kit.warm,
        aims: [U.g.replace(/\.$/, '').replace(/^./, c => c.toLowerCase()), ...(U.aims || []), `reach ♩ = ${bpm} in this unit's patterns, evenly and from memory`],
        learn: [...wrap(get(T, 'more', I, ctx)), ...wrap(U.own || []), ...(kit.page ? kit.page(U, k, bpm) : []), ...worksSec],
        slips: [...get(T, 'slips', I, ctx), ...(U.slips || [])], words: [...get(T, 'words', I, ctx), ...(U.words || [])], recap: [...get(T, 'recap', I, ctx), ...(U.recap || [])],
        check: () => [...pick(allQs, 2).map(Q), ...pick(kit.quiz(U, k), 1), EAR.higher(k)],
        practice: () => [...kit.plays(U, k), ...shuffle(allQs).slice(0, 6).map(Q), ...kit.quiz(U, k)],
        test: () => [...pick([...allQs.map(Q), ...kit.quiz(U, k)], 3), ...pick(kit.plays(U, k).filter(x => x.kind === 'play'), 2), ...pick(kit.plays(U, k).filter(x => x.kind === 'chords'), 1)],
        adv: { k, focus: U.focus, bpm, get piece() { return U.piece || (typeof REPERTOIRE !== 'undefined' && REPERTOIRE.of[id] && REPERTOIRE.of[id][k]) || null; },
          lines: w => kit.lines(U, k, w, bpm), easy: () => (kit.easy ? kit.easy(U, k, bpm) : []), count: kit.studies ? (U.st || []).length : 0, studies: w => (kit.studies ? kit.studies(U, k, w, bpm) : []), sight: (n, w) => (kit.sight ? kit.sight(n, w, U, k, bpm) : []) } });
    });
  }
  // A study written for one instrument, moved to another: by letters and half steps, with its text changed
  const moved = (s, letters, half, more = {}) => ({ ...s, ...(s.seq ? { seq: SC.moveLine(s.seq, letters, half), ks: s.ks == null ? undefined : s.ks + (half * 7 - 12 * letters) } : { key: SC.move(s.key + 4, letters, half).replace(/-?\d+$/, ''), lo: SC.move(s.lo, letters, half), hi: SC.move(s.hi, letters, half), ...(s.start ? { start: SC.move(s.start, letters, half) } : {}) }), ...more });
  return { TOPICS, topics, course, build, stage, moved, material, stops, stopPlaces, place, handFig, timedLine, sightLine, studyItem, COURSES, ORDER, LEVELS, levelOf };
})();
