// The tuner for string instruments: one string after another. It shows how far off the string is, which peg to turn and which way.
// `coach` does the thinking and knows nothing about the page (tests/tuner.js plays to it); `show` draws what it says.
const TUNER = (() => {
  // ---------- what to tell somebody about the string they play ----------
  // strings: note number of each open string, thickest first. order: which to tune first, second… Give hear() every pitch the microphone finds, as a
  // note number with a fraction (null: silence), with the time in milliseconds. It returns what to show:
  //   i the string · off cents from its note (minus: too low) · kind: wait (nothing heard yet), low, high, ok (in tune, keep it ringing), done (it stayed
  //   in tune), far (more than 6 half steps out), octave (about
  //   an octave too high, more likely an overtone than the string itself), other (sounds more like string j) · wrong: once the string has moved further away, so that its peg turns unlike the arrow, or was
  //   turned against it: 'away' just now, 'back' coming closer again, 'over' past the note. Until it is in tune no arrow is shown for it
  const OK = 5, LOST = 12;                          // cents: this close is in tune; this far off is no longer
  function coach(strings, order) {
    const done = new Set();
    let auto = false, i = order[0], from = 0, last = 0, smooth = null, okFrom = null, near = null, wrong = '', moveOn = null, old = null, said = { i, off: null, kind: 'wait' };
    const say = o => (said = { i, off: null, wrong: '', ...o });
    const fresh = () => { smooth = okFrom = null; };
    const pick = k => { i = k; fresh(); near = null; wrong = ''; moveOn = null; old = null; return say({ kind: 'wait' }); };
    const next = () => order.find(k => !done.has(k));
    function hear(note, now) {
      if (moveOn != null && now >= moveOn) {          // a moment to see the tick, then on to the next string
        const was = strings[i], k = next(); moveOn = null;
        if (k != null && !auto) { pick(k); old = was; }
      }
      if (note == null || !Number.isFinite(note)) { if (now - last > 250) { fresh(); old = null; } return said; }      // what was said stays while the peg is turned
      if (old != null) { if (Math.abs(note - old) < 0.6 && now - last <= 250) { last = now; return said; } old = null; }      // the string before is still ringing
      if (auto || (moveOn == null && next() == null)) { const k = strings.reduce((b, s, n) => (Math.abs(s - note) < Math.abs(strings[b] - note) ? n : b), 0); if (k !== i) { i = k; fresh(); near = null; wrong = ''; moveOn = null; } }
      let off = (note - strings[i]) * 100;
      if (smooth == null || now - last > 250 || Math.abs(off - smooth) > 60) { smooth = off; from = now; okFrom = null; } else smooth = smooth * 0.7 + off * 0.3;
      if (now - last > 150) okFrom = null;            // it has to ring without a gap
      last = now; off = smooth;
      if (moveOn != null) return said;
      const settled = now - from >= 350, side = off < 0 ? 'low' : 'high';      // a string sounds a little high when it is struck
      if (Math.abs(off) > 250) {
        const j = strings.findIndex((s, k) => k !== i && Math.abs(note - s) < 1.5 && Math.abs(note - s) * 100 < Math.abs(off));
        if (j >= 0) return settled ? say({ kind: 'other', j, off, side }) : said;
        if (Math.abs(off - 1200) < 150) return settled ? say({ kind: 'octave', off, side }) : said;
        if (Math.abs(off) > 650) return settled ? say({ kind: 'far', off, side }) : said;
      }
      if (Math.abs(off) <= (okFrom == null ? OK : OK + 3)) {
        if (okFrom == null) okFrom = now;
        near = null; wrong = '';
        if (!settled || now - okFrom < 600) return done.has(i) && said.kind === 'done' ? say({ kind: 'done', off }) : say({ kind: 'ok', off });
        if (!done.has(i)) { done.add(i); moveOn = now + 1400; }
        return say({ kind: 'done', off });
      }
      okFrom = null;
      if (settled) {
        if (Math.abs(off) > LOST) done.delete(i);
        if (near == null) near = off;
        else if (off * near < 0) { near = off; wrong = wrong && 'over'; }
        else if (Math.abs(off) > Math.abs(near) + 30) { near = off; wrong = 'away'; }
        else if (Math.abs(off) < Math.abs(near) - (wrong === 'away' ? 10 : 0)) { near = off; wrong = wrong === 'away' ? 'back' : wrong; }
      }
      return say({ kind: side, off, wrong });
    }
    return { hear, pick, done, now: () => said, all: () => next() == null, auto: v => { auto = v; moveOn = null; return v ? say({ kind: 'wait' }) : pick(next() == null ? i : next()); }, again: () => { done.clear(); return pick(order[0]); } };
  }

  // ---------- the drawing: the front of the headstock, its tip at the top ----------
  // Each string has its peg: [x, y] of the button, side -1 left or 1 right, and where its string runs: from the nut (x) to its post (x, y).
  // On every one of these instruments a string winds over the same side of its post, so the front of the peg moves toward the tip to tighten it.
  // An acoustic and an electric guitar each have their own: both can have three pegs a side or six in a row, but the wood and the outline differ.
  // finish: how it is coloured (css/style.css, .th-…); more: decoration.
  const THREE = [[-1, 244], [-1, 164], [-1, 84], [1, 84], [1, 164], [1, 244]].map(([s, y], k) => ({ side: s, x: 160 + s * 112, y, nut: 137 + k * 9.2, post: [160 + s * 42, y] }));
  const SIX = [0, 1, 2, 3, 4, 5].map(k => ({ side: -1, x: 78 + k * 9.4, y: 270 - k * 45, nut: 147 + k * 9.2, post: [140 + k * 9.4, 270 - k * 45] }));
  const HEADS = {
    'acoustic three': { finish: 'wood', nut: [128, 192, 304], shape: 'M130 304 L126 292 C106 282 97 270 97 250 L89 34 C89 28 93 25 99 25 L221 25 C227 25 231 28 231 34 L223 250 C223 270 214 282 194 292 L190 304 Z', pegs: THREE,
      more: '<path d="M112 32 C116 110 108 180 118 268 M134 30 C130 100 140 170 134 286 M186 30 C192 110 182 190 188 286 M208 32 C204 120 212 190 203 268" class="tgrain"/><path d="M148 52 H172 M152 60 H168" class="tinlay"/>' },
    'acoustic six': { finish: 'wood', nut: [138, 202, 304], shape: 'M140 304 L132 292 C122 286 118 278 120 268 L168 44 C172 22 190 12 210 18 C232 24 238 44 234 66 C226 110 230 140 228 190 C226 240 218 280 200 292 L200 304 Z', pegs: SIX,
      more: '<path d="M196 30 C206 110 180 190 170 290 M214 30 C220 110 204 200 188 290 M150 170 C146 210 138 250 146 288" class="tgrain"/>' },
    'electric six': { finish: 'maple', nut: [138, 202, 304], shape: 'M140 304 L136 294 C124 289 117 284 119 272 L163 44 C167 20 186 9 208 11 C238 14 256 37 251 63 C247 85 227 91 224 110 C221 126 239 139 243 161 C247 189 232 214 218 236 C206 256 202 276 200 292 L200 304 Z', pegs: SIX,
      more: '<rect x="179" y="172" width="20" height="5" rx="2.5" class="ttree"/><circle cx="210" cy="40" r="2.2" class="tgrain"/>' },
    'electric three': { finish: 'black', nut: [128, 192, 304], shape: 'M130 304 L126 292 C106 282 96 268 98 248 L92 60 C92 40 110 44 126 36 C140 28 150 26 160 32 C170 26 180 28 194 36 C210 44 228 40 228 60 L222 248 C224 268 214 282 194 292 L190 304 Z', pegs: THREE,
      more: '<path d="M160 214 C148 234 146 262 146 284 H174 C174 262 172 234 160 214 Z" class="tcover"/>' },
    scroll: { nut: [130, 190, 304], shape: 'M132 304 L136 104 C136 92 144 88 143 78 C126 82 118 70 120 58 C122 46 134 42 143 46 C143 30 150 20 160 20 C170 20 177 30 177 46 C186 42 198 46 200 58 C202 70 194 82 177 78 C176 88 184 92 184 104 L188 304 Z', more: '<path d="M143 46 V78 M177 46 V78" class="teye"/><circle cx="131" cy="62" r="4" class="teye"/><circle cx="189" cy="62" r="4" class="teye"/>',
      pegs: [[-1, 256], [-1, 160], [1, 124], [1, 216]].map(([s, y], k) => ({ side: s, x: 160 + s * 96, y, nut: 142 + k * 12, post: [142 + k * 12, y] })) },
  };
  const W = 320, H = 344;
  function drawing(head) {
    const h = HEADS[head], [a, b, y] = h.nut, bar = p => (head === 'scroll' ? 160 - p.side * 26 : p.post[0]);
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"${h.finish ? ` class="th-${h.finish}"` : ''}><rect x="${a + 4}" y="${y}" width="${b - a - 8}" height="${H - y}" class="tneck"/><path d="${h.shape}" class="thead"/>${h.more || ''}
      ${h.pegs.map((p, k) => `<g class="tpeg" data-i="${k}"><line x1="${bar(p)}" y1="${p.y}" x2="${p.x}" y2="${p.y}" class="tstem"/>${head === 'scroll' ? '' : `<circle cx="${p.post[0]}" cy="${p.y}" r="${h.finish === 'wood' ? 8 : 10}" class="tpost"/><circle cx="${p.post[0]}" cy="${p.y}" r="4" class="tpin"/>`}</g>`).join('')}
      <rect x="${a}" y="${y - 3}" width="${b - a}" height="6" rx="2" class="nut"/>
      ${h.pegs.map((p, k) => { const x = head === 'scroll' ? p.post[0] : p.post[0] - p.side * 8; return `<path d="M${p.nut} ${H} L${p.nut} ${y} L${x} ${p.y}" class="tline" data-i="${k}" style="stroke-width:${(3.4 - k * (2.2 / (h.pegs.length - 1))).toFixed(1)}"/>`; }).join('')}
      <g id="tarrow" hidden><path d="M8 22 C-9 12 -9 -12 6 -21" class="tcurve"/><path d="M-4 -24 L15 -27 L8 -10 Z" class="ttip"/></g></svg>`;
  }
  // The arrow beside a peg shows how its front moves: up, toward the tip, to tighten; down to loosen.
  const arrowAt = (p, up) => `translate(${p.x + p.side * 34} ${p.y}) scale(${-p.side} ${up ? 1 : -1})`;

  // ---------- the page ----------
  const FINE = 50;                                 // cents: within reach of a fine tuner
  function show(el, startAudio, I) {
    const $ = q => el.querySelector(q), T = I.tuning, guitar = I.fretted, bowed = !guitar, n = ['', '', '', '', 'four', '', 'six'][T.length];
    const A = I.fineTuners ? T.findIndex(t => t[2] === 'A') : -1, down = T.map((_, k) => A - k).filter(k => k >= 0);      // violin, viola and cello start from the A, as an orchestra does
    const order = down.concat(T.map((_, k) => k).filter(k => !down.includes(k)));
    // how the pegs of this guitar stand: as on most of its kind, unless somebody chose otherwise on this device
    const KEEP = 'openEtude:headstock' + (I.head === 'electric' ? ':electric' : '');
    let row = I.head === 'electric' ? 'six' : 'three', key = '';
    if (guitar) try { const was = localStorage.getItem(KEEP); if (was === 'six' || was === 'three') row = was; } catch (e) { /* storage blocked: the usual one */ }
    const headOf = () => (bowed ? 'scroll' : `${I.head} ${row}`);
    const C = coach(T.map(t => t[0]), order), nameOf = k => `${T[k][1]} string, ${T[k][2]}${T[k][3] ? ` (${T[k][3]})` : ''}`;
    Sound.chordMode = false;
    el.innerHTML = `<h1>${I.icon} ${I.name} tuner</h1>
      <div class="stage tuner">
        <div class="row"><button class="btn" id="tmic">🎤 Turn on microphone</button><button class="btn ghost" id="thear">🔊 Hear the note</button><span class="muted" id="tmsg" role="status" style="align-self:center"></span></div>
        <div class="tmeter"><div class="tscale"><span>too low</span><span>in tune</span><span>too high</span></div>
          <div class="ttrack"><i class="tzone"></i>${Array.from({ length: 19 }, (_, k) => `<i class="tmark${k === 9 ? ' mid' : ''}" style="left:${(k + 1) * 5}%"></i>`).join('')}<i class="tneedle" id="tneedle" hidden><b id="tcents"></b></i></div></div>
        <p class="tread" id="tread" role="status"></p>
        <div class="theadbox" id="thead"></div>
        <div class="row tchoices">${guitar ? `<span>My ${I.name.toLowerCase()} has</span>${(I.head === 'electric' ? ['six', 'three'] : ['three', 'six']).map(k => `<button class="btn ghost small" data-head="${k}">${k === 'six' ? '6 pegs in a row' : '3 + 3 pegs'}</button>`).join('')}` : ''}<button class="btn ghost small" id="tagain">Start again</button></div>
        <label class="chk"><input type="checkbox" id="tauto"> <span>Work out by itself which string I play</span></label>
        <details class="thow"><summary>How to tune</summary><ol>
          <li>Pluck the lit string and let it ring. The needle shows how far off it is.</li>
          <li>Turn the lit peg the way the arrow points, a little at a time, and pluck again. The arrow shows how the front of the peg moves.</li>
          <li>When the string stays in the green for a moment it gets a ✓, and the next string lights up.</li>
          <li>Not sure which peg it is? Follow the string up to its peg: not every instrument is strung alike.</li></ol>
          <p class="muted">${I.tuneText}</p></details>
      </div>`;
    const P = () => HEADS[headOf()].pegs;
    function drawHead() {
      $('#thead').innerHTML = drawing(headOf()) + P().map((p, k) => `<button class="btn ghost tstr" data-i="${k}" style="left:${(p.x / W * 100).toFixed(2)}%;top:${(p.y / H * 100).toFixed(2)}%"><b>${T[k][2]}</b><i aria-hidden="true"></i></button>`).join('');
      el.querySelectorAll('.tstr').forEach(b => (b.onclick = () => { const k = +b.dataset.i; if ($('#tauto').checked) { $('#tauto').checked = false; C.auto(false); } draw(C.pick(k)); }));
      el.querySelectorAll('[data-head]').forEach(b => b.setAttribute('aria-pressed', b.dataset.head === row));
      key = ''; draw(C.now());
    }
    // How to turn the peg, in words.
    function turn(k, up, off) {
      const p = P()[k], clock = (p.side < 0) === up ? 'counterclockwise' : 'clockwise', way = `${clock}, seen from the end of the peg`;
      if (guitar) return up ? `<b>Tighten</b> it as the arrow shows: ${way}.` : `<b>Loosen</b> it as the arrow shows: ${way}. Go just below the note, then come back up.`;
      const peg = up ? `<b>Tighten</b> it: turn the peg slowly toward the tip of the scroll (${way})` : `<b>Loosen</b> it: turn the peg slowly away from the tip of the scroll (${way})`;
      if (!I.fineTuners) return peg + '.';
      return Math.abs(off) <= FINE ? `${up ? '<b>Tighten</b>' : '<b>Loosen</b>'} it with the fine tuner at the tailpiece: turn its screw ${up ? 'clockwise' : 'counterclockwise'}. No fine tuner on this string? Use the peg, a hair at a time.` : `${peg}, pushing it in so that it holds.`;
    }
    const AGAIN = { away: 'That moved it further away. Turn it the <b>other way</b> than you just did.', back: 'That is the right way. Keep going until the needle is in the middle.', over: 'That went past the note. Turn it back a little.' };
    function words(s) {
      const k = s.i, it = nameOf(k), left = order.length - C.done.size;
      if (s.kind === 'done') return left ? `<b>✓ ${it}: in tune.</b>` : `<b>✓ All ${n} strings are in tune.</b> Tightening one can pull the others down, so pluck each of them once more.`;
      if (s.kind === 'ok') return `<b>${it}: in tune.</b> Let it ring…`;
      if (s.kind === 'other') return `<b>That sounds like the ${nameOf(s.j)}.</b> The one to tune now is the ${it}. If that is the one you played, it is far too ${s.side}: ${s.side === 'low' ? 'tighten it slowly' : 'loosen it'}.`;
      if (s.kind === 'octave') return `<b>${it}: that sounds an octave too high.</b> It is probably an overtone. Pluck again gently, nearer the middle of the string.`;
      if (s.kind === 'far') return `<b>${it}: far too ${s.side}.</b> Check that you play the right string. If you do, ${s.side === 'low' ? 'tighten it slowly, plucking as you go' : 'loosen it before it snaps'}.`;
      if (s.kind === 'low' || s.kind === 'high') return `<b>${it}: ${Math.abs(s.off) <= 15 ? 'a touch ' : ''}too ${s.kind}.</b> ${AGAIN[s.wrong] || turn(k, s.kind === 'low', s.off)}`;
      if ($('#tauto').checked) return 'Pluck any string and let it ring.';
      return `${Sound.micOn() ? 'Pluck' : 'Turn on the microphone, then pluck'} the <b>${it}</b> and let it ring.`;
    }
    function draw(s) {
      const needle = $('#tneedle'), good = s.kind === 'ok' || s.kind === 'done', p = P()[s.i], live = s.off != null;
      needle.hidden = !live;
      if (live) { needle.style.left = (50 + Math.max(-48, Math.min(48, s.off))) + '%'; needle.className = 'tneedle' + (good ? ' ok' : ''); $('#tcents').textContent = Math.abs(s.off) > 99 ? (s.off < 0 ? '◀' : '▶') : (Math.round(s.off) > 0 ? '+' : '') + String(Math.round(s.off)).replace('-', '−'); }
      // The rest changes only when there is something else to say: a screen reader reads it out.
      const now = [s.i, s.j, s.kind, s.side, s.wrong, [...C.done].join(), row, $('#tauto').checked, Sound.micOn(), live && Math.abs(s.off) <= 15, live && Math.abs(s.off) <= FINE].join('|');
      if (now === key) return;
      key = now;
      $('#tread').innerHTML = words(s); $('#tread').className = 'tread' + (good ? ' ok' : '');
      el.querySelectorAll('.tstr').forEach((b, k) => { const ok = C.done.has(k); b.classList.toggle('sel', k === s.i); b.classList.toggle('ok', ok); b.querySelector('i').textContent = ok ? '✓' : ''; b.setAttribute('aria-pressed', k === s.i); b.setAttribute('aria-label', nameOf(k) + (ok ? ': in tune' : '')); });
      el.querySelectorAll('.tline').forEach((l, k) => { l.classList.toggle('sel', k === s.i); l.classList.toggle('ok', C.done.has(k)); });
      const arrow = $('#tarrow'), turnIt = !s.wrong && (s.kind === 'low' || s.kind === 'high') && !(I.fineTuners && Math.abs(s.off) <= FINE);      // (no arrow at the peg when the fine tuner is the one to turn)
      if (turnIt) { arrow.removeAttribute('hidden'); arrow.setAttribute('transform', arrowAt(p, s.kind === 'low')); } else arrow.setAttribute('hidden', '');
    }
    const mic = () => { const on = Sound.micOn(); $('#tmic').className = on ? 'btn on' : 'btn'; $('#tmic').textContent = on ? '🎤 Listening' : '🎤 Turn on microphone'; draw(C.now()); };
    const button = $('#tmic');
    button.onclick = async () => {
      if (Sound.micOn()) { Sound.stopMic(); return mic(); }
      try { await startAudio(); if (!button.isConnected) return Sound.stopMic(); $('#tmsg').textContent = 'Using: ' + Sound.inputLabel; mic(); }      // (allowed after the page was left: off again)
      catch (err) { if (button.isConnected) $('#tmsg').textContent = `Couldn't open the microphone (${err.name || err}). Allow microphone access for this page.`; }
    };
    $('#thear').onclick = () => Sound.play([T[C.now().i][0]], 1.6);
    $('#tagain').onclick = () => { $('#tauto').checked = false; C.auto(false); draw(C.again()); };
    $('#tauto').onchange = () => draw(C.auto($('#tauto').checked));
    el.querySelectorAll('[data-head]').forEach(b => (b.onclick = () => { row = b.dataset.head; try { localStorage.setItem(KEEP, row); } catch (e) { /* storage blocked: until the page is closed */ } drawHead(); }));
    Sound.onLive = info => { if ($('#tneedle')) draw(C.hear(info && info.midi != null ? info.midi + info.cents / 100 : null, performance.now())); };
    drawHead(); mic();
  }
  return { show, coach, HEADS };
})();
