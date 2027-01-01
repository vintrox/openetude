// Suggested grade levels: the school grades in which a lesson's topic is usually taught, for teachers choosing lessons for a class.
//
// The basis is a state's published guide to teaching music, which says what to teach in kindergarten and in grades 1-2, 3-4, 5-6, 7-8
// and 9-12; those are the bands used here. Topics it leaves open were settled with a city's guide, which says what students know by the
// end of grades 2, 5, 8 and 12. The About page of OpenEtude Classroom names both, and says why they were chosen (tools/sources.json).
//
// Instruments: the guide goes by playing level (beginner, then I to VI), and places the first two stages in grades 5-8 and the rest in
// high school. So beginner and level I are grades 5-6, level II is 7-8, and level III and up is 9-12. For band instruments the notes each
// unit uses were compared with the guide's written ranges, and its topic with the guide's list (new keys and chromatic notes: level II;
// arpeggios: level III). Strings go by finger patterns, scales and bow strokes. For piano and guitar, which the guide doesn't cover, its
// general-music page on chords and scales decides. No unit is placed below the one before it.
// Lessons at Conservatory level prepare for a music college. They are marked “Beyond grade 12” and are suggested for no school grade;
// a class can be given them all the same. Preparing for an Audition/Performance has no levels: auditions come in high school, and so do the lessons on them.
//
// These are our own judgement: nobody who wrote the guides has seen or approved them.
const GRADES = (() => {
  const BEYOND = 13, TOP = { 0: 0, 1: 2, 3: 4, 5: 6, 7: 8, 9: 12, [BEYOND]: Infinity };      // the first grade of each band, and its last (0 = kindergarten)
  const three = (a, b) => u => (u <= a ? 5 : u <= b ? 7 : 9);      // an instrument: units up to a, up to b, and the rest
  const list = s => { const v = [...s.replace(/ /g, '')].map(Number); return u => v[u - 1]; };
  const UNIT = {
    //             1    5      10     15     20     25
    reading: list('35335 57577 57999 99779 99999'),
    piano: three(5, 8), guitar: three(5, 8), eguitar: three(5, 9),
    violin: three(7, 10), viola: three(7, 10), cello: three(7, 10), bass: three(7, 10),
    flute: three(7, 11), oboe: three(8, 11), clarinet: three(10, 11), bassoon: three(6, 11),
    trumpet: three(8, 9), horn: three(8, 9), trombone: three(7, 11), tuba: three(5, 11),
    mallets: three(5, 11), timpani: three(4, 6), percussion: three(8, 12),
  };
  // theory and ear training go by lesson, since lessons have been added between the old ones
  const EAR_ = { 'ear-1': 0, 'ear-loud': 0, 'ear-long': 1, 'ear-2': 3, 'ear-3': 3, 'ear-4': 1, 'ear-solmi': 1, 'ear-5': 3, 'ear-form': 1, 'ear-6': 3, 'ear-under': 1, 'ear-families': 3, 'ear-rounds': 3, 'ear-7': 5, 'ear-8': 5, 'ear-rondo': 3, 'ear-9': 3,
    'ear-instruments': 5, 'ear-10': 7, 'ear-voices': 5, 'ear-texture': 5, 'ear-11': 5, 'ear-story': 5, 'ear-works': 5, 'ear-12': 9, 'ear-13': 9, 'ear-14': 9, 'ear-15': 7 };      // the others: high school
  const THEORY = { 'theory-melody': 5, 'theory-1': 7, 'theory-2': 7, 'theory-chromatic': 7, 'theory-metre': 7, 'theory-7': 7, 'theory-harmonise': 7, 'theory-scales': 7, 'theory-12': 7, 'theory-styles': 7 };      // the others: high school
  const PERFORM = { 'perform-practice': 5, 'perform-memory': 5, 'perform-body': 7, 'perform-nerves': 5 };      // the others: high school
  const from = L => (L.level === 'Conservatory' ? BEYOND : L.track === 'theory' ? THEORY[L.id] || 9 : L.track === 'perform' ? PERFORM[L.id] || 9 : L.track === 'ear' ? EAR_[L.id] ?? 9 : UNIT[L.track] ? UNIT[L.track](L.unit) : undefined);
  const of = L => { const a = from(L); return a === undefined ? null : [a, TOP[a]]; };
  const name = g => (g === 0 ? 'Kindergarten' : `Grade ${g}`), valid = g => Number.isInteger(g) && g >= 0 && g <= 12;
  return {
    of, name, valid, all: Array.from({ length: 13 }, (_, g) => g), beyond: L => from(L) === BEYOND,
    fits: (L, g) => { const r = of(L); return !!r && valid(g) && g >= r[0] && g <= r[1]; },
    label: L => { const r = of(L); return !r ? '' : r[0] === BEYOND ? 'Beyond grade 12' : r[0] === r[1] ? name(r[0]) : `Grades ${r[0]}–${r[1]}`; },
  };
})();
