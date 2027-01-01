// SVG drawing: staff notation, piano keyboard, guitar fretboard, tab, chord boxes.
const R = (() => {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  // staff({ clef: 'treble' | 'bass' | 'alto' | 'tenor' | 'soprano' | 'mezzo' | 'baritone' | 'none' (rhythm only), notes:[{name|names, dur:'w|h|q|e|s' (+'.'), state, label} | {bar:true}], keySig, time, width })
  // The neutral (percussion) clef: two upright bars. No pitches, only rhythm.
  const nClef = (x, top) => `<g class="cclef"><rect x="${x}" y="${top + 10}" width="4.5" height="20"/><rect x="${x + 8}" y="${top + 10}" width="4.5" height="20"/></g>`;
  // The C clef, drawn rather than taken from a font (few fonts have it): two measures and a bracket whose center marks middle C.
  const cClef = (x, cy) => `<g class="cclef"><rect x="${x}" y="${cy - 20}" width="4.5" height="40"/><rect x="${x + 7}" y="${cy - 20}" width="1.6" height="40"/>
    <path d="M${x + 9},${cy} l5,-5 M${x + 9},${cy} l5,5" fill="none" stroke-width="2.2"/>
    <path d="M${x + 13.5},${cy - 5} c7,2 11,-2 10,-8 c-1,-7 -8,-8 -11,-4" fill="none" stroke-width="2.6"/><path d="M${x + 13.5},${cy + 5} c7,-2 11,2 10,8 c-1,7 -8,8 -11,4" fill="none" stroke-width="2.6"/>
    <circle cx="${x + 13.5}" cy="${cy - 16.5}" r="2.6"/><circle cx="${x + 13.5}" cy="${cy + 16.5}" r="2.6"/></g>`;
  // accidental sign for a parsed note: sharps, flats, doubles (× and ♭♭) and an explicit natural
  const accText = p => (p.nat ? '♮' : p.acc === 2 ? '×' : p.acc === -2 ? '♭♭' : p.acc > 0 ? '♯' : p.acc < 0 ? '♭' : '');
  // Which signs have to be printed. A sharp, flat or natural lasts to the end of its measure, for its own line or space, so what
  // counts is what that place on the staff means at that moment: a B after a B♭ in the same measure needs its ♮.
  //   list: the notes in order, [{ p: parsed note, bar: number, tied, carried }]   carried: meant to be read from the sign before it
  //   everyTime: repeat the sign for each note that needs one (rows of single notes that are not divided into measures)
  // Returns the sign of each entry, '' for none.
  function signs(list, ks, everyTime) {
    const sig = ks > 0 ? 'FCGDAEB'.slice(0, ks) : 'BEADGCF'.slice(0, -ks);
    let now = {}, bar = null;
    return list.map(({ p, bar: b, tied, carried }) => {
      if (b !== bar) { now = {}; bar = b; }
      if (tied || carried) return '';
      const given = sig.includes(p.letter) ? Math.sign(ks) : 0, means = p.step in now ? now[p.step] : given;
      now[p.step] = p.acc;
      return p.nat || Math.abs(p.acc) === 2 || p.acc !== means || (everyTime && p.acc !== given) ? accText(p) || '♮' : '';
    });
  }
  const FLAGS = { e: 1, s: 2, z: 3 };                       // z = thirty-second note
  const tupN = d => (d.endsWith('t') ? '3' : d.endsWith('5') ? '5' : d.endsWith('6') ? '6' : '');
  const LEN = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, z: 0.125 }, durBeats = d => { const n = (d.match(/\./g) || []).length; return LEN[d[0]] * (n === 2 ? 1.75 : n ? 1.5 : 1) * (d.endsWith('5') ? 0.8 : /[t6]$/.test(d) ? 2 / 3 : 1); };
  // ---------- a drawing as one line of text, and back ----------
  // Every staff and guitar tab carries what it shows as text (data-m), so that a test can be kept and looked at again later
  // without saving any page code (js/papers.js):      clef;key;time;beams;notes
  //   C4:q   F#4:e.   C4+E4+G4:w (a chord)   r:h (a rest)   % (repeat the measure)   | (a bar line)
  //   clef “tab”: 6.3:q (string 6, fret 3), 6.0+1.3:q (two strings at once)     clef “strum”: x:q (a strum)  m:q (a muted one)
  //   after a note:  ~ tied to the one before   = covered by the sign before it   ^ a fermata
  //   _ tied on into the next line
  const noteText = (n, clef) => (n.bar ? '|' : n.simile ? '%' : (n.rest ? 'r' : clef === 'strum' ? (n.mute ? 'm' : 'x') : clef === 'tab' ? [n, ...(n.also || [])].map(x => `${x.s}.${x.f}`).join('+') : (n.names || [n.name]).join('+')) + (n.dur ? ':' + n.dur : '') + (n.tied ? '~' : '') + (n.carried ? '=' : '') + (n.ferm ? '^' : '') + (n.tieOn ? '_' : ''));
  const asText = (clef, o, notes) => ` data-m="${esc([clef, o.keySig || 0, o.time || '', [].concat(o.beam || []).join(), notes.map(n => noteText(n, clef)).join(' ')].join(';')).replace(/"/g, '&quot;')}"`;
  // The same line in words, for people who have the page read to them: “Music staff, treble clef, 4/4: C4 quarter note, F sharp 4 dotted eighth
  // note, bar line.” Only for pages that explain: in a question it would give the answer away.
  function inWords(line) {
    const [clef, , time, , notes] = String(line).split(';'), LONG = { w: 'whole', h: 'half', q: 'quarter', e: 'eighth', s: 'sixteenth', z: 'thirty-second' }, SIGN = { '#': ' sharp', b: ' flat', n: ' natural', x: ' double sharp', '##': ' double sharp', bb: ' double flat' };
    const say = t => { if (t === '|') return 'bar line'; if (t === '%') return 'repeat the measure';
      const [what, d = ''] = t.replace(/[~=^_]/g, '').split(':'), rest = what === 'r', long = d && LONG[d[0]] ? `${'double '.repeat(d.includes('..') ? 1 : 0)}${d.includes('.') ? 'dotted ' : ''}${LONG[d[0]]}${d.endsWith('t') ? ' triplet' : ''}` : '';
      if (clef === 'tab') return rest ? `${long} rest`.trim() : what.split('+').map(w => w.replace(/^(\d+)\.(\d+)$/, 'string $1 fret $2')).join(' and ');
      if (rest) return `${long} rest`.trim();
      const names = what.split('+').map(n => n.replace(/^([A-G])(##|bb|[#bxn])?(\d)$/, (_, l, a, o) => `${l}${SIGN[a] || ''} ${o}`.replace(/^([A-G]) (\d)$/, '$1$2'))).join(' and ');
      return clef === 'none' ? `${long} note`.trim() : clef === 'strum' ? (what === 'm' ? 'muted strum' : 'strum') : `${names}${long ? ` ${long} note` : ''}`; };
    const head = { tab: 'Guitar tablature', strum: 'Strumming pattern', none: 'Rhythm' }[clef] || `Music staff, ${clef} clef`;
    return `${head}${time ? ', ' + time : ''}: ${(notes || '').split(' ').filter(Boolean).map(say).join(', ')}`;
  }
  const NAME = '[A-G](?:##|bb|[#bxn])?[0-8]', LINE = /^(treble|bass|alto|tenor|soprano|mezzo|baritone|none|tab|strum);(-?[0-7]);((?:\d{1,2}\/\d{1,2})?);((?:[1-9](?:\.\d{1,2})?(?:,[1-9](?:\.\d{1,2})?){0,7})?);([^;]{0,2400})$/;
  const WORD = new RegExp(`^(?:(r)|([1-6]\\.\\d{1,2}(?:\\+[1-6]\\.\\d{1,2}){0,5})()|(${NAME}(?:\\+${NAME}){0,9})|([xm]))(?::([whqesz]\\.{0,2}[t56]?))?([~=^_]{0,4})([!?]?)$`);
  // Reads such a line back into a drawing. Saved progress can be edited by the person it belongs to and is shown to their teacher,
  // so nothing is taken on trust: a line that is not exactly in this form draws nothing. Two more marks tell how a note went:
  //   ! missed or wrong    ? nearly: early, late, out of tune, or right at the second try
  function redraw(text) {
    const m = LINE.exec(String(text)), list = m && m[5] ? m[5].split(' ') : [], kind = m && (/tab|strum/.test(m[1]) ? m[1] : 'staff'), items = [];
    if (!m || list.length > 200) return '';
    let at = 0;
    for (const w of list) {
      if (w === '|') { items.push({ bar: true }); continue; }
      if (w === '%' && kind === 'staff') { items.push({ rest: true, simile: true }); continue; }
      const n = WORD.exec(w);
      if (!n || (n[2] && kind !== 'tab') || (n[4] && kind !== 'staff') || (n[5] && kind !== 'strum') || (kind === 'strum' && !n[6])) return '';
      const how = { '!': { state: 'bad', label: '✗' }, '?': { state: 'warn', label: '~' } }[n[8]], flag = c => n[7].includes(c), beats = n[6] ? durBeats(n[6]) : 1;
      items.push({ ...(n[1] ? { rest: true } : n[2] ? n[2].split('+').map(x => ({ s: +x.split('.')[0], f: +x.split('.')[1] })).reduce((a, x) => ({ ...a, also: [...(a.also || []), x] })) : n[4] ? { names: n[4].split('+') } : { mute: n[5] === 'm' }), ...(n[6] ? { dur: n[6], beats } : {}), at, tied: flag('~'), tieOn: flag('_'), carried: flag('='), ferm: flag('^'), ...how });
      at += beats;
    }
    if (kind === 'strum') return strumSeq(items.map(x => ({ ...x, count: x.label })));
    if (kind === 'tab') return items.some(x => x.dur || x.bar || x.rest) ? tabSeq(items) : tab(items.map(x => ({ ...x, name: x.label || '' })), -1, items.some(x => x.label));
    // (one note is a note, not a chord: only single notes are beamed)
    return staff({ clef: m[1], keySig: +m[2], time: m[3], beam: m[4] ? (m[4].includes(',') ? m[4].split(',').map(Number) : +m[4]) : undefined, gap: 36, min: 120, notes: items.map(x => (x.names && x.names.length === 1 ? { ...x, names: undefined, name: x.names[0] } : x)) });
  }
  const fermata = (cx, y) => `<path d="M${cx - 9} ${y} a9 8 0 0 1 18 0" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="${cx}" cy="${y - 2}" r="1.8" class="hd"/>`;
  // Notes struck together share a stem. Two on neighboring steps cannot sit on the same side of it: with the stem up the upper one goes to the
  // right, with the stem down the lower one goes to the left. Signs that would touch are moved one column further out.  ps: low to high
  const sides = (ps, up) => { const d = ps.map(() => 0); if (up) for (let i = 1; i < ps.length; i++) { if (ps[i].step - ps[i - 1].step === 1 && !d[i - 1]) d[i] = 11.8; } else for (let i = ps.length - 2; i >= 0; i--) { if (ps[i + 1].step - ps[i].step === 1 && !d[i + 1]) d[i] = -11.8; } return d; };
  const signCols = (ps, marks) => { const cols = ps.map(() => 0), last = []; for (let i = ps.length - 1; i >= 0; i--) { if (!marks[i]) continue; let c = 0; while (last[c] != null && last[c] - ps[i].step < 6) c++; last[c] = ps[i].step; cols[i] = c; } return cols; };
  // Ties join a note to the same note of the next chord, below it, or above it in the upper half of a chord. Where a line ends in between,
  // the tie runs out to the right, and the next line begins with its other half.  heads: [{ x, y, step }], low to high
  const arc = (x1, y1, x2, y2, up) => { const d = up ? -1 : 1; return `<path d="M${x1} ${y1 + 7 * d} Q ${(x1 + x2) / 2} ${(up ? Math.min(y1, y2) : Math.max(y1, y2)) + 17 * d} ${x2} ${y2 + 7 * d}" class="tie"/>`; };
  const upper = (all, k) => all.length > 1 && k >= all.length / 2;
  const tieIn = (was, now) => now.map((n, k) => { const a = was && (was.find(m => m.step === n.step) || (was.length === 1 && now.length === 1 && was[0])); return a ? arc(a.x + 7, a.y, n.x - 7, n.y, upper(now, k)) : was ? '' : arc(n.x - 22, n.y, n.x - 7, n.y, upper(now, k)); }).join('');
  const tieOut = now => now.map((n, k) => arc(n.x + 7, n.y, n.x + 22, n.y, upper(now, k))).join('');
  // Music cut into lines, or into stretches of time: the last note of each says whether it is tied on into the next.
  const carry = lines => { lines.forEach((ln, i) => { const own = ln.filter(x => !x.bar), last = own[own.length - 1], next = (lines[i + 1] || []).find(x => !x.bar); if (last && next && next.tied) ln[ln.indexOf(last)] = { ...last, tieOn: true }; }); return lines; };
  const between = (evs, from, to) => { const own = evs.filter(e => e.at >= from - 1e-6 && e.at < to - 1e-6), last = own[own.length - 1], next = last && evs[evs.indexOf(last) + 1]; return next && next.tied ? [...own.slice(0, -1), { ...last, tieOn: true }] : own; };
  // step number of the bottom line: treble E4, bass G2, alto F3, tenor D3, soprano C4, mezzo-soprano A3, baritone B2. A C clef marks the
  // line of middle C: the middle one for alto, the 4th for tenor, the 1st, 2nd and 5th for soprano, mezzo-soprano and baritone.
  const BOTTOM = { treble: 30, bass: 18, alto: 24, tenor: 22, soprano: 28, mezzo: 26, baritone: 20 }, isC = clef => /^(alto|tenor|soprano|mezzo|baritone)$/.test(clef), cLine = (clef, top) => top + 40 - (28 - BOTTOM[clef]) * 5;
  // where the signs of a key signature stand in the three rare clefs: each on the one place from the 2nd line to the 5th that carries its letter
  const rareSign = (clef, st) => { let p = st - BOTTOM[clef]; while (p > 8) p -= 7; while (p < 2) p += 7; return p + BOTTOM[clef]; };
  function staff(o = {}) {
    const clef = o.clef || 'treble', items = o.notes || [], ks = o.keySig || 0;
    const bottom = BOTTOM[clef] || 30, top = 50, by = 90;
    const yOf = st => by - (st - bottom) * 5;
    let x = 50, body = '', lo = by + (o.eight ? 32 : 24), hi = top - 30, anyLabel = false;

    const SH = [38, 35, 39, 36, 33, 37, 34], FL = [34, 37, 33, 36, 32, 35, 31];
    // each item's notes from low to high, and the sign to print in front of each
    const parsed = items.map(it => (it.bar || it.rest ? [] : (it.names || [it.name]).map(M.parse).sort((a, b) => a.step - b.step)));
    let barNo = 0;
    const flat = items.flatMap((it, i) => { if (it.bar) barNo++; return parsed[i].map(p => ({ p, bar: barNo, tied: it.tied, carried: it.carried })); });
    const marks = signs(flat, ks, barNo === 0);
    let markAt = 0;
    const off = { treble: 0, bass: -14, alto: -7, tenor: ks > 0 ? -14 : -7 }[clef] || 0;
    for (let i = 0; i < Math.abs(ks); i++) {
      let st = (ks > 0 ? SH : FL)[i] + off;
      if (clef === 'tenor' && st < 24) st += 7;            // tenor-clef sharps that would fall below the staff are written an octave up
      if (bottom !== 30 && !(clef in { bass: 1, alto: 1, tenor: 1 })) st = rareSign(clef, st);
      body += `<text x="${x}" y="${yOf(st) + 5}" class="acc">${ks > 0 ? '♯' : '♭'}</text>`;
      x += 10;
    }
    if (ks) x += 8;
    if (o.time) {
      const [a, b] = o.time.split('/');
      body += `<text x="${x + 8}" y="${top + 19}" class="tsig">${a}</text><text x="${x + 8}" y="${by - 1}" class="tsig">${b}</text>`;
      x += 30;
    }
    const n = items.length;
    // xs: a place of its own for each note, so that a staff can stand above a guitar tab (see staffTab)
    const W = o.width || Math.max(o.min || 170, x + n * (o.gap || 42) + 14), at = o.xs ? o.xs(x) : null;
    const g = n ? (W - x - 10) / n : 0, midX = i => +(at ? at[i] : x + g * (i + 0.5)).toFixed(1);

    let prevHead = null;
    // Beams: eighth notes and shorter that fall within the same beat (o.beam beats; 1.5 in compound time) share a beam.
    const beamBy = o.beam || 1, groups = [], group = pos => { if (!Array.isArray(beamBy)) return Math.floor(pos / beamBy + 1e-6); let k = 0, end = beamBy[0]; while (pos > end - 1e-6 && k < beamBy.length - 1) end += beamBy[++k]; return k; };
    { let pos = 0, cur = null;
      items.forEach((it, i) => {
        if (it.bar) { pos = 0; cur = null; return; }
        const d = it.dur || 'q', len = durBeats(d), key = group(pos), flagged = !it.rest && FLAGS[d[0]];
        if (flagged && cur && cur.key === key) cur.idx.push(i); else { if (cur && cur.idx.length < 2) cur.idx.length = 0; cur = flagged ? { key, idx: [i] } : null; if (cur) groups.push(cur); }
        pos += len;
      });
      groups.forEach(gr => {
        if (gr.idx.length < 2) return;
        const steps = gr.idx.flatMap(i => parsed[i].map(p => p.step)), up = steps.reduce((a, b) => a + b, 0) / steps.length < bottom + 4;
        gr.up = up; gr.by = up ? Math.min(...steps.map(yOf)) - 30 : Math.max(...steps.map(yOf)) + 30;
        gr.x1 = midX(gr.idx[0]); gr.x2 = midX(gr.idx[gr.idx.length - 1]); gr.stems = [];
        gr.idx.forEach(i => (items[i]._grp = gr));
      });
    }
    let slurFrom = null, hairFrom = null;
    items.forEach((it, i) => {
      const cx = midX(i), grp = it._grp && it._grp.stems ? it._grp : null;
      if (it.bar) {
        if (it.repeat) {                                    // repeat sign: thick + thin line with two dots facing the repeated section
          const d = it.repeat === 'start' ? 1 : -1;
          body += `<rect x="${cx - 1.5}" y="${top}" width="3" height="${by - top}" class="hd"/><line x1="${cx + 5 * d}" y1="${top}" x2="${cx + 5 * d}" y2="${by}" class="sl"/><circle cx="${cx + 10 * d}" cy="${top + 15}" r="2" class="hd"/><circle cx="${cx + 10 * d}" cy="${top + 25}" r="2" class="hd"/>`;
        } else body += `<line x1="${cx}" y1="${top}" x2="${cx}" y2="${by}" class="sl"/>`;
        return;
      }
      const idx = it.i != null ? ` data-i="${it.i}"` : '';
      if (it.rest) {                                        // rests: whole hangs, half sits, quarter squiggle, eighth/sixteenth flag
        const b = (it.dur || 'q')[0];
        let r = `<g class="note rest ${it.state ? 'n-' + it.state : ''}"${idx}>`;
        if (it.multirest) { r += `<rect x="${cx - 20}" y="${top + 17}" width="40" height="6" class="hd"/><line x1="${cx - 20}" y1="${top + 10}" x2="${cx - 20}" y2="${top + 30}" class="stem"/><line x1="${cx + 20}" y1="${top + 10}" x2="${cx + 20}" y2="${top + 30}" class="stem"/><text x="${cx}" y="${top - 6}" class="tsig" text-anchor="middle">${it.multirest}</text>`; hi = Math.min(hi, top - 26); }
        else if (it.simile) r += `<line x1="${cx - 8}" y1="${top + 30}" x2="${cx + 8}" y2="${top + 10}" stroke="currentColor" stroke-width="4"/><circle cx="${cx - 7}" cy="${top + 15}" r="2.2" class="hd"/><circle cx="${cx + 7}" cy="${top + 25}" r="2.2" class="hd"/>`;
        else if (b === 'w') r += `<rect x="${cx - 7}" y="${top + 10}" width="14" height="5" class="hd"/>`;
        else if (b === 'h') r += `<rect x="${cx - 7}" y="${top + 15}" width="14" height="5" class="hd"/>`;
        else if (b === 'q') r += `<path d="M${cx - 3} ${top + 7} l6 8 l-6 7 l6 8 q-8 -3 -5 5" class="flag"/>`;
        else {
          r += `<circle cx="${cx - 2}" cy="${top + 13}" r="2.6" class="hd"/><path d="M${cx - 2} ${top + 15} q5 1 7 -3 l-5 20" class="flag"/>`;
          if (b === 's') r += `<circle cx="${cx - 4}" cy="${top + 21}" r="2.6" class="hd"/><path d="M${cx - 4} ${top + 23} q5 1 6 -2" class="flag"/>`;
        }
        if ((it.dur || '').includes('.')) r += `<circle cx="${cx + 10}" cy="${top + 15}" r="1.9" class="hd"/>`;
        if (it.ferm) { r += fermata(cx, top - 4); hi = Math.min(hi, top - 22); }
        if (it.label) { anyLabel = true; r += `<text x="${cx}" y="LABELY" class="nlabel">${esc(it.label)}</text>`; }
        body += r + '</g>';
        return;
      }
      const ps = parsed[i];
      const dur = it.dur || 'q', base = dur[0], dotted = dur.includes('.');
      const hollow = base === 'w' || base === 'h';
      let s = `<g class="note ${it.state ? 'n-' + it.state : ''}"${idx}>`;
      const stemsUp = base === 'w' || (grp ? grp.up : ps.reduce((a, p) => a + p.step, 0) / ps.length < bottom + 4), side = sides(ps, stemsUp), mine = marks.slice(markAt, markAt + ps.length), col = signCols(ps, mine), out = Math.min(0, ...side);
      ps.forEach((p, k) => {
        const y = yOf(p.step), hx = cx + side[k];
        lo = Math.max(lo, y + 14); hi = Math.min(hi, y - 14);
        for (let l = bottom - 2; l >= p.step; l -= 2) s += `<line x1="${cx - 11}" y1="${yOf(l)}" x2="${cx + 11}" y2="${yOf(l)}" class="sl"/>`;
        for (let l = bottom + 10; l <= p.step; l += 2) s += `<line x1="${cx - 11}" y1="${yOf(l)}" x2="${cx + 11}" y2="${yOf(l)}" class="sl"/>`;
        const mark = marks[markAt++];
        if (mark) s += `<text x="${cx + out - 10 * col[k] - (p.acc === -2 ? 24 : 18)}" y="${y + 5}" class="acc">${mark}</text>`;
        s += `<ellipse cx="${hx}" cy="${y}" rx="6.4" ry="4.5" transform="rotate(-20 ${hx} ${y})" class="${hollow ? 'hd-o' : 'hd'}"/>`;
        if (dotted) s += `<circle cx="${cx + Math.max(0, ...side) + 11.5}" cy="${y - ((p.step - bottom) % 2 === 0 ? 5 : 0)}" r="1.9" class="hd"/>`;
        if (dur.includes('..')) s += `<circle cx="${cx + 17}" cy="${y - ((p.step - bottom) % 2 === 0 ? 5 : 0)}" r="1.9" class="hd"/>`;
      });
      let tipY = yOf(ps[ps.length - 1].step) - 8;            // where a finger number or triplet "3" goes: above the note
      const heads = ps.map((p, k) => ({ x: cx + side[k], y: yOf(p.step), step: p.step }));
      if (it.tied) s += tieIn(prevHead, heads); if (it.tieOn) s += tieOut(heads);
      prevHead = heads;
      if (base !== 'w') {
        const avg = ps.reduce((a, p) => a + p.step, 0) / ps.length;
        const up = grp ? grp.up : avg < bottom + 4;
        const yl = yOf(ps[0].step), yh = yOf(ps[ps.length - 1].step);
        const sx = up ? cx + 5.9 : cx - 5.9, y1 = up ? yl : yh, y2 = grp ? grp.by : up ? yh - 30 : yl + 30;
        if (grp) grp.stems.push({ sx, n: FLAGS[base] });
        s += `<line x1="${sx}" y1="${y1}" x2="${sx}" y2="${y2}" class="stem"/>`;
        if (up) tipY = y2 - 3;
        lo = Math.max(lo, y2 + 4); hi = Math.min(hi, y2 - 4);
        const flags = grp ? 0 : FLAGS[base] || 0;
        if (it.trem) for (let k = 0; k < it.trem; k++) { const ty = (y1 + y2) / 2 + (k - (it.trem - 1) / 2) * 5; s += `<line x1="${sx - 5}" y1="${ty + 2}" x2="${sx + 5}" y2="${ty - 2}" stroke="currentColor" stroke-width="2.4"/>`; }
        for (let f = 0; f < flags; f++) {
          const fy = y2 + (up ? 1 : -1) * f * 7, d = up ? 1 : -1;
          s += `<path d="M${sx} ${fy} c 1 ${8 * d}, 10 ${9 * d}, 7 ${19 * d}" class="flag"/>`;
        }
        if (it.stacc) s += `<circle cx="${cx}" cy="${up ? yl + 10 : yh - 10}" r="2" class="hd"/>`;      // staccato: dot on the notehead side
      }
      { const tn = tupN(dur); if (tn && !(grp && grp.tupDone)) { s += `<text x="${grp ? (grp.x1 + grp.x2) / 2 : cx}" y="${(grp ? grp.by - (grp.up ? 4 : -14) : tipY - 2)}" class="trip">${tn}</text>`; tipY -= 11; if (grp) { grp.tupDone = true; if (!grp.up) lo = Math.max(lo, grp.by + 17); } } }
      if (it.finger) { s += `<text x="${cx}" y="${tipY - 2}" class="fing">${it.finger}</text>`; tipY -= 11; }
      if (it.accent) { s += `<text x="${cx}" y="${Math.min(tipY, top - 4)}" class="ann">&gt;</text>`; tipY = Math.min(tipY, top - 4) - 11; }
      if (it.ferm) { const fy = Math.min(tipY, top - 4); s += fermata(cx, fy); tipY = fy - 14; }
      if (it.above) { const ay = Math.min(tipY, top - 6); s += `<text x="${cx}" y="${ay}" class="ann">${esc(it.above)}</text>`; tipY = ay - 12; }
      if (it.grace) { const gp = M.parse(it.grace), gy = yOf(gp.step), gx = cx - 15; s += `<ellipse cx="${gx}" cy="${gy}" rx="4.2" ry="3" transform="rotate(-20 ${gx} ${gy})" class="hd"/><line x1="${gx + 3.8}" y1="${gy}" x2="${gx + 3.8}" y2="${gy - 20}" class="stem"/><line x1="${gx - 1}" y1="${gy - 9}" x2="${gx + 9}" y2="${gy - 16}" class="stem"/>`; hi = Math.min(hi, gy - 26); }
      if (it.dyn) { s += `<text x="${cx}" y="${by + 24}" class="dyn">${esc(it.dyn)}</text>`; lo = Math.max(lo, by + 30); }
      // slurs: a curve from the note marked 'start' to the one marked 'end', on the side away from the stems
      { const hy = yOf(ps[0].step), ty = yOf(ps[ps.length - 1].step), stemUp = grp ? grp.up : ps.reduce((a, p) => a + p.step, 0) / ps.length < bottom + 4;
        if (it.slur === 'start') slurFrom = { cx, y: stemUp ? hy + 8 : ty - 8, below: stemUp };
        else if (it.slur === 'end' && slurFrom) { const yy = slurFrom.below ? Math.max(slurFrom.y, hy + 8) : Math.min(slurFrom.y, ty - 8), d = slurFrom.below ? 12 : -12;
          s += `<path d="M${slurFrom.cx + 2} ${slurFrom.y} Q ${(slurFrom.cx + cx) / 2} ${yy + d} ${cx - 2} ${slurFrom.below ? hy + 8 : ty - 8}" class="slur"/>`; if (slurFrom.below) lo = Math.max(lo, yy + d); else hi = Math.min(hi, yy + d - 4); slurFrom = null; } }
      // hairpins: cresc/dim 'start' … 'end', drawn under the staff
      if (it.hair && it.hair.endsWith('start')) hairFrom = { cx, open: it.hair.startsWith('cresc') };
      else if (it.hair === 'end' && hairFrom) { const hy = Math.max(by + 22, lo + 4), a = hairFrom.cx - 4, b = cx + 4, w = 5;
        s += hairFrom.open ? `<path d="M${b} ${hy - w} L${a} ${hy} L${b} ${hy + w}" class="slur"/>` : `<path d="M${a} ${hy - w} L${b} ${hy} L${a} ${hy + w}" class="slur"/>`; lo = Math.max(lo, hy + w + 6); hairFrom = null; }
      hi = Math.min(hi, tipY - 6);
      if (it.label) { anyLabel = true; s += `<text x="${cx}" y="LABELY" class="nlabel">${esc(it.label)}</text>`; }
      body += s + '</g>';
    });

    groups.forEach(gr => {
      if (!gr.stems || gr.stems.length < 2) return;
      const st = gr.stems, d = gr.up ? 7 : -7;
      body += `<polygon points="${st[0].sx},${gr.by} ${st[st.length - 1].sx},${gr.by} ${st[st.length - 1].sx},${gr.by + (gr.up ? 4.5 : -4.5)} ${st[0].sx},${gr.by + (gr.up ? 4.5 : -4.5)}" class="beam"/>`;
      for (let lvl = 2; lvl <= 3; lvl++) st.forEach((a, k) => {
        if (a.n < lvl) return;
        const b = st[k + 1], y0 = gr.by + d * (lvl - 1), y1 = y0 + (gr.up ? 4.5 : -4.5);
        if (b && b.n >= lvl) body += `<polygon points="${a.sx},${y0} ${b.sx},${y0} ${b.sx},${y1} ${a.sx},${y1}" class="beam"/>`;
        else if (!(st[k - 1] && st[k - 1].n >= lvl)) { const x2 = b ? a.sx + 9 : a.sx - 9; body += `<polygon points="${a.sx},${y0} ${x2},${y0} ${x2},${y1} ${a.sx},${y1}" class="beam"/>`; }
      });
      hi = Math.min(hi, gr.by - 8); lo = Math.max(lo, gr.by + 8);
    });
    items.forEach(it => delete it._grp);
    let lines = '';
    for (let l = 0; l < 5; l++) lines += `<line x1="2" y1="${top + l * 10}" x2="${W - 2}" y2="${top + l * 10}" class="sl"/>`;
    lines += `<line x1="2" y1="${top}" x2="2" y2="${by}" class="sl"/><line x1="${W - 2}" y1="${top}" x2="${W - 2}" y2="${by}" class="sl"/>`;
    const clefSvg = clef === 'none' ? nClef(12, top) : isC(clef) ? cClef(6, cLine(clef, top))
      : clef === 'treble'
      ? `<text x="4" y="${by + 6}" class="clef" font-size="72">𝄞</text>${o.eight ? `<text x="22" y="${by + 26}" class="fing">8</text>` : ''}`
      : `<text x="5" y="${by - 3}" class="clef" font-size="62">𝄢</text>`;
    const H = lo + (anyLabel ? 20 : 0) - hi;
    return `<svg class="staff" width="${W}" height="${H}" viewBox="0 ${hi} ${W} ${H}" role="img" aria-label="Music staff"${asText(clef, o, items)}>${lines}${clefSvg}${body.replace(/LABELY/g, lo + 13)}</svg>`;
  }

  // keyboard({ from, to, highlight:[midi], selected:[midi], fingers:{midi:'1'}, labels })  — from should be a C
  function keyboard(o) {
    const hi = new Set(o.highlight || []), sel = new Set(o.selected || []), fing = o.fingers || {};
    const ww = 30, wh = 118, bw = 18, bh = 72;
    const cls = m => (sel.has(m) ? ' sel' : hi.has(m) ? ' hi' : '');
    let whites = '', blacks = '', wi = 0;
    for (let m = o.from; m <= o.to; m++) {
      if (!M.isBlack(m)) {
        const x = wi * ww, isC = m % 12 === 0;
        whites += `<rect x="${x}" y="0" width="${ww}" height="${wh}" rx="3" class="wk${cls(m)}" data-midi="${m}"/>`;
        if (o.labels !== false) whites += `<text x="${x + ww / 2}" y="${wh - 9}" class="klabel${cls(m)}">${isC ? M.midiName(m) : M.pc(m)}</text>`;
        if (fing[m] != null) whites += `<g class="kfing"><circle cx="${x + ww / 2}" cy="${wh - 36}" r="9"/><text x="${x + ww / 2}" y="${wh - 32}">${esc(fing[m])}</text></g>`;
        else if (m === 60) whites += `<circle cx="${x + ww / 2}" cy="${wh - 28}" r="3" class="midc"/>`;
        wi++;
      } else {
        const x = wi * ww;
        blacks += `<rect x="${x - bw / 2}" y="0" width="${bw}" height="${bh}" rx="2" class="bk${cls(m)}" data-midi="${m}"/>`;
        if (fing[m] != null) blacks += `<g class="kfing"><circle cx="${x}" cy="${bh - 14}" r="8"/><text x="${x}" y="${bh - 10}">${esc(fing[m])}</text></g>`;
      }
    }
    const W = wi * ww;
    return `<svg class="keys" width="${W}" height="${wh + 2}" viewBox="0 0 ${W} ${wh + 2}" role="img" aria-label="Piano keyboard">${whites}${blacks}</svg>`;
  }

  // fretboard({ frets, from, dots:[{s,f,label,cur,hint}] })  — string 1 (thin) on top, like tab
  // from: the first fret shown is the one after it, for music high on the neck (the open strings are always there).
  function fretboard(o = {}) {
    const end = o.frets || 5, from = o.from || 0, nf = end - from, dots = o.dots || [], fw = 50, left = 46, sh = 22, top = 16;
    const W = left + nf * fw + 8, H = top + 5 * sh + 34, y = s => top + (s - 1) * sh, mid = f => left + (f - from - 0.5) * fw, shown = f => f > from && f <= end;
    let s = `<rect x="${left}" y="${top - 8}" width="${nf * fw}" height="${5 * sh + 16}" class="board"/>`;
    [3, 5, 7, 9, 15, 17, 19, 21].filter(shown).forEach(f => s += `<circle cx="${mid(f)}" cy="${top + 2.5 * sh}" r="5" class="inlay"/>`);
    if (shown(12)) s += `<circle cx="${mid(12)}" cy="${y(2) + sh / 2}" r="5" class="inlay"/><circle cx="${mid(12)}" cy="${y(4) + sh / 2}" r="5" class="inlay"/>`;
    for (let f = from + 1; f <= end; f++) {
      s += `<line x1="${mid(f) + fw / 2}" y1="${top - 8}" x2="${mid(f) + fw / 2}" y2="${top + 5 * sh + 8}" class="fret"/>`;
      s += `<text x="${mid(f)}" y="${H - 6}" class="fnum">${f}</text>`;
    }
    s += from ? `<line x1="${left}" y1="${top - 8}" x2="${left}" y2="${top + 5 * sh + 8}" class="fret"/>` : `<rect x="${left - 4}" y="${top - 8}" width="5" height="${5 * sh + 16}" class="nut"/>`;
    for (let st = 1; st <= 6; st++) {
      s += `<line x1="${left}" y1="${y(st)}" x2="${W - 8}" y2="${y(st)}" class="string" stroke-width="${0.8 + st * 0.35}"/>`;
      s += `<text x="9" y="${y(st) + 4}" class="sname">${M.pc(M.TUNING[st])}</text>`;
      for (let f = 0; f <= end; f++) {
        if (f && !shown(f)) continue;
        s += `<rect x="${f ? mid(f) - fw / 2 : 16}" y="${y(st) - sh / 2}" width="${f ? fw : left - 16}" height="${sh}" class="fz" data-midi="${M.TUNING[st] + f}" data-s="${st}" data-f="${f}"/>`;
      }
    }
    dots.forEach(d => {
      if (d.f && !shown(d.f)) return;
      const cx = d.f ? mid(d.f) : left - 17;
      s += `<g class="dot${d.cur ? ' cur' : ''}${d.hint ? ' hint' : ''}"><circle cx="${cx}" cy="${y(d.s)}" r="9.5"/><text x="${cx}" y="${y(d.s) + 4}">${esc(d.label || '')}</text></g>`;
    });
    return `<svg class="fretboard" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Guitar fretboard">${s}</svg>`;
  }

  // tab(notes:[{s,f,name}], pos, labels)
  function tab(notes, pos = -1, labels = false) {
    const gap = 36, left = 34, sh = 15, top = 14;
    const W = left + notes.length * gap + 10, H = top + 5 * sh + (labels ? 34 : 14);
    let s = '';
    for (let st = 1; st <= 6; st++) {
      const y = top + (st - 1) * sh;
      s += `<line x1="24" y1="${y}" x2="${W - 2}" y2="${y}" class="sl"/><text x="8" y="${y + 4}" class="sname">${M.pc(M.TUNING[st])}</text>`;
    }
    s += `<line x1="24" y1="${top}" x2="24" y2="${top + 5 * sh}" class="sl"/>`;
    notes.forEach((n, i) => {
      const cx = left + gap * (i + 0.5), y = top + (n.s - 1) * sh;
      const st = n.state || (i < pos ? 'done' : i === pos ? 'cur' : '');
      s += `<g class="tabn ${st ? 'n-' + st : ''}"><rect x="${cx - 8}" y="${y - 8}" width="16" height="16" rx="3" class="tabbg"/><text x="${cx}" y="${y + 4.5}" class="tabf">${n.f}</text>`;
      if (labels) s += `<text x="${cx}" y="${top + 5 * sh + 22}" class="nlabel">${esc(n.name)}</text>`;
      s += '</g>';
    });
    return `<svg class="tab" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Guitar tablature"${asText('tab', {}, notes.map(n => ({ s: n.s, f: n.f })))}>${s}</svg>`;
  }

  // tabSeq(items) — tab for a rhythm-bearing sequence: spacing follows note length, count labels underneath.
  // items: {s,f,beats,i,label} | {rest:true,beats,i,label} | {bar:true}    also: [{s,f}, …] more notes struck together with it
  const TABX = b => 20 + 24 * Math.min(b || 1, 2);
  function tabSeq(items, o = {}) {
    // finger numbers and the 3 of a triplet stand above the first string
    const left = o.left || 34, sh = 15, top = items.some(it => it.finger || (it.dur || '').endsWith('t')) ? 23 : 14, by = top + 5 * sh, over = top - 11;
    let x = left, s = '';
    const marks = [];
    items.forEach((it, i) => {
      if (o.room) x += o.room[i];
      if (it.bar) { marks.push(`<line x1="${x}" y1="${top}" x2="${x}" y2="${by}" class="sl"/>`); x += 10; return; }
      const cx = x + 12, num = n => { const y = top + (n.s - 1) * sh; return `<rect x="${cx - 8}" y="${y - 8}" width="16" height="16" rx="3" class="tabbg"/><text x="${cx}" y="${y + 4.5}" class="tabf" ${it.tied ? 'opacity=".5"' : ''}>${it.tied ? '(' + n.f + ')' : n.f}</text>`; };
      let g = `<g class="tabn${it.state ? ' n-' + it.state : ''}"${it.i != null ? ` data-i="${it.i}"` : ''}>`;
      if (it.rest) g += `<text x="${cx}" y="${top + 2.5 * sh + 4}" class="tabf" opacity=".55">–</text>`;
      else g += [it, ...(it.also || [])].map(num).join('')
        + (it.finger ? `<text x="${cx}" y="${over}" class="fing">${it.finger}</text>` : '') + ((it.dur || '').endsWith('t') && !o.plain ? `<text x="${cx + 9}" y="${over}" class="trip">3</text>` : '');
      if (it.label) g += `<text x="${cx}" y="${by + 20}" class="nlabel">${esc(it.label)}</text>`;
      marks.push(g + '</g>');
      x += TABX(it.beats);
    });
    const W = x + 8;
    for (let st = 1; st <= 6; st++) s += `<line x1="24" y1="${top + (st - 1) * sh}" x2="${W - 2}" y2="${top + (st - 1) * sh}" class="sl"/><text x="8" y="${top + (st - 1) * sh + 4}" class="sname">${M.pc(M.TUNING[st])}</text>`;
    s += `<line x1="24" y1="${top}" x2="24" y2="${by}" class="sl"/>`;
    return `<svg class="tab" width="${W}" height="${by + 30}" viewBox="0 0 ${W} ${by + 30}" role="img" aria-label="Guitar tablature"${asText('tab', {}, items)}>${s}${marks.join('')}</svg>`;
  }
  // The same music in notes and in tab, one above the other. Guitar music is written an octave higher than it sounds, which the small 8 under
  // the clef says. items as for tabSeq, each with the names of its notes at sounding pitch: spelled, or names for a chord.
  const octaveUp = n => n.replace(/\d$/, d => +d + 1), written = (it, more) => (it.bar ? it : it.rest ? { rest: true, dur: it.dur, ...more(it) } : { ...(it.names ? { names: it.names.map(octaveUp) } : { name: octaveUp(it.spelled) }), dur: it.dur, tied: it.tied, tieOn: it.tieOn, slur: it.slur, ...more(it) });
  const guitarStaff = (items, o = {}) => staff({ clef: 'treble', eight: true, keySig: o.keySig, time: o.time, beam: o.beam, gap: 40, notes: items.map(it => written(it, x => ({ i: x.i, label: x.label }))) });
  function staffTab(items, o = {}) {
    // A chord with two signs in front of it (a natural and a sharp, say) stands a little further from the one before, or a sign would be hidden.
    let barNo = 0, k = 0; const chords = items.map(it => (it.bar || it.rest ? [] : (it.names || [it.spelled]).map(n => M.parse(octaveUp(n))).sort((a, b) => a.step - b.step)));
    const marks = signs(items.flatMap((it, i) => { if (it.bar) barNo++; return chords[i].map(p => ({ p, bar: barNo, tied: it.tied })); }), o.keySig || 0, barNo === 0), room = chords.map(ps => { const own = marks.slice(k, (k += ps.length)); return ps.length ? 10 * Math.max(...signCols(ps, own)) : 0; });
    let left = 0; const xs = x0 => { left = x0; let x = x0; return items.map((it, i) => { if (it.bar) { x += 10; return x - 10; } x += room[i] + TABX(it.beats); return x - TABX(it.beats) + 12; }); };
    const total = items.reduce((a, it, i) => a + (it.bar ? 10 : room[i] + TABX(it.beats)), 0), head = 50 + Math.abs(o.keySig || 0) * 10 + (o.keySig ? 8 : 0) + (o.time ? 30 : 0);
    const st = staff({ clef: 'treble', eight: true, keySig: o.keySig, time: o.time, beam: o.beam, xs, width: head + total + 8, notes: items.map(it => written(it, () => ({}))) });
    return `<div class="stafftab">${st}${tabSeq(items, { left, plain: true, room })}</div>`;
  }

  // ---------- grand staff: two hands, aligned in time ----------
  // grandStaff({ rh, lh, from, to, barLen, ppb, time, meter, keySig }) — time is drawn; meter (default time) sets the beaming. — rh/lh are events { at, beats, dur, spelled|rest, i, count }.
  // Beams for the two-staff and score displays: eighth notes and shorter in the same beat (beamBy beats) share a beam.
  // Events carry absolute positions (e.at); a group's stem direction is fixed by the voice (up) or by the average pitch.
  // In 2/4 (wideBy 2) a measure of eighth notes shares one beam, as printed scores do; groups with shorter notes split at the beat.
  function beamGroups(evs, beamBy, stepOf, yOf, bottom, fixedUp, wideBy) {
    const raw = [];
    const collect = (list, by) => { let c = null; const out = [];
      list.forEach(e => { const d = e.dur || 'q', flagged = !e.rest && FLAGS[d[0]] && e.spelled, key = Math.floor(e.at / by + 1e-6);
        if (flagged && c && c.key === key) c.evs.push(e); else { c = flagged ? { key, evs: [e] } : null; if (c) out.push(c); } });
      return out; };
    collect(evs, wideBy || beamBy).forEach(g => { if (wideBy && g.evs.some(e => FLAGS[(e.dur || 'q')[0]] > 1)) raw.push(...collect(g.evs, beamBy)); else raw.push(g); });
    return raw.filter(g => g.evs.length >= 2).map(g => {
      const steps = g.evs.flatMap(stepOf), up = fixedUp != null ? fixedUp : steps.reduce((a, b) => a + b, 0) / steps.length < bottom + 4;
      const gr = { up, by: up ? Math.min(...steps.map(yOf)) - 30 : Math.max(...steps.map(yOf)) + 30, stems: [], evs: g.evs };
      g.evs.forEach(e => (e._grp = gr));
      return gr;
    });
  }
  function drawBeams(groups) {
    let out = '';
    groups.forEach(gr => {
      gr.evs.forEach(e => delete e._grp);
      const st = gr.stems; if (st.length < 2) return;
      const d = gr.up ? 7 : -7, h = gr.up ? 4.5 : -4.5;
      out += `<polygon points="${st[0].sx},${gr.by} ${st[st.length - 1].sx},${gr.by} ${st[st.length - 1].sx},${gr.by + h} ${st[0].sx},${gr.by + h}" class="beam"/>`;
      for (let lvl = 2; lvl <= 3; lvl++) st.forEach((a, k) => {
        if (a.n < lvl) return;
        const b = st[k + 1], y0 = gr.by + d * (lvl - 1), y1 = y0 + h;
        if (b && b.n >= lvl) out += `<polygon points="${a.sx},${y0} ${b.sx},${y0} ${b.sx},${y1} ${a.sx},${y1}" class="beam"/>`;
        else if (!(st[k - 1] && st[k - 1].n >= lvl)) { const x2 = b ? a.sx + 9 : a.sx - 9; out += `<polygon points="${a.sx},${y0} ${x2},${y0} ${x2},${y1} ${a.sx},${y1}" class="beam"/>`; }
      });
    });
    return out;
  }
  // names: several notes struck together in one hand.  autoClef: a measure that lies far from its staff is written in the other clef, as in printed music.
  const chordSteps = e => (e.names || [e.spelled]).map(n => M.parse(n).step);
  function grandStaff(o) {
    const T = { bottom: 30, top: 40 }, B = { bottom: 18, top: 130 }, ks = o.keySig || 0, ppb = o.ppb || 44, barOf = at => Math.floor(at / o.barLen + 1e-6), first = barOf(o.from), end = Math.ceil(o.to / o.barLen - 1e-6);
    const yOf = (S, st) => S.top + 40 - (st - S.bottom) * 5, two = [[T, o.rh || []], [B, o.lh || []]];
    // S.clef[measure] is the step of the bottom line in that bar: 30 in treble clef, 18 in bass clef
    two.forEach(([S, evs]) => { const by = {}; let now = S.bottom; S.clef = {}; evs.forEach(e => { if (!e.rest) (by[barOf(e.at)] = by[barOf(e.at)] || []).push(...chordSteps(e)); });
      for (let k = first; k < end; k++) { const st = by[k]; if (o.autoClef && st) { const avg = st.reduce((x, y) => x + y, 0) / st.length; now = S === B ? (avg >= 30 && Math.min(...st) >= 22 ? 30 : 18) : avg <= 23 && Math.max(...st) <= 31 ? 18 : 30; } S.clef[k] = now; } });
    const turns = []; for (let k = first + 1; k < end; k++) if (two.some(([S]) => S.clef[k] !== S.clef[k - 1])) turns.push(k * o.barLen);
    const place = (S, e, step) => step - S.clef[barOf(e.at)] + S.bottom;         // where a note stands on this staff, whatever its clef
    const clefAt = (S, bottom, x, small) => (bottom === 30 ? `<text x="${x}" y="${S.top + (small ? 43 : 46)}" class="clef" font-size="${small ? 50 : 72}">𝄞</text>` : `<text x="${x + 1}" y="${S.top + (small ? 32 : 37)}" class="clef" font-size="${small ? 42 : 62}">𝄢</text>`);
    const SH = [38, 35, 39, 36, 33, 37, 34], FL = [34, 37, 33, 36, 32, 35, 31];
    let x0 = 50, s = '', lo = 198, hi = 0;
    for (let k = 0; k < Math.abs(ks); k++) {
      const st = (ks > 0 ? SH : FL)[k], ch = ks > 0 ? '♯' : '♭';
      two.forEach(([S]) => (s += `<text x="${x0}" y="${S.top + 40 - (st - 30 - (S.clef[first] === 18 ? 2 : 0)) * 5 + 5}" class="acc">${ch}</text>`));
      x0 += 10;
    }
    if (ks) x0 += 6;
    if (o.time) {
      const [a, b] = o.time.split('/');
      [T, B].forEach(S => (s += `<text x="${x0 + 9}" y="${S.top + 19}" class="tsig">${a}</text><text x="${x0 + 9}" y="${S.top + 39}" class="tsig">${b}</text>`));
      x0 += 30;
    }
    const mark = new Map();
    two.forEach(([, evs]) => { const ns = evs.filter(e => !e.rest), list = ns.flatMap(e => (e.names || [e.spelled]).map(n => ({ e, p: M.parse(n), bar: barOf(e.at), tied: e.tied }))); signs(list, ks).forEach((m, k) => mark.set(list[k].e, [...(mark.get(list[k].e) || []), m])); });
    const X = at => x0 + 16 + (at - o.from) * ppb + 26 * turns.filter(t => t <= at + 1e-6 && t < o.to - 1e-6).length, W = Math.round(X(o.to) + 6);
    [T, B].forEach(S => { for (let l = 0; l < 5; l++) s += `<line x1="2" y1="${S.top + l * 10}" x2="${W - 2}" y2="${S.top + l * 10}" class="sl"/>`; });
    s += `<line x1="2" y1="${T.top}" x2="2" y2="${B.top + 40}" class="sl" stroke-width="3"/><line x1="${W - 2}" y1="${T.top}" x2="${W - 2}" y2="${B.top + 40}" class="sl"/>`;
    [T, B].forEach(S => (s += clefAt(S, S.clef[first], 10)));
    for (let b = (first + 1) * o.barLen; b < o.to - 1e-6; b += o.barLen) s += `<line x1="${X(b) - 14}" y1="${T.top}" x2="${X(b) - 14}" y2="${B.top + 40}" class="sl"/>`;
    turns.forEach(t => [T, B].forEach(S => { const k = barOf(t); if (S.clef[k] !== S.clef[k - 1]) s += clefAt(S, S.clef[k], X(t) - 38, true); }));
    const put = (S, e) => {
      const cx = +X(e.at).toFixed(1), base = (e.dur || 'q')[0], idx = e.i != null ? ` data-i="${e.i}"` : '';
      let g = `<g class="note${e.rest ? ' rest' : ''}"${idx}>`;
      if (e.rest) {
        if (base === 'w') g += `<rect x="${cx - 7}" y="${S.top + 10}" width="14" height="5" class="hd"/>`;
        else if (base === 'h') g += `<rect x="${cx - 7}" y="${S.top + 15}" width="14" height="5" class="hd"/>`;
        else if (base === 'q') g += `<path d="M${cx - 3} ${S.top + 7} l6 8 l-6 7 l6 8 q-8 -3 -5 5" class="flag"/>`;
        else { g += `<circle cx="${cx - 2}" cy="${S.top + 13}" r="2.6" class="hd"/><path d="M${cx - 2} ${S.top + 15} q5 1 7 -3 l-5 20" class="flag"/>`;
          if (base === 's') g += `<circle cx="${cx - 4}" cy="${S.top + 21}" r="2.6" class="hd"/><path d="M${cx - 4} ${S.top + 23} q5 1 6 -2" class="flag"/>`; }
        if ((e.dur || '').includes('.')) g += `<circle cx="${cx + 10}" cy="${S.top + 15}" r="1.9" class="hd"/>`;
        return g + '</g>';
      }
      const all = (e.names || [e.spelled]).map((n, k) => ({ p: M.parse(n), m: (mark.get(e) || [])[k] })).sort((a, b) => a.p.step - b.p.step), ps = all.map(a => ({ ...a.p, step: place(S, e, a.p.step) })), hollow = base === 'w' || base === 'h';
      const grp = e._grp, u = base === 'w' || (grp ? grp.up : ps.reduce((a, p) => a + p.step, 0) / ps.length < S.bottom + 4), side = sides(ps, u), col = signCols(ps, all.map(a => a.m)), out = Math.min(0, ...side), right = Math.max(0, ...side), yl = yOf(S, ps[0].step), yh = yOf(S, ps[ps.length - 1].step);
      ps.forEach((p, k) => { const y = yOf(S, p.step), hx = cx + side[k];
        for (let l = S.bottom - 2; l >= p.step; l -= 2) g += `<line x1="${cx - 11}" y1="${yOf(S, l)}" x2="${cx + 11}" y2="${yOf(S, l)}" class="sl"/>`;
        for (let l = S.bottom + 10; l <= p.step; l += 2) g += `<line x1="${cx - 11}" y1="${yOf(S, l)}" x2="${cx + 11}" y2="${yOf(S, l)}" class="sl"/>`;
        if (all[k].m) g += `<text x="${cx + out - 10 * col[k] - (p.acc === -2 ? 24 : 18)}" y="${y + 5}" class="acc">${all[k].m}</text>`;
        g += `<ellipse cx="${hx}" cy="${y}" rx="6.4" ry="4.5" transform="rotate(-20 ${hx} ${y})" class="${hollow ? 'hd-o' : 'hd'}"/>`;
        if ((e.dur || '').includes('.')) g += `<circle cx="${cx + right + 11.5}" cy="${y - ((p.step - S.bottom) % 2 === 0 ? 5 : 0)}" r="1.9" class="hd"/>`;
      });
      let tipY = yh - 8;
      const heads = ps.map((p, k) => ({ x: cx + side[k], y: yOf(S, p.step), step: p.step }));
      if (e.tied) g += tieIn(S.prev, heads); if (e.tieOn) g += tieOut(heads);
      S.prev = heads;
      lo = Math.max(lo, yl + 10); hi = Math.min(hi, yh - 12);
      if (base !== 'w') {
        const sx = u ? cx + 5.9 : cx - 5.9, y1 = u ? yl : yh, y2 = grp ? grp.by : u ? yh - 30 : yl + 30, d = u ? 1 : -1;
        g += `<line x1="${sx}" y1="${y1}" x2="${sx}" y2="${y2}" class="stem"/>`;
        if (u) tipY = y2 - 3;
        lo = Math.max(lo, y2 + 4); hi = Math.min(hi, y2 - 6);
        if (grp) grp.stems.push({ sx, n: FLAGS[base] });
        else for (let f = 0; f < (FLAGS[base] || 0); f++) g += `<path d="M${sx} ${y2 + d * f * 7} c 1 ${8 * d}, 10 ${9 * d}, 7 ${19 * d}" class="flag"/>`;
      }
      const tn = tupN(e.dur || '');
      if (tn && !grp) { g += `<text x="${cx}" y="${tipY - 2}" class="trip">${tn}</text>`; tipY -= 11; }
      else if (tn && !grp.tupDone) { grp.tupDone = true; g += `<text x="${(cx + X(grp.evs[grp.evs.length - 1].at)) / 2}" y="${grp.by + (grp.up ? -4 : 14)}" class="trip">${tn}</text>`; if (grp.up) tipY -= 11; hi = Math.min(hi, grp.by - 14); lo = Math.max(lo, grp.by + (grp.up ? 0 : 16)); }
      if (e.finger) { g += `<text x="${cx}" y="${tipY - 2}" class="fing">${e.finger}</text>`; hi = Math.min(hi, tipY - 14); }
      return g + '</g>';
    };
    const mt = o.meter || o.time || '', beamBy = o.beam || (/\/8$/.test(mt) ? 1.5 : 1), wideBy = mt === '2/4' ? 2 : null;
    const groups = two.flatMap(([S, evs]) => beamGroups(evs, beamBy, e => chordSteps(e).map(st => place(S, e, st)), st => yOf(S, st), S.bottom, null, wideBy));
    two.forEach(([S, evs]) => evs.forEach(e => (s += put(S, e))));
    s += drawBeams(groups);
    const seen = new Set(), at = lo + 14;
    [...(o.rh || []), ...(o.lh || [])].forEach(e => { if (e.count && !seen.has(e.at)) { seen.add(e.at); s += `<text x="${X(e.at)}" y="${at}" class="nlabel">${esc(e.count)}</text>`; } });
    return `<svg class="staff" width="${W}" height="${at + 8 - hi}" viewBox="0 ${hi} ${W} ${at + 8 - hi}" role="img" aria-label="Grand staff, both hands">${s}</svg>`;
  }

  // ---------- strumming: arrows in time ----------
  // strumSeq(items) — items: { at, beats, rest, mute, i, count } | { bar:true }. Down-strokes fall on the beat,
  // up-strokes between (or alternate on every sixteenth when the pattern uses them).
  function strumSeq(items) {
    const ev = items.filter(x => !x.bar), fine = ev.some(e => Math.abs((e.at * 4) % 2 - 1) < 0.01), ppb = fine ? 104 : 60;
    const from = ev.length ? ev[0].at : 0, X = at => 30 + (at - from) * ppb;
    let s = '', last = from;
    items.forEach(x => {
      if (x.bar) { s += `<line x1="${X(last) - ppb * 0.22}" y1="6" x2="${X(last) - ppb * 0.22}" y2="92" class="sl" opacity=".5"/>`; return; }
      last = x.at + x.beats;
      const grid = Math.round((x.at % 1) * 4), down = fine ? grid % 2 === 0 : grid === 0, cx = X(x.at);
      const y1 = down ? 14 : 62, y2 = down ? 62 : 14, d = down ? -1 : 1;
      s += `<g class="strum${x.rest ? ' ghost' : ''}${x.state ? ' n-' + x.state : ''}"${x.i != null ? ` data-i="${x.i}"` : ''}><line x1="${cx}" y1="${y1}" x2="${cx}" y2="${y2}" ${x.mute ? 'stroke-dasharray="4 4"' : ''}/><path d="M${cx - 8} ${y2 + d * 11} L${cx} ${y2} L${cx + 8} ${y2 + d * 11}"/>` +
        (x.mute ? `<text x="${cx}" y="80" class="xo">✕</text>` : '') + `<text x="${cx}" y="${x.mute ? 96 : 84}" class="nlabel">${esc(x.count || '')}</text></g>`;
    });
    const W = Math.round(X(last) + 10);
    return `<svg class="strums" width="${W}" height="100" viewBox="0 0 ${W} 100" role="img" aria-label="Strumming pattern"${asText('strum', {}, items)}>${s}</svg>`;
  }

  // chord('C', 'x32010', '-32-1-') — shape and fingers run string 6 → string 1.
  // shape: x = don't play, 0 = open. fingers: 1 index, 2 middle, 3 ring, 4 pinky; repeated 1s are drawn as a barre.
  function chord(name, shape, fingers) {
    const fr = [...shape].map(c => (c === 'x' ? -1 : parseInt(c, 36)));
    const fg = fingers ? [...fingers] : [];
    const pos = fr.filter(f => f > 0);
    const base = pos.length && Math.max(...pos) > 4 ? Math.min(...pos) : 1;
    const x0 = 24, sw = 20, y0 = 44, fh = 25, rows = 4;
    let s = `<text x="${x0 + 2.5 * sw}" y="15" class="cname">${esc(name)}</text>`;
    for (let i = 0; i < 6; i++) s += `<line x1="${x0 + i * sw}" y1="${y0}" x2="${x0 + i * sw}" y2="${y0 + rows * fh}" class="sl"/>`;
    for (let r = 0; r <= rows; r++) s += `<line x1="${x0}" y1="${y0 + r * fh}" x2="${x0 + 5 * sw}" y2="${y0 + r * fh}" class="sl"/>`;
    if (base === 1) s += `<rect x="${x0 - 1}" y="${y0 - 4}" width="${5 * sw + 2}" height="5" class="hd"/>`;
    else s += `<text x="${x0 + 5 * sw + 12}" y="${y0 + 16}" class="fnum tstart">${base}fr</text>`;
    const barre = fg.map((f, i) => (f === '1' ? i : -1)).filter(i => i >= 0 && fr[i] > 0);
    const isBarre = barre.length > 1 && barre.every(i => fr[i] === fr[barre[0]]);
    if (isBarre) {
      const a = barre[0], b = barre[barre.length - 1], cy = y0 + (fr[a] - base + 0.5) * fh;
      s += `<rect x="${x0 + a * sw - 8}" y="${cy - 8}" width="${(b - a) * sw + 16}" height="16" rx="8" class="hd"/><text x="${x0 + a * sw}" y="${cy + 4}" class="cfing">1</text>`;
    }
    fr.forEach((f, i) => {
      const cx = x0 + i * sw;
      if (f === -1) s += `<text x="${cx}" y="${y0 - 9}" class="xo">×</text>`;
      else if (f === 0) s += `<circle cx="${cx}" cy="${y0 - 13}" r="4.5" class="hd-o"/>`;
      else if (!(isBarre && fg[i] === '1')) {
        const cy = y0 + (f - base + 0.5) * fh;
        s += `<circle cx="${cx}" cy="${cy}" r="8.5" class="hd"/>`;
        if (fg[i] && fg[i] !== '-') s += `<text x="${cx}" y="${cy + 4}" class="cfing">${fg[i]}</text>`;
      }
    });
    const H = y0 + rows * fh + 10;
    return `<svg class="chordbox" width="170" height="${H}" viewBox="0 0 170 ${H}" role="img" aria-label="${esc(name)} chord diagram">${s}</svg>`;
  }

  // ---------- teaching diagrams ----------

  // One hand with its fingers numbered; labels run thumb → pinky. It is a right hand seen from the back, as you see your own. The outline is traced from the 3D hand the app's other pictures are made with
  // (fingers spread, so that the numbers have room). FINGER: tip, bend and knuckle of each finger, thumb first. A left hand is its mirror image.
  const HAND = 'M83.2 204.4C83.3 202.9 84 198.6 84.1 195.4C84.2 192.2 84.5 188.3 84 185.2C83.6 182.1 84 180.9 81.3 176.8C78.6 172.7 72.3 166 67.6 160.6C63 155.2 56.9 148.7 53.5 144.4C50.1 140 50.8 138.5 47.4 134.4C44.1 130.3 36.9 123.8 33.3 119.8C29.7 115.7 28.3 113.3 26 110.1C23.6 106.9 20.6 102.6 19.3 100.3C18 97.9 17.9 97.3 18 96.1C18.1 94.9 18.9 94.3 19.9 93.3C20.8 92.4 22.2 90.9 23.8 90.4C25.4 89.9 27 89.3 29.3 90.2C31.7 91 34.5 92.7 37.7 95.3C40.9 98 45 102.2 48.5 106C52 109.8 56.5 115.6 58.8 118.1C61.1 120.7 61.2 120.5 62.5 121.3C63.8 122 65.1 122.5 66.5 122.8C67.8 123.1 69.2 123.2 70.6 123.1C72.1 122.9 73.9 122.5 75.3 121.9C76.6 121.4 77.7 120.7 78.7 119.7C79.7 118.7 80.6 117.4 81.1 115.8C81.5 114.3 81.7 113.4 81.3 110.3C81 107.1 80 101.4 79.2 97C78.5 92.6 77.5 87.6 76.6 83.8C75.8 80.1 75.1 77.6 74.2 74.5C73.2 71.5 72 69.7 71.1 65.5C70.2 61.3 69.6 54.8 68.8 49.5C67.9 44.1 66.3 37.7 66 33.5C65.6 29.2 66 26.4 66.6 24.2C67.1 22 68.2 21.1 69.3 20.3C70.5 19.5 72.3 19.1 73.7 19.2C75 19.2 76.4 19.7 77.6 20.5C78.7 21.4 79.7 23 80.5 24.4C81.3 25.9 81.7 25.8 82.6 29.3C83.6 32.8 84.8 40.1 86.2 45.5C87.6 50.9 89.6 56.4 91 61.8C92.4 67.2 93.7 74.3 94.7 78C95.6 81.7 95.9 83.2 96.8 84C97.7 84.8 99.5 84.3 100.1 82.6C100.8 81 100.5 77.2 100.6 74.3C100.6 71.4 100.6 68.5 100.4 65.5C100.3 62.5 99.7 60.1 99.7 56.4C99.7 52.8 100.3 47.9 100.5 43.7C100.7 39.5 100.7 35.4 100.8 31.1C100.9 26.9 100.7 21.9 101.2 18.4C101.8 14.8 102.7 11.8 104.1 9.8C105.5 7.9 107.7 6.9 109.6 6.9C111.5 6.8 113.9 7.7 115.4 9.6C116.8 11.5 117.7 15.3 118.2 18.2C118.7 21 118.4 23.9 118.4 26.7C118.5 29.6 118.4 32.1 118.6 35.3C118.7 38.5 119 42.5 119.2 46C119.5 49.5 120.1 52.9 120.2 56.4C120.3 60 119.7 63.5 119.6 67.1C119.5 70.7 119.5 74.8 119.6 77.8C119.7 80.8 119.5 83.4 120 85C120.5 86.5 121.8 88 122.5 87C123.2 86.1 123.6 83.1 124.3 79.2C125.1 75.2 126 68.7 126.9 63.4C127.8 58.1 129 52.9 129.9 47.6C130.8 42.4 131.3 35.4 132.1 31.8C132.8 28.2 133.7 27.4 134.5 26C135.3 24.6 136 24 137 23.4C138 22.9 139.4 22.5 140.7 22.6C142 22.8 143.6 22.5 144.7 24.2C145.9 25.9 147.3 29.2 147.6 32.8C147.9 36.4 147.1 41.5 146.8 45.8C146.4 50.1 145.8 54.2 145.5 58.5C145.1 62.8 145.2 67.9 144.7 71.5C144.1 75.1 142.9 77.4 142.2 80.3C141.5 83.2 140.8 86.9 140.4 88.9C140 90.9 139.6 91.2 140 92.2C140.5 93.2 141.8 96.2 143.1 94.9C144.5 93.7 146.7 88.3 148.3 84.7C150 81.2 151.7 77.9 153.3 73.8C154.9 69.7 156.6 63.2 157.9 60.1C159.2 57.1 159.5 56.5 161 55.3C162.5 54 165.4 52.9 166.9 52.7C168.5 52.6 169.4 53.6 170.2 54.4C171 55.2 171.6 55.7 171.8 57.4C172 59 172.2 60.9 171.6 64.3C170.9 67.8 169.2 73.4 167.8 78C166.5 82.6 165.5 87.4 163.7 91.7C161.9 96 158.8 100.2 157.1 103.8C155.4 107.4 154.2 110 153.4 113.3C152.7 116.6 153.1 120.1 152.8 123.5C152.5 126.9 151.9 130.2 151.4 133.7C150.9 137.1 150.8 139.7 149.7 144.1C148.6 148.5 146.6 154.8 144.8 160.1C143 165.5 140.1 172.4 138.9 176.1C137.6 179.9 137.7 180.5 137.4 182.4C137 184.3 136.7 185.3 136.8 187.7C136.8 190.1 137.4 194 137.5 196.8C137.5 199.6 137.1 203.2 137 204.4';
  const FINGER = [[[23, 93], [40, 114], [60, 136]], [[73, 21], [81, 64], [92, 104]], [[110, 9], [110, 57], [110, 102]], [[141, 25], [136, 70], [127, 111]], [[167, 55], [157, 89], [142, 118]]];
  function hand(title, labels, left) {
    const W = 190, H = 226, X = x => (left ? W - x : x), r = v => Math.round(v * 10) / 10;
    let s = `<path d="${HAND}" class="skin"${left ? ` transform="matrix(-1 0 0 1 ${W} 0)"` : ''}/>`;
    FINGER.forEach(([tip, bend, base], i) => {
      const far = Math.hypot(tip[0] - base[0], tip[1] - base[1]), ux = (tip[0] - base[0]) / far, uy = (tip[1] - base[1]) / far, at = (p, along, across) => `${r(X(p[0] + ux * along - uy * across))} ${r(p[1] + uy * along + ux * across)}`;
      s += `<path d="M${at(bend, 0, -4)} Q${at(bend, 2.5, 0)} ${at(bend, 0, 4)}" class="crease"/>`;                // the skin folds over the joint
      if (i) s += `<path d="M${at(base, 0, -5)} Q${at(base, 4, 0)} ${at(base, 0, 5)}" class="crease"/>`;           // the knuckle
      const [cx, cy] = [r(X(tip[0] - ux * 13)), r(tip[1] - uy * 13)];
      if (labels[i]) s += `<g class="kfing"><circle cx="${cx}" cy="${cy}" r="8.5"/><text x="${cx}" y="${cy + 4}">${labels[i]}</text></g>`;
    });
    s += `<text x="${X(105)}" y="${H - 6}" class="dlabel">${esc(title)}</text>`;
    return `<svg class="diagram" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)} with finger numbers">${s}</svg>`;
  }
  const pianoHands = () => hand('Left hand', ['1', '2', '3', '4', '5'], true) + hand('Right hand', ['1', '2', '3', '4', '5'], false);
  const frettingHand = () => hand('Fretting hand', ['T', '1', '2', '3', '4'], true);
  const pickingHand = () => hand('Picking hand', ['p', 'i', 'm', 'a', ''], false);

  // Labeled acoustic guitar.
  function guitarParts() {
    let s = `<path d="M324 120 C324 76 344 56 378 56 C404 56 414 68 432 66 C452 62 462 40 498 40 C540 40 558 78 558 120 C558 162 540 200 498 200 C462 200 452 178 432 174 C414 172 404 184 378 184 C344 184 324 164 324 120 Z" class="wood"/><circle cx="384" cy="120" r="29" fill="none" stroke="#7a4d24" stroke-width="2.5"/>`;
    s += `<circle cx="384" cy="120" r="24" class="hole"/><rect x="484" y="98" width="11" height="44" rx="2" class="hole"/>`;
    s += `<rect x="96" y="104" width="232" height="32" class="board"/><rect x="22" y="96" width="74" height="48" rx="9" class="wood"/><rect x="94" y="102" width="5" height="36" class="nut"/>`;
    for (let f = 1; f <= 11; f++) s += `<line x1="${98 + f * 20}" y1="104" x2="${98 + f * 20}" y2="136" class="fret"/>`;
    [38, 58, 78].forEach(x => (s += `<circle cx="${x}" cy="90" r="6" class="peg"/><circle cx="${x}" cy="150" r="6" class="peg"/>`));
    for (let i = 0; i < 6; i++) s += `<line x1="40" y1="${107.5 + i * 5}" x2="489" y2="${107.5 + i * 5}" class="string" stroke-width="${0.6 + i * 0.22}"/>`;
    const lab = (t, tx, ty, px, py) => `<line x1="${tx}" y1="${ty + (ty < py ? 5 : -13)}" x2="${px}" y2="${py}" class="lead"/><text x="${tx}" y="${ty}" class="dlabel">${t}</text>`;
    s += lab('Headstock', 40, 30, 50, 100) + lab('Tuning pegs', 78, 196, 78, 156) + lab('Nut', 104, 62, 96, 102) + lab('Frets', 150, 62, 158, 104) +
      lab('Neck & fretboard', 220, 186, 230, 136) + lab('Sound hole', 384, 30, 384, 100) + lab('Bridge', 500, 22, 490, 98) + lab('Body', 470, 222, 470, 190) +
      lab('String 6 (thick, low E)', 300, 222, 300, 133) + lab('String 1 (thin, high E)', 252, 30, 262, 107);
    return `<svg class="diagram" width="570" height="230" viewBox="0 0 570 230" role="img" aria-label="Parts of the guitar">${s}</svg>`;
  }

  // Labeled electric guitar: the body is solid, with pickups under the strings, and the pegs stand in a row.
  function electricParts() {
    let s = `<g transform="matrix(1 0 0 -1 0 240)"><path d="M330 92 C322 74 300 66 292 54 C288 46 298 40 314 42 C350 46 372 52 404 48 C450 42 512 34 540 62 C564 86 562 150 538 178 C512 206 452 192 410 186 C376 182 344 194 318 194 C300 194 294 184 304 176 C320 166 334 160 342 146 Z" class="ebody"/>`;
    s += `<path d="M334 100 C334 84 340 74 356 74 C386 74 410 84 440 92 L446 146 C462 154 492 160 500 172 C496 184 470 182 448 176 C410 168 372 176 344 176 C334 174 340 160 346 146 Z" class="eguard"/>`;
    s += `<rect x="96" y="104" width="242" height="32" class="board"/><path d="M96 104 C90 102 88 96 80 95 L14 89 C2 90 2 104 10 110 C16 116 12 124 18 130 C28 140 46 132 58 138 C72 144 84 138 96 136 Z" class="wood"/><rect x="94" y="102" width="5" height="36" class="nut"/>`;
    for (let f = 1; f <= 11; f++) s += `<line x1="${98 + f * 20}" y1="104" x2="${98 + f * 20}" y2="136" class="fret"/>`;
    for (let i = 0; i < 6; i++) { const x = 84 - i * 12.6, y = 94.5 - i * 1.1; s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 8}" class="tstem" style="stroke-width:3"/><rect x="${x - 4.5}" y="${y - 16}" width="9" height="9" rx="3" class="peg"/><circle cx="${x}" cy="${107.5 + i * 2.4}" r="2.6" class="peg"/>`; }
    [354, 388].forEach(x => (s += `<rect x="${x}" y="98" width="13" height="44" rx="6" class="epick"/>`)); s += `<rect x="424" y="98" width="13" height="44" rx="6" class="epick" transform="rotate(-10 430 120)"/>`;
    s += `<rect x="462" y="99" width="22" height="42" rx="3" class="esteel"/><path d="M466 140 C460 158 430 160 396 164" class="earm"/>`;
    [[452, 156], [474, 164], [494, 172]].forEach(([x, y]) => (s += `<circle cx="${x}" cy="${y}" r="6.5" class="eknob"/>`)); s += `<line x1="424" y1="160" x2="416" y2="168" class="eswitch"/><circle cx="526" cy="158" r="6" class="esteel"/><circle cx="526" cy="158" r="2.4" class="hole"/></g>`;
    for (let i = 0; i < 6; i++) s += `<path d="M${84 - i * 12.6} ${132.5 - i * 2.4} L96 ${132.5 - i * 5} L472 ${132.5 - i * 5}" class="string" fill="none" stroke-width="${1.7 - i * 0.22}"/>`;      // the thickest string goes to the peg nearest the nut
    const lab = (t, tx, ty, px, py) => `<line x1="${tx}" y1="${ty + (ty < py ? 5 : -13)}" x2="${px}" y2="${py}" class="lead"/><text x="${tx}" y="${ty}" class="dlabel">${t}</text>`;
    s += lab('Headstock', 44, 62, 44, 106) + lab('Tuning pegs', 50, 200, 50, 165) + lab('Nut', 104, 62, 96, 102) + lab('Frets', 150, 62, 158, 104) + lab('Neck & fretboard', 210, 186, 220, 136) + lab('Pickups', 392, 230, 394, 142) +
      lab('Pickup selector', 372, 22, 416, 70) + lab('Volume', 452, 22, 452, 77) + lab('Tone', 498, 34, 492, 60) + lab('Bridge', 474, 230, 474, 141) + lab('Tremolo arm', 270, 34, 398, 74) + lab('Cable goes in here', 566, 48, 530, 77) + lab('Body', 556, 216, 538, 168) +
      lab('String 6 (thick, low E)', 262, 226, 262, 134) + lab('String 1 (thin, high E)', 232, 80, 250, 106);
    return `<svg class="diagram" width="620" height="236" viewBox="0 0 620 236" role="img" aria-label="Parts of the electric guitar">${s}</svg>`;
  }

  // Note-length chart: how each value divides four beats.
  function durations() {
    const rows = [['Whole', 1], ['Half', 2], ['Quarter', 4], ['Eighth', 8]], x0 = 86, w = 320;
    let s = '';
    for (let b = 0; b < 4; b++) s += `<text x="${x0 + (b + 0.5) * (w / 4)}" y="14" class="dlabel">beat ${b + 1}</text>`;
    rows.forEach(([name, n], r) => {
      const y = 24 + r * 34;
      s += `<text x="${x0 - 10}" y="${y + 18}" class="dlabel tend">${name}</text>`;
      for (let k = 0; k < n; k++) s += `<rect x="${x0 + k * (w / n) + 1.5}" y="${y}" width="${w / n - 3}" height="26" rx="5" class="blk b${r}"/>`;
    });
    return `<svg class="diagram" width="${x0 + w + 6}" height="164" viewBox="0 0 ${x0 + w + 6} 164" role="img" aria-label="Note lengths compared">${s}</svg>`;
  }

  // Circle of fifths: major keys outside, relative minors inside, number of sharps/flats on the rim.
  function circle() {
    const maj = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯/G♭', 'D♭', 'A♭', 'E♭', 'B♭', 'F'];
    const min = ['Am', 'Em', 'Bm', 'F♯m', 'C♯m', 'G♯m', 'E♭m', 'B♭m', 'Fm', 'Cm', 'Gm', 'Dm'];
    const sig = ['0', '1♯', '2♯', '3♯', '4♯', '5♯', '6', '5♭', '4♭', '3♭', '2♭', '1♭'];
    const c = 170;
    let s = `<circle cx="${c}" cy="${c}" r="128" class="ring"/><circle cx="${c}" cy="${c}" r="90" class="ring"/><circle cx="${c}" cy="${c}" r="54" class="ring"/>`;
    for (let i = 0; i < 12; i++) {
      const a = (i * 30 - 90) * Math.PI / 180, b = ((i + 0.5) * 30 - 90) * Math.PI / 180;
      const P = r => [c + r * Math.cos(a), c + r * Math.sin(a) + 5];
      s += `<line x1="${c + 54 * Math.cos(b)}" y1="${c + 54 * Math.sin(b)}" x2="${c + 128 * Math.cos(b)}" y2="${c + 128 * Math.sin(b)}" class="lead"/>`;
      s += `<text x="${P(109)[0]}" y="${P(109)[1]}" class="cmaj">${maj[i]}</text><text x="${P(72)[0]}" y="${P(72)[1]}" class="dlabel">${min[i]}</text><text x="${P(148)[0]}" y="${P(148)[1]}" class="csig">${sig[i]}</text>`;
    }
    s += `<text x="${c}" y="${c - 4}" class="dlabel">major outside</text><text x="${c}" y="${c + 12}" class="dlabel">minor inside</text>`;
    return `<svg class="diagram" width="340" height="340" viewBox="0 0 340 340" role="img" aria-label="Circle of fifths">${s}</svg>`;
  }

  // Strumming pattern, e.g. strum('D.DU.UDU'): 8 eighth-note slots; '.' = swing past without hitting.
  function strum(pattern) {
    const counts = ['1', '&', '2', '&', '3', '&', '4', '&'], gap = 44;
    let s = '';
    [...pattern].forEach((c, i) => {
      const x = 26 + i * gap, down = i % 2 === 0, hit = c !== '.';
      const y1 = down ? 12 : 62, y2 = down ? 62 : 12, d = down ? -1 : 1;
      s += `<g class="${hit ? 'arrow' : 'arrow ghost'}"><line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}"/><path d="M${x - 8} ${y2 + d * 11} L${x} ${y2} L${x + 8} ${y2 + d * 11}"/></g>`;
      s += `<text x="${x}" y="88" class="${hit ? 'cmaj' : 'dlabel'}">${counts[i]}</text>`;
    });
    return `<svg class="diagram" width="${gap * 8 + 8}" height="96" viewBox="0 0 ${gap * 8 + 8} 96" role="img" aria-label="Strumming pattern ${esc(pattern)}">${s}</svg>`;
  }

  // The grand staff as one ladder: bass staff, middle C, treble staff.
  function grand() {
    const from = 18, to = 38, gap = 27, x0 = 64, W = x0 + (to - from + 1) * gap + 10;
    const y = st => 100 - (st - 28) * 5;
    let s = '';
    [30, 32, 34, 36, 38, 18, 20, 22, 24, 26].forEach(st => (s += `<line x1="2" y1="${y(st)}" x2="${W - 2}" y2="${y(st)}" class="sl"/>`));
    const t0 = y(38), t1 = y(18), mid = (t0 + t1) / 2; s += `<path d="M9 ${t0} C0 ${t0 + 14} 11 ${mid - 16} 1 ${mid} C11 ${mid + 16} 0 ${t1 - 14} 9 ${t1}" class="sl" fill="none" stroke-width="2.5"/>`;      // the brace
    s += `<text x="12" y="${y(30) + 6}" class="clef" font-size="72">𝄞</text><text x="13" y="${y(18) - 3}" class="clef" font-size="62">𝄢</text>`;
    for (let st = from; st <= to; st++) {
      const cx = x0 + (st - from) * gap, mid = st === 28;
      s += `<g class="note ${mid ? 'n-cur' : ''}">${mid ? `<line x1="${cx - 12}" y1="${y(st)}" x2="${cx + 12}" y2="${y(st)}" class="sl"/>` : ''}<ellipse cx="${cx}" cy="${y(st)}" rx="6.4" ry="4.5" transform="rotate(-20 ${cx} ${y(st)})" class="hd-o"/><text x="${cx}" y="178" class="nlabel">${M.stepName(st)[0]}</text></g>`;
    }
    s += `<text x="${x0 + 10 * gap}" y="194" class="nlabel">Middle C</text><text x="${x0 + 4 * gap}" y="194" class="nlabel">← bass clef · left hand</text><text x="${x0 + 16.5 * gap}" y="194" class="nlabel">treble clef · right hand →</text>`;
    return `<svg class="staff" width="${W}" height="200" viewBox="0 0 ${W} 200" role="img" aria-label="Grand staff from low G to high F">${s}</svg>`;
  }

  // A system of several staves lined up in time — a page of score.
  //   o: { staves: [{ label, clef, keySig, ev: [events], ev2: [second voice] }], from, to, barLen, ppb, time, zones, firstBar }
  //   event: { at, dur, spelled | rest, tied, ferm, dyn, above, i }   (as produced by C.seq, plus markings)
  function system(o) {
    const BOT = BOTTOM, KOFF = { treble: 0, bass: -14, alto: -7, tenor: -7 }, SH = [38, 35, 39, 36, 33, 37, 34], FL = [34, 37, 33, 36, 32, 35, 31];
    const beamBy = o.beam || (/\/8$/.test(o.time || '') ? 1.5 : 1), wideBy = o.time === '2/4' ? 2 : null;
    const GAP = 96, LEFT = o.left != null ? o.left : 92, ppb = o.ppb || 60, maxKs = Math.max(0, ...o.staves.map(t => Math.abs(t.keySig || 0)));
    const x0 = LEFT + 40 + maxKs * 10 + (maxKs ? 6 : 0) + (o.time ? 30 : 0), X = at => x0 + 18 + (at - o.from) * ppb, W = Math.round(X(o.to) + 4), H = 40 + o.staves.length * GAP;
    let s = '';
    // Instruments of one family that stand together are joined by a bracket, and their bar lines run through.
    const kin = t => (/violin|viola|cello|double bass|contrabass/i.test(t.label || '') ? 1 : /piccolo|flute|oboe|cor anglais|english horn|clarinet|bassoon/i.test(t.label || '') ? 2 : /horn|trumpet|trombone|tuba/i.test(t.label || '') ? 3 : 0), topOf = k => 34 + k * GAP;
    for (let k = 0, m; k < o.staves.length; k = m) { for (m = k + 1; m < o.staves.length && kin(o.staves[k]) && kin(o.staves[m]) === kin(o.staves[k]); m++);
      if (m - k < 2) continue;
      s += `<path d="M${LEFT + 5} ${topOf(k) - 6} L${LEFT - 2} ${topOf(k) - 2} L${LEFT - 2} ${topOf(m - 1) + 42} L${LEFT + 5} ${topOf(m - 1) + 46}" class="sl" fill="none" stroke-width="3"/>`;
      for (let b = (Math.floor(o.from / o.barLen + 1e-6) + 1) * o.barLen; b < o.to + 1e-6; b += o.barLen) for (let q = k; q < m - 1; q++) s += `<line x1="${X(b) - 14}" y1="${topOf(q) + 40}" x2="${X(b) - 14}" y2="${topOf(q + 1)}" class="sl"/>`; }
    o.staves.forEach((t, k) => {
      const S = { top: 34 + k * GAP, bottom: BOT[t.clef] || 30, ks: t.keySig || 0, prev: null }, yOf = st => S.top + 40 - (st - S.bottom) * 5;
      const mark = new Map(), ns = [...(t.ev || []), ...(t.ev2 || [])].filter(e => !e.rest).sort((a, b) => a.at - b.at);
      signs(ns.map(e => ({ p: M.parse(e.spelled), bar: Math.floor(e.at / o.barLen + 1e-6), tied: e.tied })), S.ks).forEach((m, k) => mark.set(ns[k], m));
      s += `<text x="${LEFT - 6}" y="${S.top + 24}" class="slabel" text-anchor="end">${esc(t.label || '')}</text>`;
      for (let l = 0; l < 5; l++) s += `<line x1="${LEFT}" y1="${S.top + l * 10}" x2="${W - 2}" y2="${S.top + l * 10}" class="sl"/>`;
      s += isC(t.clef) ? cClef(LEFT + 5, cLine(t.clef, S.top))
        : t.clef === 'bass' ? `<text x="${LEFT + 4}" y="${S.top + 37}" class="clef" font-size="62">𝄢</text>` : `<text x="${LEFT + 3}" y="${S.top + 46}" class="clef" font-size="72">𝄞</text>`;
      let kx = LEFT + 40;
      for (let i = 0; i < Math.abs(S.ks); i++) { let st = (S.ks > 0 ? SH : FL)[i] + (t.clef === 'tenor' && S.ks > 0 ? -14 : KOFF[t.clef] || 0); if (t.clef === 'tenor' && st < 24) st += 7;
        s += `<text x="${kx}" y="${yOf(st) + 5}" class="acc">${S.ks > 0 ? '♯' : '♭'}</text>`; kx += 10; }
      if (o.time) { const [a, b] = o.time.split('/'), tx = LEFT + 40 + maxKs * 10 + (maxKs ? 6 : 0) + 9; s += `<text x="${tx}" y="${S.top + 19}" class="tsig">${a}</text><text x="${tx}" y="${S.top + 39}" class="tsig">${b}</text>`; }
      for (let b = (Math.floor(o.from / o.barLen + 1e-6) + 1) * o.barLen; b < o.to + 1e-6; b += o.barLen) s += `<line x1="${X(b) - 14}" y1="${S.top}" x2="${X(b) - 14}" y2="${S.top + 40}" class="sl"/>`;
      const put = (e, dir) => {
        const whole = e.rest && Math.abs(e.beats - o.barLen) < 1e-6, cx = +X(e.at + (whole ? o.barLen / 2 - 0.25 : 0)).toFixed(1), base = whole ? 'w' : (e.dur || 'q')[0], idx = e.i != null ? ` data-i="${e.i}"` : '';
        let g = `<g class="note${e.rest ? ' rest' : ''}"${idx}>`;
        if (e.rest) {
          const ry = S.top + (dir === 1 ? -12 : dir === -1 ? 12 : 0);
          if (base === 'w') g += `<rect x="${cx - 7}" y="${ry + 10}" width="14" height="5" class="hd"/>`;
          else if (base === 'h') g += `<rect x="${cx - 7}" y="${ry + 15}" width="14" height="5" class="hd"/>`;
          else if (base === 'q') g += `<path d="M${cx - 3} ${ry + 7} l6 8 l-6 7 l6 8 q-8 -3 -5 5" class="flag"/>`;
          else { g += `<circle cx="${cx - 2}" cy="${ry + 13}" r="2.6" class="hd"/><path d="M${cx - 2} ${ry + 15} q5 1 7 -3 l-5 20" class="flag"/>`;
            if (base === 's') g += `<circle cx="${cx - 4}" cy="${ry + 21}" r="2.6" class="hd"/><path d="M${cx - 4} ${ry + 23} q5 1 6 -2" class="flag"/>`; }
          if (e.ferm) g += fermata(cx, S.top - 4);
          return g + '</g>';
        }
        const p = M.parse(e.spelled), y = yOf(p.step), hollow = base === 'w' || base === 'h', up = dir ? dir === 1 : p.step < S.bottom + 4;
        for (let l = S.bottom - 2; l >= p.step; l -= 2) g += `<line x1="${cx - 11}" y1="${yOf(l)}" x2="${cx + 11}" y2="${yOf(l)}" class="sl"/>`;
        for (let l = S.bottom + 10; l <= p.step; l += 2) g += `<line x1="${cx - 11}" y1="${yOf(l)}" x2="${cx + 11}" y2="${yOf(l)}" class="sl"/>`;
        if (mark.get(e)) g += `<text x="${cx - 18}" y="${y + 5}" class="acc">${mark.get(e)}</text>`;
        g += `<ellipse cx="${cx}" cy="${y}" rx="6.4" ry="4.5" transform="rotate(-20 ${cx} ${y})" class="${hollow ? 'hd-o' : 'hd'}"/>`;
        if ((e.dur || '').includes('.')) g += `<circle cx="${cx + 11.5}" cy="${y - ((p.step - S.bottom) % 2 === 0 ? 5 : 0)}" r="1.9" class="hd"/>`;
        if (e.tied && S.prev) g += `<path d="M${S.prev.cx + 7} ${S.prev.y + 7} Q ${(S.prev.cx + cx) / 2} ${Math.max(S.prev.y, y) + 17} ${cx - 7} ${y + 7}" class="tie"/>`;
        S.prev = { cx, y };
        let tipY = Math.min(y - 8, S.top - 4);
        if (base !== 'w') { const grp = e._grp, u = grp ? grp.up : up, sx = u ? cx + 5.9 : cx - 5.9, y2 = grp ? grp.by : u ? y - 30 : y + 30, d = u ? 1 : -1;
          g += `<line x1="${sx}" y1="${y}" x2="${sx}" y2="${y2}" class="stem"/>`;
          if (u) tipY = Math.min(tipY, y2 - 3);
          if (grp) grp.stems.push({ sx, n: FLAGS[base] });
          else for (let f = 0; f < (FLAGS[base] || 0); f++) g += `<path d="M${sx} ${y2 + d * f * 7} c 1 ${8 * d}, 10 ${9 * d}, 7 ${19 * d}" class="flag"/>`; }
        if (tupN(e.dur || '')) { g += `<text x="${cx}" y="${tipY - 2}" class="trip">${tupN(e.dur)}</text>`; tipY -= 11; }
        if (e.ferm) { g += fermata(cx, tipY); tipY -= 14; }
        if (e.above) g += `<text x="${cx}" y="${tipY}" class="ann">${esc(e.above)}</text>`;
        if (e.dyn) g += `<text x="${cx}" y="${S.top + 62}" class="dyn">${esc(e.dyn)}</text>`;
        return g + '</g>';
      };
      const stepOf = e => M.parse(e.spelled).step;
      const groups = [...beamGroups(t.ev || [], beamBy, stepOf, yOf, S.bottom, t.ev2 ? true : null, wideBy), ...beamGroups(t.ev2 || [], beamBy, stepOf, yOf, S.bottom, t.ev2 ? false : null, wideBy)];
      (t.ev || []).forEach(e => (s += put(e, t.ev2 ? 1 : 0)));
      (t.ev2 || []).forEach(e => (s += put(e, -1)));
      s += drawBeams(groups);
    });
    const y1 = 34, y2 = 34 + (o.staves.length - 1) * GAP + 40, first = Math.floor(o.from / o.barLen + 1e-6);
    s += `<line x1="${LEFT}" y1="${y1}" x2="${LEFT}" y2="${y2}" class="sl" stroke-width="3"/><line x1="${W - 2}" y1="${y1}" x2="${W - 2}" y2="${y2}" class="sl"/>`;
    for (let b = o.from, n = 0; b < o.to - 1e-6; b += o.barLen, n++) {
      const xa = n ? X(b) - 14 : LEFT, xb = Math.min(W - 2, X(b + o.barLen) - 14);
      s += `<text x="${xa + 4}" y="22" class="barnum">${(o.firstBar || 1) + first + n}</text>`;
      if (o.zones === true || o.zones === 'bar') s += `<rect class="barzone" data-bar="${n}" x="${xa}" y="${y1 - 8}" width="${xb - xa}" height="${y2 - y1 + 16}"/>`;
    }
    if (o.zones === 'staff') o.staves.forEach((t, k) => (s += `<rect class="barzone" data-staff="${k}" x="2" y="${34 + k * GAP - 14}" width="${W - 4}" height="68"/>`));
    s += `<line class="scursor" x1="0" y1="${y1 - 6}" x2="0" y2="${y2 + 6}" data-x0="${X(o.from)}" data-ppb="${ppb}" visibility="hidden"/>`;
    return `<svg class="staff system" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score with ${o.staves.length} staves">${s}</svg>`;
  }
  return { staff, carry, between, redraw, inWords, grandStaff, system, strumSeq, keyboard, fretboard, tab, tabSeq, staffTab, guitarStaff, chord, pianoHands, frettingHand, pickingHand, guitarParts, electricParts, durations, circle, strum, grand };
})();
