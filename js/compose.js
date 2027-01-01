// My music (#/music): write a piece in the app's plain notation, see it on a staff, hear it, and keep it with your account.
// A teacher can also share a piece with a class; the class's students can read and play it but not change it.
// Notation is the same as in the lessons: "E4 D4 C4/h | r/q" (note[/length]; w h q e s, '.' = dotted; r = rest; | = bar line).
// Pieces are kept in the person's own progress data (the `music` list); shared pieces are kept by ACCOUNT.setMusic (js/auth.js).
const COMPOSE = (() => {
  const $ = (q, el) => (el || document).querySelector(q);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TIMES = { '2/4': 2, '3/4': 3, '4/4': 4, '5/4': 5, '6/8': 3, '9/8': 4.5, '12/8': 6 };     // beats (quarter notes) in a measure
  const NOTE = /^(?:\||(?:[A-G](?:##|bb|#|b)?-?[0-9]|r)(?:\/[whqesz]\.{0,2})?)$/;                  // the same rule as classroom.py
  const MAX = 20;
  // The problem with a piece, in plain words, or null when it is fine. Used before anything is saved, shared or drawn.
  function check(p) {
    if (!p || typeof p !== 'object') return 'There is no piece.';
    if (!String(p.title || '').trim() || String(p.title).length > 80) return 'Give the piece a title of up to 80 letters.';
    if (!(+p.bpm >= 30 && +p.bpm <= 240) || !(p.time in TIMES)) return 'The tempo is 30 to 240, and the time signature one of ' + Object.keys(TIMES).join(', ') + '.';
    const w = String(p.notes || '').trim().split(/\s+/);
    if (!w[0] || String(p.notes).length > 4000) return 'Write some notes, up to 4000 characters.';
    const bad = w.find(x => !NOTE.test(x));
    return bad ? `“${bad.slice(0, 20)}” is not a note OpenEtude can read. Write notes like E4 D4 C4/h or r/q for a rest, with | between measures.` : null;
  }
  const clean = p => ({ id: p.id, title: String(p.title).trim(), bpm: Math.round(+p.bpm), time: p.time, notes: String(p.notes).trim().split(/\s+/).join(' ') });
  const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const mine = () => { try { const m = JSON.parse(DB.getItem(ACCOUNT.key()) || '{}').music; return Array.isArray(m) ? m.filter(x => x && !check(x)) : []; } catch (e) { return []; } };
  const saveMine = list => { let d = {}; try { d = JSON.parse(DB.getItem(ACCOUNT.key()) || '{}'); } catch (e) { d = {}; } if (list.length) d.music = list; else delete d.music; DB.setItem(ACCOUNT.key(), JSON.stringify(d)); };

  // One piece drawn as a staff, and the notes to play: [{ midi, at, beats }].
  function draw(p) {
    const barLen = TIMES[p.time], ev = C.seq(p.notes, { barLen }).filter(e => !e.bar), pitched = ev.filter(e => e.midi != null);
    const low = pitched.length && pitched.reduce((a, e) => a + e.midi, 0) / pitched.length < 57, total = Math.max(barLen, Math.ceil((ev.reduce((a, e) => Math.max(a, e.at + e.beats), 0)) / barLen - 1e-6) * barLen);
    const svg = R.system({ staves: [{ label: '', clef: low ? 'bass' : 'treble', keySig: 0, ev }], from: 0, to: total, barLen, time: p.time, ppb: 46, firstBar: 1 });
    return { svg, notes: pitched.filter(e => !e.tied).map(e => ({ midi: e.midi, at: e.at, beats: e.hold || e.beats })) };
  }
  // Notation text for one tapped note: addNote('E4 D4', { name: 'C4', len: 'h', dot: true }) -> 'E4 D4 C4/h.'. A rest has rest: true,
  // a bar line has bar: true. The quarter note is the default length, so it is written without one.
  function addNote(text, o) {
    const t = String(text || '').trim(), len = 'whqes'.includes(o.len) ? o.len : 'q';
    const w = o.bar ? '|' : (o.rest ? 'r' : o.name) + (len === 'q' && !o.dot ? '' : '/' + len + (o.dot ? '.' : ''));
    return t ? t + ' ' + w : w;
  }
  let timers = [];
  const stop = () => { timers.forEach(clearTimeout); timers = []; };     // notes are started one by one, so this stops the rest of the piece
  function play(p, done) {
    stop();
    const sec = 60 / +p.bpm;
    draw(p).notes.forEach(n => timers.push(setTimeout(() => Sound.play([n.midi], Math.max(0.3, n.beats * sec / 1.6)), n.at * sec * 1000)));
    const end = C.seq(p.notes, { barLen: TIMES[p.time] }).total;
    timers.push(setTimeout(() => { timers = []; if (done) done(); }, end * sec * 1000 + 300));
  }

  function page(el) {
    const me = ACCOUNT.current(), teacher = me.role === 'teacher';
    let list = mine(), cur = null, msg = '';
    const shared = () => { try { return teacher ? ACCOUNT.classes().map(c => ({ cls: c, music: ACCOUNT.classMusic(c.id) })) : [{ cls: ACCOUNT.myClass(), music: ACCOUNT.classMusic() }]; } catch (e) { return []; } };
    const card = (p, extra) => { const err = check(p); let d = null; try { d = err ? null : draw(p); } catch (e) { d = null; }
      return `<div class="stage mpiece" data-id="${esc(p.id)}"><h3>${esc(p.title)} <span class="muted small">♩ = ${esc(p.bpm)} · ${esc(p.time)}</span></h3>
        <div class="scroll">${d ? d.svg : '<p class="muted">This piece could not be drawn.</p>'}</div>
        <div class="row"><button class="btn" data-play="${esc(p.id)}">▶ Play</button>${extra || ''}</div></div>`; };
    function paint() {
      const sh = shared().filter(s => s.music.length);
      el.innerHTML = `<h1>🎵 My music</h1>
        <p class="muted">Write your own music and keep it with your account${teacher ? ', and share a piece with a class to practice' : ''}. Write each note as its letter and octave (E4 is the E above middle C), add <b>/h</b> for a half note, <b>/q</b> quarter (the default), <b>/e</b> eighth, <b>/s</b> sixteenth, <b>/w</b> whole and a dot for a dotted note; <b>r</b> is a rest and <b>|</b> a bar line.</p>
        ${sh.length ? `<h2>${teacher ? 'Shared with your classes' : 'From your teacher'}</h2>${sh.map(s => `<h3 class="muted">${esc(s.cls ? s.cls.name : '')}</h3>${s.music.map(p => card(p, teacher ? `<button class="btn ghost" data-unshare="${esc(p.id)}" data-cls="${esc(s.cls.id)}">Stop sharing</button>` : '')).join('')}`).join('')}` : ''}
        <h2>Your pieces</h2>
        ${list.length ? list.map(p => card(p, `<button class="btn ghost" data-edit="${esc(p.id)}">✏️ Edit</button><button class="btn ghost" data-del="${esc(p.id)}">Delete</button>`)).join('') : '<p class="muted">Nothing written yet.</p>'}
        <div class="row"><button class="btn" id="mnew">＋ Write a new piece</button></div>
        <div id="medit"></div><p id="mmsg" class="muted" role="status">${esc(msg)}</p>`;
      el.querySelectorAll('[data-play]').forEach(b => (b.onclick = () => { const p = [...list, ...shared().flatMap(s => s.music)].find(x => x.id === b.dataset.play); if (p && !check(p)) play(p); }));
      el.querySelectorAll('[data-edit]').forEach(b => (b.onclick = () => { cur = list.find(x => x.id === b.dataset.edit); editor(); }));
      el.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => { const p = list.find(x => x.id === b.dataset.del); if (!p || !confirm(`Delete “${p.title}”? This cannot be undone.`)) return; stop(); list = list.filter(x => x !== p); saveMine(list); msg = 'Deleted.'; paint(); }));
      el.querySelectorAll('[data-unshare]').forEach(b => (b.onclick = async () => { try { await ACCOUNT.setMusic(b.dataset.cls, null, b.dataset.unshare); msg = 'No longer shared.'; } catch (e) { msg = e.message; } paint(); }));
      $('#mnew', el).onclick = () => { cur = { id: newId(), title: '', bpm: 90, time: '4/4', notes: '', fresh: true }; editor(); };
    }
    function editor() {
      const box = $('#medit', el), p = cur, ks = teacher ? ACCOUNT.classes() : [];
      box.innerHTML = `<div class="stage"><h2>${p.fresh ? 'New piece' : 'Edit piece'}</h2>
        <label>Title <input id="mt" maxlength="80" value="${esc(p.title)}"></label>
        <label>Tempo <input id="mb" type="number" min="30" max="240" value="${esc(p.bpm)}"></label>
        <label>Time <select id="mm">${Object.keys(TIMES).map(t => `<option ${t === p.time ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Notes <textarea id="mn" rows="5" maxlength="4000" spellcheck="false" placeholder="E4 D4 C4/h | E4 D4 C4/h">${esc(p.notes)}</textarea></label>
        <div class="row"><button class="btn ghost on" id="vtype" aria-pressed="true">⌨️ Type notes</button><button class="btn ghost" id="vtap" aria-pressed="false">🎼 Tap on staff</button></div>
        <div id="mtap" hidden></div>
        <div class="scroll" id="mprev"></div><p class="muted" id="merr" role="alert"></p>
        <div class="row"><button class="btn" id="mplay">▶ Play</button><button class="btn" id="msave">Save</button>
          ${ks.length ? `<select id="mcls" aria-label="Class to share with"><option value="all">All my classes</option>${ks.map(k => `<option value="${esc(k.id)}">${esc(k.name)}</option>`).join('')}</select><button class="btn ghost" id="mshare">Save and share with class</button>` : ''}
          <button class="btn ghost" id="mcancel">Close</button></div></div>`;
      const read = () => ({ id: p.id, title: $('#mt', box).value, bpm: $('#mb', box).value, time: $('#mm', box).value, notes: $('#mn', box).value });
      // the title is only needed to save, so the staff and any note problem show while the notes are being typed
      const preview = () => { const q = read(), err = check({ ...q, title: q.title || 'x' }); $('#merr', box).textContent = q.notes.trim() ? (err || '') : ''; let svg = '';
        if (!err) { try { svg = draw(q).svg; } catch (e) { svg = ''; } } $('#mprev', box).innerHTML = svg; };
      box.querySelectorAll('input, textarea, select').forEach(i => (i.oninput = preview));
      // Tap view: pick a note value in the ribbon, then tap the line or space on the staff; the note is added to the notes box.
      const tap = $('#mtap', box), LENS = [['w', '𝅝 Whole'], ['h', '𝅗𝅥 Half'], ['q', '♩ Quarter'], ['e', '♪ Eighth'], ['s', '𝅘𝅥𝅯 Sixteenth']];
      let len = 'q', dot = false, acc = 0, clef = 'treble';
      const notes = $('#mn', box), put = o => { notes.value = addNote(notes.value, { len, dot, ...o }); preview(); };
      function tapView() {
        const bottom = clef === 'bass' ? 18 : 30, lo = bottom - 4, hi = bottom + 12, W = 300, on = c => (c ? ' on' : '');
        let zones = '';
        for (let st = lo; st <= hi; st++) zones += `<rect class="pzone" data-step="${st}" x="46" y="${90 - (st - bottom) * 5 - 2.5}" width="${W - 50}" height="5"><title>${M.stepName(st)}</title></rect>`;
        tap.innerHTML = `<div class="accpal" role="group" aria-label="Note values">${LENS.map(([k, t]) => `<button class="btn ghost${on(k === len)}" data-len="${k}">${t}</button>`).join('')}
          <button class="btn ghost${on(dot)}" data-dot="1">• Dotted</button><button class="btn ghost" data-rest="1">𝄽 Rest</button><button class="btn ghost" data-bar="1">| Bar line</button></div>
          <div class="accpal" role="group" aria-label="Sharp or flat and clef">${[[0, '♮ natural'], [1, '♯ sharp'], [-1, '♭ flat']].map(([a, t]) => `<button class="btn ghost${on(a === acc)}" data-acc="${a}">${t}</button>`).join('')}
          <button class="btn ghost${on(clef === 'treble')}" data-clef="treble">Treble clef</button><button class="btn ghost${on(clef === 'bass')}" data-clef="bass">Bass clef</button>
          <button class="btn ghost" data-undo="1">↩ Undo last</button></div>
        <div class="scroll"><div class="placestaff" id="tapstaff">${R.staff({ clef, notes: [], width: W }).replace('</svg>', zones + '</svg>')}</div></div>
        <p class="muted">Choose a note value above, then tap a line or space on the staff to add that note. Tapped notes are added to the end of the notes box.</p>`;
        tap.querySelectorAll('[data-len]').forEach(b => (b.onclick = () => { len = b.dataset.len; tapView(); }));
        tap.querySelectorAll('[data-acc]').forEach(b => (b.onclick = () => { acc = +b.dataset.acc; tapView(); }));
        tap.querySelectorAll('[data-clef]').forEach(b => (b.onclick = () => { clef = b.dataset.clef; tapView(); }));
        $('[data-dot]', tap).onclick = () => { dot = !dot; tapView(); };
        $('[data-rest]', tap).onclick = () => put({ rest: true });
        $('[data-bar]', tap).onclick = () => put({ bar: true });
        $('[data-undo]', tap).onclick = () => { notes.value = notes.value.trim().split(/\s+/).slice(0, -1).join(' '); preview(); };
        $('#tapstaff', tap).onclick = e => { const z = e.target.closest('.pzone'); if (!z) return; const n = M.stepName(+z.dataset.step); put({ name: n[0] + (acc > 0 ? '#' : acc < 0 ? 'b' : '') + n.slice(1) }); };
      }
      const view = tapping => { tap.hidden = !tapping; $('#vtype', box).classList.toggle('on', !tapping); $('#vtap', box).classList.toggle('on', tapping); $('#vtype', box).setAttribute('aria-pressed', !tapping); $('#vtap', box).setAttribute('aria-pressed', tapping); if (tapping) tapView(); };
      $('#vtype', box).onclick = () => view(false);
      $('#vtap', box).onclick = () => view(true);
      preview(); $('#mt', box).focus();
      $('#mplay', box).onclick = () => { const q = read(); if (check({ ...q, title: q.title || 'x' })) return preview(); play({ ...q, bpm: +q.bpm }); };
      $('#mcancel', box).onclick = () => { stop(); cur = null; box.innerHTML = ''; };
      const save = share => async () => {
        const q = read(), err = check(q);
        if (err) { $('#merr', box).textContent = err; return; }
        const piece = clean(q); stop();
        const at = list.findIndex(x => x.id === piece.id);
        if (at < 0 && list.length >= MAX * 5) { $('#merr', box).textContent = 'That is as many pieces as one account can keep; delete one first.'; return; }
        if (at < 0) list = [...list, piece]; else list = list.map((x, i) => (i === at ? piece : x));
        saveMine(list); msg = 'Saved.';
        if (share) { try { await ACCOUNT.setMusic($('#mcls', box).value, piece); msg = 'Saved and shared.'; } catch (e) { msg = 'Saved, but it was not shared: ' + e.message; } }
        paint();
      };
      $('#msave', box).onclick = save(false);
      if ($('#mshare', box)) $('#mshare', box).onclick = save(true);
    }
    paint();
  }
  return { page, check, stop, addNote };
})();
