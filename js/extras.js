// Extra screens: the progress page (charts) and backing up / restoring a profile's progress.
const EXTRAS = (() => {
  const $ = (q, el) => (el || document).querySelector(q);
  const data = () => { try { return JSON.parse(DB.getItem(ACCOUNT.key()) || '{}'); } catch (e) { return {}; } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Saved progress is shown to teachers, so anything read from it is forced to a plain number before it goes on a page:
  // a crafted save (a "score" that is really HTML) must not be able to run in a teacher's browser.
  const obj = v => (v && typeof v === 'object' ? v : {});
  const num = (v, d = 0) => { const n = typeof v === 'number' || typeof v === 'string' ? +v : NaN; return Number.isFinite(n) ? Math.round(n) : d; };

  // ---------- charts ----------
  // One measure per chart, one series each; hover (or focus) a mark for its value, and every chart has a table view.
  function chart(el, o) {
    const pts = o.points, W = 680, H = 210, L = 38, Rm = 12, T = 12, B = 28, pw = W - L - Rm, ph = H - T - B;
    if (!pts.length) { el.innerHTML = `<p class="muted">${o.empty}</p>`; return; }
    const max = o.max || Math.max(o.minMax || 1, ...pts.map(p => p.y)), ticks = o.ticks || [0, max / 2, max];
    const y = v => T + ph - (Math.min(v, max) / max) * ph, slot = pw / pts.length, x = i => L + slot * (i + 0.5);
    const every = Math.ceil(pts.length / 8);
    let g = ticks.map(t => `<line class="cgrid" x1="${L}" x2="${W - Rm}" y1="${y(t)}" y2="${y(t)}"/><text class="cax" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t)}${o.unit || ''}</text>`).join('');
    (o.refs || []).forEach(r => { g += `<line class="cref" x1="${L}" x2="${W - Rm}" y1="${y(r.y)}" y2="${y(r.y)}"/><text class="cax" x="${W - Rm - 2}" y="${y(r.y) - 4}" text-anchor="end">${r.label}</text>`; });
    pts.forEach((p, i) => { if (i % every === 0) g += `<text class="cax" x="${x(i)}" y="${H - 8}" text-anchor="middle">${p.x}</text>`; });
    if (o.type === 'bar') {
      const bw = Math.max(3, Math.min(26, slot - 2));
      pts.forEach((p, i) => { if (p.y <= 0) return; const h = Math.max(2, T + ph - y(p.y)), r = Math.min(4, bw / 2, h);
        g += `<path class="cbar" d="M${x(i) - bw / 2},${T + ph} v${-(h - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${h - r} z"/>`; });
    } else {
      if (pts.length > 1) g += `<polyline class="cline" points="${pts.map((p, i) => `${x(i)},${y(p.y)}`).join(' ')}"/>`;
      pts.forEach((p, i) => (g += `<circle class="cdot" cx="${x(i)}" cy="${y(p.y)}" r="4.5"/>`));
    }
    pts.forEach((p, i) => (g += `<rect class="chit" data-i="${i}" x="${L + slot * i}" y="${T}" width="${slot}" height="${ph}" tabindex="0"/>`));
    el.innerHTML = `<div class="chartwrap"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${g}</svg><div class="ctip" hidden></div></div>
      <details class="ctable"><summary>Show as a table</summary><table class="plain"><tr><th>Day</th><th>${esc(o.col)}</th></tr>${pts.slice().reverse().map(p => `<tr><td>${TUTOR.longDay(p.day)}</td><td>${esc(p.tip)}</td></tr>`).join('')}</table></details>`;
    const tip = $('.ctip', el), wrap = $('.chartwrap', el);
    el.querySelectorAll('.chit').forEach(r => {
      const show = () => { const p = pts[+r.dataset.i], i = +r.dataset.i; tip.hidden = false; tip.innerHTML = `<b>${TUTOR.longDay(p.day)}</b><br>${esc(p.tip)}`;
        const fx = x(i) / W; tip.style.left = fx * 100 + '%'; tip.style.top = (y(p.y) / H) * 100 + '%'; tip.className = 'ctip' + (fx > 0.7 ? ' left' : ''); };
      r.onmouseenter = r.onfocus = show; r.onmouseleave = r.onblur = () => (tip.hidden = true);
    });
    wrap.onmouseleave = () => (tip.hidden = true);
  }

  const short = d => { const [, m, day] = d.split('-'); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]} ${+day}`; };
  function progress(el, ctx) {
    const s = data(), prog = s.progress || {}, trackOf = id => (ctx.lessons.find(l => l.id === id) || {}).track;
    const hist = (s.history && s.history.length ? s.history : Object.entries(prog).filter(([, p]) => p.date).map(([id, p]) => ({ d: p.date, id, pct: p.last }))).filter(h => trackOf(h.id));
    let track = 'all';
    el.innerHTML = `<h1>📈 Progress</h1>
      <div class="stats pstats"></div>
      <p><label class="chk">Show <select id="ptrack"><option value="all">all tracks</option>${Object.entries(ctx.tracks).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join('')}</select></label></p>
      <div class="stage pchart" id="goalbox"></div>
      <div class="stage pchart"><h2>Test grades</h2><p class="muted">Average score of the lesson tests taken each day. 70% passes; 90% is an A.</p><div id="cgrades"></div></div>
      <div class="stage pchart"><h2>Recent tests</h2><p class="muted">Open a test to go over its questions and the answers you gave.${ACCOUNT.current().teacher ? ' Your teacher can see them too.' : ''}</p><div id="ptests"></div></div>
      <div class="stage pchart"><h2>Timing accuracy</h2><p class="muted">Share of notes that landed on the beat in metronome exercises, per day.</p><div id="ctiming"></div></div>
      <div class="stage pchart"><h2>Practice time</h2><p class="muted">Minutes spent in lessons, practice and review over the last 30 days (all tracks).</p><div id="cmins"></div></div>
      ${ACCOUNT.classroom() ? '' : `<div class="stage pchart"><h2>Back up and restore</h2>
        <p class="muted">Save a copy of your progress as a file. You can bring it back from that file later, for example after moving to another computer. A backup holds lesson scores, the answers given in recent tests, weak spots and practice history; it has no password in it.</p>
        <div class="row"><button class="btn" id="bsave">⬇ Save a backup file</button><button class="btn ghost" id="bload">⬆ Restore from a backup file…</button><input type="file" id="bfile" accept=".json,application/json" hidden></div>
        <p id="bmsg" class="muted"></p></div>`}`;
    function draw() {
      const ids = ctx.lessons.filter(l => track === 'all' || l.track === track), passed = ids.filter(l => (prog[l.id] || {}).best >= 70).length, mast = ids.filter(l => ctx.mastered(prog[l.id])).length;
      const log = s.log || {}, mins = Math.round(Object.values(log).reduce((a, v) => a + v, 0) / 60);
      $('.pstats', el).innerHTML = `<div><b>${passed}</b><span>of ${ids.length} lessons passed</span></div><div><b>${mast}</b><span>mastered ★</span></div><div><b>${mins}</b><span>minutes practiced in all</span></div>`;
      PAPERS.draw($('#ptests', el), { ...ctx, track: track === 'all' ? '' : track });
      const byDay = {};
      hist.filter(h => track === 'all' || trackOf(h.id) === track).forEach(h => (byDay[h.d] = byDay[h.d] || []).push(h.pct));
      chart($('#cgrades', el), { type: 'line', max: 100, ticks: [0, 50, 100], unit: '%', label: 'Average test score per day', col: 'Tests', empty: 'No tests taken yet. Each lesson test you finish appears here.',
        refs: [{ y: 70, label: 'pass' }, { y: 90, label: 'A' }],
        points: Object.keys(byDay).sort().slice(-40).map(d => { const a = byDay[d], avg = Math.round(a.reduce((x, v) => x + v, 0) / a.length); return { x: short(d), day: d, y: avg, tip: `${avg}% (grade ${ctx.grade(avg)}) across ${a.length} test${a.length === 1 ? '' : 's'}` }; }) });
      const th = s.thist || {}, tDay = {};
      Object.entries(th).forEach(([t, days]) => { if (track !== 'all' && t !== track) return; Object.entries(days).forEach(([d, v]) => { const o = (tDay[d] = tDay[d] || { n: 0, on: 0, runs: 0, b: 0 }); o.n += v.n; o.on += v.on; o.b += v.bias * v.runs; o.runs += v.runs; }); });
      chart($('#ctiming', el), { type: 'line', max: 100, ticks: [0, 50, 100], unit: '%', label: 'Notes on the beat per day', col: 'Timing', empty: 'No metronome exercises recorded yet. Timing is tracked from now on, each time you finish a run with the click.',
        points: Object.keys(tDay).sort().slice(-40).map(d => { const v = tDay[d], pc = Math.round((v.on / Math.max(1, v.n)) * 100), b = Math.round(v.b / Math.max(1, v.runs)); return { x: short(d), day: d, y: pc, tip: `${pc}% on the beat over ${v.runs} run${v.runs === 1 ? '' : 's'}; on average ${Math.abs(b)} ms ${b >= 0 ? 'late' : 'early'}` }; }) });
      const days = [];
      for (let i = 29; i >= 0; i--) days.push(TUTOR.addDays(TUTOR.today(), -i));
      chart($('#cmins', el), { type: 'bar', minMax: 10, unit: '', label: 'Minutes practiced per day', col: 'Minutes', empty: '',
        points: days.map(d => { const m = Math.round((log[d] || 0) / 60); return { x: short(d), day: d, y: m, tip: `${m} min` }; }) });
    }
    $('#ptrack', el).onchange = e => { track = e.target.value; draw(); };
    const drawGoal = () => goalBox($('#goalbox', el), drawGoal);
    drawGoal();
    draw();

    // Backup: the signed-in profile's progress as one JSON file. Not in a school: its server keeps everybody's progress, with a dated
    // copy for each of the last 14 days, and a file can be edited before it is put back.
    if (ACCOUNT.classroom()) return;
    const msg = (t, bad) => { const m = $('#bmsg', el); m.textContent = t; m.className = bad ? 'fb bad' : 'muted'; };
    $('#bsave', el).onclick = () => {
      const who = ACCOUNT.current(), body = JSON.stringify({ app: 'music-tutor', version: 1, username: who.username, first: who.first, saved: new Date().toISOString(), data: data() }, null, 1);
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
      a.href = url; a.download = `openetude-${who.username}-${TUTOR.today()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      msg(`Saved ${a.download} to your downloads folder.`);
    };
    $('#bload', el).onclick = () => $('#bfile', el).click();
    $('#bfile', el).onchange = async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        const b = JSON.parse(await f.text());
        if (!b || b.app !== 'music-tutor' || !b.data || typeof b.data !== 'object' || Array.isArray(b.data)) throw new Error('not an OpenEtude backup');
        const n = Object.keys(b.data.progress || {}).length, who = ACCOUNT.current();
        if (!confirm(`Replace ${who.first ? who.first + "'s" : 'the'} current progress with this backup?\n\nBackup of “${b.first || b.username || 'unknown'},” saved ${String(b.saved || '').slice(0, 10) || 'on an unknown date'}, with results for ${n} lesson${n === 1 ? '' : 's'}.\n\nThe progress on screen now will be overwritten.`)) return;
        DB.setItem(ACCOUNT.key(), JSON.stringify(restored(b.data)));
        ctx.onRestore();
      } catch (err) { msg(`That file could not be restored (${err.message}).`, true); }
    };
  }
  // A backup is a file, and a file can be changed by anybody it passes through. Parts of it are shown as they are, such as a question somebody missed,
  // with its drawing. So any text that holds a tag or an attribute which the app's own questions don't have is turned into plain text.
  const TAGS = new Set('b i em strong sub sup br p span div ul ol li table thead tbody tr td th figure figcaption svg g line path rect circle ellipse polygon polyline text tspan title'.split(' '));
  const odd = a => /^on|^xmlns:|:|^(href|src|srcset|srcdoc|data|action|formaction|poster|background|id|name|target)$/i.test(a.name) || (a.name === 'style' && /url|expression|position|z-index|import|\\/i.test(a.value));
  function unsafe(s) {
    if (!s.includes('<')) return false;
    if (/<[a-z!/?][^>]*$/i.test(s)) return true;                               // a tag left open would swallow what comes after it
    return [...new DOMParser().parseFromString(s, 'text/html').querySelectorAll('*')].some(n => !['html', 'head', 'body'].includes(n.localName) && (!TAGS.has(n.localName) || [...n.attributes].some(odd))) || /<(html|head|body)\b/i.test(s);
  }
  const harmless = x => (typeof x === 'string' ? (unsafe(x) ? esc(x) : x) : Array.isArray(x) ? x.map(harmless) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== '__proto__').map(([k, v]) => [k.replace(/[<>"]/g, ''), harmless(v)])) : x);
  // What people write themselves, imported tunes and My music, comes back letter by letter: in ABC notation A<B is a rhythm. The pages show it as
  // text only (escHtml in app.js, esc in compose.js).
  const restored = d => Object.fromEntries(Object.entries(d).filter(([k]) => k !== '__proto__').map(([k, v]) => (k === 'tunes' || k === 'music' ? [k, v] : Object.entries(harmless({ [k]: v }))[0])));
  const save = fn => { const d = data(); fn(d); DB.setItem(ACCOUNT.key(), JSON.stringify(d)); };

  // ---------- one-minute set-up check: room noise, input level, and whether a note is heard correctly ----------
  function setupCheck(el, startAudio) {
    el.innerHTML = `<div class="stage" style="margin-bottom:16px"><h2>✅ Check my set-up</h2>
      <p class="muted">A one-minute test of the room and the microphone (or audio input), so that a poor set-up is not mistaken for poor playing. ${data().setup ? `Last run ${TUTOR.longDay(data().setup.date)}: ${esc(data().setup.verdict)}.` : 'Not run yet.'}</p>
      <div class="row"><button class="btn" id="sgo">Start the check</button></div><ol class="setup" id="ssteps"></ol></div>`;
    const steps = $('#ssteps', el), wait = ms => new Promise(r => setTimeout(r, ms));
    const li = html => { const x = document.createElement('li'); x.innerHTML = html; steps.appendChild(x); return x; };
    const sample = async (ms, every) => { const v = []; for (let t = 0; t < ms; t += every) { await wait(every); v.push(Sound.level || 0); } return v; };
    $('#sgo', el).onclick = async () => {
      steps.innerHTML = '';
      const out = { date: TUTOR.today() }, problems = [];
      try { if (!Sound.micOn()) await startAudio(); } catch (err) { li(`<b>Microphone:</b> could not be opened. ${Sound.whyNot(err)}`); return; }
      li(`<b>Input:</b> ${esc(Sound.inputLabel || 'default microphone')}.`);
      const a = li('<b>Room noise:</b> stay silent for three seconds…');
      const quiet = await sample(3000, 100), noise = quiet.reduce((x, y) => x + y, 0) / quiet.length;
      out.noise = +noise.toFixed(4); out.room = +(noise / (Sound.auto || 1)).toFixed(4);
      if (noise > 0.012) problems.push('the room is noisy');
      a.innerHTML = `<b>Room noise:</b> ${noise <= 0.004 ? '✓ quiet.' : noise <= 0.012 ? '✓ acceptable — a little background sound.' : '✗ too noisy. The app listens for sound above a small threshold, and this room is already over it: turn off fans, music or the TV, or move closer to the instrument.'}`;
      const b = li('<b>Level:</b> now play one note at your normal volume and let it ring… (8 seconds)');
      let heard = null; const names = {};
      const prev = Sound.onLive;
      Sound.onLive = info => { if (info && info.midi != null) { names[info.midi] = (names[info.midi] || 0) + 1; } };
      let own = 0; const watch = setInterval(() => { own = Math.max(own, Sound.raw || 0); }, 40), loud = await sample(8000, 60), peak = Math.max(...loud); clearInterval(watch);      // own: before the app turned anything up
      Sound.onLive = prev;
      const best = Object.entries(names).sort((x, y) => y[1] - x[1])[0];
      heard = best && best[1] >= 4 ? +best[0] : null;
      out.peak = +peak.toFixed(3); out.heard = heard; out.own = +own.toFixed(4); out.auto = +(Sound.auto || 1).toFixed(1);
      const soft = peak < 0.03;                              // (if a note was made out all the same, it will do)
      if (soft && heard == null) problems.push('the instrument is too quiet at the microphone');
      else if (peak > 0.7) problems.push('the input is very loud and may distort');
      b.innerHTML = `<b>Level:</b> ${peak < 0.012 ? '✗ nothing was heard. Check the input chosen above and that the microphone is not muted.' : soft && heard != null ? '✓ quiet, but the app can make it out. Closer to the instrument is better.' : soft ? '✗ too quiet. Move the phone, tablet or computer closer to the instrument; with a digital piano, lay it right beside the loudspeaker. “Input boost” below helps as well.' : peak > 0.7 ? '✗ very loud — it may distort. Move the device further away or lower “Input boost.”' : `✓ a good level.${out.auto > 1.5 ? ` The microphone itself is quiet, so the app has turned it up ${Math.round(out.auto)} times.` : ''}`} <span class="muted">(Measured: room ${out.room}, note ${out.own})</span>`;
      if (peak >= 0.012) { const c = li(heard == null ? '<b>Note:</b> ✗ no clear single note was recognized. Play one note on its own (not a chord) and let it ring.' : `<b>Note:</b> the app heard <b>${M.midiName(heard)}</b>. If that is the note you played, detection is working. If it is an octave out, turn on “Accept any octave” in the exercises; if it is a different note, the instrument may need tuning.`);
        if (heard == null) problems.push('no clear note was recognized'); void c; }
      out.verdict = problems.length ? 'needs attention — ' + problems.join('; ') : 'ready';
      li(`<b>Result:</b> ${problems.length ? 'Needs attention: ' + problems.join('; ') + '.' : '✓ Ready. Room, level and note detection all look fine.'}`);
      save(d => { d.setup = out; });
    };
  }

  // ---------- "the app got that wrong": saved examples of bad calls, to tune detection from ----------
  function report(entry) { let n = 0; save(d => { (d.reports = d.reports || []).push({ when: new Date().toISOString(), ...entry }); if (d.reports.length > 200) d.reports = d.reports.slice(-200); n = d.reports.length; }); return n; }
  function reports(el) {
    const list = data().reports || [];
    el.innerHTML = `<div class="stage" style="margin-bottom:16px"><h2>🚩 Reported wrong calls</h2>
      <p class="muted">When the app marks something wrong that you played correctly (or the other way around), press <b>“The app got that wrong”</b> under the exercise. Each press saves what the app was asking for, what it heard and how loud it was. The list is the evidence for tuning detection later.</p>
      ${list.length ? `<table class="plain"><tr><th>When</th><th>Exercise</th><th>Asked for</th><th>Heard</th><th>The app said</th></tr>${list.slice(-15).reverse().map(r => `<tr><td>${new Date(r.when).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>${esc(r.title || '')}</td><td>${esc(r.want || '')}</td><td>${esc(r.heard || '—')}${r.cents != null ? ` (${r.cents >= 0 ? '+' : ''}${r.cents}¢)` : ''} <span class="muted">${esc(r.src || '')}</span></td><td>${esc((r.said || '').slice(0, 90))}</td></tr>`).join('')}</table>
        <div class="row"><button class="btn ghost" id="rsave">⬇ Save all ${list.length} as a file</button><button class="btn ghost" id="rclear">Clear the list</button></div>` : '<p>No reports yet.</p>'}</div>`;
    if (!list.length) return;
    $('#rsave', el).onclick = () => { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(list, null, 1)], { type: 'application/json' })); a.href = url; a.download = `openetude-wrong-calls-${TUTOR.today()}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); };
    $('#rclear', el).onclick = () => { if (confirm(`Remove all ${list.length} saved reports?`)) { save(d => { d.reports = []; }); reports(el); } };
  }

  // ---------- weekly goal ----------
  // A student in a class works to the goal their teacher set for it; anyone else sets their own.
  const classSet = () => { const c = ACCOUNT.current(); return c && c.role === 'student' && c.teacher ? ACCOUNT.classGoal() : null; };
  const goal = () => { const g = classSet() || { min: 90, days: 4, ...(data().goal || {}) }; return { min: num(g.min, 90), days: num(g.days, 4) }; };
  function week() { const log = data().log || {}; let min = 0, days = 0; for (let i = 0; i < 7; i++) { const s = num(log[TUTOR.addDays(TUTOR.today(), -i)]); min += s / 60; if (s >= 180) days++; } return { min: Math.round(min), days }; }
  const goalLine = () => { const g = goal(), w = week(); return `Goal: <b>${w.min}</b> of ${g.min} min and <b>${w.days}</b> of ${g.days} days in the last 7 days${w.min >= g.min && w.days >= g.days ? ' ✓' : ''}`; };
  function goalBox(el, redraw) {
    const g = goal(), w = week(), bar = (v, of) => `<div class="gbar"><i style="width:${Math.min(100, Math.round((v / Math.max(1, of)) * 100))}%"></i></div>`;
    if (classSet()) {                                         // set by the teacher for the whole class
      el.innerHTML = `<h2>Weekly goal</h2><p class="muted">Set by your teacher for your class. A day counts once it has three minutes of practice.</p>
        <div class="goalrow"><span>Minutes a week: <b>${g.min}</b></span>${bar(w.min, g.min)}<span>${w.min} of ${g.min} min</span></div>
        <div class="goalrow"><span>Days a week: <b>${g.days}</b></span>${bar(w.days, g.days)}<span>${w.days} of ${g.days} days</span></div>
        <p class="muted">Counted over the last 7 days, today included. <a href="#/summary">${EDITION.summary} →</a></p>`;
      return;
    }
    el.innerHTML = `<h2>Weekly goal</h2><p class="muted">Short and regular beats long and occasional. Set a goal you will actually keep; a day counts once it has three minutes of practice.</p>
      <div class="goalrow"><label class="chk">Minutes a week <input type="number" id="gmin" min="10" max="2000" step="5" value="${g.min}"></label>${bar(w.min, g.min)}<span>${w.min} of ${g.min} min</span></div>
      <div class="goalrow"><label class="chk">Days a week <input type="number" id="gdays" min="1" max="7" value="${g.days}"></label>${bar(w.days, g.days)}<span>${w.days} of ${g.days} days</span></div>
      <p class="muted">Counted over the last 7 days, today included. <a href="#/summary">${EDITION.summary} →</a></p>`;
    const set = () => { save(d => { d.goal = { min: Math.max(10, +$('#gmin', el).value || 90), days: Math.max(1, Math.min(7, +$('#gdays', el).value || 4)) }; }); redraw(); };
    $('#gmin', el).onchange = set; $('#gdays', el).onchange = set;
  }

  // ---------- a one-page summary for a teacher or parent (prints cleanly) ----------
  // The summary itself, for whoever ACCOUNT.current() is (a teacher's page draws it for each student with ACCOUNT.viewAs).
  // ctx.compact: smaller headings, for a list of several students.
  function summaryHtml(ctx) {
    const s = data(), prog = s.progress || {}, log = s.log || {}, who = ACCOUNT.current(), w = week(), g = goal();
    let m30 = 0, d30 = 0; for (let i = 0; i < 30; i++) { const v = log[TUTOR.addDays(TUTOR.today(), -i)] || 0; m30 += v / 60; if (v >= 180) d30++; }
    const tracks = Object.keys(ctx.tracks).filter(t => ctx.lessons.some(l => l.track === t && prog[l.id]) || PLACEMENT.at(t));
    const hist = s.history || [];
    const H1 = ctx.compact ? 'h3' : 'h1', H2 = ctx.compact ? 'h4' : 'h2';
    return `<${H1}>Practice summary${who.first ? ' — ' + esc(who.first) : ''}</${H1}><p class="muted">OpenEtude · ${TUTOR.longDay(TUTOR.today())}</p>
      <table class="plain"><tr><th>Last 7 days</th><td>${w.min} minutes on ${w.days} day${w.days === 1 ? '' : 's'} (goal: ${g.min} minutes, ${g.days} days)</td></tr><tr><th>Last 30 days</th><td>${Math.round(m30)} minutes on ${d30} day${d30 === 1 ? '' : 's'}</td></tr></table>
      ${tracks.length ? tracks.map(t => { const ls = ctx.lessons.filter(l => l.track === t), passed = ls.filter(l => (prog[l.id] || {}).best >= 70), here = PLACEMENT.at(t), next = ls.slice(here ? here.before.length : 0).find(l => !((prog[l.id] || {}).best >= 70)) || ls.find(l => !((prog[l.id] || {}).best >= 70));
        const noEar = passed.filter(l => num(prog[l.id].left) > 0).length, out = n => `${n} listening question${n === 1 ? '' : 's'} left out`;
        const recent = hist.filter(h => (ctx.lessons.find(l => l.id === h.id) || {}).track === t).slice(-5), tm = TUTOR.timing(t), weak = TUTOR.weak(t).filter(r => r.miss > 0).slice(0, 6);
        return `<${H2}>${ctx.tracks[t].icon} ${ctx.tracks[t].name}</${H2}><table class="plain">
          <tr><th>Lessons</th><td>${passed.length} of ${ls.length} passed, ${ls.filter(l => ctx.mastered(prog[l.id])).length} mastered (an A on two days running)${noEar ? `; listening questions were left out in ${noEar} of the tests passed` : ''}${here ? `; started with lesson ${here.before.length + 1} after a placement test` : ''}</td></tr>
          ${C.gen.OPEN.includes(t) ? `<tr><th>Lessons taken</th><td>${ls.map((l, i) => (prog[l.id] ? `Lesson ${i + 1}: ${esc(l.title)}${passed.includes(l) ? '' : ' (not passed yet)'}` : '')).filter(Boolean).join('; ')}</td></tr>`      // (without an order: which ones, not how far)
            : `<tr><th>Working on</th><td>${next ? `Lesson ${ls.indexOf(next) + 1}: ${esc(next.title)}` : 'All lessons passed'}</td></tr>`}
          <tr><th>Recent tests</th><td>${recent.length ? recent.map(h => `${num(h.pct)}% (${ctx.grade(num(h.pct))}${num(h.left) > 0 ? `, ${out(num(h.left))}` : ''})`).join(', ') : 'none recorded yet'}</td></tr>
          <tr><th>Timing</th><td>${tm ? (Math.abs(num(tm.bias)) < 40 ? 'on the beat on average' : num(tm.bias) > 0 ? `tends to play late (about ${num(tm.bias)} ms) — dragging` : `tends to play early (about ${-num(tm.bias)} ms) — rushing`) + `, over ${num(tm.n)} metronome run${num(tm.n) === 1 ? '' : 's'}` : 'no metronome work recorded yet'}</td></tr>
          <tr><th>Needs work</th><td>${weak.length ? weak.map(r => `${esc(r.label)} <span class="muted">(missed ${num(r.miss)}×)</span>`).join('; ') : 'nothing flagged'}</td></tr></table>`; }).join('') : '<p>No lessons started yet.</p>'}
      <p class="muted">The app judges notes, timing and (on some instruments) intonation from what it hears. It cannot assess posture, hand position or tone.</p>`;
  }
  function summary(el, ctx) {
    el.innerHTML = `<div class="summary"><div class="row noprint"><button class="btn" id="sprint">🖨 Print</button><a class="btn ghost" href="#/progress">← Progress</a></div>${summaryHtml(ctx)}</div>`;
    $('#sprint', el).onclick = () => window.print();
  }

  const weekStats = () => ({ ...week(), goal: goal() });          // last 7 days, for whoever ACCOUNT.current() is
  // How ACCOUNT.current() is getting on, for one line on their teacher's class page: what they are working on, how many days ago they last
  // practiced (null: never), what they missed most, their last test, and one that isn't finished. All of it can go into the page as it is.
  function glance(ctx) {
    const s = data() || {}, log = obj(s.log), today = TUTOR.today(), arr = v => (Array.isArray(v) ? v : []), cut = (t, n) => ([...t].length > n ? [...t].slice(0, n - 1).join('').replace(/\s+\S*$/, '') + '…' : t);
    const short = t => { const i = t.lastIndexOf(' → '); return i > 0 ? cut(t.slice(0, i), 46) + cut(t.slice(i), 40) : cut(t, 70); };      // a question keeps its answer
    const lesson = id => ctx.lessons.find(l => l.id === id && ctx.tracks[l.track]), [, kind, id] = /^(lesson|practice|review)\/([a-z0-9-]+)$/.exec(s.here) || [], L = kind === 'lesson' && lesson(id), T = ctx.tracks[L ? L.track : id];
    const days = Object.keys(log).filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && num(log[d]) > 0).sort(), last = days[days.length - 1];
    const weak = Object.keys(ctx.tracks).flatMap(t => Object.values(obj(obj(s.weak)[t]))).filter(r => r && typeof r.label === 'string' && num(r.miss) > 0).sort((a, b) => num(b.miss) - num(a.miss)).slice(0, 3);
    const done = arr(s.history).filter(h => h && lesson(h.id)).slice(-1)[0], o = obj(s.open), q = arr(o.q), half = lesson(o.id);
    return {
      here: T ? (L ? `${T.name}: ${L.title}` : `${T.name}: ${kind === 'review' ? 'review' : 'practice room'}`) : '', at: L ? L.id : '',
      last: last ? Math.max(0, Math.round((Date.parse(today) - Date.parse(last)) / 864e5)) : null,
      weak: weak.map(r => `${esc(short(r.label))} <span class="muted">${num(r.miss)}×</span>`),
      test: done ? { title: lesson(done.id).title, pct: Math.max(0, Math.min(100, num(done.pct))) } : null,
      open: half && q.length ? { id: half.id, title: half.title, answered: q.length, of: Math.max(q.length, num(o.n)), right: q.filter(x => x && x.s >= 0.9).length } : null
    };
  }
  return { progress, setupCheck, report, reports, goalLine, goalBox, summary, summaryHtml, weekStats, glance, harmless, restored };
})();
