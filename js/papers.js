// Test papers: what was asked in a test, and how each question was answered. The last few are kept with the learner's progress, so
// that they, and their teacher, can go over them afterwards. Only plain text and short codes are saved, never page code, and all
// of it is checked and escaped again when it is shown: a teacher's page must be safe whatever a student's saved progress contains.
//   progress.papers = [{ d: date, id: lesson, pct, left: listening questions left out, k: a few letters that tell it from any other, q: [question, …] }]
//   progress.open   = the same for a test that is going on or was broken off, in a school: { d, id, k, n: how many questions it has, q }.
//                     When another test is begun, it joins the others; it has no pct.
//   a question:  q its words · s its score, 0 to 1 · p the music shown (see redraw in render.js) · h the sound played
//                a the answer given · r the right answer, if that was another · c the pictures of both, if the choices were pictures
//                m notes missed and what came instead · n remarks (how much of a rhythm was on the beat, for instance)
const PAPERS = (() => {
  const KEEP = 30, BROKEN = 10, BIGGEST = 20000;            // tests kept for each learner, finished and not (one takes about 800 bytes); anything longer is no real test
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const real = v => typeof v === 'number' && Number.isFinite(v), num = (v, d = 0) => (real(v) ? Math.round(v) : d), cut = (s, n) => [...s].slice(0, n).join('');

  // ---------- keeping a test ----------
  // The words in a piece of lesson text, without its tags and drawings.
  function words(html) {
    const t = document.createElement('template');
    t.innerHTML = String(html == null ? '' : html).replace(/<(br|div|p|li)\b/g, ' <$1');
    t.content.querySelectorAll('svg, button').forEach(x => x.remove());
    return cut(t.content.textContent.replace(/\s+/g, ' ').trim(), 240);
  }
  // The sound of a listening question:   n;0.95;60 62 60+64+67    notes and chords, and the seconds between them
  //                                      n;1.15;60 60.35 60+60.35   a note between two keys, in a question about tuning (hundredths of a half step)
  //                                      l;84;60,0,1,0.42 …       a phrase: note, beat, length, loudness (f: a click behind it)
  //                                      l;84;flute 72,0,1,0.42 … the notes after an instrument's name are played by it
  const short = x => +(+x).toFixed(3), keys = n => [].concat(n).join('+');
  const soundText = a => (a.line ? `l;${a.bpm};` + a.line.map((n, i) => (n.by && (!i || a.line[i - 1].by !== n.by) ? n.by + ' ' : '') + [keys(n.midi), short(n.at), short(n.len), short(n.vol == null ? 0.4 : n.vol), ...(n.fixed ? ['f'] : [])].join()).join(' ') : `n;${a.gap || 0.7};` + a.notes.map(keys).join(' '));
  // Called when a question is finished and still on the page: adds the music it showed to its result.
  function look(r, box) {
    const lines = (el, not) => [...el.querySelectorAll('svg[data-m]')].filter(s => !not || !s.closest(not)).map(s => s.dataset.m);
    if (r.music) { const t = document.createElement('template'); t.innerHTML = r.music; r.shown = lines(t.content); }      // (an exercise that shows one thing after another says itself what it showed)
    else r.shown = lines(box, '.choices, .fb, .figs, #diagram');
    if (r.kind === 'mc') r.pics = [r.k, r.right].map(k => lines(box.querySelector(`.choice[data-k="${+k}"]`) || document.createElement('i'))[0] || '');
    else r.verb = box.querySelector('#nbtns, #pstaff') ? 'answered' : 'played';
  }
  // Puts what went wrong next to each note played: ! missed or wrong, ? nearly (`notes` has one score for each note that sounds).
  function marked(lines, notes) {
    const sounds = w => w && !/^[|%r]/.test(w) && !w.includes('~'), split = lines.map(l => { const at = l.lastIndexOf(';') + 1; return [l.slice(0, at), l.slice(at).split(' ')]; });
    if (!notes || split.reduce((n, [, ws]) => n + ws.filter(sounds).length, 0) !== notes.length) return lines;
    let k = 0;
    return split.map(([head, ws]) => head + ws.map(w => { if (!sounds(w)) return w; const v = notes[k++] || 0; return w + (v >= 1 ? '' : v >= 0.3 ? '?' : '!'); }).join(' '));
  }
  function question(r) {
    const o = { q: words(r.label), s: Math.round(r.score * 100) / 100 }, shown = marked(r.shown || [], r.notes);
    if (shown.length && shown.join('').length <= 4000) o.p = shown;          // (a whole page of guitar music takes about 2,000)
    if (r.kind === 'mc') {
      o.a = words(r.chosen);
      if (r.score < 1) o.r = words(r.correct);
      if (r.audio) o.h = soundText(r.audio);
      if (r.pics && r.pics.some(Boolean)) o.c = r.score < 1 ? r.pics : r.pics.slice(0, 1);
    } else {
      const seen = {}, say = m => (m.text ? words(m.text).replace(/^\d+% \((.*)\)$/, '$1').replace(/^\d+%: /, '') : `${m.want} (${r.verb} ${m.got})`);      // (the score is shown anyway)
      r.misses.forEach(m => { const k = say(m); seen[k] = { n: (seen[k] ? seen[k].n : 0) + 1, text: !!m.text }; });
      const list = text => Object.keys(seen).filter(k => seen[k].text === text).slice(0, 12).map(k => k + (seen[k].n > 1 ? ` ×${seen[k].n}` : ''));
      if (list(false).length) o.m = list(false);
      if (list(true).length) o.n = list(true);
    }
    return o;
  }
  // The newest 30 finished tests, and the newest 10 that were broken off. (Counted apart, because a school's server looks for the last
  // 30 finished ones: see note_save in classroom.py.)
  const add = (s, paper) => { let done = KEEP, broken = BROKEN; s.papers = [...(Array.isArray(s.papers) ? s.papers : []), paper].reduceRight((out, p) => ((p && real(p.pct) ? done-- : broken--) > 0 ? [p, ...out] : out), []); };
  // Adds a finished test to the learner's progress `s` (test: { d, id, pct, left }), and lets go of the oldest.
  // (It keeps the letters it had while it was going on, so that a teacher's page knows it for the same test.)
  const save = (s, test, results) => { const was = s.open && s.open.id === test.id ? s.open : null; if (was) delete s.open; add(s, { ...test, k: (was && was.k) || Math.random().toString(36).slice(2, 7), q: results.map(question) }); };
  // Keeps a test that is going on, as far as it has got (test: { d, id, k, n }).
  const going = (s, test, results) => { if (s.open && s.open.k !== test.k) add(s, s.open); s.open = { ...test, q: results.map(question) }; };

  // ---------- showing them ----------
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = d => { const m = typeof d === 'string' && /^\d{4}-(\d\d)-(\d\d)$/.exec(d); return m && MON[m[1] - 1] ? `${+m[2]} ${MON[m[1] - 1]}${d.slice(0, 4) === TUTOR.today().slice(0, 4) ? '' : ' ' + d.slice(0, 4)}` : ''; };
  const str = v => (typeof v === 'string' ? esc(cut(v, 300)) : ''), list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
  // A button that plays what the learner heard. No button if it holds more, lasts longer or would be louder than the app's own
  // questions ever do (50 notes or chords, 4 notes at once, 15 seconds): a tampered save must not be able to hurt a teacher's ears.
  function hear(text) {
    const m = /^([nl]);(\d{1,3}(?:\.\d{1,3})?);([\d.,+a-z ]{1,1500})$/.exec(typeof text === 'string' ? text : ''), words = m ? m[3].split(' ') : [], line = [];
    const notes = t => (/^\d{2,3}(\.\d{1,2})?(\+\d{2,3}(\.\d{1,2})?){0,3}$/.test(t) ? t.split('+').map(Number) : [0]), fine = ns => ns.every(n => n >= 20 && n <= 110);
    const button = data => `<button type="button" class="btn ghost small hear" ${data}>🔊 Hear it</button>`;
    if (!m || words.length > 60) return '';
    if (m[1] === 'n') return words.length <= 24 && words.map(notes).every(fine) && words.length * +m[2] <= 20 ? button(`data-play="${words.map(t => notes(t).join(',')).join(' ')}" data-gap="${Math.min(2, Math.max(0.2, +m[2]))}"`) : '';
    const bpm = Math.min(240, Math.max(30, +m[2]));
    let by;                                                 // the instrument named last
    for (const t of words) {
      if (/^[a-z]{2,}$/.test(t)) { if (!Sound.players.includes(t)) return ''; by = t; continue; }
      const [n, at, len, vol, f] = t.split(','), ns = notes(n), v = [at, len, vol].map(Number);
      if (!fine(ns) || !v.every(x => x >= 0) || !v[2] || (v[0] + v[1]) * 60 / bpm > 20 || (f && f !== 'f')) return '';
      line.push({ midi: ns.length > 1 ? ns : ns[0], at: v[0], len: v[1], vol: Math.min(0.7, v[2]), ...(f ? { fixed: true, voice: 'piano' } : by ? { by } : {}) });
    }
    // How much sounds at once when note `a` begins. Notes ring on (on a xylophone for more than a second) and take a tenth of a second
    // to fade; the notes of a chord are played at half their loudness. The app's own questions reach 3.7.
    const sec = 60 / bpm, loud = b => b.vol * (Array.isArray(b.midi) ? b.midi.length / 2 : 1), until = b => b.at * sec + Math.max(b.len * sec, Sound.rings(b.by || 'guitar')) + 0.1;
    const crowd = a => line.reduce((sum, b) => sum + (b.at <= a.at && until(b) > a.at * sec ? loud(b) : 0), 0);
    return line.length && line.length <= 60 && line.every(a => crowd(a) <= 4) ? button(`data-line="${esc(JSON.stringify(line))}" data-bpm="${bpm}"`) : '';
  }
  function row(x, n) {
    if (!x || typeof x !== 'object') return '';
    const v = Math.max(0, Math.min(1, real(x.s) ? x.s : 0)), chosen = typeof x.a === 'string', [cls, sign, say] = v >= 0.9 ? ['ok', '✓', 'Right'] : v >= 0.7 ? ['mid', '~', 'Nearly'] : ['no', '✗', 'Wrong'];
    const pic = c => (typeof c === 'string' ? R.redraw(c) : ''), [mine, best] = list(x.c, 2).map(pic), wide = h => (h ? `<div class="scroll">${h}</div>` : '');
    const lines = a => list(a, 12).map(str).filter(Boolean);
    return `<li class="${cls}${v > 0.995 ? ' clean' : ''}"><span class="pmark" role="img" aria-label="${say}">${sign}</span><div><p>${n}. ${str(x.q)}${chosen ? '' : ` <b>${Math.round(v * 100)}%</b>`} ${hear(x.h)}</p>${list(x.p, 40).map(c => wide(pic(c))).join('')}${
      chosen ? `<p>Answered: <b>${str(x.a)}</b>${v < 1 && !mine ? `. Right answer: <b>${str(x.r)}</b>` : ''}</p>${wide(mine)}${v < 1 && mine ? `<p>Right answer: <b>${str(x.r)}</b></p>${wide(best)}` : ''}` : ''}${
      lines(x.m).length ? `<p>Missed: ${lines(x.m).join('; ')}</p>` : ''}${lines(x.n).map(t => `<p>${t}</p>`).join('')}</div></li>`;
  }
  // Lists the kept tests of whoever ACCOUNT.current() is in `el`, newest first (a teacher's page does it for a student with
  // ACCOUNT.viewAs). The questions of a test are drawn when it is opened.
  //   ctx: { lessons, tracks, grade }, and optionally track: only that course · now: the lesson whose test is going on at this moment
  // Drawn again in the same place, it leaves open what was open: a teacher's page does that while a test is going on.
  function draw(el, ctx) {
    let s; try { s = JSON.parse(DB.getItem(ACCOUNT.key()) || '{}') || {}; } catch (e) { s = {}; }
    const lesson = t => ctx.lessons.find(l => l.id === t.id), sound = t => { try { return t && Array.isArray(t.q) && day(t.d) && JSON.stringify(t).length < BIGGEST; } catch (e) { return false; } };
    const all = [...(Array.isArray(s.papers) ? s.papers.slice(-2 * KEEP) : []), s.open].filter(sound).map((t, k) => ({ t, k, L: lesson(t) })).filter(({ L }) => L && ctx.tracks[L.track] && (!ctx.track || L.track === ctx.track))
      .sort((a, b) => (a.t.d < b.t.d ? 1 : a.t.d > b.t.d ? -1 : b.k - a.k)).slice(0, KEEP);
    if (!all.length) { el.innerHTML = `<p class="muted">No tests to look at yet. The questions of the last ${KEEP} tests are kept here, with the answers given.${list(s.history, 1).length ? ' Tests taken before this was added have only a grade.' : ''}</p>`; return; }
    const open = new Set([...el.querySelectorAll('.paper[open]')].map(d => d.dataset.k).filter(Boolean)), slips = !!el.querySelector('.chk input:checked');
    const grade = t => { const pct = Math.max(0, Math.min(100, num(t.pct))), g = ctx.grade(pct); return `<span class="badge g${g}">${g} · ${pct}%</span>`; };
    const about = t => (real(t.pct) ? (num(t.left) > 0 ? ` · ${num(t.left)} listening question${num(t.left) === 1 ? '' : 's'} left out` : '') : ` · ${list(t.q, 60).length} of ${Math.max(list(t.q, 60).length, num(t.n))} questions answered`);
    el.innerHTML = `<p class="muted small">Newest first. ✓ right, ~ nearly, ✗ wrong. Under music that was played, ✗ is a note that was missed or wrong, and ~ is one that was early, late, out of tune, or right at the second try.</p>
      <p class="noprint"><label class="chk"><input type="checkbox" ${slips ? 'checked' : ''}> Show only what went wrong</label></p>${all.map(({ t, L }) => `<details class="paper" data-k="${str(t.k)}"><summary>${real(t.pct) ? grade(t) : `<span class="badge">${ctx.now === t.id && t === s.open ? 'In progress' : 'Unfinished'}</span>`} <b>${L.title}</b> <span class="muted small">${ctx.tracks[L.track].name} · ${day(t.d)}${about(t)}</span></summary><ol></ol></details>`).join('')}`;
    const only = el.querySelector('input');
    only.onchange = () => el.classList.toggle('slips', only.checked);
    el.classList.toggle('slips', slips);
    const fill = (d, t) => {
      const ol = d.lastElementChild;
      if (ol.firstChild) return;
      ol.innerHTML = list(t.q, 60).map((x, n) => row(x, n + 1)).join('');
      if (!ol.querySelector('li:not(.clean)')) ol.insertAdjacentHTML('beforeend', `<li class="none">Nothing went wrong in this test${real(t.pct) ? '' : ' so far'}.</li>`);
    };
    el.querySelectorAll('.paper').forEach((d, k) => {
      d.ontoggle = () => { if (d.open) fill(d, all[k].t); };
      if (open.has(d.dataset.k)) { d.open = true; fill(d, all[k].t); }
    });
  }
  return { KEEP, look, save, going, draw };
})();
