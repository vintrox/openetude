// Checks what the tuner says about a string (coach in js/tuner.js), by playing to it. Run with:  node tests/tuner.js
// Every string instrument is tuned from start to end the way a learner would: pluck, look, turn the peg, pluck again.
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return !!c; };
const box = {}; vm.createContext(box); vm.runInContext(read('js/tuner.js') + '\n;globalThis.TUNER = TUNER;', box);
const { coach, HEADS } = box.TUNER, GUITAR = [40, 45, 50, 55, 59, 64], LOW_FIRST = [0, 1, 2, 3, 4, 5];

// Somebody at a string: a note that starts up to 15 cents high, wavers by 2, lasts `ms` and dies away. Returns everything that was said.
function player(c) {
  let now = 1000;
  const said = [], hear = n => { now += 45; const s = c.hear(n, now); said.push(s); return s; };
  return { said, hear, silence(ms = 600) { for (let t = 0; t < ms; t += 45) hear(null); return c.now(); },
    pluck(note, ms = 1500) { said.length = 0; for (let t = 0; t < ms; t += 45) hear(note + 0.15 * Math.exp(-t / 90) + 0.02 * Math.sin(t / 60)); return c.now(); } };
}
const start = (strings = GUITAR, order = LOW_FIRST) => { const c = coach(strings, order); return { c, p: player(c) }; };

console.log('The tuner');
{ // from one string to the next, all the way
  for (const [name, strings, order] of [['guitar', GUITAR, LOW_FIRST], ['violin', [55, 62, 69, 76], [2, 1, 0, 3]], ['viola', [48, 55, 62, 69], [3, 2, 1, 0]], ['cello', [36, 43, 50, 57], [3, 2, 1, 0]], ['double bass', [28, 33, 38, 43], [0, 1, 2, 3]]]) for (const out of [-1.8, -0.4, -0.08, 0.3, 1.2]) {
    const { c, p } = start(strings, order), way = `${name}, strings ${out * 100} cents out`;
    for (const k of order) {
      ok(c.now().i === k && c.now().kind === 'wait', `${way}: string ${k} is not next (${JSON.stringify(c.now())})`);
      let at = strings[k] + out, turns = 0, s = p.pluck(at); ok(s.kind === (out < 0 ? 'low' : 'high') && Math.abs(s.off - out * 100) < 4, `${way}: string ${k} is said to be ${s.kind}, ${s.off}`);
      while (!c.done.has(k) && turns++ < 40) { p.silence(); s = c.now(); if (!ok(s.i === k && /low|high/.test(s.kind), `${way}: it forgets what it said while the peg is turned (${JSON.stringify(s)})`)) break; at -= Math.sign(s.off) * Math.min(0.5, Math.abs(s.off) / 100); s = p.pluck(at); ok(!s.wrong, `${way}: the right way is called wrong`); }
      ok(c.done.has(k), `${way}: string ${k} never comes into tune`); p.silence(1600);
    }
    ok(c.all() && c.done.size === strings.length, `${way}: it does not say that all are in tune`);
    ok(p.pluck(strings[0]).i === 0 && c.now().kind === 'done' && p.pluck(strings[1]).i === 1 && c.now().kind === 'done', `${way}: the strings can't be tried once more`);
    p.silence(); p.pluck(strings[1] - 0.3); ok(!c.done.has(1) && c.now().i === 1 && c.now().kind === 'low', `${way}: a string that slipped keeps its tick`);
  }
}
{ // in tune means within 5 cents, for a while
  const { c, p } = start(); p.pluck(40.09); ok(!c.done.size && c.now().kind === 'high', '9 cents is taken for in tune'); p.silence(); p.pluck(40.07); ok(!c.done.size, '7 cents is taken for in tune');
  p.silence(); for (let n = 0; n < 12; n++) { p.pluck(40, 60); p.silence(190); } ok(!c.done.size, 'short blips are taken for a string that rings');
  p.silence(); p.pluck(40, 500); ok(!c.done.size, 'half a second is enough'); p.silence(); p.pluck(40.03); ok(c.done.has(0), '3 cents is not in tune');
  p.hear(40); p.pluck(40.02, 2500); ok(c.now().i === 1 && c.now().kind === 'wait', `the string before, still ringing, is taken for the next one: ${JSON.stringify(c.now())}`);
  p.silence(); p.pluck(40); ok(c.now().kind === 'other' && c.now().j === 0, 'the string before, plucked again, is not recognized');
}
{ // a peg turned the wrong way, or one that works the other way around
  const { c, p } = start(); p.pluck(39.6); p.silence(); let s = p.pluck(39.1); ok(s.kind === 'low' && s.wrong === 'away', `turned the wrong way: ${JSON.stringify(s)}`);
  p.silence(); s = p.pluck(39.4); ok(s.wrong === 'back', `then the right way: ${JSON.stringify(s)}`); p.silence(); s = p.pluck(40.3); ok(s.kind === 'high' && s.wrong === 'over', `then past it: ${JSON.stringify(s)}`);
  p.silence(); s = p.pluck(40.75); ok(s.wrong === 'away', 'away on the other side'); p.silence(); p.pluck(40); ok(c.done.has(0) && !c.now().wrong, 'then in tune');
  const q = start(); for (let k = 0; k < 12; k++) { q.p.pluck(39.7); ok(!q.p.said.some(x => x.wrong), 'the same string plucked again is called turned the wrong way'); q.p.silence(300); }
}
{ // another string, one far out, an overtone, nothing
  let { c, p } = start(), s = p.pluck(45); ok(s.kind === 'other' && s.j === 1 && s.side === 'high', `string 5 instead of 6: ${JSON.stringify(s)}`);
  for (const n of [50.9, 51.1, 52, 52.9]) { s = p.pluck(n); ok(/octave|far|other/.test(s.kind) && (n < 52 || s.kind === 'octave') && !c.done.size, `${n} on the low E, about an octave too high: ${JSON.stringify(s)}`); p.silence(); }
  ({ c, p } = start()); c.pick(5); s = p.pluck(52); ok(s.kind === 'far' && s.side === 'low' && !c.done.size, `a slack string, an octave low, must not pass: ${JSON.stringify(s)}`); s = p.pluck(59); ok(s.kind === 'other' && s.j === 4, 'the B string instead of the thin E');
  ({ c, p } = start()); s = p.pluck(47.8); ok(s.kind === 'far' && s.side === 'high', 'far too high'); ok(p.silence(5000).kind === s.kind, 'what was said is gone in silence');
  for (const odd of [NaN, Infinity, undefined]) ok(c.hear(odd, 1e6).kind === s.kind, `${odd} is taken for a note`);
}
{ // choosing strings
  const { c, p } = start(); c.auto(true); for (const k of [3, 0, 5]) { const s = p.pluck(GUITAR[k] - 0.4); ok(s.i === k && s.kind === 'low', `by itself it takes string ${k} for ${s.i}`); p.silence(); }
  c.auto(false); ok(c.now().i === 0, 'back to one after another it doesn\'t start with the first'); c.pick(4); p.pluck(59); p.silence(1600); ok(c.now().i === 0, 'after a chosen string it doesn\'t go on with the first that is left');
  c.again(); ok(!c.done.size && c.now().i === 0, 'starting again keeps ticks');
  p.silence(); p.pluck(40); ok(c.done.has(0), 'not in tune'); c.auto(true); p.silence(300); p.pluck(39.6); ok(c.now().i === 0 && c.now().kind === 'low', `deaf after choosing “by itself”: ${JSON.stringify(c.now())}`);
}
{ // the drawings: a peg for every string, on the drawing, apart enough for a finger, on the outside of the post
  for (const [name, h] of Object.entries(HEADS)) { ok(h.pegs.length === (name === 'scroll' ? 4 : 6), `${name} has ${h.pegs.length} pegs`);
    h.pegs.forEach((p, k) => { ok(p.x >= 40 && p.x <= 280 && p.y >= 30 && p.y <= 300 && (p.x - p.post[0]) * p.side > 0, `${name}: peg ${k} is misplaced`); h.pegs.slice(k + 1).forEach(q => ok(p.side !== q.side || Math.abs(p.y - q.y) >= 45, `${name}: two pegs are too close`)); });
    ok(h.pegs.every((p, k) => !k || p.nut > h.pegs[k - 1].nut), `${name}: the strings cross at the nut`); }
}
console.log(failures ? `FAILED: ${failures} of ${checks} tuner checks` : `all ${checks} tuner checks passed`);
process.exit(failures ? 1 : 0);
