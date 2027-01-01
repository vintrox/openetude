// Click-through tests for the exercise screens (the runner in js/app.js).
//
// Run from a terminal with   node tests/ui.js          (starts its own server and a hidden Chrome; uses a
//                                                        throw-away profile folder, never data/profiles.json)
// or watch it in a browser:  http://localhost:8790/tests/ui.html   (this one signs in as a profile called "uitest"
//                                                        on the real server and deletes it again at the end)
//
// What it does: the app runs in the frame below. Every practice item and every test item of every lesson, and a
// sample of the practice room, is put on screen and then *played perfectly* the way a learner would - clicking
// answers, clicking the staff, sending notes as a MIDI keyboard would. A perfect performance must earn full
// marks, the screen must offer "Continue", and nothing may throw. Every Learn page is opened too, and each of its
// sound buttons and “check yourself” questions tried. A last part plays wrong on purpose and checks that the score
// drops and the feedback says so.
//
// The metronome is replaced with a silent, very fast one, so a 16-beat exercise takes a tenth of a second.
// Add ?quick to the address to try only every tenth lesson. With ?part=2&parts=3 it takes every third lesson, starting
// with the second: tests/ui.js uses that to share the work out. The practice room is tried by part 1, and playing wrong on purpose by part 2.
(async () => {
  const ASK = new URLSearchParams(location.search), QUICK = ASK.has('quick'), PARTS = +ASK.get('parts') || 1, PART = (+ASK.get('part') || 1) - 1;
  const mine = (_, k) => k % PARTS === PART;
  const SPB = 3;                                   // milliseconds per beat of the stand-in metronome
  const statusEl = document.getElementById('status'), logEl = document.getElementById('log');
  const frame = document.getElementById('app');
  let checks = 0;
  const failures = [];
  const report = msg => fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Music-Tutor': '1' }, body: JSON.stringify({ msg }) }).catch(() => {});
  const say = msg => { logEl.textContent += msg + '\n'; };
  report('UI-TEST START');                         // the page has arrived: tests/ui.js --iphone waits for that
  let where = '';                                  // which lesson / item is being tried, for failure messages
  const ok = (cond, msg) => { checks++; if (!cond) { const m = `${where}: ${msg}`; failures.push(m); say('FAIL ' + m); if (failures.length <= 40) report('UI-TEST FAIL ' + m); } return !!cond; };
  // An error in these tests themselves ends the run at once, instead of leaving tests/ui.js to wait for a result that never comes.
  window.addEventListener('unhandledrejection', e => { ok(false, `the tests stopped here: ${(e.reason && e.reason.message) || e.reason}`); report(`UI-TEST DONE checks=${checks} failures=${failures.length} stopped early`); });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 3000) => { const t = performance.now(); for (;;) { let v = false; try { v = fn(); } catch (e) { v = false; } if (v) return v; if (performance.now() - t > ms) return false; await sleep(4); } };

  // ---- the app, loaded in the frame ----
  if (!(await until(() => frame.contentWindow.mtGlobals && frame.contentWindow.mtGlobals().LESSONS, 20000))) { report('UI-TEST FAIL the app did not load'); report('UI-TEST DONE checks=1 failures=1'); statusEl.textContent = 'The app did not load.'; return; }
  const W = frame.contentWindow, D = W.document;
  where = 'loading the app';
  ok(!W.mtLoadFailed, 'a script file failed to download');
  const errors = [];
  W.addEventListener('error', e => errors.push(`${e.message} (${String(e.filename || '').split('/').pop().split('?')[0]}:${e.lineno})`));
  W.addEventListener('unhandledrejection', e => errors.push('unhandled rejection: ' + ((e.reason && e.reason.message) || e.reason)));
  const noErrors = () => { if (errors.length) ok(false, 'script error: ' + errors.splice(0).join(' | ')); };

  const ME = ['Test', 'uitest', 'uitest-password'];
  const G = W.mtGlobals();
  // At home nobody is a teacher or a student, so neither word may be on any page, nor anything about classes. Whatever is put on a page
  // during these tests is read, unless a test plays a school (playingSchool). (A video keeps its title and its channel's name.)
  const SCHOOLISH = /\b(teachers?|students?|pupils?|classmates?|classrooms?|invite links?|(my|your|a|the) class(es)?)\b/i, spoken = new Set();
  const reading = n => {
    const el = n.nodeType === 1 ? n : null, own = el || n.parentElement;
    if (!own || !own.isConnected || playingSchool || G.ACCOUNT.classroom() || own.closest('.credit, .vplayer, script, style')) return;
    const c = el ? el.cloneNode(true) : null; if (c) c.querySelectorAll('.credit, .vplayer, script, style').forEach(x => x.remove());
    const texts = [c ? c.textContent : n.data]; if (c) [c, ...c.querySelectorAll('[title], [alt], [aria-label], [placeholder]')].forEach(x => ['title', 'alt', 'aria-label', 'placeholder'].forEach(a => texts.push(x.getAttribute(a) || '')));
    texts.forEach(t => { const m = SCHOOLISH.exec(t); if (m) { const at = t.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' '); if (!spoken.has(at)) { spoken.add(at); ok(false, `a page at home speaks of “${m[0]}”: …${at}…`); } } });
  };
  // An iPhone zooms into a box whose text is smaller than 16px. The rule against that (css/style.css) is for touch screens; here it is made to
  // hold on this screen too, and every box put on a page is measured.
  const touch = [...D.styleSheets].flatMap(s => [...s.cssRules]).filter(r => r.media && /pointer: coarse/.test(r.media.mediaText)), small = new Set();
  ok(touch.length > 0, 'css/style.css has no rule for touch screens'); touch.forEach(r => (r.media.mediaText = 'all'));
  let boxes = 0;
  const measure = n => {
    if (n.nodeType !== 1 || !n.isConnected) return;
    [n, ...n.querySelectorAll('input, select, textarea')].forEach(x => {
      if (!/^(INPUT|SELECT|TEXTAREA)$/.test(x.tagName) || /^(checkbox|radio|range|color|file|hidden)$/.test(x.type)) return;
      const px = parseFloat(W.getComputedStyle(x).fontSize), name = `${x.tagName.toLowerCase()}#${x.id}.${x.className}`; boxes++;
      if (px < 16 && !small.has(name)) { small.add(name); ok(false, `an iPhone would zoom into ${name}: its text is ${px}px`); }
    });
  };
  measure(D.body);
  if (D.getElementById('swap')) { D.getElementById('swap').click(); await sleep(50); measure(D.body); ok(boxes >= 6, `only ${boxes} boxes were measured on the sign-in page and the page for a new profile`); }
  let read = 0, playingSchool = false;
  new W.MutationObserver(list => list.forEach(m => { read++; if (m.type === 'childList') m.addedNodes.forEach(n => { measure(n); reading(n); }); else reading(m.target); })).observe(D.documentElement, { childList: true, subtree: true, characterData: true });
  reading(D.body);

  // ---- new, and nobody has said for how many people it is (classroom.py, one_person): for one person, and then installed again for several ----
  // (only with a server of tests/ui.js, which starts it again for that. The attempts to get in from elsewhere are in tests/one-person.js.)
  if (G.ACCOUNT.one() === 'ask' && ASK.has('own')) await (async () => {
    const q = s => D.querySelector('#app ' + s), who = () => D.getElementById('who').textContent, says = () => (q('h1') ? q('h1').textContent : ''), A = G.ACCOUNT, mine = () => JSON.parse(G.DB.getItem(A.key()) || '{}'), practise = xp => G.DB.setItem(A.key(), JSON.stringify({ ...mine(), xp }));
    const took = [];
    const send = async (id, fill, done, what) => { Object.entries(fill).forEach(([k, v]) => { if (typeof v === 'boolean') q('#' + k).checked = v; else q('#' + k).value = v; }); q(id).closest('details') && (q(id).closest('details').open = true); const t = performance.now(); q(id + ' button[type=submit]').click(); ok(await until(done, 10000), `${what}, after ${Math.round(performance.now() - t)} ms: ${(q(id + ' .fb') || {}).textContent} ${says()}`); took.push(what + ' ' + Math.round(performance.now() - t)); };
    const calm = () => { G.TOUR.stop(); G.DB.setItem(A.key(), JSON.stringify({ ...mine(), tour: '2026-01-01' })); };
    const profile = async () => { W.location.hash = '#/'; await sleep(30); W.location.hash = '#/profile'; ok(await until(() => q('#tourbtn')), 'the profile page does not open'); };
    where = 'an installation for one person';
    ok(/Check this box for a multi-person installation/.test(q('#askf').textContent) && q('#askmany').checked === false && !q('#lf'), 'the first page does not ask, or the box is checked already');
    await send('#askf', { askmany: true }, () => q('#lf') && q('#first') && q('#pass2') && !q('#earlier'), 'with the box checked there is no page for an account'); q('#askagain').click(); ok(q('#askf') && q('#askmany').checked === false && !A.current(), 'there is no way back to the question');
    await send('#askf', {}, () => A.current() && q('.hero .card'), 'it does not just open');
    ok(says() === 'What would you like to learn today?' && /Profile/.test(who()) && !/Hi,|Sign out/.test(who()), `the greeting or the header: ${says()} / ${who()}`);
    ok(await until(() => G.TOUR.on()) && /Welcome!/.test(D.body.textContent), 'the guided tour is not offered'); calm();
    // its profile page: no username, no password, nothing to sign in with
    await profile(); ok(/Your profile/.test(says()) && !D.querySelector('#app input[type=password]') && !/username/i.test(q('table').textContent) && !/password/i.test(D.getElementById('app').textContent), 'the profile page knows a username or a password that nobody has');
    await send('#fnf', { fnfirst: 'Mia' }, () => /Mia/.test(says()) && /Hi, Mia/.test(who()), 'the name is not kept'); ok(/Saved/.test(q('.fb.good').textContent), 'nothing says that it was saved');
    ok(/Save a backup file.*Install it again, and check the box for a multi-person installation.*Create your account/.test(q('#more').textContent) && !q('#more form') && /#signin$/.test(q('#more a[target]').href) && /private link/.test(q('#phone').textContent), 'how to use it on a phone, or with several people, is not explained');
    await send('#fnf', { fnfirst: '' }, () => /Your profile/.test(says()) && !/Mia|Hi,/.test(says() + who()), 'the name can\'t be taken away again');
    // its sign-in runs out while somebody practices, and after a while away: nobody notices
    const out = () => W.fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Music-Tutor': '1' }, body: '{}' }), banner = () => D.getElementById('savebanner');
    await out(); practise(8); await sleep(500);
    ok(await until(() => !G.DB.state().failing) && banner().hidden, 'a sign-in that had run out was not renewed: ' + banner().textContent);
    await out(); await G.DB.reload(); ok(!A.current(), 'the test did not sign out'); W.location.hash = '#/'; W.dispatchEvent(new W.HashChangeEvent('hashchange')); ok(await until(() => A.current() && q('.hero .card')) && mine().xp === 8, 'after a while away it does not open by itself, or practice is missing');
    // there is no admin account either: its page says so, and leads to the profile page
    W.location.hash = '#/admin'; ok(await until(() => /set up for one person, so there are no accounts/.test(q('section').textContent)) && !q('#adf') && !q('input') && q('section a[href="#/profile"]'), 'the admin page of an installation for one person: ' + says());
    // on a phone: before the private link was opened there, and with it (what the server says to a phone is in tests/one-person.js)
    const real = { ...A }, turn = () => W.dispatchEvent(new W.HashChangeEvent('hashchange')); let sent = null; W.location.hash = '#/'; await sleep(30);
    try {
      Object.assign(A, { one: () => 'away', current: () => null, alone: () => false, onThisComputer: () => false, mayJoin: () => false, openHere: async x => { sent = x; throw new Error('This private link is not valid anymore.'); } });
      turn(); await sleep(30); ok(!q('input') && !q('button') && /for one person.*open the private link here/.test(q('.login').textContent), 'a phone that is not linked: ' + (q('.login') || {}).textContent);
      W.location.hash = '#/link/Zk3_x-9QpLm2Vb7TnR4wYA'; ok(await until(() => q('.fb.bad')) && sent && sent.link === 'Zk3_x-9QpLm2Vb7TnR4wYA' && /not valid anymore/.test(q('.fb.bad').textContent) && W.location.hash === '#/', 'a private link that is not valid anymore, or it stays in the address: ' + JSON.stringify(sent));
      Object.assign(A, { openHere: async x => { sent = x; Object.assign(A, real); } }); W.location.hash = '#/link/right'; ok(await until(() => q('.hero .card')) && sent.link === 'right' && W.location.hash === '#/', 'the private link does not lead to the lessons, or it stays in the address: ' + W.location.hash);
    } finally { Object.assign(A, real); }
    W.location.hash = '#/link/anything'; ok(await until(() => W.location.hash === '#/' && q('.hero .card')), 'the private link on a device that is open already'); await sleep(20);
    // two openings at the same time: the one that answers too late must not change the page anymore
    try {
      let late; Object.assign(A, { one: () => 'open', current: () => null, openHere: () => new Promise(r => { late = r; }) }); turn(); await sleep(20); ok(late && /Opening/.test((q('.login') || {}).textContent), 'the page does not say that it opens: ' + (q('.login') || {}).textContent);
      Object.assign(A, { openHere: async () => { Object.assign(A, real); } }); turn(); ok(await until(() => q('.hero .card')), 'the second of two openings does not lead to the lessons');
      A.current = () => null; if (late) late(); await sleep(30); ok(!q('.fb.bad') && q('.hero .card'), 'an opening that answers too late changes the page: ' + says().slice(0, 120));
    } finally { Object.assign(A, real); }
    // start again from the beginning: it stays open, and what was practiced is gone
    Object.assign(A, { onThisComputer: () => false }); try { await profile(); ok(q('#phone') && !q('#dpf'), 'on a phone everything can be cleared'); } finally { Object.assign(A, real); W.location.hash = '#/'; await until(() => q('.hero .card')); }
    await profile(); ok(/Start again from the beginning/.test(q('#dpf').closest('details').textContent), 'deleting has no name that fits'); await send('#dpf', { dpsure: true }, () => q('.hero .card') && A.current() && A.alone() && !mine().xp, 'starting again'); ok(says() === 'What would you like to learn today?', says()); calm();
    // installed again, for several people, while the page is still open: what can't be saved is kept, and goes into the first account with the rest
    practise(9); await G.DB.flushNow(); where = 'installed again for several people'; report('UI-TEST INSTALLED AGAIN several');
    let s = null; for (let i = 0; i < 150 && !(s && s.earlier); i++) { await sleep(100); s = await W.fetch('/api/store', { cache: 'no-store' }).then(r => r.json()).then(j => j.session, () => null); }
    if (!ok(s && s.earlier && !s.one && s.join, 'the server did not come back for several people: ' + JSON.stringify(s))) return;
    practise(11); ok(await until(() => !banner().hidden && /does not open here by itself anymore/.test(banner().textContent) && /What now/.test(banner().textContent), 6000), 'nobody is told that practice is not saved: ' + banner().textContent);
    await G.DB.reload(); ok(!A.current(), 'it still opens without an account'); W.location.hash = '#/'; turn();
    ok(await until(() => q('#lf') && q('#first') && q('#earlier')) && q('#earlier').checked && /practiced here so far/.test(q('#lf').textContent), 'the page for the first account does not offer the practice so far');
    await send('#lf', { first: 'Ann', user: 'ann-test', pass: 'ann-secret', pass2: 'ann-secret' }, () => A.current() && A.current().username === 'ann-test' && /Hi, Ann/.test(who()) && /Sign out/.test(who()), 'the first account');
    ok(mine().xp === 11 && !A.alone() && !A.earlier() && banner().hidden, 'the practice so far is not in the first account: ' + mine().xp); G.TOUR.stop();
    await profile(); ok(q('#cpf') && q('#npf') && q('#dppw') && !q('#fnf') && !q('#more') && /@ann-test/.test(q('table').textContent), 'the profile page of several people');
    await send('#dpf', { dppw: 'ann-secret', dpsure: true }, () => q('#lf') && q('#first') && !q('#earlier'), 'deleting the last of several people');
    ok(!A.current() && !A.one() && boxes >= 6, `somebody is signed in, or only ${boxes} boxes were measured`); await sleep(20); noErrors();
  })();
  if (G.ACCOUNT.list().some(u => u.username === ME[1])) await G.ACCOUNT.signIn(ME[1], ME[2]); else await G.ACCOUNT.signUp(...ME);
  G.DB.setItem(G.ACCOUNT.key(), JSON.stringify({ ...JSON.parse(G.DB.getItem(G.ACCOUNT.key()) || '{}'), tour: '2026-01-01' }));      // somebody new is offered the guided tour: it has checks of its own below
  W.location.hash = '#/progress'; await sleep(150);

  // ---- stand-ins: no sound, and a metronome that runs at SPB milliseconds a beat ----
  const LEAD = 25;                                 // milliseconds between its start and the first beat
  let metro = null, spbNow = SPB, leadNow = LEAD;
  const realLine = G.Sound.playLine, realHush = G.Sound.hush;
  const heard = [];                                // what the app asked to be played: ['play', notes] or ['line' | 'metro', notes]
  G.Sound.metro.start = o => { heard.push(['metro', o.notes || []]); metro = { t0: W.performance.now() + leadNow, spb: spbNow, countIn: o.countIn || 0, stop() {} }; return Promise.resolve(metro); };
  G.Sound.metro.stop = () => {};
  G.Sound.play = notes => { heard.push(['play', notes]); };
  G.Sound.playLine = notes => { heard.push(['line', notes]); return 0.01; };
  G.Sound.hush = () => {};
  G.Sound.useSamples = () => {};
  G.Sound.loadSamples = () => {};
  const realReady = G.Sound.ready, band = there => { G.Sound.ready = () => ({ then: f => f(there) }); };      // the recordings of named instruments: there at once, or not to be had
  band(true);
  const realRandom = W.Math.random;

  // ---- what a screen reader says ----
  // Every button, link and box needs a name in words: a picture sign alone (📈) or an example inside an empty box says nothing useful.
  const unnamed = new Set();
  function named(el) {
    [...el.querySelectorAll('a[href], button, input, select, textarea, summary, [role=button]')].forEach(e => {
      if (e.type === 'hidden' || !e.getClientRects().length || W.getComputedStyle(e).visibility === 'hidden') return;
      const inside = () => { const c = e.cloneNode(true); c.querySelectorAll('[aria-hidden=true]').forEach(x => x.remove()); return c.textContent + [...c.querySelectorAll('[aria-label], img[alt]')].map(x => x.getAttribute('aria-label') || x.alt).join(' '); };
      const name = e.getAttribute('aria-label') || (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) ? [...(e.labels || [])].map(l => { const c = l.cloneNode(true); c.querySelectorAll('select, textarea').forEach(x => x.remove()); return c.textContent; }).join(' ') || (e.type === 'submit' ? e.value : '') : inside()) || e.title;
      const key = `${e.tagName.toLowerCase()}#${e.id}.${e.className}`; if (!/[\p{L}\p{N}]/u.test(name || '') && !unnamed.has(key)) { unnamed.add(key); ok(false, `a screen reader has no name for ${key}: ${e.outerHTML.slice(0, 120)}`); }
    });
    el.querySelectorAll('div.fb, span.fb, p.fb').forEach(e => { if (!e.getAttribute('role') && !unnamed.has('fb')) { unnamed.add('fb'); ok(false, 'an answer from the app is not said aloud: ' + e.outerHTML.slice(0, 80)); } });
  }

  // ---- putting one item on screen ----
  function mount(it, mode) {
    D.getElementById('app').innerHTML = '<section class="stage"><div id="run"></div></section>';
    let finished;
    const done = new Promise(r => (finished = r));
    G.App.runner(D.getElementById('run'), [it], { mode, labels: true, onDone: finished });
    return { box: D.querySelector('#run .item'), done };
  }
  const $ = (box, sel) => box.querySelector(sel);
  const shown = (box, sel) => { const el = $(box, sel); return !!el && !el.hidden; };
  const transpose = it => (G.INSTRUMENTS.of(it.inst).transpose || 0);
  const midi = (it, m, t, vel) => G.Sound.onMidi(m + transpose(it), t == null ? W.performance.now() : t, vel == null ? 80 : vel);
  const expected = it => [...it.seq, ...(it.lh || [])].filter(e => !e.bar && !e.rest && !e.tied);

  // ---- playing each kind of exercise perfectly ----
  let chordsShown = [];                            // the staff of each chord of a chord exercise: they are on the page one after another
  const SOLVE = {
    mc(box, it) { box.querySelectorAll('.choice')[it.answer].click(); },
    play(box, it) { it.notes.forEach(n => midi(it, n.midi)); },
    place(box, it) {
      it.targets.forEach(name => {
        const p = G.M.parse(name);
        if (it.acc) $(box, `#accpal button[data-a="${p.acc || 0}"]`).click();
        const z = [...box.querySelectorAll('.pzone')].find(z => (it.exact ? +z.dataset.step === p.step : G.M.stepName(+z.dataset.step)[0] === p.letter));
        if (ok(z, `no place on the staff to click for ${name}`)) z.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
      });
    },
    placekey(box, it) {
      const sharp = it.key > 0, order = sharp ? 'FCGDAEB' : 'BEADGCF';
      $(box, `#accpal button[data-a="${sharp ? 1 : -1}"]`).click();
      for (let n = 0; n < Math.abs(it.key); n++) {
        const z = [...box.querySelectorAll('.pzone')].find(z => G.M.stepName(+z.dataset.step)[0] === order[n]);
        if (ok(z, `no place on the staff for ${order[n]}`)) z.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
      }
      $(box, '#alldone').click();
    },
    scoreq(box, it) {
      it.qs.forEach(([mode, , ans], k) => {
        const z = $(box, `.barzone[data-${mode}="${ans}"]`);
        if (ok(z, `question ${k + 1}: nothing to click for the answer`)) z.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
        if (shown(box, '#nextq')) $(box, '#nextq').click();
      });
    },
    async follow(box, it) {
      W.Math.random = () => 0;                        // the music then always stops after the first measure
      try {
        for (let r = 0; r < (it.rounds || 3); r++) {
          $(box, '#go').click();
          if (!ok(await until(() => /Where did the music stop/.test($(box, '#fb').textContent)), `round ${r + 1}: the music never stopped`)) return;
          $(box, '.barzone[data-bar="0"]').dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
        }
      } finally { W.Math.random = realRandom; }
    },
    async fluency(box, it) {
      // The note asked for is chosen with Math.random; a stand-in that records each choice tells us the answer.
      let cur = null;
      W.Math.random = () => { const r = realRandom(), cand = it.pool[Math.floor(r * it.pool.length)]; if (!(cur && cand.name === cur.name && it.pool.length > 1)) cur = cand; return r; };
      try {
        $(box, '#fgo').click();
        for (let k = 0; k < 6; k++) $(box, `#fbtns .choice[data-l="${cur.name[0]}"]`).click();
        await until(() => shown(box, '#nextx'), 2500);
      } finally { W.Math.random = realRandom; }
    },
    async improv(box, it) {
      const from = it.question ? 8 : 0, spb = 60000 / it.bpm, was = metro;
      $(box, '#go').click();
      await until(() => metro !== was);
      await sleep(0);
      const order = [...it.notes.filter(n => n.midi !== it.home.midi), it.home];
      for (let k = 0; k < 12; k++) midi(it, order[k === 11 ? order.length - 1 : k % order.length].midi, metro.t0 + (from + k * 0.5) * spb);
      await until(() => shown(box, '#nextx'), 4000);
    },
    chords(box, it) {
      const guitar = G.INSTRUMENTS.of(it.inst).fretted;
      chordsShown = [];
      it.chords.forEach(c => {
        if (!guitar) chordsShown.push(...faces($(box, '#show')));
        if (guitar) [...c.shape].forEach((ch, k) => { if (ch === 'x') return; const z = $(box, `#diagram [data-s="${6 - k}"][data-f="${parseInt(ch, 36)}"]`); if (ok(z, `${c.name}: no fret to click on string ${6 - k}, fret ${parseInt(ch, 36)}`)) z.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); });
        // on a bowed instrument each note has its own string: the same pitch can be found on others
        else c.midis.forEach((m, k) => { const z = $(box, `#diagram ${c.at ? `[data-st="${c.at[k][0]}"]` : ''}[data-midi="${m}"]`); if (ok(z, `${c.name}: no ${c.at ? 'place on the string' : 'key'} to click for note ${m}`)) z.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); });
        $(box, '#check').click();
      });
    },
    async timed(box, it, mode) {
      const once = async (untilSel, untilText) => {
        const was = metro;
        $(box, '#go').click();
        if (!(await until(() => metro !== was))) return ok(false, 'the metronome never started');
        await sleep(0);                                   // let the exercise take hold of the metronome
        expected(it).forEach(e => {
          const t = metro.t0 + e.at * metro.spb;
          (it.pitch ? [e, ...(e.also || [])] : [{ midi: 60 }]).forEach(x => {             // also: the other notes of a chord
            midi(it, x.midi, t, 80);
            G.Sound.onMidiOff(x.midi + transpose(it), t + (e.hold || e.beats || 0.5) * metro.spb * 0.9);
          });
        });
        return until(() => (untilText ? untilText.test($(box, '#fb').textContent) : shown(box, untilSel)), 6000);
      };
      if (mode === 'test') { if (!ok(await once(null, /scored run is open/), 'the slower run-through never finished')) return; }
      ok(await once('#nextx'), `the run never finished (the counter says “${($(box, '#count') || {}).textContent}”, the button “${($(box, '#go') || {}).textContent}”${D.body.contains(box) ? '' : ', and the exercise is no longer on the page'}; address ${W.location.hash})`);
    },
  };
  const kindOf = it => it.kind || 'play';
  const SLOW = { timed: 1, follow: 1, fluency: 1, improv: 1 };
  // Shorten the two kinds that run on a real clock, so each takes about a second.
  const prepare = it => (it.kind === 'fluency' ? { ...it, seconds: 1 } : it.kind === 'improv' ? { ...it, bpm: 6000 } : it);
  // What a perfect performance must score. Dynamics and touch are judged from how hard and how long the keys are
  // held, which this test does not try to shape, so those only have to finish.
  const floor = it => (it.kind === 'timed' && it.expr ? 0 : it.kind === 'timed' || it.kind === 'improv' ? 0.9 : 0.999);

  // ---- a finished test as it is kept for the learner and their teacher (js/papers.js) ----
  // What a staff, tab or strumming pattern says, whatever its size and colors: the height of every head, the signs, the time
  // signature, the fret numbers, the direction of each strum.
  const strums = s => [...s.querySelectorAll('.strum')].map(g => (g.classList.contains('ghost') ? 'rest' : $(g, 'line').getAttribute('y1')) + ($(g, '.xo') ? ' muted' : '')).join(' ');
  const face = s => (s.matches('.strums') ? strums(s) : heads(s));
  const heads = s => [...s.querySelectorAll('ellipse')].map(e => e.getAttribute('cy')).concat([...s.querySelectorAll('.acc, .tsig, .tabf')].map(t => t.textContent + (t.matches('.tabf') ? '@' + t.getAttribute('y') : ''))).join(' ');
  const faces = (el, not) => [...el.querySelectorAll('svg.staff:not(.system), svg.tab, svg.strums')].filter(s => !not || !s.closest(not)).map(face);
  const wordsOf = html => { const t = D.createElement('div'); t.innerHTML = html; t.querySelectorAll('svg, button').forEach(x => x.remove()); return t.textContent.replace(/\s+/g, ' ').trim(); };
  const COURSES = Object.fromEntries(G.LESSONS.map(l => [l.track, { name: l.track, icon: '' }]));
  // The list made from `papers`, put on screen without saving them, with every test open.
  function showPapers(papers, more) {
    const was = G.DB.getItem, text = typeof papers === 'string' ? papers : JSON.stringify({ papers, ...more }); G.DB.getItem = k => (k === G.ACCOUNT.key() ? text : was(k));
    const el = D.getElementById('app');
    try { G.PAPERS.draw(el, { lessons: G.LESSONS, tracks: COURSES, grade: G.App.grade }); } finally { G.DB.getItem = was; }
    openAll(el); return el;
  }
  const openAll = el => el.querySelectorAll('.paper').forEach(d => { d.open = true; d.ontoggle(); });
  const kept = { tests: 0, bytes: 0, most: 0 };
  // `asked`: [{ it, res, page }], page = the music that was on the page when the question was finished
  function checkPaper(L, asked) {
    const s = {}; G.PAPERS.save(s, { d: G.TUTOR.today(), id: L.id, pct: 90 }, asked.map(a => a.res));
    ok(s.papers[0].q.length && s.papers[0].q.every(x => typeof x.q === 'string' && x.s >= 0 && x.s <= 1), 'a kept test has a question without words or a score: a school\'s server would take it for made up (_adds_up in classroom.py)');
    const size = JSON.stringify(s.papers[0]).length; kept.tests++; kept.bytes += size; kept.most = Math.max(kept.most, size);
    const el = showPapers(s.papers), rows = [...el.querySelectorAll('.paper li:not(.none)')], none = el.querySelector('.paper .none');      // .none: the line that says nothing went wrong
    ok(!!none === asked.every(a => a.res.score > 0.995), none ? 'it says that nothing went wrong, but something did' : 'it does not say that nothing went wrong');
    if (!ok(rows.length === asked.length, `${asked.length} questions were asked and ${rows.length} are shown afterward`)) return;
    asked.forEach(({ it, res, page }, k) => {
      const row = rows[k], text = row.textContent.replace(/\s+/g, ' '), b = row.querySelector('.hear');
      where = `${L.id} test, looked at afterward, #${k + 1} (${kindOf(it)})`;
      ok(text.includes(wordsOf(it.q || it.title).slice(0, 200)), `the question is not shown (${text.slice(0, 80)})`);
      ok(row.querySelector('.pmark').textContent === (res.score >= 0.9 ? '✓' : res.score >= 0.7 ? '~' : '✗'), 'it has the wrong mark');
      if (kindOf(it) === 'mc') ok(text.includes('Answered: ' + wordsOf((it.tags || it.choices)[it.answer])) && !/Right answer/.test(text), `the answer given is not shown (${text.slice(-90)})`);
      const mine = kindOf(it) === 'mc' && it.tags ? faces(D.importNode(new W.DOMParser().parseFromString(it.choices[it.answer], 'text/html').body, true)) : [];
      ok(faces(row).join(' / ') === [...page, ...mine].join(' / '), `the music shown is not what was on the page (${faces(row).join(' / ').slice(0, 90)} instead of ${[...page, ...mine].join(' / ').slice(0, 90)})`);
      if (!ok(!!b === !!it.audio, it.audio ? 'what was heard cannot be played again' : 'there is a sound button on a question without sound') || !b) return;
      heard.length = 0; b.click();
      const a = it.audio, tidy = ns => ns.map(n => [[].concat(n.midi).join('+'), +n.at.toFixed(3), +n.len.toFixed(3), +(n.vol == null ? 0.4 : n.vol).toFixed(3), !!n.fixed, n.by || ''].join()).join(' ');
      ok(heard.length === 1 && (a.line ? heard[0][0] === 'line' && tidy(heard[0][1]) === tidy(a.line) : heard[0][0] === 'play' && JSON.stringify(heard[0][1]) === JSON.stringify(a.notes)), `another sound is played afterward (${JSON.stringify(heard).slice(0, 120)})`);
    });
  }

  const counts = {};
  // Timed exercises run on a 3 ms-per-beat stand-in metronome, so a brief pause in the browser can make a perfect run
  // land late. If one scores low, it is played once more before it counts as a failure, ten times slower and with a longer
  // lead, so that such a pause (over a tenth of a second at times, in Safari) no longer matters.
  let retries = 0;
  async function perfect(item, mode, again) {
    const it = prepare(item), kind = kindOf(it);
    if (!again) counts[kind] = (counts[kind] || 0) + 1;
    let m;
    try { m = mount(it, mode); } catch (e) { return ok(false, `could not be shown: ${e.message}`); }
    if (!ok(m.box && m.box.innerHTML.length > 40, 'nothing was drawn')) return;
    if (!again) { await sleep(0); named(m.box); }
    try { await SOLVE[kind](m.box, it, mode); } catch (e) { noErrors(); return ok(false, `could not be played: ${e.message}`); }
    noErrors();
    const page = kind === 'chords' ? chordsShown : faces(m.box, '.choices, .fb, .figs, #diagram');
    if (!ok(shown(m.box, '#nextx'), `no "Continue" after a perfect performance (feedback: ${($(m.box, '.fb') || {}).textContent || 'none'})`.slice(0, 260))) return;
    $(m.box, '#nextx').click();
    const res = (await m.done)[0];
    if (!ok(res && typeof res.score === 'number' && !Number.isNaN(res.score), 'no score was recorded')) return;
    const good = res.score >= floor(it) && res.score <= 1.0001;
    if (!good && kind === 'timed' && !again) { retries++; spbNow = SPB * 10; leadNow = LEAD * 10; try { return await perfect(item, mode, true); } finally { spbNow = SPB; leadNow = LEAD; } }
    ok(good, `a perfect performance scored ${Math.round(res.score * 100)}%${again ? ' (twice)' : ''}`);
    noErrors();
    return { it, res, page };
  }

  // ---- part 1: every lesson's practice set and test, played perfectly ----
  const t0 = performance.now();
  const lessons = (QUICK ? G.LESSONS.filter((_, k) => k % 10 === 0) : G.LESSONS).filter(mine);
  let n = 0;
  for (const L of lessons) {
    n++;
    if (n % 20 === 0) { statusEl.textContent = `Lesson ${n} of ${lessons.length} · ${checks} checks · ${failures.length} failures`; await sleep(0); }
    for (const [mode, make] of [['practice', () => L.practice()], ['test', () => L.test()]]) {
      let items = [];
      where = `${L.id} ${mode}`;
      try { items = make(); } catch (e) { ok(false, `could not build its items: ${e.message}`); continue; }
      const asked = [];
      for (let k = 0; k < items.length; k++) { where = `${L.id} ${mode} #${k + 1} (${kindOf(items[k])}) "${String(items[k].title || items[k].q || '').replace(/<[^>]+>/g, '').slice(0, 50)}"`; const r = await perfect(items[k], mode); if (r) asked.push(r); }
      if (mode === 'test' && asked.length) { where = `${L.id} test, looked at afterward`; try { checkPaper(L, asked); } catch (e) { ok(false, `could not be shown: ${e.message}`); } noErrors(); }
    }
  }
  const lessonChecks = checks;

  // ---- every Learn page: each sound button plays, a note on a staff can be tapped, “check yourself” answers ----
  const stored = () => JSON.parse(G.DB.getItem(G.ACCOUNT.key()) || '{}'), save = st => G.DB.setItem(G.ACCOUNT.key(), JSON.stringify(st));
  const pass = ids => Object.fromEntries(ids.map(id => [id, { best: 100, last: 100, attempts: 1, date: '2026-01-01', days: ['2026-01-01'] }]));
  const start = stored(), plain = h => { const d = D.createElement('i'); d.innerHTML = h; return d.textContent.trim(); };
  save({ ...start, progress: pass(G.LESSONS.map(l => l.id)) });
  // Browsers turn down the 201st change of address within ten seconds, and these pages go by faster than that, so wait when 150 are that recent.
  const moves = []; W.addEventListener('hashchange', () => moves.push(performance.now()));
  const room = async () => { while (moves.length >= 150 && performance.now() - moves[moves.length - 150] < 10500) await sleep(50); };
  // (the page is emptied first: two lessons can share a title, so the title alone would not show that the new one is up)
  const opened = async L => { await room(); D.getElementById('app').innerHTML = ''; W.location.hash = '#/lesson/' + L.id; return until(() => D.querySelector('.lesson-head h1') && D.querySelector('.lesson-head h1').textContent.trim() === plain(L.title) && D.querySelector('.steps button[data-k="1"]')); };
  let pageNo = 0;
  for (const L of lessons) {
    where = `${L.id} Learn page`;
    if (++pageNo % 40 === 0) { statusEl.textContent = `Learn page ${pageNo} of ${lessons.length} · ${checks} checks · ${failures.length} failures`; await sleep(0); }
    const tab = await opened(L);
    if (!ok(tab, 'the lesson did not open')) continue;
    tab.click();
    const pageEl = D.querySelector('#stage'), buttons = [...pageEl.querySelectorAll('[data-play],[data-tune],[data-line],[data-score]')];
    ok(buttons.length, 'there is nothing to listen to');
    for (const b of buttons) { const was = heard.length; b.click(); ok(heard.length > was && heard[heard.length - 1][1].length, `the button “${b.textContent.trim().slice(0, 40)}” plays nothing`); }
    const line = [...pageEl.querySelectorAll('.hs')].find(x => $(x, 'svg.staff') && !$(x, '.ncard') && $(x, '[data-play]'));
    if (line) {
      const marks = [...line.querySelectorAll('svg.staff .note:not(.rest)')], want = $(line, '[data-play]').dataset.play.split(' ');
      for (const k of [0, marks.length - 1]) { const r = marks[k].getBoundingClientRect(), was = heard.length; marks[k].dispatchEvent(new W.MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); const got = heard.length > was ? [].concat(heard[heard.length - 1][1][0]).join() : 'nothing'; ok(got === want[k], `tapping note ${k + 1} of a staff plays ${got}, not ${want[k]}`); }
    }
    // every label in a drawing is where the drawing put it, and none is cut off at the edge
    for (const t of pageEl.querySelectorAll('.figs svg text, svg.diagram text, svg.chordbox text, svg.fing text')) {
      const svg = t.ownerSVGElement, v = svg.viewBox.baseVal, b = t.getBBox(), want = t.getAttribute('text-anchor');
      ok(b.x >= v.x - 2 && b.x + b.width <= v.x + v.width + 2 && b.y >= v.y - 3 && b.y + b.height <= v.y + v.height + 4, `the label “${t.textContent}” in a drawing (${svg.getAttribute('class')}) runs off its edge`);
      if (want) ok(W.getComputedStyle(t).textAnchor === want, `the label “${t.textContent}” should be placed by its ${want}, but a style moves it`);
    }
    for (const ck of pageEl.querySelectorAll('.ck')) {
      const right = +ck.dataset.answer, cs = [...ck.querySelectorAll('[data-ck]')], wrong = cs.find(c => +c.dataset.ck !== right);
      wrong.click(); ok(wrong.disabled && /Not that one/.test($(ck, '.ckmsg').textContent) && $(ck, '.ckx').hidden, 'a wrong choice in “check yourself” is not turned down, or gives the answer away');
      cs[right].click(); ok(/Yes/.test($(ck, '.ckmsg').textContent) && !$(ck, '.ckx').hidden && $(ck, '.ckx').textContent.trim(), 'the right choice in “check yourself” is not accepted and explained');
    }
    noErrors();
  }
  save(start);

  // ---- part 2: the practice room (first, middle and last unit of every course) ----
  const tracks = [...new Set(G.LESSONS.map(l => l.track))];
  for (const track of (QUICK ? tracks.slice(0, 4) : tracks).filter(mine)) {
    const top = Math.max(...G.LESSONS.filter(l => l.track === track).map(l => l.unit));
    for (const u of [...new Set([1, Math.ceil(top / 2), top])]) {
      for (const type of G.PRACTICE.types(track, u)) {
        let items = [];
        where = `practice room ${track} unit ${u} "${type.label}"`;
        try { items = [].concat(type.make()).filter(Boolean); } catch (e) { ok(false, `could not build its items: ${e.message}`); continue; }
        for (let k = 0; k < items.length; k++) { where = `practice room ${track} unit ${u} "${type.label}" #${k + 1} (${kindOf(items[k])})`; await perfect(items[k], 'practice'); }
      }
    }
  }

  // ---- part 3: playing wrong on purpose ----
  if (PART === Math.min(1, PARTS - 1)) {                 // (the second part, if the work is shared out: the first has the practice room)
  const first = (kind, pred = () => true) => { for (const L of G.LESSONS) for (const it of L.practice()) if (kindOf(it) === kind && pred(it)) return it; return null; };
  const finish = async m => { $(m.box, '#nextx').click(); return (await m.done)[0]; };
  {
    where = 'wrong answers: multiple choice';
    const it = first('mc'), m = mount(it, 'practice'), wrong = it.answer === 0 ? 1 : 0;
    m.box.querySelectorAll('.choice')[wrong].click();
    ok(/fb bad/.test($(m.box, '.fb').className), 'a wrong choice is not marked wrong');
    ok(m.box.querySelectorAll('.choice')[it.answer].classList.contains('right'), 'the right answer is not shown');
    m.box.querySelectorAll('.choice')[it.answer].click();            // a second click must not change the result
    ok((await finish(m)).score === 0, 'a wrong choice did not score 0');
  }
  // several items one after another, as in a lesson; box() is the one on screen
  const mountSet = (items, opt) => { D.getElementById('app').innerHTML = '<section class="stage"><div id="run"></div></section>'; let fin; const done = new Promise(r => (fin = r)); G.App.runner(D.getElementById('run'), items, { mode: 'practice', labels: true, onDone: fin, ...opt }); return { box: () => D.querySelector('#run .item'), done }; };
  const byEar = () => first('mc', i => i.audio), silent = () => first('mc', i => !i.audio && !i.hear);
  {
    where = 'a note named wrongly is heard beside the right one';
    const it = first('mc', i => i.hear && !i.audio && i.hear.each && i.hear.each.some((x, k) => x && k !== i.answer)), k = it.hear.each.findIndex((x, j) => x && j !== it.answer);
    save({ ...stored(), noteSound: true });
    let m = mountSet([it], { track: 'reading' });
    heard.length = 0;
    m.box().querySelectorAll('.choice')[k].click();
    ok($(m.box(), '.hearboth'), 'there is no button to hear the two names again');
    ok(heard.length === 1 && heard[0][1].join() === [...it.hear.each[k], ...it.hear.notes].join(), `the wrong note and the right one were not played (${JSON.stringify(heard)})`);
    m = mountSet([it], { track: 'reading' });
    D.querySelector('#nsound').click();                                        // note sounds off
    heard.length = 0;
    m.box().querySelectorAll('.choice')[it.answer].click();
    ok(!heard.length, 'a note was played although note sounds are off');
    D.querySelector('#nsound').click();
    ok(stored().noteSound === true, 'note sounds did not come back on');
  }
  {
    where = 'leaving out listening questions';
    let m = mountSet([byEar(), byEar(), silent()], { track: 'reading' });
    ok($(m.box(), '#listen') && $(m.box(), '#noear'), 'a listening question offers no way to leave it out');
    $(m.box(), '#noear').click();
    ok(!$(m.box(), '#listen'), 'the next question is still a listening question');
    m.box().querySelectorAll('.choice')[silent().answer].click(); $(m.box(), '#nextx').click();
    let res = await m.done;
    ok(res.filter(Boolean).length === 1, `questions that were left out were counted (${res.length} results)`);
    m = mountSet([byEar(), silent()], { track: 'reading' });
    ok(!$(m.box(), '#listen'), 'the choice was forgotten in the next set');
    m = mountSet([byEar(), silent()], { track: 'ear' });
    ok($(m.box(), '#listen') && !$(m.box(), '#noear'), 'the ear-training course must always ask its listening questions');
    m = mountSet([byEar(), silent()], { track: 'reading' });
    const back = [...D.querySelectorAll('#run .nsound')].find(b => /Listening questions off/.test(b.textContent));
    if (ok(back, 'there is no way to bring listening questions back')) { back.click(); m = mountSet([byEar(), silent()], { track: 'reading' }); ok($(m.box(), '#listen'), 'listening questions did not come back'); }
    m = mountSet([byEar(), silent()], { track: 'reading', mode: 'test' });
    ok($(m.box(), '#listen') && !$(m.box(), '#noear'), 'a question could be dropped in the middle of a graded test');
  }
  {
    where = 'a graded test with listening questions left out';
    // a theory lesson whose test always mixes both kinds and has multiple choice only, so that any answers will finish it
    const L = G.LESSONS.find(l => l.track === 'theory' && Array.from({ length: 6 }, () => l.test()).every(t => t.every(x => kindOf(x) === 'mc') && t.some(x => x.audio) && t.some(x => !x.audio)));
    if (ok(L, 'no theory test mixes listening questions with others anymore: this check needs another lesson')) {
      const was = stored(), stage = () => D.querySelector('#stage'), last = () => (stored().history || []).slice(-1)[0];
      save({ ...was, noEar: false, progress: pass(G.LESSONS.map(l => l.id)), history: [] });
      const take = async () => {                                              // start the test and answer everything, no matter how
        $(stage(), '#start').click();
        let n = 0;
        while (!$(stage(), '.result') && n < 60) { const c = stage().querySelector('.choice'), nx = $(stage(), '#nextx'); if (nx && !nx.hidden) { nx.click(); n++; } else if (c) c.click(); await sleep(0); }
        return n;
      };
      await opened(L); D.querySelector('.steps button[data-k="3"]').click();
      const sw = () => $(stage(), '#earswitch');
      ok(sw() && /answered by ear/.test(stage().textContent), 'the page before the test does not say that some questions are answered by ear');
      const all = await take(), full = (stored().papers || []).slice(-1)[0];
      { const s = {}, N = G.PAPERS.KEEP; for (let k = 0; k < N + 5; k++) G.PAPERS.save(s, { d: G.TUTOR.today(), id: L.id, pct: k }, []); ok(s.papers.length === N && s.papers[N - 1].pct === N + 4, `the last ${N} tests should be kept, the newest among them (${s.papers.length} are)`); ok(new Set(s.papers.map(p => p.k)).size === N, 'two tests with the same answers can\'t be told apart'); }
      ok(full && full.id === L.id && full.pct === last().pct && full.q.length === all && !full.left, `the test was not kept with its ${all} questions`);
      ok($(stage(), '.result') && last() && !last().left && !/left out/.test($(stage(), '.result').textContent), 'a whole test is reported as if something had been left out');
      $(stage(), '#retake').click();
      const some = /(\d+|One) questions? in this test/.exec(stage().textContent);
      sw().click(); ok(some && new RegExp(`${some[1] === 'One' ? 1 : some[1]} listening question`).test(stage().textContent), 'changing the choice draws a different test');
      sw().click(); sw().click();
      const said = /(\d+) listening questions? will be left out/.exec(stage().textContent.replace(/\s+/g, ' ')), rest = said && await take();
      ok(said && rest === all - said[1], `${said ? said[1] : 'no'} questions should be left out of ${all}, and ${rest} were asked`);
      ok(said && last().left === +said[1] && new RegExp(`${said[1]} listening questions? w(as|ere) left out`).test($(stage(), '.result').textContent.replace(/\s+/g, ' ')), 'the result does not say that listening questions were left out');
      W.location.hash = '#/summary'; await until(() => D.querySelector('.summary'));
      ok(/%\s*\([A-F], \d+ listening questions? left out\)/.test(D.querySelector('.summary').textContent), 'the summary for a teacher or parent does not show it');
      W.location.hash = '#/progress'; await until(() => D.querySelector('#ptests .paper'));
      const seen = [...D.querySelectorAll('#ptests .paper')]; ok(seen.every(d => !d.open && !d.querySelector('li')), 'tests should be closed until somebody opens one'); openAll(D);
      ok(seen.length === 2 && /left out/.test(seen[0].textContent) && !/left out/.test(seen[1].querySelector('summary').textContent), 'the Progress page does not list both tests, the newest first');
      ok(seen[1] && seen[1].querySelectorAll('li:not(.none)').length === all, 'the Progress page does not show every question of a test');
      save(was); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60);
    }
  }
  {
    where = 'mistakes in a test, looked at afterward';
    const asked = (kind, pred = () => true) => { for (const L of G.LESSONS) for (const it of L.test()) if (kindOf(it) === kind && pred(it, L)) return it; return null; };
    // The slower run before a scored one lasts a twentieth of a second here: on a busy computer, or a phone, it can be over before its notes arrive. Then it is played again.
    const warmUp = async (m, it) => { for (let k = 0; k < 3; k++) { const was = metro; $(m.box(), '#go').click(); await until(() => metro !== was); await sleep(0); expected(it).forEach(e => midi(it, it.pitch ? e.midi : 60, metro.t0 + e.at * SPB)); await until(() => !/Stop/.test($(m.box(), '#go').textContent), 6000); if (/scored run is open/.test($(m.box(), '#fb').textContent)) return; } };
    const run = (it, opt) => mountSet([it], { mode: 'test', ...opt }), over = async m => { $(m.box(), '#nextx').click(); const s = {}; G.PAPERS.save(s, { d: G.TUTOR.today(), id: 'reading-1', pct: 50 }, await m.done); return showPapers(s.papers).querySelector('.paper li'); };
    const words = row => row.textContent.replace(/\s+/g, ' '), marks = row => [...row.querySelectorAll('.note:not(.rest), .tabn, .strum:not(.ghost)')].map(n => (n.classList.contains('n-bad') ? '✗' : n.classList.contains('n-warn') ? '~' : '-') + ((n.querySelector('.nlabel') || {}).textContent || '')).join(' ');
    let it = asked('mc', i => !i.tags && !i.audio), no = (it.answer + 1) % it.choices.length, m = run(it);
    m.box().querySelectorAll('.choice')[no].click();
    let row = await over(m);
    ok(words(row).includes(`Answered: ${wordsOf(it.choices[no])}. Right answer: ${wordsOf(it.choices[it.answer])}`) && $(row, '.pmark').textContent === '✗', `a wrong choice is not shown with the right one (${words(row).slice(-120)})`);
    it = asked('mc', i => i.tags && i.choices.every(c => /class="staff"/.test(c))); no = (it.answer + 1) % it.choices.length; m = run(it);
    const pics = [...m.box().querySelectorAll('.choice')].map(c => faces(c)[0]);
    m.box().querySelectorAll('.choice')[no].click(); row = await over(m);
    ok(faces(row).join(' / ') === [pics[no], pics[it.answer]].join(' / ') && words(row).includes(it.tags[no]) && words(row).includes(it.tags[it.answer]), 'the picture chosen and the right one are not both shown');
    for (const inst of ['piano', 'guitar', 'eguitar']) {                                  // three misses on the first note, one on the second
      it = asked('play', (i, L) => L.track === inst && i.notes.length >= 4 && i.notes[0].midi !== i.notes[1].midi); m = run(it, { track: inst });
      for (let k = 0; k < 3; k++) midi(it, it.notes[0].midi + 1);
      midi(it, it.notes[1].midi + 1); it.notes.slice(1).forEach(n => midi(it, n.midi)); row = await over(m);
      ok(marks(row) === ['✗✗', '~~', ...it.notes.slice(2).map(() => '-')].join(' '), `${inst}: the notes missed are not marked (${marks(row)})`);
      ok(new RegExp(`Missed: ${it.notes[0].name} \\(played [^)]+\\) ×3; ${it.notes[1].name} \\(played`).test(words(row)), `${inst}: the notes missed are not listed (${words(row).slice(-90)})`);
    }
    it = asked('play', (i, L) => L.track === 'reading' && !i.byEar && i.notes.length >= 3); m = run(it, { track: 'reading' });
    { const letter = G.M.parse(it.notes[0].spelled || it.notes[0].name).letter, other = letter === 'C' ? 'D' : 'C', nameOf = n => { const p = G.M.parse(n.spelled || n.name); return p.letter + ({ 1: '♯', '-1': '♭' }[p.acc] || ''); }, press = c => $(m.box(), `#nbtns [data-n="${c}"]`).click();
      press(other); it.notes.forEach(n => press(nameOf(n))); row = await over(m);
      ok(marks(row).startsWith('~~ -') && words(row).includes(`(answered ${other})`), `a note named wrongly is not marked (${marks(row)} ${words(row).slice(-60)})`); }
    it = asked('place', i => !i.acc); m = run(it);
    { const p = G.M.parse(it.targets[0]), z = [...m.box().querySelectorAll('.pzone')].find(x => G.M.stepName(+x.dataset.step)[0] !== p.letter); z.dispatchEvent(new W.MouseEvent('click', { bubbles: true })); SOLVE.place(m.box(), it); row = await over(m);
      ok(marks(row) === ['~~', ...it.targets.slice(1).map(() => '-')].join(' ') && /\(answered [A-G]/.test(words(row)), `a note put in the wrong place is not marked (${marks(row)} ${words(row).slice(-60)})`); }
    // violin, through the microphone: every note right and on time, but the first two are 30 cents sharp
    it = asked('timed', (i, L) => L.track === 'violin' && i.pitch && !i.expr && !i.byEar && i.pulse === 1 && expected(i).length >= 4 && expected(i).length <= 9 && expected(i).every((e, k, a) => !k || e.at - a[k - 1].at >= 1)); m = run(it);
    { await warmUp(m, it); const was = metro; spbNow = 250; $(m.box(), '#go').click(); await until(() => metro !== was); await sleep(0);
      const list = expected(it);
      for (let k = 0; k < list.length; k++) { const at = metro.t0 + list[k].at * 250 + 45; while (W.performance.now() < at) await sleep(1); G.Sound.lastOnsetTime = G.Sound.noteStart = at; G.Sound.onNote(list[k].midi + transpose(it), k < 2 ? 30 : 2); }
      ok(await until(() => shown(m.box(), '#nextx'), 20000), 'the scored run never finished'); spbNow = SPB; row = await over(m);
      ok(marks(row).startsWith('~~ ~~ -') && !/✗/.test(marks(row)) && words(row).includes(`intonation: 2 of ${list.length} right notes more than 15 cents out`), `notes out of tune are not marked (${marks(row)} ${words(row).slice(-90)})`); }
    // chords (each is on the page only until it is played) and strumming patterns keep their music too
    for (const [id, has] of [['piano-5', i => i.kind === 'chords'], ['guitar-6c', i => i.kind === 'timed' && !i.pitch]]) {
      const L = G.LESSONS.find(l => l.id === id), all = []; where = `${id} test`;
      for (const i of L.test()) { const r = await perfect(i, 'test'); if (r) all.push(r); }
      ok(all.some(a => has(a.it) && a.page.length), 'the question this check is about is no longer in that test'); checkPaper(L, all); where = 'mistakes in a test, looked at afterward';
    }
    // a short rhythm (so that two slips cost a grade), at a real tempo: one note left out and one played 110 ms late (each with a beat of room around it)
    const room = i => expected(i).map((e, k, a) => (k > 0 && k < a.length - 1 && e.at - a[k - 1].at >= 1 && a[k + 1].at - e.at >= 1 ? k : -1)).filter(k => k > 0);
    it = asked('timed', i => !i.expr && !i.lh && !i.byEar && i.pulse === 1 && expected(i).length <= 9 && room(i).length >= 4 && room(i)[3] - room(i)[0] >= 3); m = run(it);
    { const [gone, , , late] = room(it); await warmUp(m, it);
      const was = metro; spbNow = 250; $(m.box(), '#go').click(); await until(() => metro !== was); await sleep(0);
      expected(it).forEach((e, k) => { if (k !== gone) midi(it, it.pitch ? e.midi : 60, metro.t0 + e.at * 250 + (k === late ? 110 : 0)); });
      ok(await until(() => shown(m.box(), '#nextx'), 20000), 'the scored run never finished'); spbNow = SPB; row = await over(m);
      const want = expected(it).map((_, k) => (k === gone ? '✗✗' : k === late ? '~~' : '-')).join(' '), sounding = marks(row).split(' ');
      ok(sounding.filter((_, k) => !it.seq.filter(e => !e.bar && !e.rest)[k].tied).join(' ') === want, `the missed and the late note are not marked (${marks(row)} instead of ${want})`);
      ok(/on the beat/.test(words(row)), 'how much of the rhythm was on the beat is not shown'); }
    noErrors();
  }
  {
    where = 'a tampered save, seen by a teacher'; playingSchool = true;
    const bad = '"\'><img src=x onerror=top.hacked=1><script>top.hacked=1</script><a href=javascript:alert(1)>x</a>', id = 'reading-1', d = G.TUTOR.today(), long = 'treble;0;4/4;;' + Array(90).fill('C4:q').join(' ');
    const lines = [bad, 5, null, {}, 'treble;0;;;' + bad, 'treble;0;;;C4:q" onload="x', 'treble;0;;;H9:q', 'tab;0;;;9.99:q', 'treble;0;4/4;0;C4:q', 'treble;0;;;__proto__'], sounds = [bad, 5, {}, 'n;0.5;60 99999', 'n;0.5;60" onclick="x', 'l;84;60,0,1,99', 'l;84;60,0,1', 'l;999;60,0,1,0.4,f', 'l;84;' + Array(20).fill('60+61+62+63+64+65,0,1,0.7').join(' '), 'l;84;' + Array.from({ length: 20 }, (_, k) => `60+61+62+63,${k / 100},0,0.7`).join(' '), 'n;0.5;' + Array(200).fill('60').join(' '), 'n;0.5;60+61+62+63+64', 'l;84;60,0,1,0', 'l;30;60,64,16,0.4', 'n;2;' + Array(24).fill('60').join(' ')], broken = { toString: null };
    let el = showPapers('{"papers":[{"d":"' + d + '","id":"reading-1","pct":1,"q":' + '['.repeat(50000) + ']'.repeat(50000) + '},{"d":"' + d + '","id":"reading-1","pct":80,"q":[{"q":"fine","a":"x","s":1}]}]}');
    ok(el.querySelectorAll('.paper').length === 1 && /fine/.test(el.textContent), 'one damaged test hides the others');
    el = showPapers([{ d, id, pct: broken, left: broken, q: [{ q: 'numbers that are none', a: 'x', s: broken }] }, null, 5, 'x', [], { d, id }, { d, id, q: 5 }, { d: bad, id, q: [] }, { d: [d], id, q: [] }, { d, id: bad, q: [] }, { d, id: 'constructor', q: [] }, { d, id, pct: bad, left: bad, q: [null, 7, [], {}, { q: bad, s: bad, a: bad, r: bad, p: lines, h: bad, c: [bad, bad], m: [bad, 5, {}], n: [bad] }, { q: {}, a: {}, m: 'x', p: 'y', n: {}, c: 3, s: 1e9 }, ...sounds.map(h => ({ q: 'sound', a: 'x', s: 0, h }))] },
      { d, id, pct: 1e99, left: -5, q: Array(100).fill({ q: 'x', a: 'y', s: 1 }) }, { d, id, pct: 90, q: Array(3000).fill({ q: 'x'.repeat(4000), a: 'y', s: 1, p: Array(40).fill(long) }) }, { d, id, pct: 90, q: Array(4).fill({ q: 'x', p: Array(10).fill(long) }) }]);
    const box = el.querySelector('label.chk'), all = [...el.querySelectorAll('*')].filter(x => x !== box && x !== box.firstChild), TAGS =      // (“Show only what went wrong” is the app's own)
      'P DETAILS SUMMARY SPAN B OL LI DIV BUTTON SVG G TEXT LINE ELLIPSE RECT CIRCLE POLYGON PATH'.split(' ');
    ok(el.querySelectorAll('.paper').length === 4, `a test that makes no sense is shown, or a real one is not (${el.querySelectorAll('.paper').length} instead of 4)`);
    const odd = all.filter(x => !TAGS.includes(x.tagName.toUpperCase()) || [...x.attributes].some(a => /^on|^href$|^src$/i.test(a.name)));
    ok(!odd.length && !W.hacked && !W.top.hacked, `something from a student's save became part of the page (${odd.slice(0, 2).map(x => x.outerHTML.slice(0, 80)).join(' ')})`);
    ok(all.length < 20000 && [...el.querySelectorAll('.paper')].every(x => x.querySelectorAll('li:not(.none)').length <= 60), `an enormous save makes an enormous page (${all.length} parts)`);
    const loud = [...el.querySelectorAll('.hear')].flatMap(b => (b.dataset.line ? JSON.parse(b.dataset.line).map(n => n.vol) : []));
    ok(loud.length === 2 && loud.every(v => v <= 0.7) && el.querySelectorAll('.hear').length === 2, `a tampered sound could be played too loudly (${el.querySelectorAll('.hear').length} buttons, loudness ${loud})`);
    await sleep(5); playingSchool = false;
  }
  {
    where = 'the class page, as a teacher sees it'; playingSchool = true;
    let damaged = '';
    const cctx = { lessons: G.LESSONS, tracks: COURSES, grade: G.App.grade, mastered: () => false, esc: s => String(s).replace(/</g, '&lt;') }, A = G.ACCOUNT, was = stored(), real = {}, swap = o => Object.keys(o).forEach(k => { real[k] = A[k]; A[k] = o[k]; }), q = [{ q: 'Which note is this?', s: 0, a: 'G', r: 'E', p: ['treble;0;;;E4:w'] }], fine = { q: 'How many lines?', s: 1, a: '5' };
    save({ ...was, history: [{ d: G.TUTOR.today(), id: 'reading-1', pct: 80 }], papers: [{ d: G.TUTOR.today(), id: 'reading-1', pct: 80, q }, { d: G.TUTOR.today(), id: 'theory-1', pct: 80, q: [...q, fine] }] });
    swap({ classroom: () => true, live: async () => ({ now: 1, all: ['kim', 'sam'], ago: {}, students: {} }), current: () => ({ username: 'tess', first: 'Tess', role: 'teacher' }), classes: () => [{ id: 'c1', name: 'Class 1' }], studentsOf: () => [{ username: 'sam', first: 'Sam' }, { username: 'kim', first: 'Kim', allowed: ['reading'] }], viewAs: (u, fn) => { const cur = A.current, get = G.DB.getItem; A.current = () => ({ username: u, first: u }); if (damaged === u) G.DB.getItem = k => (k === A.key() ? JSON.stringify({ log: { [G.TUTOR.today()]: { toString: null } }, progress: { 'reading-1': { best: { toString: null } } }, history: [null], papers: { length: 3 } }) : get(k)); try { return fn(); } finally { A.current = cur; G.DB.getItem = get; } } });
    try {
      const el = D.getElementById('app');
      const page = cls => G.CLASSES.teacher(el, cctx, cls).catch(e => ok(false, `the page did not open: ${e.message}`));
      await page('c1');
      const cards = [...el.querySelectorAll('.student')], box = c => c.querySelector('.tests');
      if (ok(cards.length === 2 && cards.every(box), 'the students have no list of recent tests')) {
        cards.forEach(c => (box(c).open = true)); await until(() => cards.every(c => box(c).querySelector('.paper'))); openAll(el);
        ok(/Answered: G\. Right answer: E/.test(box(cards[0]).textContent) && faces(box(cards[0])).length === 2, 'a question is not shown with the answer given, the right answer and its music');
        ok(box(cards[0]).querySelectorAll('.paper').length === 2 && box(cards[1]).querySelectorAll('.paper').length === 1, 'only tests in courses the student may use belong on the page');
        ok(cards.every(c => /^Lessons available/.test(c.querySelector('.lessonsbox summary').textContent) && c.querySelector('.lessonsbox [data-picker]')), 'the lesson picker is not in its own box');
        const tick = box(cards[0]).querySelector('input'), seen = li => W.getComputedStyle(li).display !== 'none', rows = () => [...box(cards[0]).querySelectorAll('li')].filter(seen).length;
        const both = rows(); tick.click(); ok(both === 3 && rows() === 2, `“Show only what went wrong” shows ${rows()} of ${both} questions instead of 2 of 3`);
        W.print = () => {}; el.querySelector('#tprint').click();             // (with the tests still open)
        ok(cards.every(c => c.querySelector(':scope > details').open && !box(c).open && !c.querySelector('.lessonsbox').open), 'printing the summaries prints something else as well');
        damaged = 'kim'; await page('c1');
        const [sam, kim] = el.querySelectorAll('.student');
        ok(sam && kim && /Practice summary/.test(sam.textContent) && /is damaged/.test(kim.textContent), 'one student\'s damaged save keeps the teacher from seeing the class');
        await page(); ok(/2 students/.test(el.textContent), 'and from seeing the list of classes');
      }
    } finally { Object.assign(A, real); save(was); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
    await sleep(5); playingSchool = false;
  }
  {
    where = 'questions played by recorded instruments';
    for (const id of Object.keys(G.EAR.PLAYERS)) ok(await realReady(G.EAR.by(id)), `the recordings of the ${id} can't be fetched, or are not sounds`);
    ok(!(await realReady([{ midi: 20, at: 0, len: 1, by: 'flute' }])), 'a recording that does not exist counts as being there');
    ok(G.Sound.players.includes('flute') && Object.keys(G.EAR.PLAYERS).every(id => G.Sound.players.includes(id)), 'an instrument the questions use is not one that can be played');
    // a recording lasts three seconds. A blown or bowed note that is held for longer goes on without a gap; a struck one dies away
    const starts = [], proto = W.AudioBufferSourceNode.prototype, begin = proto.start;
    proto.start = function (at, from) { starts.push([at, at + (this.buffer.duration - (from || 0)) / this.playbackRate.value]); return begin.call(this, at, from); };
    try {
      for (const [by, midi, sec, one] of [['cello', 48, 1.5, true], ['cello', 48, 4.4], ['flute', 74, 9], ['tuba', 36, 6], ['piano', 60, 4, true], ['mallets', 72, 4, true]]) {
        const note = [{ midi, at: 0, len: sec / 0.95, vol: 0.001, by }]; await realReady(note); starts.length = 0; realLine(note, 60);
        const until = starts.length && starts[0][0] + sec, whole = starts.every(([at], i) => !i || at < starts[i - 1][1]) && starts.length && starts[starts.length - 1][1] >= until;
        ok(one ? starts.length === 1 : starts.length > 1 && whole, `a note of ${sec} s on the ${by} is played by ${starts.length} recordings${one || whole ? '' : ', with a gap or cut short'}`);
      }
    } finally { proto.start = begin; realHush(); }
    // without its recordings a phrase is not played at all: a piano in place of a flute would be a wrong answer
    const it = G.EAR.player(), m = mount(it, 'practice'), stage = () => D.getElementById('stage'), press = () => { heard.length = 0; $(m.box, '#listen').click(); return heard.length; }, sorry = () => m.box.querySelectorAll('.noband').length;
    band(false); ok(press() === 0 && press() === 0 && sorry() === 1, `without recordings ${heard.length} phrases are played, and it says so ${sorry()} times`);
    band(true); ok(press() === 1 && heard[0][1].length === it.audio.line.length && heard[0][1].every((n, i) => n.by === it.audio.line[i].by) && !sorry(), 'once the recordings are there, the phrase is not played, or the apology stays');
    // a test that needs them does not begin without them, and nothing is counted
    const L = G.LESSONS.find(l => l.id === 'ear-instruments'), was = stored();
    save({ ...was, progress: pass(G.LESSONS.filter(l => l.track === 'ear' && l.unit < L.unit).map(l => l.id)), history: [] });
    try {
      band(false); await opened(L); D.querySelector('.steps button[data-k="3"]').click(); $(stage(), '#start').click(); await sleep(20);
      ok(/could not be fetched/.test(stage().textContent) && !stage().querySelector('.choice') && !(stored().progress || {})[L.id], 'a test begins without the sounds it needs');
      band(true); $(stage(), '#retry').click(); $(stage(), '#start').click(); await until(() => stage().querySelector('.item *')); ok(/Question 1 of/.test(stage().textContent), 'the test does not begin once the sounds are there');
    } finally { band(true); save(was); W.location.hash = '#/progress'; await sleep(60); }
    // an edited save can name no other instrument
    for (const [h, n] of [['l;112;flute 72,0,1,0.5 74,1,1,0.5', 2], ['l;112;flute 72,0,1,0.5 cello 48,0,2,0.4', 2], ['l;112;kazoo 72,0,1,0.5', 0], ['l;112;constructor 72,0,1,0.5', 0], ['l;112;flute', 0], ['l;112;72,0,1,0.5,flute', 0], ['n;0.7;flute 60', 0], ['l;112;Flute 72,0,1,0.5', 0],
      ['l;240;mallets ' + Array.from({ length: 30 }, (_, i) => `72,${i / 2},0.1,0.7`).join(' '), 0], ['l;60;mallets ' + Array.from({ length: 12 }, (_, i) => `72,${i},0.1,0.7`).join(' '), 12],
      ['l;60;flute ' + [0, 0.095].flatMap(at => [60, 64, 67, 72].map(n => `${n},${at},0.1,0.7`)).join(' '), 0]]) {      // (blows on a xylophone ring on: many in quick succession add up)
      const b = showPapers([{ d: G.TUTOR.today(), id: 'ear-instruments', pct: 80, q: [{ q: 'x', s: 1, a: 'y', h }] }]).querySelector('.hear'), l = b ? JSON.parse(b.dataset.line) : [];
      ok(l.length === n && l.every(x => G.Sound.players.includes(x.by)) && (n < 2 || !/cello/.test(h) || l[1].by === 'cello'), `“${h}” becomes ${b ? b.dataset.line : 'no sound'}`);
    }
    noErrors();
  }
  {
    where = 'a class with a grade level'; playingSchool = true;
    const A = G.ACCOUNT, was = stored(), real = {}, swap = o => Object.keys(o).forEach(k => { if (!(k in real)) real[k] = A[k]; A[k] = o[k]; }), me = A.current(), el = D.getElementById('app'), kls = { id: 'c1', name: 'Class 1' }, asked = [];
    const cctx = { lessons: G.LESSONS, tracks: COURSES, grade: G.App.grade, mastered: () => false, esc: s => String(s).replace(/</g, '&lt;') }, note = (what, r) => async (...a) => { asked.push([what, ...a]); return r; }, last = () => JSON.stringify(asked[asked.length - 1]);
    const teacher = () => ({ ...me, role: 'teacher' }), of = t => G.LESSONS.filter(l => l.track === t), ids = ls => ls.map(l => l.id), rows = () => [...D.querySelectorAll('.lrow')];
    let refuse = false; const page = cls => G.CLASSES.teacher(el, cctx, cls), at = (who, t) => el.querySelector(`[data-picker="${who}"] [data-lc="${t}"]`);
    const open = async d => { d.open = true; await until(() => d.querySelector('.llist')); return [...d.querySelectorAll('.llist [data-l]')]; };
    const go = async hash => { W.location.hash = '#/'; await sleep(40); W.location.hash = hash; await until(() => rows().length || D.querySelector('.lesson-head')); };
    swap({ current: teacher, classroom: () => true, classes: () => [kls], studentsOf: () => [{ username: 'sam', first: 'Sam' }], viewAs: (u, fn) => fn(), setClassGrade: async (c, g) => { await note('grade')(c, g); if (refuse) throw new Error('No connection.'); kls.grade = g == null ? undefined : g; }, setClassDefault: note('lessons'), setAllowed: note('student'), createClass: note('create', 'c1') });
    try {
      for (const g of [undefined, 0, 1, 5, 8, 12]) {
        kls.grade = g; await page('c1');
        ok(el.querySelector('#cgrade').value === (g === undefined ? '' : String(g)), `the class page does not show grade level ${g}`);
        for (const t of ['reading', 'ear', 'theory', 'perform', 'violin']) for (const who of ['__default', 'sam']) {
          const fit = g === undefined ? [] : of(t).filter(l => G.GRADES.fits(l, g)), rest = G.C.byLevel(of(t).filter(l => !fit.includes(l))).flatMap(([, ls]) => ls);
          const d = at(who, t), got = await open(d), tag = d.querySelector('summary .gtag');
          ok(got.map(x => x.dataset.l).join() === ids([...fit, ...rest]).join(), `grade ${g}: the ${t} lessons are not in order, those for the grade first (${who})`);
          ok((tag ? tag.textContent : '') === (fit.length ? `${fit.length} for ${G.GRADES.name(g)}` : ''), `grade ${g}: ${t} says “${tag && tag.textContent}” instead of ${fit.length}`);
          ok(d.querySelectorAll('.llist .gtag').length === rest.length && !d.querySelector('.gfirst .gtag'), `grade ${g}: a lesson in ${t} does not say which grades it is suggested for`);
          const names = [...d.querySelectorAll('.llist .lvl')].map(x => x.textContent).filter(x => !/^Suggested/.test(x)), free = t === 'perform';
          ok(d.querySelector('.lsum').textContent === (free ? 'all lessons, in any order' : 'all lessons, in order') && (free ? names.join() === (fit.length && rest.length ? 'Other lessons' : '') : names.length > 0 && names.every(x => /beginner|intermediate|advanced|conservatory/i.test(x))), `grade ${g}: ${t} says “${d.querySelector('.lsum').textContent}”, with ${names.length ? names.join(', ') : 'no levels'}`);
          ok((g !== undefined && !fit.length) === /No lesson in this course is suggested/.test(d.textContent), `grade ${g}: ${t} has nothing to suggest and does not say so, or the other way around`);
        }
      }
      // ticking all the suggested lessons: those and no others, for the class or for one student
      kls.grade = 5; await page('c1');
      for (const [who, what, id] of [['__default', 'lessons', 'c1'], ['sam', 'student', 'sam']]) {
        const d = at(who, 'reading'), got = await open(d), want = ids(of('reading').filter(l => G.GRADES.fits(l, 5)));
        ok(got.every(x => x.disabled && !x.checked), 'lessons are checked before anybody has chosen');
        d.querySelector('[data-gall]').click(); await sleep(5);
        ok(last() === JSON.stringify([what, id, null, { reading: want }]), `“Check all” chose ${last()}`);
        ok(got.every(x => !x.disabled && x.checked === want.includes(x.dataset.l)) && d.querySelector('[data-only]').checked && /^15 chosen/.test(d.querySelector('.lsum').textContent) && d.querySelector('summary .gtag'), 'the checks do not show what was chosen');
        got[0].click(); got[got.length - 1].click(); await sleep(5);
        ok(last() === JSON.stringify([what, id, null, { reading: [...want.slice(1), got[got.length - 1].dataset.l] }]), `after that, single lessons can't be changed (${last()})`);
      }
      const sel = v => { const s = el.querySelector('#cgrade'); s.value = v; s.dispatchEvent(new W.Event('change')); return sleep(5); };
      // changing the grade draws the lists again for the new one, for the class and for each student
      const top = async (who, t) => [...(await open(at(who, t))) && at(who, t).querySelectorAll('.gfirst [data-l]')].map(x => x.dataset.l).join();
      for (const [v, sent] of [['0', 0], ['12', 12], ['5', 5]]) {
        await sel(v); ok(last() === JSON.stringify(['grade', 'c1', sent]) && el.querySelector('#cgrade').value === v, `choosing grade level ${v} saved ${last()}`);
        for (const who of ['__default', 'sam']) for (const t of ['ear', 'reading']) ok(await top(who, t) === ids(of(t).filter(l => G.GRADES.fits(l, sent))).join(), `after changing the grade level to ${v}, the ${t} suggestions are still the old ones (${who})`);
      }
      await sleep(60);                                       // (until the last “Saved.” has been shown)
      refuse = true; await sel('8'); const shown = el.querySelector('#cgrade').value, said = el.querySelector('#cgrmsg').textContent;
      ok(shown === '5', `a grade level that could not be saved still shows as chosen (${shown})`); ok(/No connection/.test(said), `nothing says that the grade level could not be saved (“${said}”)`);
      refuse = false; await sel(''); ok(last() === '["grade","c1",null]' && !el.querySelector('.gfirst, summary .gtag'), `choosing “Not set” saved ${last()}, or left suggestions behind`);
      kls.grade = 5;
      // the list of classes, and a new one
      await page(); ok(/Grade 5 · Goal/.test(el.querySelector('.classcard').textContent) && el.querySelectorAll('#ncgrade option').length === 14, 'the list of classes has no grade levels');
      for (const [v, sent] of [['3', 3], ['0', 0], ['', null]]) { await page(); el.querySelector('#ncname').value = 'Band'; el.querySelector('#ncgrade').value = v; el.querySelector('#ncf button').click(); await sleep(5); ok(last() === JSON.stringify(['create', 'Band', sent]), `a new class with grade “${v}” was sent as ${last()}`); }
      // courses and lessons, as a teacher sees them: all open, each with its grades
      await go('#/track/reading');
      ok(rows().length === of('reading').length && rows().every(r => r.matches('a:not(.locked)') && r.querySelector('.gtag')) && /You can open any lesson/.test(el.textContent), 'a teacher can\'t open every lesson, or doesn\'t see the grades');
      await go('#/lesson/reading-25c'); ok(/suggested for Grades 9–12/.test((D.querySelector('.lesson-head') || {}).textContent), 'a teacher can\'t open the last lesson, or it doesn\'t say its grades');
      await go('#/practice/reading'); await until(() => D.querySelector('#unit')); ok(D.querySelector('#unit') && D.querySelectorAll('#unit option').length === new Set(of('reading').map(l => l.unit)).size, 'a teacher can\'t practice every unit');
      // students see none of this, and nobody at home does
      swap({ current: () => ({ ...me, role: 'student', teacher: 'tess' }) }); save({ ...was, progress: {} });
      await go('#/track/reading'); ok(rows().length === 1 && !D.querySelector('.gtag'), `a student sees grades, or lessons that are not open yet (${rows().length} lessons)`);
      await go('#/lesson/reading-1'); ok(D.querySelector('.lesson-head') && !/suggested for/i.test(el.textContent), 'a student is told which grades a lesson is for');
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { Object.assign(A, real); save(was); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
    await sleep(5); playingSchool = false;
  }
  {
    where = 'what the server noted about a student\'s saves'; playingSchool = true;
    const A = G.ACCOUNT, real = {}, swap = o => Object.keys(o).forEach(k => { if (!(k in real)) real[k] = A[k]; A[k] = o[k]; }), me = A.current(), el = D.getElementById('app'), at = Math.floor(Date.now() / 1000), asked = [];
    const cctx = { lessons: G.LESSONS, tracks: COURSES, grade: G.App.grade, mastered: () => false, esc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;') }, page = cls => G.CLASSES.teacher(el, cctx, cls), note = o => ({ at, why: ['fast'], min: 0, passed: 0, changed: 0, gap: 0, lessons: [], gone: false, ...o });
    const kid = { username: 'sam', first: 'Sam' }, box = () => el.querySelector('.student .notes'), text = () => (box() ? box().textContent.replace(/\s+/g, ' ') : ''), title = id => G.LESSONS.find(l => l.id === id).title;
    swap({ current: () => ({ ...me, role: 'teacher' }), classroom: () => true, classes: () => [{ id: 'c1', name: 'Class 1' }], studentsOf: () => [kid, { username: 'kim', first: 'Kim' }], viewAs: (u, fn) => fn(), clearNotes: async u => { asked.push(u); delete kid.notes; } });
    try {
      for (const [notes, says, odd] of [
        [undefined, [], false],
        [[note({ why: ['fast', 'edit'], min: 315, passed: 30, changed: 30, gap: 5, lessons: ['reading-1', 'reading-2', 'reading-3', 'reading-4', 'reading-5'] })], ['Worth a look', '315 minutes of practice and 30 passed lessons arrived, although only about a minute had gone by', '30 results have no test to show for them: ', `“${title('reading-1')}”, “${title('reading-2')}”, “${title('reading-3')}” and 27 more`], true],
        [[note({ why: ['edit'], changed: 1, lessons: ['piano-2'] })], [`1 result has no test to show for it: “${title('piano-2')}”.`], true],
        [[note({ why: ['edit'], gone: true })], ['Earlier test results were changed or removed.'], true],
        [[note({ why: ['late'], min: 45, passed: 1, gap: 90000 })], ['Practiced without a connection?', '45 minutes of practice and 1 passed lesson arrived in one go.'], false],
        [[note({ min: 1, gap: 7200 })], ['1 minute of practice arrived, although only 2 hours had gone by'], true],
        [[note({ why: ['edit'], changed: 2, lessons: ['<img src=x onerror=1>', 'no-such-lesson'], min: '<b>5</b>', at: 'x' })], ['2 results have no test to show for them.'], true],
        [Array.from({ length: 10 }, (_, i) => note({ why: ['late'], min: 30 + i })), ['39 minutes', '38 minutes', '37 minutes'], false],
        ['junk', [], false], [[null, 5, {}, { why: 'fast' }], [], false],
      ]) {
        kid.notes = notes; await page('c1'); const t = text();
        ok(!!box() === says.length > 0 && says.every(x => t.includes(x)), `the student's card says “${t.slice(0, 260)}” for ${String(JSON.stringify(notes)).slice(0, 90)}`);
        ok(!box() || (box().matches('.odd') === odd && box().querySelectorAll('li').length <= 3 && !box().querySelector('img') && !/NaN|undefined|Invalid Date/.test(t.replace('Invalid Date:', '')) && box().matches('.noprint')), `the note looks wrong (${t.slice(0, 120)})`);
        await page(); ok(/1 to look at/.test(el.querySelector('.classcard').textContent) === odd, `the list of classes ${odd ? 'does not say' : 'says'} that a student needs a look`);
      }
      kid.notes = [note({ min: 99 })]; await page('c1'); el.querySelector('[data-seen]').click(); await sleep(5); ok(asked.join() === 'sam' && !box() && el.querySelectorAll('.student').length === 2, 'a note cannot be removed once it has been seen');
      // a school keeps everybody's progress on its server: no backup files there, for students or teachers
      for (const role of ['student', 'teacher']) for (const school of [true, false]) {
        swap({ current: () => ({ ...me, role }), classroom: () => school }); W.location.hash = '#/'; await sleep(40); W.location.hash = '#/progress'; await until(() => D.querySelector('#cmins svg')); await sleep(5);
        ok(!!D.querySelector('#bsave') === !school && /Back up and restore/.test(D.getElementById('app').textContent) === !school, `a ${role} ${school ? 'in a school can' : 'at home cannot'} save and restore backup files`); noErrors();
      }
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { Object.assign(A, real); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
    await sleep(5); playingSchool = false;
  }
  {
    where = 'a school\'s class page that keeps itself up to date'; playingSchool = true;
    const A = G.ACCOUNT, real = {}, swap = o => Object.keys(o).forEach(k => { if (!(k in real)) real[k] = A[k]; A[k] = o[k]; }), getItem = G.DB.getItem, received = G.DB.received, me = A.current(), el = D.getElementById('app'), today = G.TUTOR.today(), day = n => G.TUTOR.addDays(today, -n);
    const cctx = { lessons: G.LESSONS, tracks: COURSES, grade: G.App.grade, mastered: () => false, esc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;') }, title = id => plain(G.LESSONS.find(l => l.id === id).title), names = ['ana', 'kim', 'sam'];
    const kids = names.map(u => ({ username: u, first: u[0].toUpperCase() + u.slice(1), cls: 'c1' })), asked = [], q = (s, k) => ({ q: `Question ${k}`, s, a: 'E', r: 'G' }), going = (...marks) => ({ d: today, id: 'reading-1', k: 'abcde', n: 10, q: marks.map(q) });
    const blobs = { ana: { log: { [day(0)]: 1200, [day(1)]: 600 }, history: [{ d: today, id: 'reading-2', pct: 85 }], weak: { reading: { a: { label: 'Timing of half notes', miss: 2 }, b: { label: `${'A long question that goes on and on '.repeat(4)}→ the answer`, miss: 7 } } } }, kim: { log: { [day(5)]: 900 }, history: [{ d: day(5), id: 'reading-1', pct: 40 }] }, sam: {} };
    let viewing = null, answer = { now: 1000, all: names, ago: { kim: 4, ana: 400 }, students: {} };
    swap({ current: () => ({ ...me, role: 'teacher' }), classroom: () => true, classes: () => [{ id: 'c1', name: 'Class 1' }], studentsOf: () => kids, viewAs: (u, fn) => { viewing = u; try { return fn(); } finally { viewing = null; } }, live: async (cls, since) => { asked.push([cls, since]); if (answer instanceof Error) throw answer; return JSON.parse(JSON.stringify(answer)); } });
    G.DB.getItem = k => (viewing ? JSON.stringify(blobs[viewing]) : getItem(k)); G.DB.received = (u, data, notes) => { blobs[u] = data; kids.find(k => k.username === u).notes = notes; };
    const page = cls => G.CLASSES.teacher(el, cctx, cls), says = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), row = u => el.querySelector(`.glance tr[data-s="${u}"]`), card = u => el.querySelector(`.student[data-u="${u}"]`), line = () => says(el.querySelector('#liveline'));
    const news = async a => { if (a) answer = { now: answer.now + 10, all: names, ago: {}, students: {}, ...a }; const n = asked.length; D.dispatchEvent(new W.Event('visibilitychange')); await until(() => asked.length > n, 200); await sleep(5); return asked.length - n; };
    try {
      await page('c1');
      ok(asked.join() === 'c1,' && line() === '1 practicing now. This page keeps itself up to date.', `on opening the page: asked ${JSON.stringify(asked)}, says “${line()}”`);
      ok(/^AnaToday30 of 90 min this week, 2 of 4 days/.test(says(row('ana'))) && /→ the answer 7×Timing of half notes 2×85% /.test(says(row('ana'))) && says(row('ana')).includes('…') && says(row('ana')).endsWith(title('reading-2')), `Ana's line says “${says(row('ana'))}”`);
      ok(/^KimPracticing now/.test(says(row('kim'))) && /40% /.test(says(row('kim'))) && /^SamNot started yet/.test(says(row('sam'))) && /Nothing so farNone yet$/.test(says(row('sam'))), `Kim's and Sam's lines say “${says(row('kim'))}”, “${says(row('sam'))}”`);
      ok(/^Practicing now · This week: 15 min on 1 day /.test(says(card('kim').querySelector('[data-head]'))) && !/Practicing/.test(says(card('ana'))), 'a card does not say who is practicing');
      // a test is going on: only what is new is drawn again
      const goal = el.querySelector('#cgmin'), same = [row('ana').children[1], card('ana').querySelector('.summary').firstElementChild, row('sam').firstElementChild]; goal.value = '123'; card('sam').querySelector('.tests').open = true; await until(() => /No tests/.test(says(card('sam').querySelector('.tests'))));
      const sam = more => ({ log: { [today]: 30 }, here: 'lesson/reading-1', ...more }), paper = () => card('sam').querySelector('.paper');
      await news({ ago: { kim: 14, sam: 1 }, students: { sam: { data: sam({ open: going(1, 0) }), notes: [] } } });
      ok(asked[asked.length - 1].join() === 'c1,1000' && /^2 practicing now/.test(line()), `it asks for what is new since ${asked[asked.length - 1]} and says “${line()}”`);
      ok(says(row('sam')) === `SamPracticing nowreading: ${title('reading-1')}1 of 90 min this week, 0 of 4 daysNothing so farIn a test${title('reading-1')}2 of 10 answered, 1 right`, `during a test Sam's line says “${says(row('sam'))}”`);
      ok(goal.value === '123' && el.contains(goal) && same.every(x => el.contains(x)), 'something that had not changed was drawn again');
      ok(paper() && /^In progress .*2 of 10 questions answered$/.test(says(paper().querySelector('summary'))), `the test in progress is listed as “${says(paper())}”`);
      paper().open = true; await until(() => paper().querySelector('li')); card('sam').querySelector('.tests .chk input').click();
      await news({ ago: { sam: 0 }, students: { sam: { data: sam({ open: going(1, 0, 1) }), notes: [{ at: 1, why: ['fast'], min: 9, passed: 0, changed: 0, gap: 5, lessons: [], gone: false }] } } });
      ok(paper().open && paper().querySelectorAll('li').length === 3 && paper().parentElement.matches('.slips') && card('sam').querySelector('.tests').open, 'a test that is being watched closes, or does not grow'); ok(/Worth a look/.test(says(card('sam'))), 'a note from the server does not appear');
      ok(!/Practicing/.test(says(row('kim'))) && /^Kim5 days ago/.test(says(row('kim'))) && /^1 practicing now/.test(line()), `somebody who has stopped is still practicing: “${says(row('kim'))}”`);
      await news({ ago: { sam: 200 } }); ok(new RegExp(`None|Unfinished: ${title('reading-1').replace(/[^\w ]/g, '.')}, 3 of 10 answered, 2 right$`).test(says(row('sam'))) && /^Nobody is practicing just now/.test(line()), `after a test was left, Sam's line says “${says(row('sam'))}”`);
      ok(/^Unfinished/.test(says(paper().querySelector('summary'))) || paper().open, 'a test that was left still looks as if it were going on');
      { const s = sam({ open: going(1, 0, 1) }); G.PAPERS.save(s, { d: today, id: 'reading-1', pct: 71 }, []); s.papers[0].q = [1, 0, 1, 1].map(q); await news({ students: { sam: { data: s, notes: [] } } }); ok(paper().open && /^C · 71%/.test(says(paper().querySelector('summary'))) && paper().querySelectorAll('li').length === 4, 'a test that is being watched closes when the student finishes it'); }
      await news({ students: { sam: { data: sam({ history: [{ d: today, id: 'reading-1', pct: 71 }] }), notes: [] } } }); ok(says(row('sam')).endsWith(`71% ${title('reading-1')}`) && !/Worth a look/.test(says(card('sam'))), `after the test it says “${says(row('sam'))}”`);
      // the server can't be reached; the class has changed; an odd save
      answer = new Error('offline'); await news(); ok(/can't be reached/.test(line()), `without the server it says “${line()}”`);
      answer = { now: 2000 }; await news({ all: [...names, 'zoe'] }); ok(/class list has changed/.test(line()) && !/can't be reached/.test(line()), `when somebody has joined it says “${line()}”`);
      const bad = '<img src=x onerror=1>'; await news({ ago: { sam: 1 }, students: { sam: { data: { log: { x: 5, [today]: bad }, here: 'lesson/' + bad, history: [null, { id: bad, pct: bad }, { id: 'reading-1', pct: bad }], weak: { reading: { a: null, b: { label: bad, miss: 3 }, c: { label: {}, miss: 1 } }, [bad]: 5 }, open: { id: 'reading-1', q: [null, bad, { s: bad }], n: bad, d: bad }, papers: [null, { d: today, id: 'reading-1', k: '"><img src=x>', q: [{ q: bad, s: 1 }] }] }, notes: null } } });
      ok(!el.querySelector('img') && /&lt;img|<img/.test(says(row('sam'))) && !/NaN|undefined|\[object/.test(says(row('sam'))), `an odd save makes Sam's line say “${says(row('sam'))}”`);
      for (const data of [null, 5, 'x', [], { log: 5, weak: 'x', open: 'y', history: {}, papers: 'z', here: {} }]) { await news({ students: { sam: { data, notes: [] } } }); ok(row('sam').children.length >= 2 && /can't be reached/.test(line()) === false, `a save that is ${JSON.stringify(data)} breaks the page`); }
      // an answer for another page, and a page that was opened without the server
      { let free; const slow = new Promise(r => { free = r; }); answer = { now: 2500, all: ['eve'], ago: { eve: 1 }, students: {} }; const live = A.live; A.live = async (...a) => { const r = await live(...a); await slow; return r; };
        D.dispatchEvent(new W.Event('visibilitychange')); await sleep(5); A.live = live; answer = { now: 2600, all: names, ago: { ana: 1 }, students: {} }; await page('c1'); free(); await sleep(10); ok(/^1 practicing now\. This/.test(line()) && /^AnaPracticing/.test(says(row('ana'))), `an answer for another page is used here: “${line()}”`); }
      { const refresh = G.DB.refresh; let fetched = 0; G.DB.refresh = async () => { fetched++; await sleep(80); return refresh(); }; answer = new Error('offline'); await page('c1'); ok(/can't be reached/.test(line()) && fetched === 1, `opened without the server it says “${line()}”`);
        blobs.kim = { log: { [today]: 60 } }; answer = { now: 2700, all: names, ago: {}, students: {} }; await news(); await until(() => /^KimToday/.test(says(row('kim')))); ok(fetched === 2 && /^KimToday/.test(says(row('kim'))) && asked[asked.length - 1].join() === 'c1,' && !/reached/.test(line()), `once the server is back, Kim's line says “${says(row('kim'))}”`); await news(); ok(fetched === 2, 'everything is fetched again and again'); G.DB.refresh = refresh; }
      { const refresh = G.DB.refresh; let fetched = 0; G.DB.refresh = async () => { fetched++; await sleep(80); return refresh(); }; blobs.ana = { log: { [day(1)]: 60 } }; await news({ again: true }); await until(() => /^AnaYesterday/.test(says(row('ana')))); ok(fetched === 1 && /^AnaYesterday/.test(says(row('ana'))), `after the server was restarted, Ana's line says “${says(row('ana'))}”`); await news({}); ok(fetched === 1, 'everything is fetched again and again'); G.DB.refresh = refresh; }
      // another page is opened before the class page is there
      { const p = page('c1'); el.innerHTML = '<input id="other" value="typed">'; await p; ok(D.querySelector('#other') && D.querySelector('#other').value === 'typed' && !el.querySelector('.glance'), 'a class page that comes late replaces the page that was opened meanwhile'); await page('c1'); }
      const go = row('kim').querySelector('[data-go]'); let to = null; card('kim').scrollIntoView = () => { to = 'kim'; }; go.click(); ok(to === 'kim' && D.activeElement === card('kim').querySelector('summary'), 'a name in the table does not lead to the student\'s card');
      kids[1].trouble = true; await page('c1'); ok(/damaged/.test(says(row('kim'))) && /damaged/.test(says(card('kim'))) && /^AnaYesterday/.test(says(row('ana'))), 'one damaged file spoils the page for the others'); delete kids[1].trouble;
      // the list of classes; leaving the page; the home edition
      answer = { now: 3000, all: names, ago: { sam: 2, kim: 3 }, students: {} }; asked.length = 0; await page(); ok(/2 practicing now/.test(says(el.querySelector('.classcard'))) && asked.join() === ',', `the list of classes says “${says(el.querySelector('.classcard')).slice(0, 120)}”`);
      await news({ ago: {} }); ok(!/practicing/.test(says(el.querySelector('.classcard'))), 'the list of classes is not kept up to date');
      el.innerHTML = ''; ok(await news() === 0, 'it goes on asking after the page was left');
    } catch (e) { ok(false, `stopped: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`); } finally { Object.assign(A, real); G.DB.getItem = getItem; G.DB.received = received; W.location.hash = '#/'; await sleep(60); }
    noErrors();
    await sleep(5); playingSchool = false;
  }
  {
    where = 'every page of the home edition';
    const A = G.ACCOUNT, real = {}, swap = o => Object.keys(o).forEach(k => { if (!(k in real)) real[k] = A[k]; A[k] = o[k]; }), app = () => D.getElementById('app'), says = () => app().textContent.replace(/\s+/g, ' ').trim(), before = read;
    const go = async (hash, ready) => { app().innerHTML = ''; W.history.replaceState(null, '', hash); W.dispatchEvent(new W.HashChangeEvent('hashchange')); ok(await until(ready || (() => says().length > 20)), `${hash} shows nothing`); await sleep(5); app().querySelectorAll('details').forEach(d => (d.open = true)); named(D.body); const day = /(?<!\d)20\d\d-\d\d-\d\d|\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/.exec(app().textContent); ok(!day, `${hash} shows a date as nobody in America writes it: ${day}`); };
    const tracks = [...new Set(G.LESSONS.map(l => l.track))], id = '#af, #lf';
    try {
      // signed in: every kind of page, and the ones that only a school has
      for (const h of ['#/', ...tracks.map(t => '#/track/' + t), '#/profile', '#/place', '#/progress', '#/summary', '#/music', '#/input', '#/tuner/violin', '#/practice/piano', '#/practice/ear', '#/review/reading', '#/repertoire/piano', '#/instrument', '#/admin']) await go(h);
      await go('#/music', () => $(app(), '#mnew')); $(app(), '#mnew').click(); ok($(app(), '#mt'), 'a piece cannot be written'); await go('#/profile', () => $(app(), '#cpf')); ok(!/Account|Join|Class/.test($(app(), 'table').textContent) && /Username/.test($(app(), 'table').textContent), `the profile page says “${$(app(), 'table').textContent.slice(0, 160)}”`);
      for (const h of ['#/teacher', '#/teacher/c1', '#/join/abcdefgh', '#/setup']) { await go(h); ok(W.location.hash === '#/', `${h}, a school's page, opens at home`); }
      // signed out: signing in, a new profile, a forgotten password (on this computer, and elsewhere with and without emails)
      const kept = [], people = [{ username: 'sam', first: 'Samuel' }];
      swap({ current: () => null, list: () => people, home: () => true, onThisComputer: () => false, mailOn: () => true, sendCode: async (...a) => { kept.push(['code', ...a]); }, resetPassword: async (...a) => { kept.push(['reset', ...a]); if (a[2] === '000') throw new Error('That code is not right.'); }, signOut: async () => { A.current = () => null; } });
      await go('#/', () => $(app(), '#lf')); $(app(), '#swap').click(); ok($(app(), '#first') && !$(app(), '#isteacher') && app().querySelectorAll('#lf input[type=checkbox]').length === 0, 'creating a profile asks for more than a name'); await go('#/join/abcdefgh', () => $(app(), '#lf')); ok(W.location.hash === '#/' && !/not valid/.test(says()), 'an old invite link is still talked about');
      const forgot = async o => { swap(o); await go('#/', () => $(app(), '#forgot')); $(app(), '#forgot').click(); await until(() => /Reset a password/.test(says())); };
      await forgot({ onThisComputer: () => true }); ok($(app(), 'select#who2') && !$(app(), '#rcode'), 'on this computer a code is asked for'); await forgot({ onThisComputer: () => false, mailOn: () => false }); ok(/or by the admin/.test(says()) && !$(app(), '#af'), 'without emails it is not said who can help'); await forgot({ mailOn: () => true });
      ok($(app(), '#step2').hidden && shown(app(), '#have') && !shown(app(), '#again'), 'the first step looks wrong'); $(app(), '#have').click(); ok($(app(), '#step2').hidden && /First enter/.test(says()), 'a code can be entered for nobody'); $(app(), '#who2').value = 'sam'; $(app(), '#have').click(); ok(!$(app(), '#step2').hidden && !shown(app(), '#have') && shown(app(), '#again') && !kept.length, '“I already have a code” does not lead to the code');
      // the link in an email that the admin has sent
      const submit = async (...v) => { ['#rcode', '#np', '#np2'].forEach((q, k) => ($(app(), q).value = v[k])); $(app(), '#af').dispatchEvent(new W.Event('submit', { cancelable: true, bubbles: true })); await sleep(10); };
      await go('#/reset/sam', () => $(app(), '#af')); ok($(app(), '#who2').value === 'sam' && !$(app(), '#step2').hidden && D.activeElement === $(app(), '#rcode') && /Enter the code from the email/.test(says()) && $(app(), '#af button[type=submit]').textContent === 'Set new password', 'the link does not lead to the code and a new password: ' + says().slice(0, 160));
      await submit('123 456 789', 'new-one-1', 'new-one-2'); ok(/not the same/.test(says()) && !kept.length, 'two different passwords were sent'); await submit('000', 'new-one-1', 'new-one-1'); ok(/That code is not right/.test(says()) && W.location.hash === '#/reset/sam', 'a wrong code is not reported');
      kept.length = 0; await submit('123 456 789', 'new-one-1', 'new-one-1'); ok(JSON.stringify(kept) === '[["reset","sam","new-one-1","123 456 789"]]' && W.location.hash === '#/', `the new password was sent as ${JSON.stringify(kept)}, and the page is ${W.location.hash}`);
      await go('#/reset/sam', () => $(app(), '#af')); $(app(), '#again').click(); ok($(app(), '#who2').value === 'sam' && $(app(), '#step2').hidden, 'a new code cannot be asked for from there'); $(app(), '#back').click(); ok($(app(), '#lf') && W.location.hash === '#/', 'the way back to signing in');
      await go('#/reset/' + encodeURIComponent('<img src=x>'), () => $(app(), '#lf')); ok(W.location.hash === '#/' && !app().querySelector('img[src="x"]'), 'an odd link is followed');
      swap({ current: () => ({ username: 'uitest', first: 'Test', role: 'student' }) }); await go('#/reset/sam', () => $(app(), '#rout')); ok(/password of @sam/.test(says()) && /signed in as @uitest/.test(says()), 'somebody else is signed in, and it is not said'); $(app(), '#rout').click(); ok(await until(() => $(app(), '#af') && $(app(), '#who2').value === 'sam'), 'after signing out, the new password cannot be chosen');
      // setting up the admin, and the admin's page: usernames, and for each a password reset and a way to delete; nothing else
      swap({ current: () => null, hasAdmin: () => false }); await go('#/admin', () => $(app(), '#adf')); ok(/reset/.test(says()) && /delete/.test(says()), 'setting up the admin does not say what it is for');
      const sess = G.DB.session(), takes = p => { try { A.goodPassword(p); return true; } catch (e) { return false; } }, said = () => $(app(), '#apass').parentNode.textContent;
      ok(takes('abcdef') && !takes('abcde') && /at least 6 characters/.test(said()), 'the usual rule for a new password: ' + said()); sess.rule = { length: 10, cases: true, number: true, symbol: true, say: 'at least 10 characters, with this and that' };
      try { ok(takes('Kid-secret-1') && takes('Ünï-sécrét-9') && !['kid-secret-1', 'KID-SECRET-1', 'Kid-secret-x', 'Kidsecret123', 'Kid secret 1', 'Kid-sec-1'].some(takes), 'the page takes another new password than the server'); await go('#/admin', () => $(app(), '#adf')); ok(/at least 10 characters, with this and that/.test(said()), 'what the admin asks of a new password is not said: ' + said()); } finally { delete sess.rule; }
      let all = [{ username: 'mum', first: 'Mum', role: 'admin' }, { username: 'zoe', first: 'Zoë', role: 'student', mailable: true, email: 'z@example.test', created: '2026-01-01' }, { username: 'ben', first: 'Benjamin', role: 'student', mailable: false }]; const did = [], asks = [], answers = []; let fails = false;
      swap({ hasAdmin: () => true, current: () => ({ username: 'mum', first: 'Mum', role: 'admin' }), accounts: () => all.map(a => ({ ...a })), sendReset: async u => { did.push('reset ' + u); if (fails) throw new Error('The email could not be sent just now.'); }, removeManaged: async u => { did.push('delete ' + u); all = all.filter(a => a.username !== u); }, resetPassword: async (u, p) => { did.push(`set ${u} ${p}`); }, signIn: async u => { did.push('in ' + u); } });
      const own = { guesses: { now: 8, usual: 8, low: 3, high: 500 }, joins: { now: 5, usual: 5, low: 1, high: 500 }, length: { now: 6, usual: 6, low: 6, high: 64 }, cases: false, number: false, symbol: false };
      swap({ settings: async () => ({ password_settings: own }), setPasswords: async x => { did.push(`settings ${x.guesses},${x.joins},${x.length}` + [x.cases, x.number, x.symbol].map(y => (y === true ? '+' : y === false ? '-' : '?')).join('')); if (fails) throw new Error('The settings could not be saved.'); ['guesses', 'joins', 'length'].forEach(k => { own[k].now = x[k]; }); ['cases', 'number', 'symbol'].forEach(k => { own[k] = x[k]; }); return own; } });
      const [wasConfirm, wasPrompt] = [W.confirm, W.prompt]; W.confirm = t => { asks.push(t); return answers.shift() !== false; }; W.prompt = t => { asks.push(t); return answers.shift(); };
      try {
        const row = u => [...app().querySelectorAll('#arows tr')].find(t => t.dataset.u === u), msg = () => $(app(), '#amsg').textContent, press = async (u, q, ...a) => { answers.splice(0, 9, ...a); asks.length = did.length = 0; (u ? $(row(u), q) : $(app(), q)).click(); await sleep(10); };
        await go('#/admin', () => row('ben')); ok(app().querySelectorAll('#arows tr').length === 2 && [...app().querySelectorAll('#arows th')].map(t => t.firstChild.data).join() === '@ben,@zoe' && /^2 profiles$/.test($(app(), '#acount').textContent), `the admin sees ${[...app().querySelectorAll('#arows th')].map(t => t.textContent)}`);
        ok(!/Zoë|Benjamin|example\.test|2026-01|Learner|Type|Add a/.test(says()) && !app().querySelector('select, #newf, #afind'), 'the admin\'s page shows or offers more than it needs: ' + says().slice(0, 200)); ok($(row('zoe'), '[data-pw]').textContent === 'Send password reset' && $(row('ben'), '[data-pw]').textContent === 'Set a new password' && /no confirmed email/.test(row('ben').textContent) && !/confirmed/.test(row('zoe').textContent), 'the buttons do not say what they do');
        await press('zoe', '[data-pw]', false); ok(asks.length === 1 && /@zoe/.test(asks[0]) && /old one works until then/.test(asks[0]) && !did.length, 'a reset is sent although it was canceled'); await press('zoe', '[data-pw]'); ok(did.join() === 'reset zoe' && /on its way to @zoe/.test(msg()) && !/@example/.test(msg()), `after sending a reset: ${did}, “${msg()}”`);
        fails = true; await press('zoe', '[data-pw]'); ok(/could not be sent/.test(msg()) && !$(row('zoe'), '[data-pw]').disabled, 'an email that was not sent is not reported'); fails = false;
        await press('ben', '[data-pw]', 'secret-1', 'secret-2'); ok(!did.length && /not the same/.test(msg()), 'two different passwords were taken'); await press('ben', '[data-pw]', 'secret-1', 'secret-1'); ok(did.join() === 'set ben secret-1' && /Tell them/.test(msg()), `setting a password by hand: ${did}, “${msg()}”`); await press('ben', '[data-pw]', null); ok(!did.length, 'a password was set although it was canceled');
        await press('ben', '[data-del]', false); ok(!did.length && row('ben'), 'a profile was deleted although it was canceled'); await press('ben', '[data-del]'); ok(did.join() === 'delete ben' && !row('ben') && row('zoe') && /@ben was deleted/.test(msg()) && $(app(), '#acount').textContent === '1 profile', `deleting: ${did}, “${msg()}”`);
        await press('', '#amine', 'boss-new-1', 'boss-new-1'); ok(did.join() === 'set mum boss-new-1,in mum' && /admin password was changed/.test(msg()), `the admin's own password: ${did}, “${msg()}”`);
        // the admin's password settings: attempts, complexity and minimum length
        const at = k => $(app(), '#pw' + k), vals = () => ['guesses', 'joins', 'length'].map(k => at(k).value).join() + ['cases', 'number', 'symbol'].map(k => (at(k).checked ? '+' : '-')).join(''), note = () => $(app(), '#pwmsg').textContent, save = async () => { did.length = 0; $(app(), '#pwf').requestSubmit(); await sleep(10); };
        ok(await until(() => vals() === '8,5,6---') && [...$(app(), '#pwbox').querySelectorAll('legend')].map(l => l.textContent).join() === 'Password attempts,Password complexity,Minimum password length' && /^Password settings/.test($(app(), '#pwbox summary').textContent), `the password settings on the admin's page: ${vals()}`);
        at('guesses').value = '40'; at('joins').value = '30'; at('length').value = '10'; at('cases').checked = at('symbol').checked = true; await save(); ok(did.join() === 'settings 40,30,10+-+' && vals() === '40,30,10+-+' && /^Saved/.test(note()), `saving the password settings: ${did}, “${note()}”`);
        for (const [k, v] of [['guesses', '2'], ['guesses', '501'], ['joins', '0'], ['length', '5'], ['length', '65']]) { const was = at(k).value; at(k).value = v; await save(); ok(!did.length, `${k}: ${v} is sent`); at(k).value = was; }
        fails = true; await save(); ok(did.length && /could not be saved/.test(note()) && vals() === '40,30,10+-+', `settings that were not saved: “${note()}”`); fails = false;
        did.length = 0; $(app(), '#pwusual').click(); await sleep(10); ok(did.join() === 'settings 8,5,6---' && vals() === '8,5,6---' && /defaults are back/.test(note()), `back to the defaults: ${did}, “${note()}”`);
        swap({ mailOn: () => false }); all = [{ username: 'mum', role: 'admin' }]; await go('#/admin', () => $(app(), '#arows td')); ok(/No profiles yet/.test(says()) && /sends no emails/.test(says()), 'without emails or profiles the page does not explain itself');
      } finally { W.confirm = wasConfirm; W.prompt = wasPrompt; }
      ok(read - before > 100, `only ${read - before} changes were read`);
    } catch (e) { ok(false, `stopped: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`); } finally { Object.assign(A, real); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'a test in a school, answer by answer';
    const A = G.ACCOUNT, real = { current: A.current, classroom: A.classroom }, me = A.current(), was = stored(), stage = () => D.querySelector('#stage'), theory = G.LESSONS.filter(l => l.track === 'theory' && Array.from({ length: 6 }, () => l.test()).every(t => t.every(x => kindOf(x) === 'mc'))), [L, M] = theory;
    const start = async X => { await opened(X); D.querySelector('.steps button[data-k="3"]').click(); $(stage(), '#start').click(); await until(() => stage().querySelector('.choice')); };
    const answer = async n => { for (let k = 0; k < n && !$(stage(), '.result'); k++) { stage().querySelector('.choice').click(); await until(() => $(stage(), '#nextx') && !$(stage(), '#nextx').hidden); $(stage(), '#nextx').click(); await sleep(0); } };
    try {
      if (ok(L && M, 'no two theory tests with multiple choice only anymore: this check needs other lessons')) for (const school of [true, false]) {
        playingSchool = school; A.classroom = () => school; A.current = () => ({ ...me, role: 'student', ...(school ? { teacher: 'tess', cls: 'c1' } : {}) }); const kind = school ? 'in a school' : 'at home';
        save({ ...was, progress: pass(G.LESSONS.map(l => l.id)), history: [], papers: [], open: undefined, here: undefined });
        G.TUTOR.tick(15, '#/lesson/' + L.id); ok(stored().here === (school ? 'lesson/' + L.id : undefined), `${kind}, practice is saved with “${stored().here}”`);
        for (const [hash, here] of [['#/practice/piano/-/themes', 'practice/piano'], ['#/review/violin', 'review/violin'], ['#/lesson/<b>', 'review/violin'], ['', 'review/violin']]) { G.TUTOR.tick(15, hash); ok(stored().here === (school ? here : undefined), `${kind}, practice at “${hash}” is saved with “${stored().here}”`); }
        await start(L); const counts = []; for (let k = 0; k < 3; k++) { await answer(1); counts.push(((stored().open || {}).q || []).length); }
        ok(counts.join() === (school ? '1,2,3' : '0,0,0'), `${kind}, after each of three answers ${counts} were saved`);
        if (school) { const o = stored().open; ok(stored().here === 'lesson/' + L.id && o.id === L.id && o.n > 3 && o.d === G.TUTOR.today() && o.pct === undefined && o.q.every(x => x.q && x.a && x.s >= 0) && !stored().papers.length && !stored().history.length, `an unfinished test is saved as ${JSON.stringify(o).slice(0, 200)}`); }
        await start(M); await answer(1);
        ok(school ? stored().open.id === M.id && stored().papers.length === 1 && stored().papers[0].id === L.id && stored().papers[0].q.length === 3 && !('pct' in stored().papers[0]) : !stored().papers.length && !stored().open, `${kind}, a test that was given up is ${school ? 'not kept' : 'kept'}`);
        await answer(60); const last = stored().papers.slice(-1)[0];
        ok($(stage(), '.result') && !stored().open && last.id === M.id && last.pct === stored().history.slice(-1)[0].pct && stored().history.length === 1 && last.q.length > 3, `${kind}, the finished test was not kept, or the unfinished one is still there`);
        W.location.hash = '#/progress'; await until(() => D.querySelector('#ptests .paper')); const list = [...D.querySelectorAll('#ptests .paper summary')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
        ok(list.length === (school ? 2 : 1) && /^[A-F] · \d+%/.test(list[0]) && (!school || (/^Unfinished /.test(list[1]) && / · 3 of \d+ questions answered$/.test(list[1]))), `${kind}, the learner sees ${JSON.stringify(list)}`);
        W.location.hash = '#/summary'; await until(() => D.querySelector('.summary')); ok(!/NaN|undefined/.test(D.querySelector('.summary').textContent), `${kind}, the summary shows something odd`);
      }
      // 30 finished tests and 10 unfinished ones are kept
      const s = {}, D1 = { d: G.TUTOR.today(), id: 'reading-1' }; for (let k = 0; k < 40; k++) { G.PAPERS.save(s, { ...D1, pct: k }, []); G.PAPERS.going(s, { ...D1, id: 'reading-2', k: 'k' + k, n: 5 }, []); }
      const done = s.papers.filter(p => 'pct' in p), half = s.papers.filter(p => !('pct' in p)); ok(done.length === 30 && done[29].pct === 39 && half.length === 10 && half[9].k === 'k38' && s.open.k === 'k39', `${done.length} finished tests and ${half.length} unfinished ones are kept`);
    } catch (e) { ok(false, `stopped: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`); } finally { Object.assign(A, real); save(was); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the words on the Progress page';
    W.location.hash = '#/'; await sleep(40); W.location.hash = '#/progress'; await until(() => D.querySelector('#bsave') && D.querySelector('#goalbox a'));
    const link = D.querySelector('#goalbox a[href="#/summary"]'), backup = D.querySelector('#bsave').closest('.stage').textContent;
    ok(link && link.textContent === 'Open your progress summary →', `the link to the summary says “${link && link.textContent}”`);
    ok(/Save a copy of your progress as a file\./.test(backup) && !backup.includes(G.ACCOUNT.current().first), `the backup box says “${backup.slice(0, 120)}”`);
    noErrors();
  }
  {
    where = 'colors and accessibility on the profile page';
    const real = G.ACCOUNT.school, root = D.documentElement, was = stored(), css = k => W.getComputedStyle(root).getPropertyValue(k).trim(), box = s => D.querySelector('#lookbox ' + s), bg = () => W.getComputedStyle(D.body).backgroundColor, accent = () => css('--accent');
    const open = async () => { W.location.hash = '#/'; await sleep(40); W.location.hash = '#/profile'; ok(await until(() => box('#lookreset')), 'the box is missing'); D.querySelector('#lookbox').open = true; }, staff = async () => { W.location.hash = '#/'; await sleep(40); W.location.hash = '#/track/reading'; await sleep(40); D.getElementById('app').innerHTML = `<div class="scroll">${G.R.staff({ clef: 'treble', notes: [{ name: 'C4', dur: 'q' }] })}</div>`; await sleep(30); return D.querySelector('#app svg').getBoundingClientRect().width; };
    try {
      await open(); const seen = new Set();
      for (const [id, name] of G.LOOK.THEMES) { box(`[name=looktheme][value="${id}"]`).click(); await sleep(5); ok((root.dataset.theme || '') === id && ((stored().look || {}).theme || '') === id, `${name} is not put on the page and saved`); if (id) seen.add(bg()); ok(W.getComputedStyle(box(`[name=looktheme][value="${id}"]`).closest('label')).backgroundColor === W.getComputedStyle(D.querySelector('.stage')).backgroundColor, `${name} is shown in other colors than it has`); }
      ok(seen.size === G.LOOK.THEMES.length - 1, `the themes have ${seen.size} different backgrounds`);
      box('[name=looktheme][value=""]').click(); const usual = accent();
      G.ACCOUNT.school = () => ({ color: '#123456' });
      const night = W.matchMedia('(prefers-color-scheme: dark)').matches;      // too dark for a dark page, where a lighter shade of it is used
      for (const [id, theirs] of [['dark', false], ['', true], ['sky', false], ['contrast-dark', false], ['light', true]]) { box(`[name=looktheme][value="${id}"]`).click(); const lighter = night && !id; ok(lighter ? ![usual, '#123456'].includes(accent()) && accent() === css('--school-dark') : (accent() === '#123456') === theirs, `with a school's color, the theme “${id}” has ${accent()} buttons`); }
      G.ACCOUNT.school = real; box('#lookreset').click(); ok(!('look' in stored()) && !root.dataset.theme && !root.dataset.school && accent() === usual, 'the standard look does not come back');
      const px = await staff(); await open(); box('[name=looksize][value=larger]').click(); box('#lookread').click(); box('#lookmarks').click(); ok(JSON.stringify(stored().look) === '{"size":"larger","read":"easy","marks":"blue"}', 'saved as ' + JSON.stringify(stored().look));
      ok(parseFloat(W.getComputedStyle(D.body).fontSize) > 20 && /Verdana/.test(W.getComputedStyle(D.body).fontFamily), 'the text is not larger and plainer'); const big = await staff(); ok(W.innerWidth <= 700 || Math.abs(big / px - 1.4) < 0.02, `a staff ${px} wide becomes ${big}`);
      W.location.hash = '#/lesson/' + G.LESSONS.find(l => l.track === 'piano').id; ok(await until(() => D.querySelector('.vplayer .vtext b')), 'the lesson has no video box');
      const video = D.querySelector('.vplayer'), at = q => video.querySelector(q).getBoundingClientRect(); video.style.width = '326px';      // as wide as on a phone
      for (const look of [{}, { size: 'large' }, { size: 'larger', read: 'easy' }]) for (const title of ['Hands', 'Lesson 5: Bass Clef F and Middle C - Free Beginner Piano Lessons', 'How to hold the bow: a complete beginner\'s guide to a relaxed and flexible bow hold']) {
        G.LOOK.show(look); video.querySelector('b').textContent = title; const b = video.getBoundingClientRect(); ok(at('.vplay').top >= b.top && at('.vtext').bottom <= b.bottom + 1 && b.height >= 183, `with ${JSON.stringify(look)} the video box, ${Math.round(b.height)} high, cuts off “${title}”`);
      }
      // the measure at the top stays put, but not on a screen as low as a phone held sideways
      const tall = frame.style.height, bar = () => W.getComputedStyle(D.querySelector('.top')).position;
      try { for (const [px, want] of [[360, 'static'], [700, 'sticky']]) { frame.style.height = px + 'px'; await until(() => W.innerHeight === px); ok(W.innerHeight === px && bar() === want, `on a screen ${W.innerHeight} high the measure at the top is ${bar()}, not ${want}`); } } finally { frame.style.height = tall; }
      for (const id of ['sky', 'contrast-dark', '']) {                       // the guide, opened from here, has the same colors
        G.LOOK.show({ theme: id, marks: 'blue' }); const f = D.createElement('iframe'), page = () => f.contentDocument.body && f.contentDocument.querySelector('nav.toc') && f.contentDocument.readyState === 'complete'; f.src = D.getElementById('helplink').href.split('#')[0]; D.body.append(f);
        ok(await until(page), 'the guide does not open'); const g = f.contentWindow.getComputedStyle(f.contentDocument.body); ok(g.backgroundColor === bg() && g.color === W.getComputedStyle(D.body).color, `with the theme “${id}” the guide is ${g.color} on ${g.backgroundColor}, the app ${W.getComputedStyle(D.body).color} on ${bg()}`); f.remove();
      }
      G.LOOK.show({}); ok(!Object.keys(root.dataset).some(k => ['theme', 'size', 'read', 'marks'].includes(k)) && !W.localStorage.getItem('openEtude:look'), 'something is left for the next person');
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { G.ACCOUNT.school = real; save(was); W.location.hash = '#/'; await sleep(40); W.location.hash = '#/progress'; await sleep(60); }
    ok(!root.dataset.theme && !root.dataset.size, 'the look of these tests is still on the page'); noErrors();
  }
  {
    where = 'on a phone';
    const A = G.ACCOUNT, real = {}, swap = o => Object.keys(o).forEach(k => { if (!(k in real)) real[k] = A[k]; A[k] = o[k]; });
    const was = stored(), wide = frame.style.width, tall = frame.style.height, q = sel => D.querySelector(sel), rect = e => e.getBoundingClientRect(), L = G.LESSONS.find(l => l.id === 'perform-recording'), test = L.test;
    const size = async (w, h) => { frame.style.width = w + 'px'; frame.style.height = h + 'px'; ok(await until(() => W.innerWidth === w && W.innerHeight === h), `the frame is ${W.innerWidth} by ${W.innerHeight}, not ${w} by ${h}`); await sleep(30); };
    const open = async (hash, ready) => { await room(); W.location.hash = '#/progress'; await sleep(40); W.location.hash = hash; ok(await until(() => q(ready)), `${hash} does not open`); };
    // How many lines the measure at the top has. The name and the three buttons are always together on one, and nothing is wider than the screen.
    const lines = about => { const mid = e => (rect(e).top + rect(e).bottom) / 2, seen = [...D.querySelectorAll('.top > :not(.tools), .tools > *')].filter(e => e.getClientRects().length), tools = seen.filter(e => e.closest('.tools')).map(mid), all = seen.map(mid).sort((a, b) => a - b);
      ok(tools.length === 4 && Math.max(...tools) - Math.min(...tools) < 5, `${about}: the name and the buttons at the top are not on one line`);
      ok(seen.every(e => rect(e).left >= 0 && rect(e).right <= W.innerWidth + 1) && D.documentElement.scrollWidth <= W.innerWidth, `${about}: the bar at the top is wider than the screen`);
      return 1 + all.filter((y, k) => k && y - all[k - 1] > 12).length; };
    try {
      for (const [w, h, name, front, lesson] of [[402, 714, 'Cleo', 1, 2], [402, 714, 'Daniel', 1, 2], [402, 714, 'Bartholomew-Alexander', 2, 2], [375, 553, 'Natalie', 2, 2], [320, 460, 'Cleo', 2, 3], [750, 340, 'Cleo', 1, 1], [820, 1000, 'Natalie', 1, 1], [980, 700, 'Natalie', 1, 1]]) {
        await size(w, h); for (const [hash, ready, most] of [['#/', '.card', front], ['#/lesson/' + L.id, '.steps', lesson]]) { await open(hash, ready); q('#who b').textContent = name; await sleep(0); const about = `${name} on ${hash}, ${w} by ${h}`, n = lines(about); ok(n <= most, `${about}: the measure at the top has ${n} lines instead of ${most}`); ok(/Sign out/.test(q('#who').textContent) && [...D.querySelectorAll('.tools .lbl')].every(l => !!l.getClientRects().length === (w > 950)), `${about}: the measure at the top shows the wrong things`); }
        const home = q('#crumbs a'); ok(rect(home).right < rect(q('#crumbs')).right, `${name}, ${w} by ${h}: the way back is cut off`);
      }
      // with the largest text, too; and in a school, whose name can be long, for a teacher, who has a long name and one link more
      const BIG = { size: 'larger', read: 'easy' }, me = A.current(); let schoolName = '', tallBars = 0;
      // The longest name of a course, and the list to choose one from, stay on the narrowest phone in the largest text
      await size(320, 640); save({ ...was, look: BIG });
      for (const [hash, ready] of [['#/', '.card'], ['#/track/perform', '.lrow'], ['#/practice', '.card'], ['#/progress', '#ptrack']]) { await open(hash, ready); await sleep(20); ok(D.documentElement.dataset.size === 'larger' && D.documentElement.scrollWidth <= W.innerWidth, `${hash}: the page is ${D.documentElement.scrollWidth} wide on a phone that is ${W.innerWidth} wide, with the text ${D.documentElement.dataset.size || 'standard'}`); }
      for (const school of ['', 'Riverside Primary School', 'Musikgrundschule-Donaudampfschifffahrtsgesellschaft-Oberammergau']) {
        if (school && !schoolName) { playingSchool = true; swap({ classroom: () => true, home: () => false, picks: () => null, allowed: () => null, school: () => ({ name: schoolName, color: '' }), record: () => ({ first: 'Tess' }), myClass: () => null, live: async () => ({ now: 1, all: [], ago: {}, students: {} }), classes: () => [], studentsOf: () => [], current: () => ({ ...me, role: 'teacher', first: 'Bartholomew-Alexander' }) }); }
        schoolName = school; for (const look of [undefined, BIG]) for (const [w, h] of [[402, 714], [320, 460], [750, 340], [980, 700]]) { save({ ...was, look }); await size(w, h);
          for (const [hash, ready] of [['#/', '.card'], ['#/lesson/' + L.id, '.steps']]) { await open(hash, ready); ok(!!q('#who a[href="#/teacher"]') === !!school && (!school || q('.brand').textContent.includes(school)), 'the measure at the top is not a school\'s'); const about = `${school || 'home'} on ${hash}, ${w} by ${h}${look ? ', with the largest text' : ''}`, b = q('.top'), tall = rect(b).height > D.documentElement.clientHeight / 5, stays = () => W.getComputedStyle(b).position === 'sticky'; lines(about); if (tall && h > 500) tallBars++; ok(await until(() => stays() === (h > 500 && !tall), 500), `${about}: the measure at the top, ${Math.round(rect(b).height)} high, ${stays() ? 'stays' : 'scrolls away'}`); } }
      }
      ok(tallBars > 0, 'the measure at the top was never too tall in these checks'); Object.assign(A, real); playingSchool = false; save(was);
      // An answer at the lower edge: “Continue” comes into view by itself, and after it the next question from its beginning.
      const bar = () => (W.getComputedStyle(q('.top')).position === 'sticky' ? rect(q('.top')).bottom : 0), visible = e => rect(e).top >= bar() && rect(e).bottom <= W.innerHeight;
      L.test = () => [1, 2, 3].map(n => G.C.q(`Question ${n}: what does somebody do who can't see the button?`, 'right, and so long an answer that it takes two lines on the screen of a phone', ['wrong', 'not this one, which also needs two lines on the screen of any phone', 'nor this one, and it has more words than would fit on one line, too'], 'This explanation is long enough for several lines on a phone, so the button below it ends up where nobody can see it, behind the measure that the browser keeps at the lower edge.'));
      for (const [w, h] of [[402, 560], [750, 340]]) {
        await size(w, h); await open('#/lesson/' + L.id, '.steps'); q('.steps button[data-k="3"]').click(); q('#start').click();
        for (let n = 1; n <= 3; n++) {
          ok(await until(() => q('.choice') && new RegExp(`Question ${n} of 3`).test(q('.progress').textContent)), `question ${n} does not come`); if (n > 1) ok(await until(() => visible(q('.progress')), 6000), `${w} by ${h}: question ${n} does not begin in view (${Math.round(rect(q('.progress')).top)}, the measure ends at ${Math.round(bar())})`);
          const all = [...D.querySelectorAll('.choice')], last = all[all.length - 1]; W.scrollTo(0, W.scrollY + rect(last).bottom - W.innerHeight + 2); await sleep(20); ok(visible(last), 'the last answer is not at the lower edge');
          all.find(b => b.textContent.trim() === 'wrong').click(); ok(shown(D, '#nextx') && await until(() => visible(q('#nextx')), 6000), `${w} by ${h}: “Continue” is out of sight after question ${n} (${Math.round(rect(q('#nextx')).bottom)} of ${W.innerHeight})`);
          W.scrollTo(0, D.documentElement.scrollHeight); await sleep(20); q('#nextx').click();
        }
        ok(await until(() => q('.result .grade')), 'the test does not end');
      }
      // The questions about one score follow each other on the same page: “Next question” comes into view, and after it the next question.
      const it = first('scoreq', i => i.qs.length > 1), m = mount(it, 'practice'), [mode, , ans] = it.qs[0]; W.scrollTo(0, 0); m.box.querySelector(`.barzone[data-${mode}="${ans}"]`).dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
      ok(shown(m.box, '#nextq') && await until(() => visible($(m.box, '#nextq')), 6000), '“Next question” is out of sight'); W.scrollTo(0, D.documentElement.scrollHeight); await sleep(20); ok(!visible($(m.box, '#sq')), 'the score is too small for this check');
      $(m.box, '#nextq').click(); ok(await until(() => visible($(m.box, '#sq')), 6000), 'the next question about a score does not begin in view');
      // A rhythm: Start brings the button to tap on into view, together with the notes. What is said after the warm-up of a test comes into view, too.
      // The rhythms are made up as they are needed: one that takes one line of music here, and one that takes two.
      for (const [rows, h] of [[1, 520], [2, 560]]) {
        await size(402, h); let t; for (let k = 0; k < 300; k++) { t = mountSet([first('timed', i => !i.pitch && !i.byEar && !i.expr)], { mode: 'test' }); if (t.box().querySelectorAll('#score svg').length === rows) break; }
        const about = `with ${rows} line${rows > 1 ? 's' : ''} of music`, tap = $(t.box(), '#tapbtn'), notes = t.box().querySelector('#score svg'); W.scrollTo(0, 0); await sleep(20); ok(t.box().querySelectorAll('#score svg').length === rows && !visible(tap), `${about}: no such rhythm, or the button to tap on is in view already`); leadNow = 8000;      // (long before the end, when the page moves again)
        $(t.box(), '#go').click(); ok(await until(() => visible(tap) && visible(notes), 6000) && /Stop/.test($(t.box(), '#go').textContent), `${about}: the button to tap on is out of sight (${Math.round(rect(tap).bottom)} of ${W.innerHeight}, the notes at ${Math.round(rect(notes).top)})`); leadNow = LEAD; $(t.box(), '#go').click(); $(t.box(), '#go').click();      // (stopped, and once more without the long wait before the first beat)
        ok(await until(() => /Try the slower run again/.test($(t.box(), '#fb').textContent), 6000) && await until(() => visible($(t.box(), '#fb')), 6000), `${about}: what is said after the warm-up is out of sight`);
        // the way on is there, too: the second start button. It brings the notes and the button to tap on back
        const more = $(t.box(), '#more'); ok(shown(t.box(), '#more') && await until(() => visible(more), 6000) && more.textContent === $(t.box(), '#go').textContent, `${about}: below the result there is no button to start again (“${more.textContent}”)`); W.scrollTo(0, D.documentElement.scrollHeight); await sleep(20); ok(!visible(notes), `${about}: the notes are in view already`); leadNow = 8000; const wideLine = t.box().querySelector('#score .scroll'), end = wideLine.scrollWidth - wideLine.clientWidth; wideLine.scrollLeft = end; ok(end > 20 && wideLine.scrollLeft > 20, 'the music is not wider than the screen');
        more.click(); ok(await until(() => visible(tap) && visible(notes), 6000) && more.hidden && /Stop/.test($(t.box(), '#go').textContent), `${about}: starting again from below does not bring back the notes and the button to tap on`); ok(wideLine.scrollLeft < 5, `${about}: starting again shows the end of the music during the count-in`); leadNow = LEAD; $(t.box(), '#go').click(); }
      // What is marked under a mouse would stay marked where a finger tapped last, and look chosen on the next page.
      const rules = [...D.styleSheets].flatMap(s => { const walk = (r, m) => (r.selectorText || !r.cssRules ? [[r.selectorText || '', m]] : [...r.cssRules].flatMap(x => walk(x, `${m} ${r.media ? r.media.mediaText : ''}`))); return [...s.cssRules].flatMap(r => walk(r, '')); }), hover = rules.filter(([sel]) => /:hover/.test(sel)), loose = hover.filter(([, m]) => !(/\(hover: hover\)/.test(m) && /\(pointer: fine\)/.test(m)));
      ok(hover.length > 15 && !loose.length, `marked for a finger, too: ${loose.map(x => x[0]).slice(0, 4).join(' ')} (${hover.length} rules in all)`);
      // An iPhone held sideways must not enlarge some paragraphs and not others, in the app or in the guides.
      const f = D.createElement('iframe'), keeps = w => { const c = w.getComputedStyle(w.document.documentElement); return c.webkitTextSizeAdjust || c.textSizeAdjust; }; f.src = D.getElementById('helplink').href.split('#')[0]; D.body.append(f);
      ok(await until(() => f.contentDocument.querySelector('nav.toc') && f.contentDocument.readyState === 'complete') && keeps(f.contentWindow) === '100%' && keeps(W) === '100%', `a phone may enlarge text by itself (the app ${keeps(W)}, the guide ${keeps(f.contentWindow)})`); f.remove();
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { Object.assign(A, real); playingSchool = false; L.test = test; frame.style.width = wide; frame.style.height = tall; save(was); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the app plays a piece first'; const was = stored(), halt = G.Sound.metro.stop; let stops = 0;
    // The warm-up page of a piece: its music, the note that sounds lit up, and how to play it. Nothing is asked, and leaving the page stops it.
    try {
      spbNow = 60; G.Sound.metro.stop = (...a) => { stops++; return halt.apply(G.Sound.metro, a); }; save({ ...was, progress: pass(G.LESSONS.map(l => l.id)) });
      const first = G.LESSONS.find(l => l.vid && l.vid.same), late = G.LESSONS.find(l => l.part === 2 && l.video && !l.vid);
      for (const L of ['trumpet-1c', 'piano-6c', 'guitar-5c', 'reading-13c', 'percussion-2c', 'violin-2c', late.id, first && first.id].filter(Boolean).map(id => G.LESSONS.find(l => l.id === id))) {
        const box = () => D.querySelector('#watch'), q = s => box() && box().querySelector(s), link = () => D.querySelector('a[href*="results?search"]'), note = () => [...D.querySelectorAll('.vwrap > p.muted')].map(p => p.textContent).join(' ');
        if (!ok(await opened(L) && await until(() => q('#score svg') && q('#go')), `${L.id}: the piece isn't on the warm-up page`)) continue;
        ok(!q('.progress:not([hidden])') && !q('#tapbtn, #cal, #nextx, #loopgo') && q('#go').textContent === '▶ Play it' && !q('#rate option[value="1"]').disabled, `${L.id}: the player asks for something, or can't be used`);
        ok(!!link() === (L === late) && (!L.vid || (L.vid.same ? /same notes/ : /technique/).test(note())) && !/another key/.test(D.getElementById('app').textContent), `${L.id}: wrong words about the video (“${note()}”)`);
        q('#go').click(); ok(await until(() => q('#go').textContent === '■ Stop' && q('#score .n-cur'), 9000), `${L.id}: no note lights up while it plays`);
        ok(L.track === 'percussion' ? !q('#diagram') : q('#diagram').childElementCount, `${L.id}: no picture of how to play the note`); ok(D.documentElement.scrollWidth <= W.innerWidth, `${L.id}: the player is wider than the page`);
        const before = stops; D.querySelector('.steps button[data-k="1"]').click(); ok(stops > before && !box(), `${L.id}: it goes on playing after the page is left`);
        D.querySelector('.steps button[data-k="0"]').click(); ok(await until(() => q('#go') && q('#go').textContent === '▶ Play it') && !q('.n-cur'), `${L.id}: it doesn't start afresh`);
      }
      // On a phone held sideways, every line of the music fits on the screen as a whole.
      const wide = frame.style.width, tall = frame.style.height, lines = () => [...D.querySelectorAll('#watch #score .scroll')];
      try {
        await opened(G.LESSONS.find(l => l.id === 'piano-2c')); frame.style.width = '786px'; frame.style.height = '360px'; await until(() => W.innerWidth === 786 && W.innerHeight === 360 && lines().length > 2); await sleep(30);
        ok(lines().length > 2 && lines().every(s => s.scrollWidth <= s.clientWidth + 1), `piano-2c: held sideways, a line of the music is cut off (${lines().map(s => s.scrollWidth + ' of ' + s.clientWidth).join(', ')})`);
      } finally { frame.style.width = wide; frame.style.height = tall; }
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { spbNow = SPB; G.Sound.metro.stop = halt; save(was); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'where everything comes from'; const was = stored();
    // Lessons name no schools. Where a video's title or creator would, there is a link to its line on the About page.
    try {
      save({ ...was, progress: pass(G.LESSONS.map(l => l.id)) });
      for (const [id, by] of [['trombone-8', ''], ['timpani-9', 'Brad Meyer'], ['reading-1', null]]) {
        const L = G.LESSONS.find(l => l.id === id); ok(await opened(L) && await until(() => D.querySelector('p.credit')), `${id} shows no video`);
        const line = D.querySelector('p.credit'), a = [...line.querySelectorAll('a')].find(x => x.textContent === 'full credit'), under = D.querySelector('.vplayer .vtext span').textContent;
        if (by === null) { ok(!a && line.textContent.includes(` by ${L.vid.channel}`) && under === `${L.vid.channel} · ${L.vid.length}`, `${id}: “${line.textContent}”, “${under}”`); continue; }
        ok(by ? line.textContent.includes(` by ${by}`) && under === `${by} · ${L.vid.length}` : !/ by /.test(line.textContent) && under === L.vid.length, `${id}: under the video stands “${line.textContent}”, in it “${under}”`);
        if (!ok(a && a.getAttribute('href').endsWith(`guides/about.html#v-${L.vid.id}`), `${id}: the link to the full credit goes to ${a && a.getAttribute('href')}`)) continue;
        const f = D.createElement('iframe'), page = () => f.contentDocument && f.contentDocument.readyState === 'complete' && f.contentDocument.querySelector(':target'); f.style.cssText = 'width: 375px; height: 700px'; f.src = a.href; D.body.append(f);
        if (ok(await until(page), `${id}: the About page does not open at the video`)) {
          const box = page().getBoundingClientRect(), root = f.contentDocument.documentElement, lists = [...f.contentDocument.querySelectorAll('details')];
          ok(box.height > 20 && box.top > 10 && box.bottom <= 700, `${id}: its line is at ${Math.round(box.top)} to ${Math.round(box.bottom)} on a phone 700 high`);
          lists.forEach(d => (d.open = true)); ok(lists.length > 20 && root.scrollWidth <= 375, `the About page is ${root.scrollWidth} wide on a phone, with ${lists.length} lists open`);
        }
        f.remove();
      }
      await opened(G.LESSONS.find(l => l.id === 'violin-13')); D.querySelector('.steps button[data-k="1"]').click();
      const line = () => [...D.querySelectorAll('#app p')].find(x => /^Where this puts you/.test(x.textContent));
      ok(await until(line) && /about step 3 of 10\. Step 10 comes just before a performance diploma\. How we count the steps$/.test(line().textContent) && line().querySelector('a').getAttribute('href').endsWith('guides/about.html#steps'), `the first upper unit says “${line() && line().textContent}”`);
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { save(was); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the tuner'; const shapes = [];
    const S = G.Sound, was = { on: S.micOn, live: S.onLive, now: W.performance.now }, tread = () => D.querySelector('#tread').textContent, peg = k => D.querySelectorAll('.tstr')[k], HK = ['openEtude:headstock', 'openEtude:headstock:electric'], real = HK.map(k => W.localStorage.getItem(k)); let at = 1e6;
    const pluck = (note, ms = 1500) => { for (let t = 0; t < ms; t += 45) { at += 45; const m = Math.round(note); S.onLive({ midi: m, cents: (note - m) * 100 }); } }, quiet = (ms = 1600) => { for (let t = 0; t < ms; t += 45) { at += 45; S.onLive(null); } };
    const arrow = () => { const a = D.querySelector('#tarrow'); return W.getComputedStyle(a).display === 'none' ? '' : /scale\(-?1 1\)/.test(a.getAttribute('transform')) ? 'up' : 'down'; };
    try {
      HK.forEach(k => W.localStorage.removeItem(k)); S.micOn = () => true; W.performance.now = () => at;
      for (const I of G.INSTRUMENTS.list().filter(x => x.tuner)) {
        where = `the tuner, ${I.name}`; W.location.hash = '#/'; await sleep(40); W.location.hash = '#/tuner/' + I.id; if (!ok(await until(() => D.querySelectorAll('.tstr').length === I.tuning.length), 'not a peg for every string')) continue;
        if (I.fretted) { const first = I.head === 'electric' ? 'six' : 'three', drawn = D.querySelector('.theadbox svg'); ok(D.querySelector('[data-head][aria-pressed=true]').dataset.head === first && drawn.classList.contains(I.head === 'electric' ? 'th-maple' : 'th-wood'), `it starts with the headstock “${drawn.getAttribute('class')}”`); shapes.push(D.querySelector('.thead').getAttribute('d')); }
        for (const head of I.fretted ? (I.head === 'electric' ? ['six', 'three'] : ['three', 'six']) : ['']) {
          if (head) { D.querySelector(`[data-head=${head}]`).click(); D.querySelector('#tagain').click(); ok(D.querySelector(`[data-head=${head}]`).getAttribute('aria-pressed') === 'true', 'the chosen headstock is not marked'); }
          D.querySelector('.thow').open = true; named(D.body); ok(/^Pluck the/.test(tread()), `it starts with “${tread()}”`); const seen = [];
          for (let n = 0; n < I.tuning.length; n++) {
            const k = [...D.querySelectorAll('.tstr')].findIndex(b => b.classList.contains('sel')), [midi, nth, letter] = I.tuning[k], name = `${nth} string, ${letter}`; seen.push(k);
            pluck(midi - 0.7); ok(tread().startsWith(name) && /too low\. Tighten/.test(tread()) && arrow() === 'up' && D.querySelector('.tline.sel').dataset.i === String(k), `${name}, too low: “${tread()}”, arrow ${arrow()}`); ok(parseFloat(D.querySelector('#tneedle').style.left) < 10, 'the needle is not on the left');
            const beside = () => { const a = D.querySelector('.ttip').getBoundingClientRect(), b = peg(k).getBoundingClientRect(), mid = D.querySelector('.theadbox svg').getBoundingClientRect(), on = b.left < mid.left + mid.width / 2; return Math.abs(a.top + a.height / 2 - b.top - b.height / 2) < 30 && (on ? a.left < b.left && a.right < b.right : a.right > b.right && a.left > b.left); }; ok(beside(), `${name}: the arrow is not beside its peg`);
            const left = peg(k).getBoundingClientRect().left < D.querySelector('.theadbox svg').getBoundingClientRect().left + D.querySelector('.theadbox svg').getBoundingClientRect().width / 2; ok(tread().includes(left ? ' counterclockwise, seen' : ' clockwise, seen') || tread().includes(left ? '(counterclockwise' : '(clockwise'), `${name}: the peg is on the ${left ? 'left' : 'right'} and the words say “${tread()}”`);
            const says = way => new RegExp(`[ (]${way}, seen`).test(tread());
            quiet(); pluck(midi + 0.7); ok(/too high\. Loosen/.test(tread()) && arrow() === 'down' && says(left ? 'clockwise' : 'counterclockwise'), `${name}, too high: “${tread()}”, arrow ${arrow()}`);
            if (I.fineTuners) for (const [by, way] of [[-0.3, 'clockwise'], [0.3, 'counterclockwise']]) { quiet(); pluck(midi + by); ok(tread().includes(`turn its screw ${way}.`) && !arrow(), `${name}, ${by * 100} cents, for the fine tuner: “${tread()}”, arrow ${arrow()}`); }
            quiet(); pluck(midi + 0.3); quiet(); pluck(midi + 0.8); ok(/other way/.test(tread()) && !arrow(), `${name}, turned the wrong way: “${tread()}”, arrow ${arrow()}`);
            quiet(); pluck(midi); ok(/in tune/.test(tread()) && peg(k).textContent.includes('✓') && /in tune/.test(peg(k).getAttribute('aria-label')), `${name}, in tune: “${tread()}”`); quiet();
          }
          const wide = frame.style.width; try { for (const px of ['320px', wide]) { frame.style.width = px; await sleep(30); const box = D.querySelector('.stage').getBoundingClientRect(), at = [...D.querySelectorAll('.tstr')].map(b => b.getBoundingClientRect()); ok(at.every(r => r.left >= box.left && r.right <= box.right) && at.every((r, i) => at.slice(i + 1).every(q => r.right <= q.left || q.right <= r.left || r.bottom <= q.top || q.bottom <= r.top)), `on a page ${W.innerWidth} wide a peg is cut off or on another`); } } finally { frame.style.width = wide; }
          ok(new Set(seen).size === I.tuning.length && /All (four|six) strings are in tune/.test(tread()), `it went through ${seen} and says “${tread()}”`); ok(I.tuning[seen[0]][2] === (I.fineTuners ? 'A' : I.tuning[0][2]), `it starts with ${I.tuning[seen[0]][2]}`);
        }
        peg(1).click(); ok(peg(1).getAttribute('aria-pressed') === 'true', 'a peg cannot be chosen');
        D.querySelector('#tauto').click(); quiet(); pluck(I.tuning[2][0] - 0.3); ok(peg(2).classList.contains('sel'), 'by itself it does not find the string'); heard.length = 0; D.querySelector('#thear').click(); ok(JSON.stringify(heard) === JSON.stringify([['play', [I.tuning[2][0]]]]), `it plays ${JSON.stringify(heard)}`); noErrors();
      }
      ok(HK.map(k => W.localStorage.getItem(k)).join() === 'six,three' && new Set(shapes).size === 2, `each guitar remembers its own headstock: ${HK.map(k => W.localStorage.getItem(k))}, and has its own drawing`);
      where = 'the tuner, left while the browser asks about the microphone'; let allow, stopped = 0; const start = S.startMic, stop = S.stopMic; S.micOn = was.on;
      try { S.startMic = () => new Promise(r => (allow = r)); D.querySelector('#tmic').click(); W.location.hash = '#/tuner/violin'; await until(() => D.querySelectorAll('.tstr').length === 4 && /Violin/.test(D.querySelector('h1').textContent)); const before = tread(); S.stopMic = () => { stopped++; }; ok(allow, 'the microphone was not asked for'); allow(); await sleep(20); ok(stopped === 1 && tread() === before, `it is ${stopped ? 'off' : 'still on'}, and the next page says “${tread()}”`); } finally { S.startMic = start; S.stopMic = stop; }
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { S.micOn = was.on; W.performance.now = was.now; HK.forEach((k, n) => (real[n] ? W.localStorage.setItem(k, real[n]) : W.localStorage.removeItem(k))); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'a lesson with a keyboard and a screen reader';
    try {
      const L = G.LESSONS.find(l => l.track === 'reading'), steps = () => [...D.querySelectorAll('.steps > *')], now = () => steps().findIndex(s => s.getAttribute('aria-current') === 'step');
      W.location.hash = '#/'; await sleep(40); W.location.hash = '#/lesson/' + L.id; ok(await until(() => steps().length === 4), 'the lesson does not open');
      // real buttons: every browser works them with the keyboard, and VoiceOver says their names once (it says a list item with the role of a button twice)
      ok(steps().every(s => s.tagName === 'BUTTON' && !s.disabled && s.tabIndex === 0) && now() === 0, 'the parts of a lesson are not buttons that a keyboard can reach'); ok(!D.querySelector('li[role=button]'), 'VoiceOver would say the name of a button twice');
      steps()[1].click(); ok(now() === 1, 'the second part does not open'); named(D.body);
      const said = [...D.querySelectorAll('#stage svg.staff[data-m]')].filter(s => !s.closest('.ck, button')).map(s => s.getAttribute('aria-label')); ok(said.length && said.every(t => /^(Music staff, \w+ clef|Rhythm).*: .*[A-Gn]/.test(t)), `a staff is read as “${said[0]}”`);
      ok([...D.querySelectorAll('#stage .ck svg.staff')].every(s => s.getAttribute('aria-label') === 'Music staff'), 'a staff in a question says its notes');
      steps()[0].click(); ok(now() === 0, 'the first part does not open again');
      [...D.querySelectorAll('.top .lbl')].forEach(l => (l.style.display = 'none')); named(D.querySelector('.top')); ok(/^\w+$/.test(D.querySelector('#helplink').getAttribute('aria-label')), 'the buttons at the top have no name on a phone'); [...D.querySelectorAll('.top .lbl')].forEach(l => (l.style.display = ''));
      for (const [line, says] of [['treble;0;4/4;;C4:q F#4:e. | r:h', 'Music staff, treble clef, 4/4: C4 quarter note, F sharp 4 dotted eighth note, bar line, half rest'], ['bass;-1;;;Bb2+D3:w', 'Music staff, bass clef: B flat 2 and D3 whole note'], ['tab;0;;;6.3:q', 'Guitar tablature: string 6 fret 3'], ['none;0;3/4;;B4:et r:q', 'Rhythm, 3/4: eighth triplet note, quarter rest'], ['strum;0;;;x:q m:q', 'Strumming pattern: strum, muted strum']]) ok(G.R.inWords(line) === says, `“${line}” is read as “${G.R.inWords(line)}”`);
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the release number on the profile page';
    const real = G.DB.session, show = async release => { G.DB.session = () => ({ ...real(), release }); W.location.hash = '#/'; await sleep(40); W.location.hash = '#/profile'; await until(() => D.querySelector('#dpf')); return (D.querySelector('#release') || {}).textContent || ''; };
    try {
      for (const [is, says] of [['1.4', 'OpenEtude Home 1.4'], ['1.4.12', 'OpenEtude Home 1.4.12'], ['1.4+2', ''], [undefined, ''], ['<img src=x>', ''], ['1.4<b>', '']]) { const got = await show(is); ok(got === says, `“${is}” shows as “${got}” instead of “${says}”`); }
    } finally { G.DB.session = real; W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'a backup file somebody has changed';
    const was = stored(), H = G.EXTRAS.harmless, back = G.EXTRAS.restored, app = () => D.querySelector('#app'), realConfirm = W.confirm, box = D.createElement('div');
    try {
      // nothing the app itself keeps is touched: every question of every lesson, and what is stored now
      let n = 0; G.LESSONS.forEach(l => { [...l.practice(), ...l.test()].forEach(i => { if (i.kind !== 'mc') return; const x = { q: i.q, choices: i.choices, explain: i.explain || '', visual: i.visual || '' }; n++; if (JSON.stringify(H(x)) !== JSON.stringify(x)) ok(false, `${l.id}: a kept question would be changed: ${Object.keys(x).filter(k => JSON.stringify(H(x)[k]) !== JSON.stringify(x[k])).map(k => k + ' ' + String(x[k]).slice(0, 160))}`); }); });
      ok(n > 3000, `only ${n} questions were tried`); ok(JSON.stringify(back(was)) === JSON.stringify(was), 'an honest backup is changed');
      const own = { progress: { 'ear-1': { best: 90 } }, tunes: { piano: [{ title: 'A<B & C>D', abc: 'X:1\nT:Strathspey\nK:D\nA<B c>d | A<<B "<G"d2 <a' }] }, music: [{ id: 'm1', title: 'Me <3 you', bpm: 90, time: '4/4', notes: 'C4 D4' }], practice: { ear: 2 } };
      ok(JSON.stringify(back(own)) === JSON.stringify(own), `what somebody wrote comes back as ${JSON.stringify(back(own))}`);
      const plain = { a: [1, null, true, 'x < y & z', 'Rock & Roll', '5 <3', '“q”'], b: { c: 'D♯' } }; ok(JSON.stringify(H(plain)) === JSON.stringify(plain), `ordinary text is changed: ${JSON.stringify(H(plain))}`);
      const BAD = ['<img src=x onerror=window.hit=1>', '<b onclick="hit()">x</b>', '<svg><script>hit()</scr' + 'ipt></svg>', '<svg onload=hit()>', '<a href="javascript:hit()">x</a>', '<iframe srcdoc="x"></iframe>', '<form action="//evil.test"><input></form>', '<p style="position:fixed;top:0">x</p>', '<p style="background:url(//evil.test)">x</p>', '<svg><use xlink:href="//evil.test#a"/></svg>', '<style>*{display:none}</style>', '<meta http-equiv=refresh content=0>', '<b><img src=x', 'x<b title="', '<object data=x></object>', '<svg><foreignObject><img src=x></foreignObject></svg>', '<math><mtext><img src=x>', '<base href=//evil.test>', '<body onload=hit()>', '</p><video src=x>', '<b id="run">x</b>'];
      BAD.forEach(b => { box.innerHTML = `<p>${H({ t: b }).t}</p><i>after</i>`; ok(box.children.length === 2 && !box.firstElementChild.children.length && box.lastElementChild.textContent === 'after', `“${b}” comes through as ${box.innerHTML.slice(0, 120)}`); });
      const keys = H(JSON.parse('{"<img src=x>":1,"__proto__":{"evil":1},"ok":{"a\\"b":2}}')); ok(!('evil' in keys) && !Object.keys(keys).some(k => /[<>]/.test(k)) && keys.ok.ab === 2, `names: ${JSON.stringify(keys)}`);
      // the whole way: choose the file, look at the pages that show what was in it
      W.confirm = () => true; const X = '<img src=x class=evil>', data = { progress: pass(['ear-1']), practice: { ear: X, piano: '3' }, lastTrack: 'piano', boost: '2"><img class=evil>', tunes: { piano: [{ title: X, abc: 'X:1\nT:' + X + '\nK:C\nCDEF|' }] }, music: [{ id: 'm1', title: X, bpm: 90, time: '4/4', notes: 'C4 D4 E4 F4' }], weak: { piano: { 'q:1': { kind: 'q', label: X, miss: 2, hit: 0, due: '2020-01-01', item: { q: X + 'Which?', choices: ['A' + X, 'B'], correct: 'B', explain: X, visual: X } } } } };
      W.location.hash = '#/progress'; if (ok(await until(() => D.querySelector('#bfile')), 'the Progress page has no place for a backup')) {
        const dt = new W.DataTransfer(); dt.items.add(new W.File([JSON.stringify({ app: 'music-tutor', version: 1, first: X, saved: '2026-01-01', data })], 'b.json')); const f = D.querySelector('#bfile'); f.files = dt.files; f.dispatchEvent(new W.Event('change'));
        ok(await until(() => (stored().tunes || {}).piano), 'the backup is not restored'); ok(stored().progress['ear-1'].best === data.progress['ear-1'].best, 'its results are lost');
        ok(stored().tunes.piano[0].abc === data.tunes.piano[0].abc, 'a tune comes back changed');
        for (const h of ['#/', '#/practice', '#/practice/ear', '#/practice/piano', '#/music', '#/review/piano', '#/progress', '#/summary', '#/input', '#/track/piano']) { W.location.hash = h; await sleep(90); ok(!D.querySelector('.evil') && app().textContent.length > 40, `${h} shows what a changed backup put there`); }
        W.location.hash = '#/practice'; await until(() => /What you are learning/.test(app().textContent)); ok(/3 sets done/.test(app().textContent), 'the number of sets is lost'); }
      noErrors();
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { W.confirm = realConfirm; save(was); W.location.hash = '#/progress'; await sleep(60); }
  }
  {
    where = 'the practice room, from the front page';
    const was = stored(), app = () => D.querySelector('#app'), go = async (h, ready) => { W.location.hash = '#/progress'; await sleep(50); W.location.hash = h; ok(await until(ready), `${h} does not open`); };
    try {
      save({ ...was, progress: pass(['ear-1']), practice: { ear: 2 }, lastTrack: 'ear' });
      await go('#/', () => app().querySelector('.card')); const card = [...app().querySelectorAll('.card')].find(c => /^🎲\s*Practice room/.test(c.textContent.trim())); ok(card && card.getAttribute('href') === '#/practice', 'the front page has no practice room');
      card.click(); ok(await until(() => /Practice room/.test((app().querySelector('h1') || {}).textContent) && app().querySelectorAll('.card').length > 3), 'its card opens nothing'); named(D.body);
      const to = [...app().querySelectorAll('.card')].map(c => c.getAttribute('href').split('/').pop()), all = [...new Set(G.LESSONS.map(l => l.track))];
      ok(to[0] === 'ear' && /2 sets done/.test(app().querySelector('.card').textContent) && /What you are learning/.test(app().querySelector('.famhead').textContent), `the course being learned is not first (${to.slice(0, 3)})`);
      ok(to.slice().sort().join() === all.slice().sort().join(), `it offers ${to.length} of ${all.length} courses`);
      for (const t of ['ear', 'reading', 'theory', 'perform', 'eguitar', 'percussion']) { await go('#/practice/' + t, () => app().querySelector('.ptype')); ok(D.querySelector('#crumbs a[href="#/practice"]') && app().querySelector(`a[href="#/track/${t}"]`), `${t}: no way back to the practice room or its lessons`); }
      // a tune pasted on an iPhone: the link is what Safari would insert, the proper text is there as well
      where = 'a pasted tune'; await go('#/practice/piano', () => D.querySelector('#abc'));
      const TUNE = 'X:1\nT:My Tune\nM:4/4\nL:1/4\nK:G\n"G"G A B c | d2 G2 |]\n', LINK = 'x:1%0AT:My%20Tune%0AM:4/4%0AL:1/4%0AK:G%0A%22G%22G%20A%20B%20c%20%7C%20d2%20G2%20%7C%5D%0A', box = D.querySelector('#abc');
      const paste = data => { box.value = ''; const e = new W.Event('paste', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'clipboardData', { value: { types: Object.keys(data), getData: k => data[k] || '' } }); if (box.dispatchEvent(e)) { box.value = data['text/uri-list'] || data['text/plain'] || ''; box.dispatchEvent(new W.Event('input', { bubbles: true })); } return box.value; };
      ok(paste({ 'text/plain': TUNE, 'text/uri-list': LINK }) === TUNE, `the box shows ${JSON.stringify(box.value)}`); ok(paste({ 'text/plain': LINK }) === TUNE && paste({ 'text/uri-list': LINK }) === TUNE, `with nothing but the link the box shows ${JSON.stringify(box.value)}`);
      ok(/put back into ABC/.test(D.querySelector('#abcmsg').textContent), 'it does not say what it did'); ok(paste({ 'text/plain': TUNE }) === TUNE, 'an ordinary paste is changed');
      paste({ 'text/plain': TUNE, 'text/uri-list': LINK }); D.querySelector('#load').click(); ok(/Loaded “My Tune\.”/.test(D.querySelector('#abcmsg').textContent) && D.querySelector('#run h3'), `loading it says “${D.querySelector('#abcmsg').textContent}”`);
      ok((stored().tunes || {}).piano[0].abc === TUNE, 'it is not kept as the tune it is');
      paste({ 'text/plain': TUNE + '\n' + TUNE.replace('X:1', 'X:2') }); D.querySelector('#load').click(); ok(/has 1 more tune:/.test(D.querySelector('#abcmsg').textContent), 'a second tune is dropped without a word');
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { save(was); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the placement test';
    const P = G.PLACEMENT, was = stored(), real = P.set, sure = W.confirm, classroom = G.ACCOUNT.classroom, list = t => G.LESSONS.filter(l => l.track === t), row = id => D.querySelector(`.lrow[href="#/lesson/${id}"]`), says = () => D.getElementById('app').textContent.replace(/\s+/g, ' ');
    let asked = [], at = 0; P.set = (t, k, e) => { at = k; return (asked = real(t, k, e)); };
    const open = async (hash, sel) => { W.location.hash = '#/'; await sleep(60); W.location.hash = hash; return until(() => D.querySelector(sel)); };
    const begin = async (t, level) => { await open('#/place/' + t, '#stage'); if (D.querySelector('#anew')) D.querySelector('#anew').click(); await until(() => D.querySelector('#start')); await sleep(0); named(D.getElementById('app')); D.querySelectorAll('input[name=lv]')[level].click(); D.querySelector('#start').click(); await until(() => D.querySelector('#run .item')); };
    // one set: every question answered rightly and every exercise played perfectly, or all of it skipped
    const set = async know => { const before = D.querySelector('.placebar'); await sleep(0); named(D.getElementById('app')); for (const it of asked) { const box = D.querySelector('#run .item');
        if (know) { await SOLVE[kindOf(it)](box, it, 'test'); if (!(await until(() => shown(box, '#nextx')))) throw new Error(`no “Continue” after a perfect answer to “${it.title || it.q}”`); $(box, '#nextx').click(); } else D.querySelector('#skip').click(); }
      await until(() => D.querySelector('.placebar') !== before); };
    const play = async can => { let n = 0; while (!D.querySelector('.result') && n++ < 12) await set(at <= can); return n; };      // somebody who can do everything up to a unit, and nothing after it
    try {
      save({ ...was, progress: {}, placed: undefined, grown: undefined, weak: undefined, noEar: false }); await open('#/track/violin', '.lrow.locked');
      ok(D.querySelectorAll('.lrow.locked').length === list('violin').length - 1, 'a new course is not locked behind its first lesson'); const kept = stored(), told = () => /placement/i.test(says()) || !!D.querySelector('#app a[href^="#/place"]');
      ok(!told(), 'a course page speaks of the placement test'); await open('#/lesson/violin-2', '.hero a[href="#/track/violin"]'); ok(/is locked/.test(says()) && !told(), 'the page of a locked lesson speaks of the placement test'); await open('#/', '.hero'); ok(!told(), 'the front page speaks of the placement test');
      // it is on the profile page, and begins with a choice: reading, listening, theory, or any instrument (not performing: that course is there to prepare with)
      await open('#/profile', '#placebox a'); D.querySelector('#placebox a').click(); await until(() => D.querySelector('.placecards')); const choice = [...D.querySelectorAll('.placecards a, .placeinst a')], courses = [...new Set(G.LESSONS.map(l => l.track))].filter(t => t !== 'perform');
      ok(W.location.hash === '#/place' && choice.map(a => a.getAttribute('href')).sort().join() === courses.map(t => '#/place/' + t).sort().join(), `the choice is between ${choice.map(a => a.textContent.trim()).join(', ')}`); ok(/Reading sheet music.*Listening.*Violin/.test(choice.map(a => a.textContent).join(' ')) && !D.querySelector('.placedlist'), 'the choice doesn\'t name reading, listening and an instrument first'); named(D.getElementById('app'));
      save({ ...stored(), placed: { perform: { [list('perform')[5].id]: '2026-12-26' } } }); await open('#/place/perform', '.placecards'); ok(!D.querySelector('#start, .placedlist') && !P.at('perform'), 'somebody can test out of Preparing for an Audition/Performance'); save({ ...stored(), placed: undefined }); D.querySelector('.placeinst a[href="#/place/violin"]').click(); await until(() => D.querySelector('#start')); ok(/Profile.*Placement test.*Violin/.test(D.getElementById('crumbs').textContent) && /Placement test: Violin/.test(D.querySelector('h1').textContent), 'the way back doesn\'t lead to the choice'); ok(/unit 19/.test(D.querySelectorAll('.levels label')[3].textContent.replace('units 19', 'unit 19')), 'the levels don\'t say which units they cover');
      await begin('violin', 3); const sets = await play(14), now = stored();
      ok(sets >= 3 && sets <= 7 && /Start with unit 15/.test(says()) && (now.placed.violin || {})['violin-15'] === G.TUTOR.today(), `somebody who can play up to unit 14 is placed by ${sets} sets at ${JSON.stringify(now.placed)}`);
      ok(['progress', 'weak', 'papers', 'history'].every(k => JSON.stringify(now[k]) === JSON.stringify(kept[k])), 'the placement test changes grades, weak spots or kept tests'); named(D.getElementById('app'));
      ok(D.querySelector('.result a[href="#/place"]') && D.querySelector('.result a[href="#/track/violin"]'), 'the result doesn\'t lead to another test, or to the course'); await open('#/track/violin', '.placed'); const n15 = list('violin').findIndex(l => l.id === 'violin-15');
      ok(D.querySelectorAll('.tag.skipped').length === n15 && row('violin-15').classList.contains('next') && row('violin-1') && !row('violin-15b') && /You started with unit 15/.test(says()) && /0 of 72 passed/.test(says()) && D.querySelectorAll('#app a[href^="#/place"]').length === 1, 'the course page doesn\'t show where the learner was placed');
      await open('#/lesson/violin-10b', '.steps'); ok(await open('#/lesson/violin-16', '.hero a[href="#/track/violin"]') && /is locked/.test(says()), 'a lesson after the starting point is open');
      await open('#/practice/violin', '#unit'); ok(D.querySelectorAll('#unit option').length === 15, 'the practice room doesn\'t offer the units that were skipped'); ok(G.TUTOR.review('violin').items.length > 3 && G.TUTOR.review('violin').older < 15, 'a review has nothing from the skipped units');
      // passing the first lesson opens the next one, as for everybody
      save({ ...stored(), progress: pass(['violin-15']) }); await open('#/track/violin', '.placed'); ok(row('violin-15b') && row('violin-15b').classList.contains('next'), 'after the first lesson the course doesn\'t go on'); save({ ...stored(), progress: {} });
      await begin('violin', 1); await play(3); ok(/Go on where you are/.test(says()) && !!stored().placed.violin['violin-15'], 'a poorer second test takes lessons away');
      // the same when everything from the starting point on has been passed, and the course goes back to what was skipped
      save({ ...stored(), progress: pass(list('violin').slice(n15).map(l => l.id)) }); await begin('violin', 0); await play(3); await open('#/track/violin', '.placed'); ok(!D.querySelector('.lrow.locked') && !!stored().placed.violin['violin-15'], 'after finishing the course, a poorer test locks lessons again'); save({ ...stored(), progress: {} });
      save({ ...stored(), placed: { ...stored().placed, piano: { 'piano-3': '2026-12-20' } } }); await open('#/place', '.placedlist'); ok(D.querySelectorAll('.placedlist li').length === 2 && /Violin: unit 15, “.+?” \(\w+ \d+, \d{4}\)/.test(says()) && /Piano: unit 3.*December 20, 2026/.test(says()), 'the places found so far are not listed'); named(D.getElementById('app'));
      let asks = ''; W.confirm = t => { asks = t; return false; }; D.querySelector('[data-unplace=violin]').click(); ok(/Violin/.test(asks) && !!stored().placed.violin, 'a course goes back to lesson 1 although it was canceled'); W.confirm = () => true; D.querySelector('[data-unplace=violin]').click(); ok(!(stored().placed || {}).violin && !!stored().placed.piano && D.querySelectorAll('.placedlist li').length === 1, 'going back to lesson 1 in one course changes another, or doesn\'t show');
      await open('#/track/violin', '.lrow.locked'); ok(!D.querySelector('.placed') && D.querySelectorAll('.lrow.locked').length === list('violin').length - 1, 'the course can\'t be started from lesson 1 again'); save({ ...stored(), placed: {} });
      await begin('violin', 2); await play(0); ok(/Start at the beginning/.test(says()) && !(stored().placed || {}).violin, 'somebody who skips everything doesn\'t start at the beginning');
      // left halfway, and stopped after a good set
      await begin('violin', 0); await set(true); const good = asked; await open('#/place', '.placeinst'); ok(/Not finished/.test(D.querySelector('.placeinst a[href="#/place/violin"]').textContent) && D.querySelectorAll('.placecards .tag, .placeinst .tag').length === 1, 'the list doesn\'t say which test is not finished'); await open('#/place/violin', '#goon'); D.querySelector('#goon').click(); await until(() => D.querySelector('#run .item')); ok(/^Set 2/.test(D.querySelector('.placebar').textContent) && asked !== good, 'a test that was left halfway doesn\'t go on');
      D.querySelector('#stop').click(); ok(/Start with unit 4/.test(says()) && !!stored().placed.violin['violin-4'], `stopping after a good set at unit 3 gives ${JSON.stringify(stored().placed)}`);
      // a course of questions, without sound
      save({ ...stored(), noEar: true }); let ears = 0; await begin('theory', 2); while (!D.querySelector('.result')) { ears += asked.filter(x => x.audio || x.byEar).length; await set(true); } ok(!ears, 'listening questions are asked of somebody who has turned them off');
      const last = list('theory').pop(); ok(!!stored().placed.theory[last.id] && D.querySelector(`.result a[href="#/lesson/${last.id}"]`), 'somebody who knows everything is not placed at the last lesson'); save({ ...stored(), noEar: false });
      // Skip and Stop end what is going on: the metronome, the microphone, and a chord that was only half heard
      let off = 0, mute = 0; const stopMetro = G.Sound.metro.stop, stopMic = G.Sound.stopMic; G.Sound.metro.stop = () => { off++; }; G.Sound.stopMic = () => { mute++; return stopMic(); };
      try {
        await begin('violin', 0); await set(false); for (let k = 0; k < 4; k++) D.querySelector('#skip').click(); const wasMetro = metro; D.querySelector('#run #go').click(); await until(() => metro !== wasMetro); off = mute = 0; D.querySelector('#skip').click();      // the last set: nothing after it would end these
        ok(D.querySelector('.result'), 'skipping two sets from the beginning of the course doesn\'t end the test'); ok(off > 0, 'the metronome goes on behind the result'); ok(mute > 0, 'the microphone stays on after the test');
        // the browser asks about the microphone, and the answer comes after the test was stopped
        const startMic = G.Sound.startMic; let allow = null;
        try { G.Sound.startMic = () => new Promise(r => (allow = r)); await begin('violin', 0); for (let k = 0; k < 4 && !D.querySelector('#run #mic'); k++) D.querySelector('#skip').click(); D.querySelector('#run #mic').click(); D.querySelector('#stop').click();
          ok(await until(() => W.location.hash === '#/place' && D.querySelector('.placeinst')), 'stopping before the first good set doesn\'t lead back to the choice'); await sleep(30); mute = 0; if (allow) allow(); await sleep(20); ok(allow && mute === 1, `the microphone goes on although the test was stopped before it was allowed (${allow ? 'turned off ' + mute + ' times' : 'it was never asked for'})`); } finally { G.Sound.startMic = startMic; }
        const some = first('chords', i => i.inst === 'piano'), chord = { ...some, chords: some.chords.slice(0, 1) }, quiz = first('mc', i => !i.audio), control = {}; let res = null; D.getElementById('app').innerHTML = '<section class="stage"><div id="run"></div></section>'; G.App.runner(D.getElementById('run'), [chord, quiz], { mode: 'test', unnoted: true, control, onDone: r => (res = r) });
        chord.chords[0].midis.forEach(m => { G.Sound.midiHeld.add(m); midi(chord, m); }); control.skip(); await sleep(220); G.Sound.midiHeld.clear(); control.skip(); ok(res && res.length === 2 && res.every(r => r.skipped && r.score === 0), `a chord played just before Skip counts for the next question (${JSON.stringify(res && res.map(r => r.score))})`);
      } finally { G.Sound.metro.stop = stopMetro; G.Sound.stopMic = stopMic; }
      // recorded instruments that can't be fetched: other questions instead, or a second try, but never a smaller set
      const byBand = x => (x.audio && x.audio.line || []).some(n => n.by), bandQ = real('ear', list('ear').findIndex(l => l.id === 'ear-instruments') + 1).find(byBand); ok(bandQ, 'the ear course has no question with recorded instruments anymore');
      P.set = (t, k, e) => { at = k; asked = real(t, k, e); return e ? asked : (asked = [bandQ, ...asked.slice(1)]); }; band(false); await begin('theory', 0); ok(asked.length === 5 && !asked.some(byBand) && /^Question 1 of 5$/.test(D.querySelector('#run .progress span').textContent), `without its instruments a set is ${D.querySelector('#run .progress span').textContent}`); const bandUnit = list('ear').findIndex(l => l.id === 'ear-instruments') + 1; P.set = (t, k, e) => { at = k; return (asked = real(t, t === 'ear' ? bandUnit : k, e)); };
      await open('#/place/ear', '#start'); D.querySelector('#start').click(); await until(() => D.querySelector('#retry')); ok(D.querySelector('#retry') && !D.querySelector('#run .item'), 'questions about instruments are asked without their sounds'); band(true); D.querySelector('#retry').click(); ok(await until(() => D.querySelector('#run .item')) && asked.length === 5, 'the set doesn\'t begin once the sounds are there');
      P.set = (t, k, e) => { at = k; return (asked = real(t, k, e)); };
      // the summary to print, for a course that was only begun by the placement
      save({ ...stored(), progress: {}, placed: { violin: { 'violin-9': '2026-12-26' } } }); await open('#/summary', '.summary'); ok(/started with lesson 25 after a placement test/.test(says()) && /Lesson 25: The Fourth Finger/.test(says()), 'the summary leaves out where somebody was placed');
      // whatever a saved progress says, nonsense opens nothing, and in a school none of it counts
      for (const bad of ['x', { nonsense: 1 }, { 'piano-9': '2026-12-26' }, ['violin-9'], null, 7]) { save({ ...stored(), placed: { violin: bad } }); await open('#/track/violin', '.lrow.locked'); ok(D.querySelectorAll('.lrow.locked').length === list('violin').length - 1 && !D.querySelector('.placed'), `a placement of ${JSON.stringify(bad)} opens lessons`); }
      save({ ...stored(), placed: { violin: { 'violin-9': '<b>x</b>' } } }); await open('#/track/violin', '.placed'); ok(/after a placement test\. The lessons/.test(says()), 'a damaged date is shown'); await open('#/place', '.placedlist'); ok(!D.querySelector('.placedlist b b, .placedlist .muted'), 'a damaged date is shown in the list');
      playingSchool = true; G.ACCOUNT.classroom = () => true; await open('#/track/violin', '.lrow'); ok(!D.querySelector('.placed') && !row('violin-2'), 'in a school a placement in the saved progress opens lessons'); for (const h of ['#/place/violin', '#/place']) { await open(h, '.hero'); ok(!D.querySelector('#start, .placecards') && D.querySelector('.hero .cards'), `the placement test can be reached in a school (${h})`); }
      await open('#/profile', '#tourbtn'); ok(!D.querySelector('#placebox') && !/placement/i.test(says()), 'the profile page in a school offers the placement test');
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { P.set = real; W.confirm = sure; G.ACCOUNT.classroom = classroom; playingSchool = false; save(was); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the guided tour';
    const was = stored(), A = G.ACCOUNT, real = {}, swap = o => Object.keys(o).forEach(k => { if (!(k in real)) real[k] = A[k]; A[k] = o[k]; }), size = [frame.style.width, frame.style.height], get = G.DB.getItem;
    const T = () => D.querySelector('dialog.tour'), q = sel => T().querySelector(sel), head = () => q('#tourh').textContent, at = e => e.getBoundingClientRect(), meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const front = async () => { W.location.hash = '#/progress'; await sleep(60); W.location.hash = '#/'; await until(() => D.querySelector('.hero')); await sleep(40); return !!T(); }, press = label => [...q('#tourb').children].find(b => b.textContent === label).click();
    // from one stop to the next, to the end; at each of them: words, the keyboard on the first button, and the place it speaks of in the light, in sight and not covered
    const walk = async (what, open = 'Show me around') => { const seen = []; for (;;) { const n = seen.length, h = head(), last = !!(await until(() => T() && [...q('#tourb').children].every(b => !/Next|Show me/.test(b.textContent)), 1)), lit = q('.tourhole'), dark = (open === 'Show me around' ? !n || last : last) || (what === 'a student without courses' && n === 1), on = dark || await until(() => !lit.hidden), card = at(q('.tourcard')), end = [W.innerWidth, W.innerHeight];
        named(T()); ok(h && q('#tourp').textContent.length > 30 && D.activeElement === q('#tourb .btn'), `${what}, “${h}”: no words, or the first button is not the one for the Enter key`); ok(card.left >= 0 && card.top >= 0 && card.right <= end[0] + 1 && card.bottom <= end[1] + 1, `${what}, “${h}”: the card is not in the window (${[card.left, card.top, card.right, card.bottom].map(Math.round)} of ${end})`);
        if (!dark) { ok(on, `${what}, “${h}”: nothing is lit up`); const l = at(lit); ok(l.left >= 0 && l.top >= 0 && l.right <= end[0] + 1 && l.bottom <= end[1] + 1 && l.width > 20 && l.height > 15, `${what}, “${h}”: the light is at ${[l.left, l.top, l.right, l.bottom].map(Math.round)} of ${end}`); ok(end[1] < 500 || !meets(l, card), `${what}, “${h}”: the card (${[card.left, card.top, card.right, card.bottom].map(Math.round)}) covers what it speaks of (${[l.left, l.top, l.right, l.bottom].map(Math.round)}; the window is ${end})`); } else ok(lit.hidden, `${what}, “${h}”: something is lit up`);
        ok(q('#tourn').textContent === (h.startsWith('Welcome') ? '' : `${n + (open ? 0 : 1)} of ${total(what)}`) || !total(what), `${what}, “${h}”: it says ${q('#tourn').textContent}`); seen.push(h); if (last || seen.length > 20) return seen;
        press(seen.length === 1 && open ? open : 'Next'); await until(() => T() && head() !== h); await sleep(30); await until(() => T().classList.contains('dim') || !q('.tourhole').hidden, 500); } };
    const totals = {}, total = what => totals[what], calm = D.createElement('style'); calm.textContent = '.tourhole { transition: none !important; }'; D.head.append(calm);
    try {
      // somebody new, on a computer, on a phone and on a phone turned sideways
      for (const [w, h] of [[1100, 800], [375, 667], [667, 375]]) {
        frame.style.width = w + 'px'; frame.style.height = h + 'px'; await until(() => W.innerWidth === w); save({ look: was.look }); ok(await front(), 'somebody new is not offered the tour'); totals.home = 12; ok(/^Welcome, Test!$/.test(head()) && /Skip the tour/.test(q('#tourb').textContent) && !shown(T(), '#tourx'), 'the tour does not begin with a welcome and a way to skip it');
        const seen = await walk('home'); ok(seen.length === 13 && new Set(seen).size === 13 && seen.includes('Do you play or read music already?') && seen.includes('Your profile'), `at ${w} wide the tour stops at: ${seen.join(', ')}`);
        const now = stored(); ok(!now.tour && !now.lastTrack && !now.log && !now.practice && !now.progress, `during the tour this was saved: ${JSON.stringify(now)}`); press(w === 1100 ? 'Placement test' : 'Choose a course'); await until(() => !T()); await until(() => W.location.hash === (w === 1100 ? '#/place' : '#/'));
        ok(!T() && W.location.hash === (w === 1100 ? '#/place' : '#/') && stored().tour === G.TUTOR.today(), `after the tour: ${W.location.hash}, ${JSON.stringify(stored())}`); ok(!(await front()), 'the tour starts again although it was finished');
      }
      [frame.style.width, frame.style.height] = size; await sleep(40);
      // skipping it: at the welcome, at a later stop, with Escape, or by going to another page
      const skip = [['at the welcome', () => press('Skip the tour'), '#/'], ['at the third stop', async () => { press('Show me around'); await until(() => head() !== 'Welcome, Test!'); press('Next'); await until(() => W.location.hash !== '#/' && head() === 'One lesson after another'); await sleep(40); q('#tourx').click(); }, '#/'], ['with Escape', () => T().dispatchEvent(new W.Event('cancel', { cancelable: true })), '#/'], ['by going to another page', () => { W.location.hash = '#/input'; }, '#/input']];
      for (const [how, go, where2] of skip) { save({}); ok(await front(), 'somebody new is not offered the tour'); await go(); ok(await until(() => !T() && W.location.hash === where2), `skipped ${how}: ${T() ? 'it is still open' : 'the page is ' + W.location.hash}`); await sleep(20); const left = stored(); ok(left.tour === G.TUTOR.today() && Object.keys(left).length === 1, `skipped ${how}, this is saved: ${JSON.stringify(left).slice(0, 200)}`); ok(!(await front()), `skipped ${how}, it comes back`); }
      // again from the profile page: without the question, and back to that page when it is skipped; Back goes one stop back
      W.location.hash = '#/profile'; await until(() => D.querySelector('#tourbtn')); ok(/Take the tour/.test(D.querySelector('#tourbtn').textContent), 'the profile page doesn\'t offer the tour'); D.querySelector('#tourbtn').click(); await until(T); await sleep(60); ok(head() === 'Your courses' && W.location.hash === '#/' && !/Back/.test(q('#tourb').textContent), `from the profile page the tour starts at “${head()}”`);
      press('Next'); await until(() => head() !== 'Your courses'); await sleep(40); press('Back'); ok(await until(() => head() === 'Your courses' && W.location.hash === '#/'), 'Back doesn\'t go back'); await sleep(40); q('#tourx').click(); ok(await until(() => !T() && W.location.hash === '#/profile'), 'skipping doesn\'t lead back to the profile page');
      // two presses at once go one stop on, not two; without modal dialogs (an older browser) the keyboard stays in the tour, and Escape works; on a very small screen a stop begins at its beginning
      save({}); await front(); press('Show me around'); await until(() => head() === 'Your courses'); press('Next'); press('Next'); await sleep(150); ok(head() === 'One lesson after another', `pressing Next twice leads to “${head()}”`); q('#tourx').click(); await until(() => !T());
      const proto = W.HTMLDialogElement.prototype, modal = proto.showModal, key1 = (k, shiftKey) => D.activeElement.dispatchEvent(new W.KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true })), on = () => D.activeElement.textContent; proto.showModal = undefined;
      try { save({}); ok(await front() && T().open && T().getAttribute('aria-modal') === 'true', 'without modal dialogs there is no tour'); const went = [on()]; for (const back of [false, false, true]) { key1('Tab', back); went.push(on()); } ok(went.join() === 'Show me around,Skip the tour,Show me around,Skip the tour', `the Tab key goes to ${went.join(', ')}`); key1('Escape'); ok(await until(() => !T()) && stored().tour, 'without modal dialogs Escape doesn\'t skip the tour'); } finally { proto.showModal = modal; }
      frame.style.height = '150px'; await until(() => W.innerHeight === 150); save({}); await front(); press('Show me around'); await until(() => head() === 'Your courses'); await sleep(40); ok(q('.tourcard').scrollHeight > q('.tourcard').clientHeight && q('.tourcard').scrollTop === 0, 'on a very small screen a stop doesn\'t begin with its heading'); q('#tourx').click(); await until(() => !T()); frame.style.height = size[1]; await sleep(30);
      // not for somebody who has used the app before, and never over progress that can't be read
      for (const old of [{ progress: pass(['reading-1']) }, { log: { '2026-12-01': 60 } }, { music: [{ id: 'a' }] }, { placed: { violin: { 'violin-3': '2026-12-01' } } }]) { save(old); ok(!(await front()), `the tour is offered to somebody with ${JSON.stringify(old).slice(0, 60)}`); } save({ lastTrack: 'piano', look: { size: 'large' } }); ok(await front(), 'looking at a course is taken for having used the app'); q('#tourb .btn.ghost').click();
      { let raw = '{"progress":'; const set = G.DB.setItem, key = A.key(); G.DB.getItem = k => (k === key ? raw : get(k)); G.DB.setItem = (k, v) => { if (k === key) raw = v; else set(k, v); }; try { ok(!(await front()) && raw === '{"progress":', `progress that can't be read becomes ${raw}`); W.location.hash = '#/profile'; await until(() => D.querySelector('#tourbtn')); D.querySelector('#tourbtn').click(); await until(T); await sleep(40); q('#tourx').click(); await until(() => !T()); ok(raw === '{"progress":', `after the tour from the profile page, progress that can't be read becomes ${raw}`); } finally { G.DB.getItem = get; G.DB.setItem = set; } }
      // what is remembered belongs to the person it was shown to
      save({}); await front(); const key = A.key, other = 'musicTutor:u:somebody-else'; A.key = () => other; q('#tourb .btn.ghost').click(); await sleep(20); A.key = key; ok(!get(other) && !stored().tour, 'the tour is marked as seen for somebody else'); await front(); swap({ current: () => null }); W.dispatchEvent(new W.HashChangeEvent('hashchange')); await sleep(30); ok(!T(), 'the tour stays open after signing out'); Object.assign(A, real); ok(!stored().tour, 'signing out counts as having seen the tour');
      // in a school: a student with a teacher, one with chosen lessons, one without a class; a teacher without and with a class
      playingSchool = true; const me = A.current(), kid = { ...me, role: 'student', teacher: 'tess', cls: 'c1', allowed: ['ear', 'violin'] };
      swap({ classroom: () => true, home: () => false, invitesOn: () => true, live: async () => ({ now: 1, all: [], ago: {}, students: {} }), studentsOf: () => [], classes: () => [], record: u => ({ first: u === 'tess' ? 'Tess' : 'Test' }), myClass: () => ({ id: 'c1', name: 'Class 1' }), allowed: () => (A.current() || {}).allowed || null, picks: () => (A.current() || {}).picks || null });
      const words = async (what, n, who, extra = {}) => { swap({ current: () => who, ...extra }); save({}); totals[what] = n; ok(await front(), `${what} is not offered the tour`); const said = []; const o = new W.MutationObserver(() => T() && said.push(q('#tourp').textContent)); o.observe(T(), { childList: true, subtree: true, characterData: true }); said.push(q('#tourp').textContent); const seen = await walk(what); o.disconnect(); q('#tourb .btn').click(); await until(() => !T()); ok(Object.keys(stored()).join() === 'tour', `after the tour of ${what} this is saved: ${JSON.stringify(stored()).slice(0, 200)}`); await sleep(40); return [seen, [...new Set(said)].join(' '), W.location.hash]; };
      let [seen, said] = await words('a student', 11, kid); ok(seen.length === 12 && /Your teacher has chosen these for you/.test(said) && /Your teacher can see all of this too/.test(said) && !/placement|18 instruments/i.test(said), `a student hears: ${said}`);
      [seen, said] = await words('a student with chosen lessons', 11, { ...kid, allowed: ['violin'], picks: { violin: ['violin-1', 'violin-3'] } }); ok(seen.includes('Your lessons') && /in any order/.test(said) && !/the next lesson opens/.test(said), `a student with chosen lessons hears: ${said}`);
      [seen, said] = await words('a student with a course in no order', 11, { ...kid, allowed: ['perform', 'violin'] }); ok(/This is the course Violin; every course looks like this/.test(said) && /the next lesson opens/.test(said), `a student with Preparing for an Audition/Performance and the violin hears: ${said}`);
      [seen, said] = await words('a student with that course alone', 11, { ...kid, allowed: ['perform'] }); ok(seen.includes('Your lessons') && /All of its lessons are open, and you can do them in any order/.test(said) && !/the next lesson opens|every course looks/.test(said), `a student with Preparing for an Audition/Performance alone hears: ${said}`);
      [seen, said] = await words('a student without courses', 7, { ...kid, allowed: [] }); ok(/will appear on this page/.test(said) && !/has chosen|Each card|Choose a course/.test(said), `a student without courses hears: ${said}`);
      [seen, said] = await words('a student without a class', 11, { ...me, role: 'student' }); ok(/18 instruments/.test(said) && !/teacher|placement/i.test(said), `a student without a class hears: ${said}`);
      let end; [seen, said, end] = await words('a new teacher', 7, { ...me, role: 'teacher' }); ok(seen.join() === 'Welcome, Test!,My classes,Your first class,The lessons,Practice room,Help,Your profile,That\'s everything' && /invite link/.test(said) && /make a class/.test(said) && end === '#/teacher', `a new teacher hears: ${seen.join()} ${said}, and ends at ${end}`);
      [seen, said] = await words('a teacher with a class', 7, { ...me, role: 'teacher' }, { classes: () => [{ id: 'c1', name: 'Class 1' }], studentsOf: () => [{ username: 'sam', first: 'Sam' }], viewAs: (u, fn) => fn(), invitesOn: () => false }); ok(seen.includes('A class') && /Your students are waiting/.test(said) && !/invite link/.test(said), `a teacher with a class hears: ${said}`);
      swap({ live: async () => { await sleep(250); return { now: 1, all: [], ago: {}, students: {} }; } });      // (a slow server)
      [seen, said] = await words('a teacher whose class is empty', 7, { ...me, role: 'teacher' }, { studentsOf: () => [], invitesOn: () => true }); ok(/send your students the invite link of your class/.test(said), `a teacher with an empty class hears: ${said}`);
      // the session ends while the teacher's page is asking the server: signing in, and no tour left on top of it
      swap({ current: () => ({ ...me, role: 'teacher' }), live: async () => { swap({ current: () => null }); return { now: 1, all: [], ago: {}, students: {} }; } }); save({}); await front(); press('Show me around'); await until(() => head() === 'My classes'); press('Next'); ok(await until(() => D.querySelector('.hero.login') && !T()), 'the tour stays open although the session has ended');
    } catch (e) { ok(false, `stopped: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`); } finally { G.TOUR.stop(); calm.remove(); Object.assign(A, real); G.DB.getItem = get; playingSchool = false; [frame.style.width, frame.style.height] = size; save(was); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the Input page';
    const S = G.Sound, real = { midiSupported: S.midiSupported, startMic: S.startMic, micOn: S.micOn, listInputs: S.listInputs, auto: S.auto, onLive: S.onLive, level: S.level, raw: S.raw }, slow = W.setTimeout, says = () => D.getElementById('app').textContent.replace(/\s+/g, ' ');
    const heads = () => [...D.querySelectorAll('#app .stage h2')].map(h => h.textContent), at = t => heads().findIndex(h => h.includes(t)), open = async () => { W.location.hash = '#/'; await sleep(40); W.location.hash = '#/input'; await until(() => D.querySelector('#meterbar')); named(D.getElementById('app')); }, was = stored();
    try {
      // where a keyboard can't be connected (an iPhone), the microphone comes first, with a test of its own
      S.midiSupported = () => false; await open(); ok(at('Check my set-up') === 0 && at('Microphone') === 1 && at('USB audio') === 2 && at('MIDI') === 3 && at('Reported') === heads().length - 1 && /two ways to play/.test(says()) && !D.querySelector('#midibtn').getClientRects().length && /iPhone or iPad, use the microphone/.test(says()), `without MIDI the page shows ${heads()}`);
      let opened = 0; S.listInputs = async () => []; S.startMic = async () => { opened++; S.micOn = () => true; }; D.querySelector('#mictest').click(); ok(await until(() => /Play a note/.test(D.querySelector('#micmsg').textContent)) && opened === 1, 'the microphone can\'t be tested');
      S.auto = 6.2; S.onLive({ midi: 60, cents: 0 }); ok(/hearing C4 \(a quiet microphone, turned up 6 times\)/.test(D.querySelector('#hear').textContent), `the level says “${D.querySelector('#hear').textContent}”`);
      // the set-up check, a hundred times faster: it tells a quiet microphone that was turned up from one that hears nothing
      for (const [level, raw, auto, want, name] of [[0.02, 0.0013, 15.4, /quiet, but the app can make it out.*✓ Ready/, 60], [0.09, 0.012, 7.5, /a good level\. The microphone itself is quiet, so the app has turned it up 8 times\..*note 0\.012/], [0.2, 0.2, 1, /a good level\. \(Measured/], [0.02, 0.001, 16, /too quiet.*right beside the loudspeaker/]]) {
        W.setTimeout = (f, ms) => slow(f, ms / 100); D.querySelector('#sgo').click(); S.level = 0.001; S.raw = 0.0005; S.auto = auto; await until(() => /Level:/.test(D.querySelector('#ssteps').textContent)); S.level = level; S.raw = raw; if (name) for (let k = 0; k < 6; k++) S.onLive({ midi: name }); await until(() => /Result:/.test(D.querySelector('#ssteps').textContent)); const got = D.querySelector('#ssteps').textContent.replace(/\s+/g, ' '); ok(want.test(got), `with a level of ${raw} turned up ${auto} times the check says: ${got}`); W.setTimeout = slow; }
      S.micOn = () => false; S.startMic = async () => { throw Object.assign(new Error('no'), { name: 'NotAllowedError' }); }; D.querySelector('#mictest').click(); ok(await until(() => /Couldn't open/.test(D.querySelector('#micmsg').textContent)), 'a refused microphone is not reported');
      S.midiSupported = () => true; await open(); ok(at('MIDI') < at('Microphone') && D.querySelector('#midibtn').getClientRects().length > 0, `with MIDI the page shows ${heads()}`);
      // nothing heard: the advice depends on whether the microphone is on
      for (const [on, want] of [[true, /The microphone is on, but nothing loud enough reached it.*right beside its loudspeaker/], [false, /Turn on the microphone, or click the on-screen/]]) { S.micOn = () => on; const it = first('timed', i => i.inst === 'piano' && i.pitch), m = mount(it, 'practice'), old = metro; $(m.box, '#go').click(); await until(() => metro !== old); await until(() => /didn't hear anything/.test(m.box.textContent), 6000); ok(want.test(m.box.textContent.replace(/\s+/g, ' ')), `with the microphone ${on ? 'on' : 'off'} it says: ${(m.box.querySelector('.fb') || m.box).textContent.slice(0, 200)}`); }
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { W.setTimeout = slow; Object.assign(S, real); save(was); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'the two guitar courses';
    const was = stored(), rows = () => [...D.querySelectorAll('.lrow')], list = t => G.LESSONS.filter(l => l.track === t), row = (t, u, part = 0) => rows()[list(t).findIndex(l => l.unit === u && l.part === part)];
    const track = async (t, ids) => { W.location.hash = '#/'; await sleep(60); save({ ...was, progress: pass(ids), grown: undefined }); W.location.hash = '#/track/' + t; await until(() => rows().length === list(t).length); };
    try {
      const old = list('guitar').filter(l => l.unit <= 7).map(l => l.id);      // somebody seven units into the course that used to be just “guitar”
      await track('guitar', old); ok(/Acoustic guitar/.test(D.querySelector('h1').textContent) && /Up next/.test(row('guitar', 8).textContent) && !/Passed on/.test(D.body.textContent), 'the acoustic course doesn\'t go on where the guitar course was');
      await track('eguitar', old); ok(/Electric guitar/.test(D.querySelector('h1').textContent) && /Up next/.test(row('eguitar', 1).textContent), 'the electric course doesn\'t begin with its own first lesson');
      await track('eguitar', [...old, 'eguitar-1', 'eguitar-1b', 'eguitar-1c']); ok(/Up next/.test(row('eguitar', 4).textContent) && !row('eguitar', 3).classList.contains('locked') && row('eguitar', 4, 1).classList.contains('locked'), 'the lessons known from the other guitar still hold the learner up');
      ok(/Passed on acoustic guitar/.test(row('eguitar', 2).textContent) && !/Passed on/.test(row('eguitar', 1).textContent + row('eguitar', 4).textContent), 'what was passed on the other guitar is not marked');
      ok(new RegExp(`^.*3 of ${list('eguitar').length} passed`).test(D.querySelector('#app .muted').textContent), 'lessons passed on the other guitar are counted here');
      const picture = (id, name) => { const it = G.LESSONS.find(l => l.id === id).practice().find(i => i.kind === 'chords' && i.chords[0].name === name), m = mount(it, 'practice'), img = $(m.box, '#show img'); return img ? img.getAttribute('src').replace(/^.*\/|\?.*$/g, '') : ''; };
      for (const [id, name, file] of [['guitar-4', 'Em', 'chord-Em.jpg'], ['eguitar-5', 'Em', 'echord-Em.jpg'], ['eguitar-15', 'A (1st inv)', '']]) { const got = picture(id, name); ok(got === file, `${id}: the picture beside ${name} is “${got}”`); }
      for (const [hash, voice] of [['#/track/eguitar', 'electric'], ['#/track/guitar', 'guitar'], ['#/practice/eguitar', 'electric'], ['#/track/bassoon', G.INSTRUMENTS.of('bassoon').voice]]) { W.location.hash = hash; await sleep(60); ok(G.Sound.instrument === voice, `${hash} sounds like ${G.Sound.instrument}`); }
    } catch (e) { ok(false, `stopped: ${e.message}`); } finally { save(was); W.location.hash = '#/progress'; await sleep(60); }
    noErrors();
  }
  {
    where = 'a course without an order';
    const was = stored(), A = G.ACCOUNT, real = {}, swap = o => Object.keys(o).forEach(k => { if (!(k in real)) real[k] = A[k]; A[k] = o[k]; }), me = A.current();
    const list = G.LESSONS.filter(l => l.track === 'perform'), id = n => list[n - 1].id, name = n => list[n - 1].title, rows = () => [...D.querySelectorAll('.lrow')], app = () => D.getElementById('app'), says = () => app().textContent.replace(/\s+/g, ' ');
    const open = async (hash, ready) => { W.location.hash = '#/progress'; await sleep(50); W.location.hash = hash; return until(() => app().querySelector(ready)); }, LEVEL = /\b(Beginner|Intermediate|Advanced|Conservatory)\b/, LOCK = /🔒|🔓|\block(ed|s)?\b|unlock|Up next/i;
    const all = what => ok(rows().length === list.length && rows().every((r, i) => r.matches('a:not(.locked):not(.next)') && r.getAttribute('href') === '#/lesson/' + list[i].id) && !app().querySelector('.level h2') && !LEVEL.test(says()) && !LOCK.test(says()), `${what}: ${rows().filter(r => r.matches('a:not(.locked)')).length} of ${list.length} lessons are open, or the page speaks of locks or levels: ${(LEVEL.exec(says()) || LOCK.exec(says()) || [])[0]}`);
    const some = ids => ({ ...was, progress: pass(ids), placed: undefined, grown: undefined, weak: undefined, practice: undefined, reviewed: undefined, plan: undefined, noEar: false, lastTrack: undefined }), L = list[11], test = L.test;
    try {
      // somebody who has not started can open every lesson; the other courses go one by one, under their levels, as before
      save(some([])); await open('#/track/perform', '.lrow'); all('a beginner'); ok(/Every lesson is open from the start: take the ones you need, in any order\./.test(says()), 'nothing says that the lessons can be done in any order'); named(D.body);
      for (let n = 1; n <= list.length; n++) { ok(await open('#/lesson/' + id(n), '.steps') && app().querySelector('h1').textContent === name(n), `lesson ${n} does not open`); const tag = app().querySelector('.lesson-head .tag').textContent; ok(new RegExp(` · Lesson ${n}$`).test(tag) && !LEVEL.test(tag) && !/undefined/.test(tag), `lesson ${n} is headed “${tag}”`); }
      await open('#/track/theory', '.lrow'); ok(D.querySelectorAll('.lrow.locked').length === rows().length - 1 && [...app().querySelectorAll('.level h2')].map(h => h.textContent).join() === 'Beginner,Intermediate,Advanced,Conservatory' && /Each lesson unlocks when you pass the one before it/.test(says()), 'music theory has lost its order or its levels');
      // a lesson near the end first: failed, then passed, then failed again. Whatever comes of it, the way leads back to the list
      L.test = () => [1, 2, 3].map(n => G.C.q(`Question ${n}`, 'right', ['wrong', 'not this'], ''));
      const take = async want => { await open('#/lesson/' + L.id, '.steps'); D.querySelector('.steps button[data-k="3"]').click(); const before = says(); app().querySelector('#start').click();
        for (let n = 0; n < 60 && !app().querySelector('.result'); n++) { const nx = app().querySelector('#nextx'), c = [...app().querySelectorAll('.choice')].find(b => new RegExp(`${want}$`).test(b.textContent.trim())); if (nx && !nx.hidden) nx.click(); else if (c) c.click(); await sleep(0); } return before; };
      for (const [want, grade] of [['wrong', 'F'], ['right', 'A'], ['wrong', 'F']]) { const before = await take(want), end = says(), back = app().querySelector('#stage a.btn[href="#/track/perform"]');
        ok(!/unlock/i.test(before) && (app().querySelector('.result .grade') || {}).textContent === grade, `the test, answered ${want}, ends with ${(app().querySelector('.result .grade') || {}).textContent}; before it: ${before.slice(-160)}`);
        ok(back && /Back to all lessons/.test(back.textContent) && !LOCK.test(end) && !/Next lesson|next lesson/.test(end), `after grade ${grade} the page says: ${end.slice(-260)}`); }
      L.test = test; await open('#/track/perform', '.lrow'); all('after a test'); ok(rows()[11].querySelector('.badge') && !rows()[0].querySelector('.badge'), 'the grade does not show beside its lesson');
      // the practice room asks about one lesson, or about those that have been taken
      const unit = () => app().querySelector('#unit'), opts = () => [...unit().options].map(o => o.value), cards = () => [...app().querySelectorAll('.ptype')].map(b => b.textContent).join(' | ');
      save(some([])); await open('#/practice/perform', '.ptype'); ok(opts().join() === list.map(l => l.unit).join() && unit().value === '1' && /Practice: /.test(says()) && !/Practice up to|Unit \d|unlock/.test(says()) && !/melodies/.test(app().querySelector('h1 + p').textContent) && cards().includes(`“${name(1)}”`), `with nothing taken yet the practice room offers ${opts()} and begins with ${unit().value}: ${cards()}`);
      save(some([id(4)])); await open('#/practice/perform', '.ptype'); ok(opts().length === 13 && unit().value === '4', `with one lesson taken it begins with ${unit().value} of ${opts()}`);
      save(some([id(4), id(13)])); await open('#/practice/perform', '.ptype'); ok(opts()[0] === 'taken' && opts().length === 14 && unit().value === 'taken' && /The 2 lessons you have taken/.test(unit().options[0].textContent) && /on the lessons you have taken/.test(cards()), `with two lessons taken it begins with ${unit().value} of ${opts()}: ${cards()}`);
      const asked = new Set(), wrapped = list.map(l => [l.more, l.practice]); list.forEach((l, i) => { l.more = () => { asked.add(l.unit); return wrapped[i][0](); }; l.practice = () => { asked.add(l.unit); return wrapped[i][1](); }; });
      try {
        for (let k = 0; k < 12; k++) for (const key of ['drill', 'themes', 'mixed']) app().querySelector(`.ptype[data-k="${key}"]`).click(); ok([...asked].sort((a, b) => a - b).join() === '4,13', `it asks about lessons ${[...asked]} instead of 4 and 13`);
        unit().value = '9'; unit().dispatchEvent(new W.Event('change')); asked.clear(); for (let k = 0; k < 6; k++) app().querySelector('.ptype[data-k="drill"]').click(); ok([...asked].join() === '9' && cards().includes(`“${name(9)}”`), `after choosing lesson 9 it asks about ${[...asked]}`);
        unit().value = 'taken'; unit().dispatchEvent(new W.Event('change')); asked.clear(); for (let k = 0; k < 12; k++) app().querySelector('.ptype[data-k="drill"]').click(); ok([...asked].sort((a, b) => a - b).join() === '4,13', `back to the lessons taken it asks about ${[...asked]}`);
        // so does today's review: a lesson that was taken and not passed counts, too
        const p = some([id(4)]); p.progress[id(13)] = { best: 40, last: 40, attempts: 1, date: '2026-01-01' }; save(p); asked.clear(); ok(G.TUTOR.taken('perform').join() === '4,13', `taken were 4 and 13, not ${G.TUTOR.taken('perform')}`);
        // a question missed in another lesson waits for the review; in the other courses it comes back in the middle of practice, as before
        const old = { kind: 'q', label: 'old', miss: 3, hit: 0, streak: 0, ivl: 1, due: '2026-01-01', last: '2026-01-01', item: { q: 'Asked in another lesson?', choices: ['yes', 'no'], correct: 'yes', explain: '', visual: '' } }; save({ ...p, weak: { perform: { 'q:old': old }, theory: { 'q:old': old } } });
        const after = t => { const a = G.TUTOR.adaptive(t, 1); a.answer(false); return a.next().q; }; ok(after('perform') !== old.item.q && after('theory') === old.item.q, 'after a wrong answer, practice goes back to another lesson, or no longer does in music theory'); ok(G.TUTOR.review('perform').items.some(i => i.q === old.item.q), 'the review leaves out what was missed'); save(p); asked.clear();
        for (let k = 0; k < 40; k++) { const items = G.TUTOR.review('perform').items; ok(items.length >= 6, `a review has ${items.length} questions`); } ok([...asked].sort((a, b) => a - b).join() === '4,13', `the review asks about lessons ${[...asked]}`);
      } finally { list.forEach((l, i) => { [l.more, l.practice] = wrapped[i]; }); }
      await open('#/practice/perform/' + id(12), '.ptype'); ok(unit().value === '12', `from lesson 12 the practice room begins with ${unit().value}`);
      await open('#/practice/theory', '.ptype'); ok(/Practice up to: /.test(says()) && /Unit 1 — /.test(says()) && /affects your grades or unlocks/.test(says()), 'the practice room of music theory has changed');
      // today's plan leads to the list; the summary says which lessons were taken, for this course only
      const p = some([id(4), 'reading-1']); p.progress[id(13)] = { best: 40, last: 40, attempts: 1, date: '2026-01-01' }; p.lastTrack = 'perform'; save(p); await open('#/', '.plan'); const plan = [...app().querySelectorAll('.plan li')].map(x => [x.querySelector('a').getAttribute('href'), x.textContent.replace(/\s+/g, ' ')]);
      ok(plan[2][0] === '#/track/perform' && /Any lesson you need/.test(plan[2][1]) && /lessons you have taken/.test(plan[0][1]) && /your lessons so far/.test(plan[3][1]) && !/earlier units|every lesson so far/.test(plan.join()), `today's plan says ${plan.map(x => x.join(' ')).join(' | ')}`);
      await open('#/review/perform', '#startrev'); ok(/from the lessons you have taken/.test(says()) && !/earlier units/.test(says()), 'the review speaks of earlier units');
      await open('#/summary', '.summary'); const lines = [...app().querySelectorAll('.summary tr')].map(r => r.textContent.replace(/\s+/g, ' ')).filter(x => /^(Lessons taken|Working on)/.test(x)); ok(lines.length === 2 && lines.some(x => x === `Lessons taken${`Lesson 4: ${name(4)}; Lesson 13: ${name(13)} (not passed yet)`}`) && lines.some(x => /^Working onLesson 2: /.test(x)), `the summary says ${lines.join(' | ')}`);
      // in a school: a student sees all of them, or the ones their teacher chose; a teacher is told so
      playingSchool = true; const kid = { ...me, role: 'student', teacher: 'tess' }; let chosen = null; swap({ classroom: () => true, home: () => false, picks: () => chosen, allowed: () => null, record: u => ({ first: u === 'tess' ? 'Tess' : 'Test' }), myClass: () => ({ id: 'c1', name: 'Class 1' }), live: async () => ({ now: 1, all: [], ago: {}, students: {} }), current: () => kid });
      save(some([id(4)])); await open('#/track/perform', '.lrow'); all('a student'); ok(/Every lesson is open: take the ones you need, in any order\. 1 passed so far\./.test(says()) && !app().querySelector('.gtag'), `a student reads: ${says().slice(0, 300)}`); ok(await open('#/lesson/' + id(13), '.steps'), 'a student can\'t open the last lesson');
      await open('#/track/theory', '.lrow'); ok(rows().length === 1, 'a student sees locked lessons of another course');
      chosen = { perform: [id(12), id(13)] }; await open('#/track/perform', '.lrow'); ok(rows().map(r => r.getAttribute('href')).join() === chosen.perform.map(x => '#/lesson/' + x).join() && !/Every lesson is open/.test(says()), `with two lessons chosen, a student sees ${rows().length}`); ok(await open('#/lesson/' + id(1), '.hero') && /Not available yet/.test(says()), 'a student can open a lesson their teacher didn\'t choose');
      const own = list.map(l => [l.more, l.practice]), met = new Set(); list.forEach((l, i) => { l.more = () => { met.add(l.unit); return own[i][0](); }; l.practice = () => { met.add(l.unit); return own[i][1](); }; });      // (they took lesson 4 before, which is no longer theirs)
      try { for (let k = 0; k < 20; k++) G.TUTOR.review('perform'); ok([...met].join() === '12', `with lessons 12 and 13 chosen and neither taken, the review asks about ${[...met]}`); met.clear(); save(some([id(4), id(13)])); for (let k = 0; k < 20; k++) G.TUTOR.review('perform'); ok([...met].join() === '13', `with lesson 13 taken it asks about ${[...met]}`); save(some([id(4)])); } finally { list.forEach((l, i) => { [l.more, l.practice] = own[i]; }); }
      await open('#/practice/perform', '.ptype'); ok(opts().join() === '12,13' && unit().value === '12', `with two lessons chosen the practice room offers ${opts()} and begins with ${unit().value}`);
      chosen = null; swap({ current: () => ({ ...me, role: 'teacher' }), classes: () => [], studentsOf: () => [] }); await open('#/track/perform', '.lrow'); all('a teacher'); ok(/So can your students, unless you choose particular lessons for them/.test(says()) && rows().every(r => r.querySelector('.gtag')) && !/Beyond grade 12/.test(says()), `a teacher reads: ${says().slice(0, 400)}`);
    } catch (e) { ok(false, `stopped: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`); } finally { L.test = test; Object.assign(A, real); save(was); W.location.hash = '#/'; await sleep(60); W.location.hash = '#/progress'; await sleep(60); playingSchool = false; }
    noErrors();
  }
  for (const course of ['theory', 'ear']) {
    where = `new lessons in an old course (${course})`;
    const list = G.LESSONS.filter(l => l.track === course), old = list.filter(l => !l.added), at = list.indexOf(old[6]), was = stored(), rows = () => [...D.querySelectorAll('.lrow')];
    const track = async (progress, placed) => { W.location.hash = '#/'; await sleep(60); save({ ...was, progress, placed, grown: undefined }); W.location.hash = '#/track/' + course; await until(() => rows().length === list.length); return rows(); };
    let r = await track(pass(old.slice(0, 6).map(l => l.id)));               // six of the old lessons passed: up to the seventh
    ok(r.length === list.length, `the course shows ${r.length} of its ${list.length} lessons`);
    ok(/Up next/.test(r[at].textContent), 'the lesson the learner had reached is no longer the next one');
    ok(r.slice(0, at + 1).every(x => !x.classList.contains('locked')), 'a new lesson locks what the learner had already opened');
    list.slice(0, at).forEach((l, k) => ok(!l.added || /New lesson/.test(r[k].textContent), `${l.id} is not marked as new`));
    r = await track(pass(old.slice(4, 6).map(l => l.id)), { [course]: { [old[4].id]: '2026-12-26' } });      // placed at the fifth, and passed two from there
    ok(/Up next/.test(r[at].textContent) && r.slice(0, at + 1).every(x => !x.classList.contains('locked')), 'a new lesson locks what somebody had reached after a placement test');
    r = await track({});                                                     // somebody who has not started
    ok(r.filter(x => !x.classList.contains('locked')).length === 1, 'a beginner should have exactly one lesson open');
    r = await track(pass([list[0].id]));
    save({ ...stored(), progress: pass([list[0].id]) });
    save(was); W.location.hash = '#/progress'; await sleep(60);
  }
  {
    where = 'wrong answers: playing notes (practice)';
    const it = first('play', i => i.notes.length >= 3), m = mount(it, 'practice');
    midi(it, it.notes[0].midi + 1);
    ok(/fb bad/.test($(m.box, '#fb').className), 'a wrong note is not marked wrong');
    ok(!shown(m.box, '#nextx'), '"Continue" appeared before the exercise was finished');
    it.notes.forEach(nn => midi(it, nn.midi));
    const res = await finish(m), want = (it.notes.length - 0.5) / it.notes.length;
    ok(Math.abs(res.score - want) < 1e-6, `one retry on one note should score ${Math.round(want * 100)}%, got ${Math.round(res.score * 100)}%`);
    ok(res.misses.length === 1, 'the wrong note was not listed for review');
  }
  {
    where = 'wrong answers: playing notes (test)';
    const it = first('play', i => i.notes.length >= 3), m = mount(it, 'test');
    for (let k = 0; k < 3; k++) midi(it, it.notes[0].midi + 1);              // three misses: the test moves on
    it.notes.slice(1).forEach(nn => midi(it, nn.midi));
    const res = await finish(m), want = (it.notes.length - 1) / it.notes.length;
    ok(Math.abs(res.score - want) < 1e-6, `three misses on one note should score ${Math.round(want * 100)}%, got ${Math.round(res.score * 100)}%`);
  }
  {
    where = 'wrong answers: rhythm with nothing played';
    const it = first('timed', i => !i.expr), m = mount(it, 'practice'), was = metro;
    $(m.box, '#go').click();
    await until(() => metro !== was);
    ok(await until(() => shown(m.box, '#nextx'), 6000), 'the run never finished');
    ok(/fb bad/.test($(m.box, '#fb').className), 'a silent run is not marked as poor');
    ok((await finish(m)).score < 0.2, 'a silent run scored more than 20%');
  }
  {
    where = 'wrong answers: a chord with a note missing';
    // On a MIDI keyboard it must not matter which note of a chord is left out, nor which hand the slip was in.
    const it = first('timed', i => !i.expr && !i.byEar && !i.vanish && i.inst === 'piano' && !i.lh && i.seq.some(e => (e.also || []).length === 2));
    const two = first('timed', i => !i.expr && !i.byEar && !i.vanish && i.lh && expected(i).some(e => expected(i).some(o => o !== e && o.at === e.at && o.midi !== e.midi)));
    const scoreOf = async (item, skip) => { const m = mount(item, 'practice'), was = metro; $(m.box, '#go').click(); await until(() => metro !== was); await sleep(0);
      expected(item).forEach(e => [e, ...(e.also || [])].forEach(x => { if (!skip(e, x)) midi(item, x.midi, metro.t0 + e.at * metro.spb, 80); }));
      ok(await until(() => shown(m.box, '#nextx'), 6000), 'the run never finished'); return (await finish(m)).score; };
    if (ok(it && two, 'no such exercise found')) {
      const target = expected(it).find(e => (e.also || []).length === 2), all = [target, ...target.also].map(n => n.midi), n = expected(it).length, got = [];
      for (const gone of all) got.push(await scoreOf(it, (e, x) => e === target && x.midi === gone));
      ok(got.every(s => Math.abs(s - (n - 0.25) / n) < 1e-6), `one of three notes missing should cost a quarter of the chord whichever it is: ${got.map(s => ((1 - s) * n).toFixed(2)).join(', ')}`);
      const evs = expected(two), L = two.lh.filter(e => !e.bar && !e.rest && !e.tied), low = L.find(e => evs.some(o => !L.includes(o) && o.at === e.at && o.midi !== e.midi)), high = evs.find(o => !L.includes(o) && o.at === low.at);
      const s = await scoreOf(two, e => e === high); ok(Math.abs(s - (evs.length - 1) / evs.length) < 1e-6, `a note missing in the right hand should cost that note alone, not ${((1 - s) * evs.length).toFixed(2)}`);
    }
  }
  {
    where = 'soft notes in a metronome exercise, heard by microphone';
    // The beat detector notices the first stroke only. The other notes are timed by their pitch, and never get the time of the stroke before them.
    const S = G.Sound, real = [S.lastOnsetTime, S.noteStart], was = stored(); save({ ...was, lat: {} });
    const it = first('timed', i => i.inst === 'piano' && i.pitch && !i.expr && !i.lh && i.pulse === 1 && i.totalBeats <= 8), m = mount(it, 'practice'), old = metro; spbNow = 400;
    try {
      $(m.box, '#go').click(); await until(() => metro !== old); await sleep(0);
      for (const [k, e] of expected(it).entries()) { const due = metro.t0 + e.at * 400; await until(() => W.performance.now() >= due + 60, 6000); if (!k) S.lastOnsetTime = due; S.noteStart = due + 8; S.onNote(e.midi + transpose(it), 0); }
      ok(await until(() => shown(m.box, '#nextx'), 20000), 'the run never finished'); const got = (await finish(m)).score; ok(got > 0.95, `played exactly on the beat, it scores ${Math.round(got * 100)}%: ${$(m.box, '#fb').textContent.slice(0, 160)}`);
    } finally { spbNow = SPB; [S.lastOnsetTime, S.noteStart] = real; save(was); }
  }
  {
    where = 'wrong answers: rhythm played late';
    // At a real tempo (a quarter of a second per beat), so that "late" means what it does to a player: 110 ms behind.
    const it = first('timed', i => !i.expr && !i.lh && i.pulse === 1 && i.totalBeats <= 16), m = mount(it, 'practice'), was = metro;
    spbNow = 250;
    $(m.box, '#go').click();
    await until(() => metro !== was); await sleep(0);
    expected(it).forEach(e => midi(it, it.pitch ? e.midi : 60, metro.t0 + e.at * 250 + 110));
    const ended = await until(() => shown(m.box, '#nextx'), 20000);
    spbNow = SPB;
    ok(ended, 'the run never finished');
    ok(/late|behind|drag/i.test($(m.box, '#fb').textContent), 'the feedback does not mention being late');
    ok((await finish(m)).score < 0.9, 'a run 110 ms late scored 90% or more');
  }
  {
    where = 'wrong answers: placing notes on the staff';
    const it = first('place', i => !i.acc);
    if (ok(it, 'no such exercise found')) {
      const m = mount(it, 'practice'), p = G.M.parse(it.targets[0]);
      const bad = [...m.box.querySelectorAll('.pzone')].find(z => G.M.stepName(+z.dataset.step)[0] !== p.letter);
      bad.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
      ok(/fb bad/.test($(m.box, '#fb').className), 'a wrong place is not marked wrong');
      SOLVE.place(m.box, it);
      const res = await finish(m), want = (it.targets.length - 0.5) / it.targets.length;
      ok(Math.abs(res.score - want) < 1e-6, `one retry should score ${Math.round(want * 100)}%, got ${Math.round(res.score * 100)}%`);
    }
  }
  {
    where = 'wrong answers: key signature';
    const it = first('placekey', i => Math.abs(i.key) >= 2);
    if (ok(it, 'no such exercise found')) {
      const m = mount(it, 'practice');
      $(m.box, '#alldone').click();                                           // too early
      ok(/fb bad/.test($(m.box, '#fb').className), 'finishing too early is not marked wrong');
      SOLVE.placekey(m.box, it);
      ok(Math.abs((await finish(m)).score - 0.75) < 1e-6, 'one mistake should score 75%');
    }
  }
  {
    where = 'wrong answers: chords';
    const it = first('chords', i => !G.INSTRUMENTS.of(i.inst).fretted);
    if (ok(it, 'no such exercise found')) {
      const m = mount(it, 'practice'), c = it.chords[0];
      $(m.box, '#check').click();                                             // nothing clicked yet
      ok(/first, then check/.test($(m.box, '#fb').textContent), 'checking with nothing clicked gives no hint');
      $(m.box, `#diagram [data-midi="${c.midis[0]}"]`).dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
      $(m.box, '#check').click();                                             // one note of the chord only
      ok(/fb bad/.test($(m.box, '#fb').className), 'an incomplete chord is not marked wrong');
      $(m.box, '#clear').click();
      SOLVE.chords(m.box, it);
      const res = await finish(m), want = (it.chords.length - 0.5) / it.chords.length;
      ok(Math.abs(res.score - want) < 1e-6, `one retry should score ${Math.round(want * 100)}%, got ${Math.round(res.score * 100)}%`);
    }
  }
  {
    where = 'wrong answers: pointing at the score';
    const it = first('scoreq');
    if (ok(it, 'no such exercise found')) {
      const m = mount(it, 'practice'), [mode, , ans] = it.qs[0];
      const bad = [...m.box.querySelectorAll('.barzone')].find(z => +z.dataset[mode] !== ans);
      bad.dispatchEvent(new W.MouseEvent('click', { bubbles: true }));
      ok(/try again/.test($(m.box, '#fb').textContent), 'a wrong click does not offer a second try');
      SOLVE.scoreq(m.box, it);
      const res = await finish(m), want = (it.qs.length - 1) / it.qs.length;
      ok(Math.abs(res.score - want) < 1e-6, `one question missed should score ${Math.round(want * 100)}%, got ${Math.round(res.score * 100)}%`);
    }
  }
  {
    where = 'timing calibration';
    // At a real tempo (0.4 s a beat): calibration pairs each tap with the nearest click within 300 ms.
    const it = first('timed'), m = mount(it, 'practice'), was = metro;
    spbNow = 400;
    $(m.box, '#cal').click();
    await until(() => metro !== was); await sleep(0);
    for (let b = 0; b < 3; b++) midi(it, 60, metro.t0 + b * 400 + 10);         // too few taps to judge
    ok(await until(() => /Only caught 3 of 8/.test($(m.box, '#fb').textContent), 8000), 'three taps were not reported as too few');
    const was2 = metro;
    $(m.box, '#cal').click();
    await until(() => metro !== was2); await sleep(0);
    for (let b = 0; b < 8; b++) midi(it, 60, metro.t0 + b * 400 + 40);         // every tap 40 ms late
    const done = await until(() => /Calibrated: MIDI keyboard timing offset set to 40 ms/.test($(m.box, '#fb').textContent), 8000);
    spbNow = SPB;
    ok(done, `eight taps 40 ms late did not calibrate to 40 ms (feedback: ${$(m.box, '#fb').textContent.slice(0, 90)})`);
    const st = JSON.parse(G.DB.getItem(G.ACCOUNT.key()) || '{}');
    st.lat = {}; G.DB.setItem(G.ACCOUNT.key(), JSON.stringify(st));     // put the offset back for the checks that follow
  }
  {
    where = 'improvising with nothing played';
    const it = prepare(G.PRACTICE.types('piano', 1).find(t => t.key === 'create').make()[0]), m = mount(it, 'practice'), was = metro;
    $(m.box, '#go').click();
    await until(() => metro !== was);
    ok(await until(() => /didn't hear anything/.test($(m.box, '#fb').textContent), 4000), 'silence was not reported');
    ok(!shown(m.box, '#nextx'), '"Continue" was offered after silence');
  }
  {
    where = 'leaving an exercise half-way';
    const it = first('timed'), m = mount(it, 'practice'), was = metro;
    $(m.box, '#go').click();
    await until(() => metro !== was);
    W.location.hash = '#/'; await sleep(120);                                 // walk away while it is running
    midi(it, 60); G.Sound.onMidiOff(60, W.performance.now());                 // a stray note afterward must be harmless
    W.dispatchEvent(new W.KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    await sleep(60);
    ok(!D.querySelector('#run'), 'the exercise is still on screen after leaving the page');
    noErrors();
  }
  }

  // ---- done ----
  where = 'whole run';
  noErrors();
  ok(!kept.tests || (kept.bytes / kept.tests < 2500 && kept.most < 9000), `kept tests take too much room: ${Math.round(kept.bytes / kept.tests)} bytes on average, ${kept.most} at most`);
  if (!location.port || location.port === '8790') await G.ACCOUNT.remove(ME[1], ME[2]).catch(() => {});     // watched on the real server: tidy up
  const secs = Math.round((performance.now() - t0) / 1000), kinds = Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ');
  const summary = `${checks} checks (${lessonChecks} from ${lessons.length} lessons), ${failures.length} failures, ${secs}s${retries ? `, ${retries} timed exercise${retries === 1 ? '' : 's'} replayed after a slow moment` : ''} — exercises played: ${kinds}; a kept test takes ${Math.round(kept.bytes / Math.max(1, kept.tests))} bytes (at most ${kept.most})`;
  statusEl.textContent = (failures.length ? 'FAILED: ' : 'All passed: ') + summary;
  say(summary);
  await report(`UI-TEST DONE checks=${checks} failures=${failures.length} ${summary}`);
})();
