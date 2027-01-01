// The teaching toolkit: what a lesson's Learn page is made of, besides plain text and pictures. Everything here returns
// HTML. Sounds and answers are wired by the click listeners in app.js through data attributes, because the page's
// security policy allows no inline handlers:
//   data-play="60 64 60,64,67"      notes one after another; a comma joins notes into a chord. data-gap = seconds between, data-drive = an overdriven amp
//   data-tune="C4 D4/h | E4/w"      a line in the lesson notation (see C.seq), played in time. data-bpm, -time, -shift, -click; data-lh = the left hand
//   data-line="[{…}]"               a phrase from ear.js with its own rhythm and loudness (JSON). data-bpm
//   data-ck="2"                     one choice of a “check yourself” question
// Notes are given as written for the instrument; app.js sets the instrument's own sound and transposition.
//
// A lesson may carry, besides learn: [{ h, body }]:
//   aims    ['…']                   what the learner will be able to do
//   slips   [['the mistake', 'what to do instead']]
//   words   [['term', 'meaning']]
//   recap   ['…']                   the lesson in a few lines
//   check   () => [questions]       ungraded questions with explanations, answered before Practice
const TEACH = (() => {
  const midi = n => (typeof n === 'number' ? n : M.parse(n).midi);
  const toks = s => (Array.isArray(s) ? s : String(s).trim().split(/\s+/));
  // "C4 E4 C4,E4,G4" -> "60 64 60,64,67". A number is a pitch in half steps, and may fall between two keys: 69.35 is an A played sharp.
  const line = s => toks(s).map(t => String(t).split(',').map(x => (/^\d+(\.\d+)?$/.test(x) ? +x : midi(x))).join(',')).join(' ');
  const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  // ---------- words for notes and distances ----------
  const BOTTOM = { treble: 30, bass: 18, alto: 24, tenor: 22, soprano: 28, mezzo: 26, baritone: 20 }, ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
  // where a note sits on the staff: “second line,” “third space,” “first ledger line below”
  function placeOf(clef, name) {
    const pos = M.parse(name).step - (BOTTOM[clef] || 30);
    if (pos >= 0 && pos <= 8) return pos % 2 ? `${ORD[(pos + 1) / 2]} space` : `${ORD[pos / 2 + 1]} line`;
    const n = pos < 0 ? -pos : pos - 8, side = pos < 0 ? 'below' : 'above', k = Math.floor(n / 2);
    return n === 1 ? `just ${side} the staff` : n % 2 ? `just ${side} the ${ORD[k]} ledger line` : `${ORD[k]} ledger line ${side}`;
  }
  const SEMI = ['the same note', 'a half step', 'a whole step', 'a minor 3rd', 'a major 3rd', 'a 4th', 'a tritone', 'a 5th', 'a minor 6th', 'a major 6th', 'a minor 7th', 'a major 7th', 'an octave'];
  const semis = d => { const n = Math.abs(d); return n <= 12 ? SEMI[n] : n === 24 ? 'two octaves' : `more than an octave`; };
  // what the ear can hold on to for each size of move
  const SOUNDS = d => { const n = Math.abs(d);
    return n === 0 ? 'the pitch does not move' : n === 1 ? 'the smallest move there is: the two notes sound very close, almost leaning on each other' : n === 2 ? 'a step: close neighbors, like the first two notes of a scale'
      : n <= 4 ? 'a skip: the tune jumps over one letter' : n <= 6 ? 'a small leap, wide enough to feel open' : n === 7 ? 'a wide, open leap' : n < 12 ? 'a big leap' : n === 12 ? 'an octave: the two notes blend and sound alike, one high and one low' : 'a very big leap'; };
  const stepWords = d => { const n = Math.abs(d), way = d > 0 ? 'higher' : 'lower'; return n === 0 ? 'the same' : n === 1 ? `one step ${way}` : n === 7 ? `an octave ${way}` : `${['', '', 'two', 'three', 'four', 'five', 'six'][n] || n} steps ${way}`; };

  // ---------- sound buttons ----------
  const hear = (notes, label = 'Hear it', o = {}) => `<button type="button" class="btn ghost small hear" data-play="${line(notes)}"${o.gap ? ` data-gap="${o.gap}"` : ''}${o.drive ? ` data-drive="${o.drive}"` : ''}>🔊 ${label}</button>`;
  const tuneBtn = (str, label = 'Hear it', o = {}) => `<button type="button" class="btn ghost small hear" data-tune="${attr(str)}" data-bpm="${o.bpm || 72}" data-time="${o.time || '4/4'}"${o.shift ? ` data-shift="${o.shift}"` : ''}${o.lh ? ` data-lh="${attr(o.lh)}"` : ''}${o.click === false ? '' : ' data-click="1"'}>▶ ${label}</button>`;

  // A phrase with its own rhythm, loudness or tuning: notes = [{ midi, at, len, vol }], in beats.
  const phrase = (label, notes, bpm = 84) => `<button type="button" class="btn ghost small hear" data-line="${attr(JSON.stringify(notes))}" data-bpm="${bpm}">🔊 ${label}</button>`;

  // A line of notes to look at and to hear: tap a note, or play them all. notes: "C4 E4/h C4,E4,G4"
  //   o: { clef, keySig, labels, label (button text), gap (seconds), width, say (text after the button) }
  function staff(notes, o = {}) {
    const list = toks(notes), labels = o.labels == null ? [] : Array.isArray(o.labels) ? o.labels : String(o.labels).split(' ');
    const drawn = list.map((t, k) => { const [n, dur] = t.split('/'), ns = n.split(','); return { ...(ns.length > 1 ? { names: ns } : { name: n }), dur: dur || 'w', label: labels[k] || '' }; });
    return `<div class="hs"><div class="scroll">${R.staff({ clef: o.clef, keySig: o.keySig, gap: o.gapPx || (o.labels ? 52 : 46), notes: drawn })}</div>
      <p class="hsay">${hear(list.map(t => t.split('/')[0]), o.label || 'Hear them', { gap: o.gap })}${o.say ? ` <span>${o.say}</span>` : ''}</p></div>`;
  }
  // “Meet the notes”: a card for each, with its picture, name, place on the staff and place on the instrument. Tap to hear it.
  //   list: names, or [name, extra words] pairs;   o: { clef, where: n => text, label, shift (half steps from written to sounding) }
  function meet(list, o = {}) {
    const clef = o.clef || 'treble', rows = list.map(x => (Array.isArray(x) ? x : [x, '']));
    const cards = rows.map(([n, extra]) => { const w = o.where ? o.where(n) : '';
      return `<button type="button" class="ncard" data-play="${midi(n) + (o.shift || 0)}" title="Hear ${M.pretty(n)}">${R.staff({ clef, notes: [{ name: n, dur: 'w' }], width: 104 })}<b>${M.pretty(n)}</b><span>${placeOf(clef, n)}</span>${w ? `<span class="nwhere">${w}</span>` : ''}${extra ? `<span class="nextra">${extra}</span>` : ''}</button>`; }).join('');
    return `<div class="hs"><div class="ncards">${cards}</div>${rows.length > 1 ? `<p class="hsay">${hear(rows.map(r => midi(r[0]) + (o.shift || 0)), o.label || 'Hear them in order', { gap: 0.8 })}</p>` : ''}</div>`;
  }
  // “Hear the difference”: rows of [button text, notes, what to listen for, seconds between notes]
  const compare = rows => `<ul class="hears">${rows.map(([label, notes, say, gap, drive]) => `<li>${hear(notes, label, { gap: gap || 0.8, drive })}<span>${say}</span></li>`).join('')}</ul>`;
  // Two notes set side by side, with the distance and what it sounds like worked out from the notes.
  const pair = (a, b) => { const d = midi(b) - midi(a), A = M.pretty(a).replace(/\d/, ''), B = M.pretty(b).replace(/\d/, '');
    return [`${A} then ${B}`, `${a} ${b}`, d === 0 ? 'the same note twice' : `<b>${d > 0 ? 'Up' : 'Down'} ${semis(d)}</b> — ${SOUNDS(d)}.`]; };
  const pairs = list => compare(list.map(([a, b]) => pair(a, b)));

  // A rhythm written out with its counts, to see and to hear against the click. str is in the C.seq notation ("x x/e x/e x/h").
  function rhythm(str, o = {}) {
    const time = o.time || '4/4', [a, b] = time.split('/').map(Number), barLen = (a * 4) / b, compound = b === 8 && a % 3 === 0 && a > 3;
    const ev = C.seq(str, { barLen, eighths: b === 8 });
    return `<div class="hs"><div class="scroll">${R.staff({ clef: 'none', time, beam: o.beam || (compound ? 1.5 : 1), gap: o.gapPx || 40, notes: ev.map(e => (e.bar ? { bar: true } : e.rest ? { rest: true, dur: e.dur, label: e.count } : { name: 'B4', dur: e.dur, label: e.tied ? '' : e.count, tied: e.tied })) })}</div>
      <p class="hsay">${tuneBtn(str, o.label || 'Hear it with the click', { bpm: o.bpm || 66, time })}${o.say ? ` <span>${o.say}</span>` : ''}</p></div>`;
  }
  // A tune written out and played in time.  o: { clef, keySig, time, bpm, shift, label, say, click, labels (under the notes),
  //   sounds (what is played, where it differs from what is printed), carried: [numbers of the notes that take their sign from an earlier one] }
  function tune(str, o = {}) {
    const time = o.time || '4/4', [a, b] = time.split('/').map(Number), barLen = (a * 4) / b, compound = b === 8 && a % 3 === 0 && a > 3;
    const ev = C.seq(str, { barLen, eighths: b === 8, shift: o.shift }), names = o.labels ? String(o.labels).split(' ') : null;
    let k = 0, c = 0;
    return `<div class="hs"><div class="scroll">${R.staff({ clef: o.clef, keySig: o.keySig, time, beam: compound ? 1.5 : 1, gap: o.gapPx || 38, notes: ev.map(e => (e.bar ? { bar: true } : e.rest ? { rest: true, dur: e.dur } : { name: e.spelled, names: e.names, dur: e.dur, slur: e.slur, tied: e.tied, carried: (o.carried || []).includes(++c), label: names ? names[k++] || '' : '' })) })}</div>
      <p class="hsay">${tuneBtn(o.sounds || str, o.label || 'Hear it', { bpm: o.bpm || 80, time, shift: o.shift, click: !!o.click })}${o.say ? ` <span>${o.say}</span>` : ''}</p></div>`;
  }

  // ---------- small pieces of page ----------
  const steps = list => `<ol class="howto">${list.map(x => `<li>${x}</li>`).join('')}</ol>`;
  const tip = html => `<p class="tip">${html}</p>`;
  const table = (head, rows) => `<div class="scroll"><table class="plain"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`;
  const listen = it => (!it.audio ? '' : `<p><button type="button" class="btn ghost small hear" ${it.audio.line ? `data-line="${attr(JSON.stringify(it.audio.line))}" data-bpm="${it.audio.bpm}"` : `data-play="${it.audio.notes.map(n => [].concat(n).join(',')).join(' ')}" data-gap="${it.audio.gap || 0.7}"`}>🔊 Listen</button></p>`);
  // Questions to try before Practice: nothing is recorded, a wrong choice can be tried again, a right one explains itself.
  const check = items => `<div class="ckbox">${items.map((it, n) => `<div class="ck" data-answer="${it.answer}"><p class="q">${n + 1}. ${it.q}</p>${listen(it)}${it.visual ? `<div class="scroll">${it.visual}</div>` : ''}
      <div class="choices">${it.choices.map((c, k) => `<button type="button" class="choice" data-ck="${k}">${c}</button>`).join('')}</div><p class="ckmsg" role="status"></p><div class="ckx" hidden>${it.explain || ''}</div></div>`).join('')}</div>`;

  // The whole Learn page of a lesson.
  function page(L) {
    const out = [];
    if (L.aims && L.aims.length) out.push(`<section class="aims"><h3>In this lesson you will</h3><ul>${L.aims.map(a => `<li>${a}</li>`).join('')}</ul></section>`);
    L.learn.forEach(s => out.push(`<section class="lsec"><h3>${s.h}</h3>${s.body()}</section>`));
    if (L.slips && L.slips.length) out.push(`<section class="lsec"><h3>Easy mistakes to avoid</h3>${table(['It is easy to…', 'Instead'], L.slips)}</section>`);
    if (L.words && L.words.length) out.push(`<section class="lsec"><h3>Words to know</h3><dl class="words">${L.words.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl></section>`);
    if (L.recap && L.recap.length) out.push(`<section class="recap"><h3>In short</h3><ul>${L.recap.map(r => `<li>${r}</li>`).join('')}</ul></section>`);
    const qs = L.check ? L.check() : [];
    if (qs.length) out.push(`<section class="lsec"><h3>Check yourself</h3><p class="muted">Not graded: these are to find out whether the ideas above have landed. If one doesn't make sense, scroll back up before you go on to Practice.</p>${check(qs)}</section>`);
    return out.join('');
  }

  // ---------- a piece, looked at before it is played ----------
  const DNAME = { w: 'whole notes', 'h.': 'dotted half notes', h: 'half notes', 'q.': 'dotted quarter notes', q: 'quarter notes', 'e.': 'dotted eighth notes', e: 'eighth notes', s: 'sixteenth notes', z: 'thirty-second notes', et: 'triplet eighth notes', qt: 'triplet quarter notes', 'q..': 'double-dotted quarter notes', s5: 'quintuplet sixteenths', ht: 'triplet half notes', st: 'triplet sixteenth notes', 's.': 'dotted sixteenth notes' };
  const FEEL = { '4/4': 'four quarter-note beats in a bar: <b>1</b> 2 3 4', '3/4': 'three quarter-note beats in a bar: <b>1</b> 2 3', '2/4': 'two quarter-note beats in a bar: <b>1</b> 2', '6/8': 'six eighth notes in a measure, felt as two beats of three: <b>1</b> 2 3 <b>4</b> 5 6', '3/8': 'three eighth notes in a measure, often felt as one swing: <b>1</b> 2 3', '2/2': 'two half-note beats in a measure', '9/8': 'nine eighth notes in a measure, felt as three beats of three', '12/8': 'twelve eighth notes in a measure, felt as four beats of three',
    '5/4': 'five quarter-note beats in a measure, felt as three and two or as two and three', '7/8': 'seven eighth notes in a measure, felt here as two, two and three', '11/4': 'eleven quarter-note beats in a measure, felt as five and then six', '3/2': 'three half-note beats in a measure' };
  const join = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], Dorian: [0, 2, 3, 5, 7, 9, 10] }, USUAL = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  // Speed in the beat the learner taps: a dotted quarter in 6/8, an eighth in 3/8, otherwise a quarter. (it.bpm always counts quarters.)
  const speed = it => (it.pulse === 1.5 ? [1 / 1.5, 'dotted-quarter beats'] : it.pulse === 0.5 ? [2, 'eighth-note beats'] : [1, /\/2$/.test(it.time) ? 'quarter notes' : 'beats']);
  // it: the timed exercise for the whole piece.  o: { track, tap (rhythm only), home (the tune's key, 'G minor'), shift (half steps it has been moved),
  //   flats (call the black notes flats: for guitar tab, which has no spelling of its own) }
  function study(it, o = {}) {
    const I = INSTRUMENTS.of(o.track), ev = it.seq.filter(e => !e.bar), ns = ev.filter(e => e.midi != null && !e.tied && !e.mute);
    if (!ns.length) return { html: '', plan: '', slow: it.bpm };
    // nm: a note's name; on a guitar with the octave that sounds, whatever the staff shows
    const barOf = e => Math.floor(e.at / it.barLen + 1e-6) + 1, nBars = Math.round(it.totalBeats / it.barLen), nm = e => { const n = String(e.spelled || e.name); if (!I.fretted) return M.pretty(n); const own = n.replace(/-?\d+$/, ''), up = [...own.slice(1)].reduce((x, c) => x + (/[#♯x]/.test(c) ? 1 : /[b♭]/.test(c) ? -1 : 0), 0); return M.pretty(own + (Math.floor((e.midi - up) / 12) - 1)); }, FL = { 'C♯': 'D♭', 'D♯': 'E♭', 'F♯': 'G♭', 'G♯': 'A♭', 'A♯': 'B♭' }, plain = e => { const n = nm(e).replace(/-?\d/, ''); return (o.flats && FL[n]) || n; };
    const rows = [], facts = {}, put = (a, b) => rows.push([`<b>${a}</b>`, b]), [per1, unit] = speed(it), full = Math.round(it.bpm * per1), slow = Math.max(40, Math.round((full * 0.6) / 2) * 2);
    put('Time', `${it.time}: ${FEEL[it.time] || ''}`);
    put('Length', `${nBars} measures. Full speed here is ${full} ${unit} a minute; ${slow < full ? `begin at about ${slow}` : 'that is slow enough to begin with'}.`);
    const lens = [...new Set(ev.filter(e => !e.rest).map(e => e.dur))].filter(d => DNAME[d]).sort((a, b) => (ev.find(e => e.dur === b).beats - ev.find(e => e.dur === a).beats));
    if (lens.length) put('Rhythm', `Made of ${join(lens.map(d => DNAME[d]))}${ev.some(e => e.rest) ? ', with rests' : ''}${ev.some(e => e.tied) ? ' and ties' : ''}.`);
    const by = {}; ev.forEach(e => { if (!e.rest && !e.tied) by[barOf(e)] = (by[barOf(e)] || 0) + 1; });
    const busiest = Object.entries(by).sort((a, b) => b[1] - a[1]), many = busiest.filter(x => x[1] === busiest[0][1]).map(x => x[0]);
    if (ev[0].rest) {                                          // how long to wait: in eighths where the measure is counted in eighths, otherwise in quarters
      let quiet = 0; for (const e of ev) { if (!e.rest) break; quiet += e.beats; }
      const eighths = /\/8$/.test(it.time || ''), n = eighths ? quiet * 2 : quiet, k = Math.floor(n + 1e-6), part = n - k, say = x => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][x] || x, unit = eighths ? 'eighth' : 'beat', up = quiet < it.barLen - 1e-6 && it.barLen - quiet <= it.barLen / 2 + 1e-6 ? ': a tune that starts early like this has an <b>upbeat</b>' : '';
      put('The start', part < 1e-6 ? `The tune does not begin on beat 1. Count ${say(k)} silent ${unit}${k === 1 ? '' : 's'} before the first note${up}.`
        : `${k ? `Count ${say(k)} silent ${unit}${k === 1 ? '' : 's'}, and ${k + 1}, which is silent, too: the` : 'Beat 1 itself is silent: the'} first note comes ${Math.abs(part - 0.5) < 1e-6 ? 'on the “&”, halfway to the next' : part < 0.5 ? 'just after it, on the “e”' : 'only at its very end, just before the next'}.`);
    }
    if (!o.tap) {
      const every = ns.flatMap(e => [e, ...(e.also || [])].filter(x => x.midi != null && (x.spelled || x.name))), lo = every.reduce((a, e) => (e.midi < a.midi ? e : a)), hi = every.reduce((a, e) => (e.midi > a.midi ? e : a)), at = e => { const w = o.bare ? '' : I.where(e); return `<b>${nm(e)}</b>${w ? ` (${w})` : ''}`; };
      put('Range', `From ${at(lo)} up to ${at(hi)}. Find both before you start.`);
      const last = ns[ns.length - 1], acc = [...new Set(ns.flatMap(e => [e, ...(e.also || [])]).filter(e => /[#b♯♭]/.test((e.spelled || e.name).slice(1))).map(plain))], signs = acc.length ? `Watch for ${join(acc)}.` : it.keySig ? 'This tune doesn’t use the sharps or flats of its key.' : 'There are no sharps or flats.';
      if (o.home) {
        const [tonic, mode] = o.home.split(' '), sh = o.shift || 0, pc = (M.parse(tonic + '4').midi + sh + 120) % 12, here = ns.find(e => e.midi % 12 === pc), home = here ? plain(here) : sh % 12 ? USUAL[pc] : M.pretty(tonic), n = SCALE[mode].indexOf((last.midi - pc + 120) % 12) + 1;
        put('Key', `<b>${home} ${mode}</b>${last.midi % 12 === pc ? `, and it ends on the home note, ${home}.` : `, so home is ${home}. The last note here is ${plain(last)}${n ? `, note ${n} of the scale` : ''}: the music stops away from home, like a question waiting for its answer.`} ${signs}`);
      } else put('Last note', `<b>${plain(last)}</b>. ${signs}`);
      let leap = null;
      ns.forEach((e, k) => { if (!k) return; const d = e.midi - ns[k - 1].midi; if (!leap || Math.abs(d) > Math.abs(leap.d)) leap = { d, a: ns[k - 1], b: e }; });
      if (leap && Math.abs(leap.d) >= 3) facts.leap = { bar: barOf(leap.b), from: plain(leap.a), to: plain(leap.b) };
      if (facts.leap) put('Widest jump', `Measure ${barOf(leap.b)}: from ${plain(leap.a)} ${leap.d > 0 ? 'up' : 'down'} to ${plain(leap.b)}, ${semis(leap.d)}. Practice just those two notes first.`);
      else if (leap) put('Movement', 'It moves almost entirely by step, so each note is next door to the one before.');
    }
    if (busiest[0][1] >= 4 && many.length === nBars && nBars > 2) put('Busy all the way', `Every measure has ${busiest[0][1]} notes. Choose a speed at which the hardest of them stays clean.`);
    else if (busiest[0][1] >= 4 && many.length <= 4 && nBars > 2) put('Busiest measure' + (many.length > 1 ? 's' : ''), `Measure${many.length > 1 ? 's' : ''} ${join(many)}, with ${busiest[0][1]} notes. Set your speed by ${many.length > 1 ? 'these' : 'this one'}, not by the easy measures.`);
    // phrases that come back
    const per = nBars % 4 === 0 && nBars >= 8 ? 4 : nBars % 2 === 0 && nBars >= 4 ? 2 : 0;
    let shape = '';
    if (per) {
      const sig = n => ev.filter(e => barOf(e) > n * per && barOf(e) <= (n + 1) * per).map(e => (o.tap ? '' : e.midi || 'r') + '/' + e.dur + (e.tied ? '~' : '')), P = [];
      for (let n = 0; n < nBars / per; n++) P.push(sig(n));
      const lines = [], name = n => `measures ${n * per + 1}–${(n + 1) * per}`;
      P.forEach((p, n) => { for (let m = 0; m < n; m++) if (P[m].join() === p.join()) { lines.push(`${name(n)[0].toUpperCase() + name(n).slice(1)} are the same as ${name(m)}.`); return; }
        for (let m = 0; m < n; m++) { const half = Math.ceil(P[m].length / 2); if (half >= 3 && P[m].slice(0, half).join() === p.slice(0, half).join()) { lines.push(`${name(n)[0].toUpperCase() + name(n).slice(1)} start like ${name(m)}, then change.`); return; } } });
      if (lines.length) shape = `<p><b>What comes back.</b> ${lines.join(' ')} ${lines.length > 1 ? 'That is less to learn than it looks.' : /then change/.test(lines[0]) ? 'Learn the shared beginning once, then look for the change.' : 'Learn it once and you have both.'}</p>`;
    }
    const hard = busiest[0][1] >= 4 && many.length <= 4 && nBars > 2 ? many : null;
    const plan = [`<b>Listen</b> to it twice with the score in front of you, following every note with a finger.`, hard ? `<b>Tap the rhythm</b> of measure${hard.length > 1 ? 's' : ''} ${join(hard)}, the busiest, until it is easy.` : '<b>Tap the rhythm</b> of the whole tune once, counting aloud.',
      ...(o.tap || !facts.leap ? [] : [`<b>Practice the widest jump</b>, in measure ${facts.leap.bar}, ${facts.leap.from} to ${facts.leap.to}, five times slowly.`]), `<b>One phrase at a time</b>, starting at about ${slow}. Get each phrase clean before the next.`, `<b>Join the phrases</b>, still slowly, without stopping at the joins.`, ...(slow < full ? [`<b>Only then raise the speed</b>, a little at a time, to ${full}.`] : [])];
    return { html: `<table class="plain study">${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>${shape}`, plan: steps(plan), slow };
  }

  return { midi, placeOf, semis, stepWords, sounds: SOUNDS, hear, tuneBtn, phrase, staff, meet, compare, pair, pairs, rhythm, tune, steps, tip, table, check, page, study };
})();
