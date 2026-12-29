// Note math shared by every other module.
const M = (() => {
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  // Standard guitar tuning: string number -> MIDI note of the open string.
  const TUNING = { 6: 40, 5: 45, 4: 50, 3: 55, 2: 59, 1: 64 };

  // "F#4" / "Bb3" -> { letter, acc, oct, midi, step } (step = diatonic position, used by the staff)
  function parse(name) {
    const m = /^([A-G])(##|x|bb|#|b|n)?(-?\d)$/.exec(name);       // x or ## = double sharp, bb = double flat, n = an explicit natural sign
    if (!m) throw new Error('Bad note name: ' + name);
    const acc = { '#': 1, b: -1, x: 2, '##': 2, bb: -2 }[m[2]] || 0;
    const oct = +m[3];
    return {
      name, letter: m[1], acc, oct, nat: m[2] === 'n',
      midi: (oct + 1) * 12 + SEMI[m[1]] + acc,
      step: oct * 7 + LETTERS.indexOf(m[1]),
    };
  }
  const pretty = n => n.replace('##', 'x').replace(/([A-G])x/, '$1𝄪').replace(/([A-G])bb/, '$1♭♭').replace(/([A-G])n/, '$1♮').replace('#', '♯').replace(/([A-G])b/, '$1♭');
  const pc = midi => NAMES[((midi % 12) + 12) % 12];
  const midiName = midi => pc(midi) + (Math.floor(midi / 12) - 1);
  const isBlack = midi => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
  const freq = midi => 440 * Math.pow(2, (midi - 69) / 12);
  function fromFreq(f) {
    const n = 69 + 12 * Math.log2(f / 440);
    const midi = Math.round(n);
    return { midi, cents: Math.round((n - midi) * 100) };
  }
  const stepName = step => LETTERS[step % 7] + Math.floor(step / 7);

  return { LETTERS, NAMES, TUNING, parse, pretty, pc, midiName, isBlack, freq, fromFreq, stepName };
})();
