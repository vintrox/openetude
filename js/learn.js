// Learning support (roadmap phase 1): weak-spot records, spaced review, practice log and plan,
// and generated questions that keep tests from repeating.
const TUTOR = (() => {
  // Saved data belongs to whoever is signed in; with nobody signed in, nothing is read or written.
  const get = () => { const k = ACCOUNT.key(); if (!k) return {}; try { return JSON.parse(DB.getItem(k) || '{}'); } catch (e) { return {}; } };
  const set = v => { const k = ACCOUNT.key(); if (!k) return; try { DB.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const update = fn => { const s = get(); fn(s); set(s); };
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = () => fmt(new Date());
  const longDay = d => (d ? new Date(d + 'T12:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '');      // 2026-12-31 → December 31, 2026
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return fmt(d); };
  const strip = h => String(h).replace(/<[^>]+>/g, '');
  const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const rnd = a => a[Math.floor(Math.random() * a.length)];
  const { pick, shuffle } = C, G = C.gen, FLAT = G.FLAT, OPEN = G.OPEN;    // FLAT: courses with one lesson to a unit; OPEN: those without an order

  // ================= 1.1 weak spots =================
  // Each record: { kind, label, miss, hit, streak, ivl (days), due (date), last, ...what is needed to ask it again }
  // A miss makes the item due right away. A correct answer when it is due doubles the gap (1, 2, 4, 8, 16 days);
  // after three in a row at a 16-day gap it is considered learned and dropped.
  function touch(s, track, key, ok, meta) {
    const all = (s.weak = s.weak || {}), w = (all[track] = all[track] || {}), t = today();
    let r = w[key];
    if (!ok) {
      r = w[key] = { ...(r || { miss: 0, hit: 0 }), ...meta, miss: (r ? r.miss : 0) + 1, streak: 0, ivl: 1, due: t, last: t };
      const keys = Object.keys(w);
      if (keys.length > 80) delete w[keys.sort((a, b) => (w[a].miss - w[b].miss) || (w[a].last < w[b].last ? -1 : 1))[0]];   // keep the list bounded
    } else if (r) {
      r.hit++; r.streak = (r.streak || 0) + 1; r.last = t;
      if (r.due <= t) {
        if (r.ivl >= 16 && r.streak >= 3) delete w[key];
        else { r.ivl = Math.min(16, r.ivl * 2); r.due = addDays(t, r.ivl); }
      }
    }
  }
  // A question keeps its sound, so that one asked by ear can still be answered when it comes back. Pictures inside the
  // explanation are left out to keep the record small, and questions whose choices are pictures (once) are not kept.
  const markQ = (track, it, ok) => { if (it.once) return; update(s => touch(s, track, 'q:' + hash(strip(it.q) + '|' + it.choices[it.answer] + '|' + (it.visual || '')), ok,
    { kind: 'q', label: strip(it.q) + ' → ' + strip(it.choices[it.answer]), item: { q: it.q, choices: it.choices, correct: it.choices[it.answer], explain: (it.explain || '').replace(/<svg[\s\S]*?<\/svg>/g, ''), visual: it.visual || '', audio: it.audio, hear: it.hear } })); };
  // Ask a kept question again, its choices in a new order (note letters stay in alphabetical order).
  function again(r) {
    const x = r.item, at = x.choices.map((_, k) => k), ord = x.choices.join('') === 'ABCDEFG' ? at : shuffle(at), choices = ord.map(k => x.choices[k]);
    return { kind: 'mc', q: x.q, choices, answer: choices.indexOf(x.correct), explain: x.explain, visual: x.visual || undefined, audio: x.audio, hear: x.hear && { notes: x.hear.notes, each: x.hear.each && ord.map(k => x.hear.each[k]) } };
  }
  // Questions asked by ear that were saved before their sound was kept cannot be answered: drop them.
  const askable = r => r.item.audio || !/^(You hear|Is the second note|Did the melody move|Which interval is this\? \(You hear|Which kind of chord is this)/.test(strip(r.item.q));
  const tabbed = inst => INSTRUMENTS.of(inst).fretted;            // guitars: a note is a place on the neck
  const noteKey = (inst, n) => 'n:' + inst + ':' + (tabbed(inst) ? n.s + ':' + n.f : n.midi);
  const noteMeta = (inst, n) => ({ kind: 'note', inst, tok: tabbed(inst) ? `${n.s}:${n.f}` : (n.spelled || M.midiName(n.midi).replace('♯', '#')),
    label: tabbed(inst) ? `${n.name} — string ${n.s}, ${n.f ? 'fret ' + n.f : 'open'}` : `${n.name} (${n.midi < 57 ? 'bass' : 'treble'} staff)` });
  const markNote = (track, inst, n, ok) => update(s => touch(s, track, noteKey(inst, n), ok, noteMeta(inst, n)));
  const markChord = (track, inst, ch, ok) => update(s => touch(s, track, 'c:' + inst + ':' + ch.name, ok, { kind: 'chord', inst, name: ch.name, shape: ch.shape, keys: ch.keys, label: `${ch.name} chord` }));
  const DUR = { w: 'whole notes', 'h.': 'dotted half notes', h: 'half notes', 'q.': 'dotted quarter notes', q: 'quarter notes', 'e.': 'dotted eighth notes', e: 'eighth notes', s: 'sixteenth notes' };
  const DUR_UNIT = { w: 2, h: 1, q: 1, e: 3, 'h.': 6, 'q.': 7, s: 8, 'e.': 8 };
  // After a metronome exercise: which note lengths were unsteady, which pitches were wrong, and the overall tendency.
  function markTimed(track, it, res, bias) {
    update(s => {
      const by = {};
      res.forEach(x => { const d = x.e.dur; (by[d] = by[d] || { n: 0, bad: 0 }).n++; if (x.miss || !x.onTime) by[d].bad++; });
      Object.entries(by).forEach(([d, v]) => { if (v.n >= 2 && DUR[d]) touch(s, track, 'r:' + d, v.bad / v.n < 0.34, { kind: 'rhythm', dur: d, label: `Timing of ${DUR[d]}` }); });
      if (it.pitch) res.forEach(x => { if (!x.miss) touch(s, track, noteKey(it.inst, x.e), x.okPitch, noteMeta(it.inst, x.e)); });
      if (res.some(x => !x.miss)) { const tm = (s.timing = s.timing || {}), o = tm[track]; tm[track] = { bias: Math.round(o ? o.bias * 0.7 + bias * 0.3 : bias), n: (o ? o.n : 0) + 1 };
        // one line per day for the progress charts: runs, share of notes on the beat, average lateness
        const hit = res.filter(x => !x.miss), th = (s.thist = s.thist || {}), day = ((th[track] = th[track] || {})[today()] = th[track][today()] || { runs: 0, n: 0, on: 0, bias: 0 });
        day.runs++; day.n += res.length; day.on += hit.filter(x => x.onTime).length; day.bias = Math.round((day.bias * (day.runs - 1) + bias) / day.runs);
        const keys = Object.keys(th[track]).sort(); keys.slice(0, -120).forEach(k => delete th[track][k]); }
    });
  }
  const weak = track => Object.entries(((get().weak || {})[track]) || {}).map(([key, r]) => ({ key, ...r })).sort((a, b) => b.miss - a.miss || (a.due < b.due ? -1 : 1));
  const due = track => weak(track).filter(r => r.due <= today());
  const timing = track => (get().timing || {})[track] || null;

  // ================= 1.2 daily spaced review =================
  // (what a placement test has skipped is known as well, so it comes up in reviews)
  const passedUnits = track => { const s = get(), p = s.progress || {}, here = PLACEMENT.at(track, s), skipped = new Set(here ? here.before.map(l => l.id) : []); return LESSONS.filter(l => l.track === track && l.part === 0 && ((p[l.id] && p[l.id].best >= 70) || skipped.has(l.id))).map(l => l.unit); };
  // An open course has no “so far.” What somebody knows of it are the lessons whose test they have taken, wherever those stand in the list.
  // Where a teacher has chosen lessons, only those count.
  const mayOpen = track => { const p = ACCOUNT.picks(), own = p && Array.isArray(p[track]) ? p[track] : null; return LESSONS.filter(l => l.track === track && l.part === 0 && (!own || own.includes(l.id))); };
  const taken = track => { const p = get().progress || {}; return mayOpen(track).filter(l => p[l.id]).map(l => l.unit); };
  function review(track) {
    const d = due(track), items = [], inst = track === 'reading' ? 'piano' : track;
    d.filter(r => r.kind === 'q' && askable(r)).slice(0, 6).forEach(r => items.push(again(r)));
    const notes = d.filter(r => r.kind === 'note').slice(0, 8);
    [...new Set(notes.map(r => r.inst))].forEach(ni => {
      const toks = notes.filter(r => r.inst === ni).map(r => r.tok), line = [];
      while (line.length < Math.max(6, toks.length)) shuffle(toks).forEach(t => { if (line[line.length - 1] !== t || toks.length < 2) line.push(t); });
      items.push({ kind: 'play', inst: ni, sight: true, title: 'Notes you have missed before', notes: tabbed(ni) ? C.gn(line.slice(0, 10).join(' ')) : C.pn(line.slice(0, 10).join(' ')),
        prompt: 'These are the notes that have tripped you up. No hints — find each one, slowly and correctly.' });
    });
    const chords = d.filter(r => r.kind === 'chord').slice(0, 4);
    const gch = chords.filter(r => tabbed(r.inst) && r.shape), pch = chords.filter(r => r.inst === 'piano' && r.keys);
    if (gch.length) items.push(C.strumG('Chords you have missed before', gch.map(r => [r.name, r.shape]), undefined, gch[0].inst));
    if (pch.length) items.push(C.blockP('Chords you have missed before', pch.map(r => [r.name, r.keys.join(' ')])));
    d.filter(r => r.kind === 'rhythm').slice(0, 2).forEach(r => items.push(G.rhythmItem(DUR_UNIT[r.dur] || 3, `Rhythm focus: ${DUR[r.dur]}`)));
    // Spaced material from earlier units, so there is always something worth reviewing.
    const open = OPEN.includes(track), units = open ? taken(track) : passedUnits(track), first = open ? (mayOpen(track)[0] || { unit: 1 }).unit : 1;
    const older = units.length ? rnd(units) : first, top = !units.length ? first : open ? rnd(units) : Math.max(...units);
    const asked = new Set(items.filter(x => x.kind === 'mc').map(x => strip(x.q) + x.choices[x.answer]));
    items.push(...G.review(track, !open ? top : units.length ? units : [first], 8).filter(x => !asked.has(strip(x.q) + x.choices[x.answer]) && asked.add(strip(x.q) + x.choices[x.answer])).slice(0, items.length >= 6 ? 2 : 4));
    if (track === 'reading') items.push(PRACTICE.place(older, 4, `Place the notes (unit ${older})`));
    if (track === 'reading') items.push(G.rhythmItem(older, `Rhythm from unit ${older}`), G.sight('piano', G.READ_POOL[older - 1], 6, `Sight-reading from unit ${older}`, G.unitClef(older)));
    else if (FLAT.includes(track)) items.push(...extraQs(track, older, 2), ...extraQs(track, top, 2));
    else if (INSTRUMENTS.of(track).rhythmOnly) items.push(G.rhythmItem(older, `Rhythm from unit ${older}`), G.rhythmItem(top, `Rhythm from unit ${top}`));
    else { const t = PRACTICE.types(track, older); items.push(t.find(x => x.key === 'sight').make()[0], t.find(x => x.key === 'melody').make()[0]); }
    return { items, dueCount: d.length, older, inst };
  }
  const reviewDone = track => update(s => { (s.reviewed = s.reviewed || {})[track] = today(); });
  const reviewedToday = track => (get().reviewed || {})[track] === today();

  // ================= 1.5 practice log and plan =================
  // Counts practice. In a school also where: `here` is the lesson, practice room or review, for the teacher's class page.
  const tick = (sec, hash) => update(s => { const l = (s.log = s.log || {}), t = today(), at = ACCOUNT.classroom() && /^#\/((?:lesson|practice|review)\/[a-z0-9-]+)/.exec(hash || ''); l[t] = (l[t] || 0) + sec; if (at) s.here = at[1]; });
  function logStats() {
    const l = get().log || {}, t = today(), min = d => Math.round((l[d] || 0) / 60);
    let streak = 0, d = t;
    if ((l[d] || 0) < 180) d = addDays(d, -1);                 // today doesn't break the streak until it is over
    while ((l[d] || 0) >= 180) { streak++; d = addDays(d, -1); }
    let week = 0; const days = [];
    for (let k = 6; k >= 0; k--) { const x = addDays(t, -k); week += l[x] || 0; days.push({ date: x, min: min(x) }); }
    return { today: min(t), week: Math.round(week / 60), streak, days, activeDays: Object.values(l).filter(v => v >= 180).length };
  }
  const planDone = key => update(s => { if (!s.plan || s.plan.date !== today()) s.plan = { date: today(), done: {} }; s.plan.done[key] = 1; });
  const planIs = key => { const p = get().plan; return !!(p && p.date === today() && p.done[key]); };

  // ================= 1.6 generated questions =================
  const mc = (q, correct, wrongs, explain, visual) => C.q(q, correct, [...new Set(wrongs.filter(w => w !== correct))].slice(0, 3), explain, visual);
  const P_CHORD = { C: 'C4 E4 G4', F: 'F4 A4 C5', G: 'G4 B4 D5', Am: 'A4 C5 E5', Dm: 'D4 F4 A4', Em: 'E4 G4 B4', E: 'E4 G#4 B4', G7: 'G4 B4 D5 F5', Dm7: 'D4 F4 A4 C5', Cmaj7: 'C4 E4 G4 B4' };
  const pKnown = u => ['C', 'F', 'G', ...(u >= 8 ? ['Am', 'Dm', 'E', 'Em'] : []), ...(u >= 10 ? ['G7', 'Dm7', 'Cmaj7'] : [])];
  const spellChord = k => P_CHORD[k].split(' ').map(n => M.pretty(n.replace(/\d/, ''))).join(' ');
  function missingBeats() {
    const [a, name] = rnd([[4, '4/4'], [3, '3/4'], [2, '2/4']]), opts = [['h', 2], ['q', 1], ['q', 1], ['e', 0.5]], notes = [];
    let tot = 0;
    for (let k = 0; k < 4; k++) { const [d, b] = rnd(opts); if (tot + b <= a - 0.5) { notes.push({ name: rnd(['G4', 'A4', 'B4', 'C5']), dur: d }); tot += b; } }
    if (!notes.length) { notes.push({ name: 'B4', dur: 'q' }); tot = 1; }
    const L = v => ({ 0.5: '½', 1: '1', 1.5: '1½', 2: '2', 2.5: '2½', 3: '3', 3.5: '3½' }[v]);
    return mc('How many beats are missing from this measure?', L(a - tot), ['½', '1', '1½', '2', '2½', '3'].sort(() => Math.random() - 0.5),
      `The time signature asks for ${a} beats; the notes shown add up to ${L(tot) || tot}.`, R.staff({ time: name, notes }));
  }
  const chordOnStaff = known => { const k = rnd(known), names = P_CHORD[k].split(' ');
    const ms = names.map(n => M.parse(n).midi);
    return { ...mc('Which chord is this?', k, shuffle(known.filter(x => x !== k)).concat(['Bdim', 'A', 'D']), `From the bottom: ${spellChord(k)}.`, R.staff({ notes: [{ names, dur: 'w' }], width: 170 })), hear: { notes: [ms, ...ms, ms] } }; };
  const NAT = [0, 2, 4, 5, 7, 9, 11];
  function gens(track, u) {
    const out = [];
    if (track === 'reading') {
      out.push(() => { const uu = 1 + Math.floor(Math.random() * u), nm = rnd(G.READ_POOL[uu - 1]), clef = G.clefFor(uu, nm); return /[#b]/.test(nm) ? C.accQ(clef, nm) : C.noteQ(clef, nm); });
      if (u >= 3) out.push(() => C.beatsQ(rnd(['w', 'h', 'q', 'e', ...(u >= 6 ? ['h.'] : []), ...(u >= 7 ? ['q.'] : []), ...(u >= 8 ? ['s'] : [])])));
      if (u >= 4) out.push(missingBeats);
      if (u >= 7) out.push(() => C.keySigQ(rnd([-5, -4, -3, -2, -1, 1, 2, 3, 4, 5]), u >= 10 && Math.random() < 0.5, Math.random() < 0.3 ? 'bass' : 'treble'));
      if (u >= 9) out.push(C.intervalQ);
      if (u >= 12) out.push(() => chordOnStaff(['C', 'F', 'G', 'Am', 'Dm', 'Em']));
    } else if (FLAT.includes(track)) {                      // theory and ear training: each lesson brings its own question maker. In an open course it is the only one asked
      const ls = LESSONS.filter(l => l.track === track && (OPEN.includes(track) ? l.unit === u : l.unit <= u) && l.more);
      out.push(() => ls[ls.length - 1].more(), () => rnd(ls).more());
    } else if (INSTRUMENTS.of(track).rhythmOnly) {
      out.push(() => C.beatsQ(rnd(['w', 'h', 'q', ...(u >= 3 ? ['e'] : []), ...(u >= 7 ? ['q.', 'h.'] : []), ...(u >= 8 ? ['s'] : [])])));
      if (u >= 4) out.push(missingBeats);
      out.push(() => { const [name, st] = rnd([['Single strokes', 'R L R L'], ...(u >= 5 ? [['Double strokes', 'R R L L']] : []), ...(u >= 6 ? [['A single paradiddle', 'R L R R – L R L L']] : [])]);
        return mc(`Which sticking is this: ${st}?`, name, ['Single strokes', 'Double strokes', 'A single paradiddle', 'A flam'], `${st} — ${name.toLowerCase()}.`); });
    } else if (INSTRUMENTS.of(track).gen) {
      const I = INSTRUMENTS.of(track), kn = () => [...new Set(I.known(u))];
      out.push(() => C.noteQ(I.clef, rnd(kn()).replace(/[#b]/, '')));
      out.push(() => { const n = rnd(kn()), m = M.parse(n).midi, right = I.fingering(m, n), wrong = [...new Set(kn().filter(x => !(I.makes && I.makes(m, M.parse(x).midi))).map(x => I.fingering(M.parse(x).midi, x)).filter(f => f !== right))];
        return wrong.length >= 2 ? mc(`How is ${M.pretty(n).replace(/\d/, '')} (shown here) played?`, right, shuffle(wrong).slice(0, 3), `${M.pretty(n)}: ${right}.`, R.staff({ clef: I.clef, notes: [{ name: n, dur: 'w' }], width: 170 })) : C.noteQ(I.clef, n.replace(/[#b]/, '')); });
      if (u >= 2) out.push(() => C.beatsQ(rnd(['w', 'h', 'q', ...(u >= 4 ? ['e'] : []), ...(u >= 8 ? ['h.', 'q.'] : [])])));
      if (u >= 8) out.push(() => C.keySigQ(rnd([-3, -2, -1, 1, 2]), false, I.clef === 'alto' ? 'alto' : I.clef === 'bass' ? 'bass' : 'treble'));
    } else if (track === 'violin') {
      const V = INSTRUMENTS.of('violin'), ORD = { 0: 'Open string', 1: '1st finger', 2: '2nd finger', 3: '3rd finger', 4: '4th finger' };
      const known = () => { const lo = u >= 7 ? 55 : u >= 6 ? 62 : 69, ms = []; for (let m = lo; m <= 81; m++) { const p = V.place(m); if (p && NAT.concat([1, 6, 8]).includes(m % 12) && (u >= 9 || p.finger < 4)) ms.push(m); } return ms; };
      out.push(() => { const st = rnd(V.strings); return Math.random() < 0.5
        ? mc(`Which note is the open ${['lowest', 'second-lowest', 'second-highest', 'highest'][V.strings.indexOf(st)]} string?`, st.name, ['G', 'D', 'A', 'E'], 'From lowest to highest the strings are G, D, A, E — each a fifth above the last.')
        : mc(`Which string is highlighted?`, st.name, ['G', 'D', 'A', 'E'], 'Seen from the player\'s side with the scroll at the top, the strings run G, D, A, E from left to right.', V.chart({ cur: [st.midi], labels: false })); });
      if (u >= 3) out.push(() => { const m = rnd(known().filter(x => V.place(x).finger > 0)), p = V.place(m);
        return mc(`Which finger plays ${M.pc(m)} on the ${p.string} string in first position?`, ORD[p.finger], Object.values(ORD), `${M.pc(m)} is ${p.semi} half step${p.semi === 1 ? '' : 's'} above the open ${p.string} string: ${p.text}.`); });
      if (u >= 3) out.push(() => { const m = rnd(known()), nm = M.pc(m);
        return mc('Which note is highlighted on the fingerboard?', nm, shuffle(M.NAMES.filter(x => x !== nm)).slice(0, 5), `${nm}: ${V.where({ midi: m })}.`, V.chart({ cur: [m], labels: false })); });
      out.push(() => C.noteQ('treble', rnd(u < 3 ? ['D4', 'A4', 'E5'] : u < 6 ? ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5'] : ['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'])));
      if (u >= 2) out.push(() => C.beatsQ(rnd(['w', 'h', 'q', ...(u >= 4 ? ['e'] : []), ...(u >= 9 ? ['h.', 'q.'] : [])])));
      if (u >= 6) out.push(() => C.keySigQ(rnd(u >= 11 ? [-2, -1, 0, 1, 2, 3] : [1, 2, 3])));
    } else if (track === 'piano') {
      out.push(() => { const pool = []; for (let m = 60; m <= 83; m++) if (u >= 6 || !M.isBlack(m)) pool.push(m); const m = rnd(pool), nm = M.pc(m);
        return mc('Which key is highlighted?', nm, shuffle(M.NAMES.filter(x => (u >= 6 || !x.includes('♯')))), `${nm} — ${M.isBlack(m) ? 'the black key just right of ' + M.pc(m - 1) : nm === 'C' || nm === 'F' ? 'just left of a group of ' + (nm === 'C' ? 'two' : 'three') + ' black keys' : 'count up from the nearest C or F'}.`,
          R.keyboard({ from: 60, to: 83, highlight: [m], labels: false })); });
      out.push(() => (u === 3 || (u > 3 && Math.random() < 0.4) ? C.noteQ('bass', rnd(['C3', 'D3', 'E3', 'F3', 'G3', ...(u > 4 ? ['A2', 'B2', 'A3'] : [])])) : C.noteQ('treble', rnd(['C4', 'D4', 'E4', ...(u >= 2 ? ['F4', 'G4'] : []), ...(u >= 4 ? ['A4', 'B4', 'C5'] : []), ...(u >= 6 ? ['D5', 'E5', 'F5', 'G5'] : [])]))));
      if (u >= 2) out.push(() => { const left = u >= 3 && Math.random() < 0.5, k = Math.floor(Math.random() * 5), note = 'CDEFG'[k], f = left ? 5 - k : k + 1;
        return mc(`In ${left ? 'left' : 'right'}-hand C position, which finger plays ${note}?`, String(f), ['1', '2', '3', '4', '5'], `${left ? 'Left hand runs 5-4-3-2-1 from C up to G' : 'Right hand runs 1-2-3-4-5 from C up to G'}.`); });
      if (u >= 2) out.push(() => C.beatsQ(rnd(['w', 'h', 'q', ...(u >= 4 ? ['e'] : []), ...(u >= 8 ? ['h.', 'q.'] : [])])));
      if (u >= 5) out.push(() => chordOnStaff(pKnown(u)));
      if (u >= 5) out.push(() => { const kn = pKnown(u), k = rnd(kn); return mc(`Which notes make ${k}?`, spellChord(k), shuffle(kn.filter(x => x !== k)).map(spellChord).concat(['C D E', 'C F A']), `${k} from the root up: ${spellChord(k)}.`); });
      if (u >= 6) out.push(() => C.keySigQ(rnd(u >= 11 ? [-3, -2, -1, 0, 1, 2, 3, 4] : [-1, 0, 1]), u >= 8 && Math.random() < 0.3));
    } else {                                                 // the guitars
      const at = INSTRUMENTS.of(track).at, low = u >= at.low;
      const pos = () => { const s = [];
        if (u === 1) [1, 2, 3, 4, 5, 6].forEach(st => s.push([st, 0]));
        else { const strings = u === 2 ? [1, 2] : [1, 2, 3, 4, 5, 6], maxF = low ? 12 : 3;
          strings.forEach(st => { for (let f = 0; f <= (low && st < 5 ? 3 : maxF); f++) if (NAT.includes((M.TUNING[st] + f) % 12)) s.push([st, f]); }); }
        return rnd(s); };
      out.push(() => { const [st, f] = pos(), nm = M.pc(M.TUNING[st] + f);
        return mc(f ? `What note is string ${st}, fret ${f}?` : `What note is the open string ${st}?`, nm, shuffle(['C', 'D', 'E', 'F', 'G', 'A', 'B']), `String ${st} open is ${M.pc(M.TUNING[st])}${f ? `; ${f} fret${f > 1 ? 's' : ''} higher is ${nm}` : ''}.`,
          R.fretboard({ frets: f > 5 ? 12 : 5, dots: [{ s: st, f, label: '?', cur: true }] })); });
      out.push(() => { const st = 1 + Math.floor(Math.random() * 6), nm = M.pc(M.TUNING[st]), ask = Math.random() < 0.5;
        return ask ? mc(`Which string number is the ${st === 1 ? 'thinnest' : st === 6 ? 'thickest' : 'open ' + nm} string?`, String(st), shuffle(['1', '2', '3', '4', '5', '6']), 'Strings are numbered 1 (thinnest) to 6 (thickest): E B G D A E.')
          : mc(`In tab, which line from the top is string ${st}?`, ['top', '2nd', '3rd', '4th', '5th', 'bottom'][st - 1], ['top', '2nd', '3rd', '4th', '5th', 'bottom'].sort(() => Math.random() - 0.5), 'Tab puts string 1 (thin) on the top line and string 6 on the bottom.'); });
      if (u >= 2) out.push(() => { const [st, f] = pos(), nm = M.pc(M.TUNING[st] + f);
        return mc('Which note does this tab show?', nm, shuffle(['C', 'D', 'E', 'F', 'G', 'A', 'B']), `String ${st}, ${f ? 'fret ' + f : 'open'} is ${nm}.`, R.tab([{ s: st, f, name: '' }], -1, false)); });
      if (u >= 2) out.push(() => C.beatsQ(rnd(['w', 'h', 'q', ...(u >= 3 ? ['e'] : [])])));
      if (u >= at.first) out.push(() => { const kn = PRACTICE.known(u, track), k = rnd(kn);
        return mc('Which chord is this?', k, shuffle(kn.filter(x => x !== k)).concat(['B7', 'C7', 'Gm']), `That shape is ${k}.`, R.chord('?', PRACTICE.shapes[k])); });
      if (u >= at.first) out.push(() => { const kn = PRACTICE.known(u, track), k = rnd(kn), sh = PRACTICE.shapes[k], n = [...sh].filter(c => c !== 'x').length;
        return mc(`How many strings do you strum for ${k}?`, String(n), ['3', '4', '5', '6'], `${k} is ${sh.split('').join(' ')} from string 6 to string 1 — ${6 - n ? 'skip the ' + (6 - n === 1 ? 'lowest string' : (6 - n) + ' lowest strings') : 'every string is played'}.`); });
    }
    return out;
  }
  const extraQs = (track, u, n) => { const g = gens(track, u), out = [], seen = new Set();
    for (let tries = 0; out.length < n && tries < n * 6; tries++) { const it = rnd(g)(), sig = it.q + '|' + it.choices[it.answer] + '|' + (it.visual || ''); if (!seen.has(sig)) { seen.add(sig); out.push(it); } }
    return out; };
  // Add generated questions to every "Learn" and "In time" test and practice set. (Half of them are old ones, so the lessons of an open course
  // do without: they make all their questions themselves.)
  LESSONS.forEach(l => {
    if (l.part === 2 || OPEN.includes(l.track)) return;
    const t = l.test, p = l.practice, n = l.track === 'reading' ? 3 : 2;
    l.test = () => [...extraQs(l.track, l.unit, n), ...t()];
    l.practice = () => [...p(), ...extraQs(l.track, l.unit, 2)];
  });
  // Adaptive practice: once a practice set's own exercises are done, up to four more questions follow. Two right answers
  // in a row make the next one come from a harder unit of the same track; a wrong answer drops back to this lesson's
  // level and the next question is one the learner has missed before (when there is one). Tests are not changed.
  // In an open course no lesson is harder than another: the questions stay with this one, and what was missed in others waits for the review.
  function adaptive(track, unit) {
    const open = OPEN.includes(track), top = open ? unit : Math.max(unit, ...LESSONS.filter(l => l.track === track && l.part === 0).map(l => l.unit));
    let level = unit, run = 0, asked = 0, answered = 0, missed = false;
    return {
      answer(ok) {
        answered++;
        if (ok) { run++; if (run % 2 === 0 && level < top) { level++; return 'Two in a row — the next question will be a little harder.'; } return ''; }
        run = 0; missed = true;
        const was = level; level = unit;
        return was > unit ? 'The difficulty goes back to this lesson’s level.' : '';
      },
      next() {
        if (!answered || asked >= 4) return null;
        asked++;
        if (missed) {
          missed = false;
          const r = !open && due(track).find(x => x.kind === 'q' && askable(x));
          if (r) return again(r);
        }
        return extraQs(track, level, 1)[0] || null;
      },
      level: () => level,
    };
  }
  // A test never matches the previous attempt's questions.
  const sigOf = items => hash(items.map(it => (it.kind === 'mc' ? strip(it.q) + it.choices[it.answer] + (it.visual || '') : it.title + (it.notes || it.seq || []).map(n => n.midi || '').join(','))).join('#'));
  function freshTest(L) {
    const last = (get().lastTest || {})[L.id];
    let items = L.test();
    for (let k = 0; k < 6 && sigOf(items) === last; k++) items = L.test();
    update(s => { (s.lastTest = s.lastTest || {})[L.id] = sigOf(items); });
    return items;
  }

  return { today, longDay, addDays, markQ, markNote, markChord, markTimed, weak, due, timing, taken, review, reviewDone, reviewedToday, tick, logStats, planDone, planIs, extraQs, adaptive, freshTest };
})();
