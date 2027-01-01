// Placement test: finds the unit where somebody who already plays should start, and opens every lesson up to there.
//
// Only in the home edition. In a school a teacher opens lessons for a student (see classes.js), and whatever a saved progress says about a
// placement is ignored there. The lessons before the starting point become optional, as if they had joined the course later (optionalIn in
// app.js). They are not marked as passed: a grade still means that the lesson's own test was taken.
//   progress.placed = { course: { id of the lesson to start with: the day of the test } }
// The furthest lesson counts. So when two devices were used at the same time and their progress is combined (merge in db.js), a placement can
// only grow. It is taken back by removing the course, and by nothing else.
//
// The test looks for the border between what went well and what didn't. It asks a set of five from one unit, then goes up or down by half of
// what is left, until a good unit and a poor one are neighbours. A set that nearly went well is tried once more with other questions.
const PLACEMENT = (() => {
  const GOOD = 0.75, CLOSE = 0.55, MOST = 7;                 // a good set; one worth a second try; the most sets anybody is asked
  const offered = () => EDITION.id === 'home' && !ACCOUNT.classroom();
  // Preparing for an Audition/Performance is there to prepare with, so nobody can test out of it.
  const covers = track => track !== 'perform';
  const data = () => { try { return JSON.parse(DB.getItem(ACCOUNT.key()) || '{}') || {}; } catch (e) { return {}; } };
  const lessons = track => LESSONS.filter(l => l.track === track), unitsOf = track => [...new Set(lessons(track).map(l => l.unit))];
  const flat = track => C.gen.FLAT.includes(track);

  // Where the signed-in learner was placed in a course: { lesson, before: the lessons it opened, d }, or null.
  function at(track, s) {                                    // s: the saved progress, if it has been read already
    if (!offered() || !covers(track)) return null;
    const p = ((s || data()).placed || {})[track], all = lessons(track), i = p && typeof p === 'object' ? all.reduce((far, l, k) => (Object.prototype.hasOwnProperty.call(p, l.id) ? k : far), -1) : -1;
    return i > 0 ? { lesson: all[i], before: all.slice(0, i), d: /^\d{4}-\d\d-\d\d$/.test(p[all[i].id]) ? p[all[i].id] : '' } : null;
  }
  const others = (s, track) => { const { [track]: gone, ...rest } = s.placed && typeof s.placed === 'object' ? s.placed : {}; return rest; };
  const keep = (s, track, id, d) => ({ ...s, placed: { ...others(s, track), [track]: { [id]: d } } }), undo = (s, track) => ({ ...s, placed: others(s, track) });

  // ---------- the search ----------
  // S: { track, n: how many units, lo: the highest that went well (0: none), hi: the lowest that didn't (n + 1: none), at: the one asked now,
  //      again: the score of a first try at it, done: [{ at, score }] }     Units are counted from 1 in the order of the course.
  const begin = (track, from) => { const n = unitsOf(track).length; return { track, n, lo: 0, hi: n + 1, at: Math.max(1, Math.min(n, from || Math.ceil(n / 2))), again: null, done: [] }; };
  function step(S, score) {
    const T = { ...S, done: [...S.done, { at: S.at, score }], again: null };
    if (S.again == null && score >= CLOSE && score < GOOD && T.done.length < MOST) { T.again = score; return T; }
    const s = S.again == null ? score : (S.again + score) / 2;
    if (s >= GOOD) T.lo = S.at; else T.hi = S.at;
    T.at = T.hi - T.lo < 2 || T.done.length >= MOST ? null : Math.floor((T.lo + T.hi) / 2);
    return T;
  }
  const place = S => Math.min(S.n, S.lo + 1);                // the unit to start with
  const left = S => (S.at == null ? 0 : Math.max(1, Math.min(MOST - S.done.length, Math.ceil(Math.log2(S.hi - S.lo)))));      // about how many sets are still to come

  // Where to begin looking: the middle of the level somebody chooses for themselves.
  //   [{ name, from, to: numbers of its first and last unit, start, titles: [first, last] }]
  function levels(track) {
    const us = unitsOf(track), first = u => lessons(track).find(l => l.unit === u);
    return C.LEVELS.map(name => { const own = us.map((u, k) => [k + 1, first(u)]).filter(([, l]) => l.level === name); if (!own.length) return null;
      const [a, b] = [own[0], own[own.length - 1]]; return { name, from: a[0], to: b[0], start: Math.round((a[0] + b[0]) / 2), titles: [a[1].title, b[1].title] }; }).filter(Boolean);
  }

  // ---------- a set ----------
  // Five things from one unit: two questions that only this unit answers, something to play, a question from the units before it, and (counted
  // double) something to play in time. In a course that only asks questions: five of them. Playing in time decides: nobody gets past a unit
  // just by knowing about it. (Half the questions in a lesson's own test are old ones. They would say little about this unit.)
  const byEar = x => !!(x.audio || x.byEar), shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const words = x => String(x.q || x.title || '').replace(/<[^>]+>/g, ''), says = x => words(x) + '|' + (x.choices ? x.choices[x.answer] : '');
  // In how many units of a course a question comes up, whatever notes and numbers are in it. “Which note is this?” is asked everywhere and says
  // little about a unit; what is asked in one or two units says most. So the rarest come first.
  const bare = x => words(x).replace(/\b[A-G][♯♭#b]?\d?(?![a-z])/g, '·').replace(/\d+/g, '#');
  const spread = {}, common = track => spread[track] || (spread[track] = unitsOf(track).reduce((m, u) => { new Set(C.gen.mcOf(track, u).map(bare)).forEach(w => m.set(w, (m.get(w) || 0) + 1)); return m; }, new Map()));
  const rarest = (track, list) => shuffle(list).map(x => [common(track).get(bare(x)) || 1, x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  // Many lessons keep the questions that only they ask: those of the ear by themselves (ask), the others in a pool, with makers of more (gen).
  const kept = L => { const all = f => (typeof f === 'function' ? f() : []), made = a => (Array.isArray(a) ? [...a, ...a, ...a].map(f => f()) : []); return [...shuffle(made(L.ask)), ...shuffle([...all(L.pool), ...all(L.facts), ...made(L.gen)])].filter(x => x && x.kind === 'mc'); };
  function set(track, k, noEar) {
    const unit = unitsOf(track)[k - 1], own = lessons(track).filter(l => l.unit === unit), all = own.map(l => shuffle(l.test())), fine = x => !(noEar && track !== 'ear' && byEar(x));
    const asks = [...kept(own[0]), ...rarest(track, [...C.gen.mcOf(track, unit), ...C.gen.mcOf(track, unit)])].filter(fine), out = [], had = new Set(), add = (list, n) => list.forEach(x => { if (n > 0 && x && !had.has(says(x))) { had.add(says(x)); out.push(x); n--; } });
    if (flat(track)) { add(asks, 5); add(all[0].filter(fine), 5 - out.length); return out.map(x => ({ ...x, weight: 1 })); }
    const plays = all[0].filter(x => !['mc', 'timed', 'improv', 'fluency', 'follow', 'scoreq'].includes(x.kind) && fine(x)), timed = (all[1] || []).filter(x => x.kind === 'timed' && !x.byEar && !x.expr).sort((a, b) => (b.weight || 1) - (a.weight || 1));
    add(asks, 2); add(plays, 1); add(rarest(track, C.gen.review(track, unit, 12).filter(x => x.kind === 'mc' && fine(x))), 1);
    add([...asks, ...plays], 4 - out.length);                 // (a unit without anything to play asks more instead)
    add(timed, 1);
    return out.map(x => ({ ...x, weight: x.kind === 'timed' ? 2 : 1 }));
  }
  const score = results => { const w = results.reduce((a, r) => a + (r.weight || 1), 0); return w ? results.reduce((a, r) => a + r.score * (r.weight || 1), 0) / w : 0; };

  return { offered, covers, at, keep, undo, begin, step, place, left, levels, set, score, unitsOf, GOOD };
})();
