// The guided tour for a new account. It walks through the app's own pages, lights up one important place after another, and says in a
// sentence or two what it is for. It starts by itself the first time somebody new opens the front page, and not again once they have finished
// or skipped it (progress.tour: the day; newHere in app.js decides). “Take the tour” on the profile page starts it whenever somebody likes.
const TOUR = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  let box = null, list = [], k = 0, ended = null, from = '', here = '', eyes = null, turning = false, found = false;      // the open tour, its steps, the one that shows; what to do at its end; the page it started on, the page it has opened; between two pages; the place is there and may be lit up

  // ---------- what it shows ----------
  // A step: { page: the address to open, at: what to light up there, h: heading, p: text, go: the buttons of the last step [[label, address], …] }
  // c = about(), about the person: first (name), school, teacher, inClass, picked (the teacher has chosen single lessons), classes and students (how many a
  // teacher has), invites (a school that uses invite links), placement (there is a placement test), instruments (how many), course { id, name, open: its lessons
  // don't wait for one another } and lesson (its id) to show as an example
  const row = sel => () => { const all = [...document.querySelectorAll(sel)], y = all[0] && all[0].getBoundingClientRect().top; return all.filter(e => Math.abs(e.getBoundingClientRect().top - y) < 4); };      // the first line of cards
  const one = sel => () => [$(sel)].filter(Boolean);
  function steps(c) {
    const hello = { page: '#/', h: `Welcome${c.first ? ', ' + c.first : ''}!`, p: 'Would you like to be shown around? It takes a minute or two. If you skip it, you can take the tour later from your profile page.' };
    const cards = p => ({ page: '#/', at: row('.hero .card'), h: c.teacher ? 'The lessons' : 'Your courses', p });
    const practice = { page: '#/', at: one('.hero .card[href="#/practice"]'), h: 'Practice room', p: 'New exercises every time, for every course, and no grades. You can also bring a tune of your own.' };
    const help = { page: '#/', at: one('#helplink'), h: 'Help', p: c.teacher ? 'The guide for teachers: classes, invitations, lessons and progress, step by step.' : 'The guide explains everything in more detail, and says what to do if something doesn\'t work.' };
    const you = { page: '#/', at: one('#who a[href="#/profile"]'), h: 'Your profile', p: c.alone ? 'Here you can choose colours and larger text, read how to use OpenEtude on your phone or with several people, and take this tour again.' : 'Your name opens your profile. There you can change your password, choose colours and larger text, and take this tour again.' };
    if (c.teacher) return [hello,
      { page: '#/', at: one('#who a[href="#/teacher"]'), h: 'My classes', p: 'Here you bring students in, choose their lessons, and see how each of them is getting on.' },
      { page: '#/teacher', at: one(c.classes ? 'a.classcard' : '#ncf'), h: c.classes ? 'A class' : 'Your first class', p: `${c.classes ? 'Open a class to set its weekly practice goal and its lessons' : 'Give it a name, and a grade level if you like. It then has a page of its own, where you set the weekly practice goal and the lessons'}${c.invites ? ', and find the invite link for your students' : ''}.` },
      cards('You can open every lesson, in any order, to see what to give a class. Each one says which grades it is suggested for.'), practice, help, you,
      { page: '#/', h: 'That\'s everything', p: c.students ? 'Your students are waiting for you under My classes.' : !c.classes ? 'A good first step is to make a class.' : c.invites ? 'A good first step is to send your students the invite link of your class.' : 'Your students appear under My classes when the admin has added them.', go: [[c.classes ? 'My classes' : 'Make a class', '#/teacher'], ['Look at the lessons', '#/']] }];
    const L = c.course && c.lesson, none = c.inClass && !L;      // none: their teacher hasn't chosen any course yet
    return [hello,
      none ? { page: '#/', h: 'Your courses', p: 'Your teacher chooses your courses. They will appear on this page, each on a card of its own.' } : cards(c.inClass ? 'Your teacher has chosen these for you. Each card opens a course.' : `Each card opens a course: reading sheet music, ear training, theory, or one of ${c.instruments} instruments. Take as many as you like, and switch whenever you want.`),
      L && { page: '#/track/' + c.course.id, at: one('.lrow'), h: c.picked || c.course.open ? 'Your lessons' : 'One lesson after another', p: c.course.open && !c.picked ? `This is the course ${c.course.name}. All of its lessons are open, and you can do them in any order. Each one ends with a test.` : `This is the course ${c.course.name}; every course looks like this. ${c.picked ? 'Your teacher has chosen these lessons, and you can do them in any order.' : 'Each lesson ends with a test. Pass it, and the next lesson opens.'}` },
      L && { page: '#/lesson/' + c.lesson, at: one('.steps'), h: 'Four parts in every lesson', p: 'A warm-up, the new idea, practice, and the test. Take your time. You can stop whenever you like and come back later.' },
      L && { page: '#/lesson/' + c.lesson, at: one('#crumbs'), h: 'The way back', p: 'This line shows where you are. Choose a part of it to go back. “Home” is the front page, where everything begins.' },
      L && practice,
      { page: '#/', at: one('.hero .card[href="#/music"]'), h: 'My music', p: 'Write pieces of your own here, hear them played, and keep them.' },
      { page: '#/', at: one('.top a[href="#/progress"]'), h: 'Progress', p: `Your grades, your practice time and your weekly goal. You can also go over the answers you gave in your last tests.${c.inClass ? ' Your teacher can see all of this too.' : ''}` },
      { page: '#/', at: one('.top a[href="#/input"]'), h: 'Input', p: 'The app listens while you play. Here you choose the microphone or connect a digital piano, and check that it hears you.' }, help, you,
      c.placement && { page: '#/profile', at: one('#placebox'), h: 'Do you play or read music already?', p: 'A placement test finds the right place to begin, in reading, in listening or on an instrument.' },
      { page: '#/', h: 'That\'s everything', p: none ? 'Until your courses are here, you can look around or write some music of your own.' : `Choose a course and begin with its first lesson${c.placement ? ', or take a placement test if you know some of it already' : ''}. After that, this page has a plan for you every day.`, go: [[none ? 'Look around' : 'Choose a course', '#/'], ...(c.placement ? [['Placement test', '#/place']] : [])] }].filter(Boolean);
  }

  // ---------- showing it ----------
  const same = (a, b) => a.replace(/^#\/?$/, '') === b.replace(/^#\/?$/, ''), soon = ms => new Promise(r => setTimeout(r, ms));
  // The whole window is one dialog, so the page behind it can be seen but not used, and Escape skips the rest. A frame in it lights up the place.
  // at: 0 with the question whether they would like it, 1 without (they have just asked for it).
  function start(about, done, at = 0) {
    stop();
    box = document.createElement('dialog');                  // (from here on the tour is on: what about() looks up is not saved)
    try { list = steps(about()); } catch (e) { box = null; throw e; }
    ended = done; from = here = location.hash; box.className = 'tour noprint'; box.setAttribute('aria-labelledby', 'tourh'); box.setAttribute('aria-describedby', 'tourp');
    box.innerHTML = '<div class="tourhole" aria-hidden="true"></div><div class="tourcard"><div class="tourtop"><span class="muted small" id="tourn"></span><button type="button" class="nsound" id="tourx">Skip the tour</button></div><div aria-live="polite"><h2 id="tourh"></h2><p id="tourp"></p></div><div class="row" id="tourb"></div></div>';
    box.addEventListener('cancel', e => { e.preventDefault(); leave(); });
    $('#tourx', box).onclick = () => leave();
    document.body.append(box);
    if (box.showModal) box.showModal();
    else {                                                   // an older browser: the keyboard is kept in the tour by hand
      box.setAttribute('open', ''); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
      box.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); return leave(); } if (e.key !== 'Tab') return;
        const all = [...box.querySelectorAll('button')].filter(b => b.getClientRects().length), i = all.indexOf(document.activeElement); e.preventDefault(); all[(i + (e.shiftKey ? all.length - 1 : 1)) % all.length].focus(); };
    }
    eyes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => put());      // a page that is still growing (pictures, a list that arrives) moves the place
    if (eyes) eyes.observe($('#app'));
    show(at);
  }
  function stop() { if (!box) return; if (eyes) eyes.disconnect(); if (box.open && box.close) box.close(); box.remove(); box = eyes = null; list = []; turning = false; }
  // Finished or skipped: remembered, and on to a page (when it is skipped, back to where it started).
  function leave(to = from) { const done = ended, go = !same(to, location.hash); stop(); if (done) done(); if (go) location.hash = to; }
  async function show(n) {
    const mine = box, s = list[k = n], last = n === list.length - 1, buttons = $('#tourb', box);
    found = false;
    $('#tourn', box).textContent = n ? `${n} of ${list.length - 1}` : ''; $('#tourx', box).hidden = !n || last; $('.tourtop', box).hidden = !n;
    $('#tourh', box).textContent = s.h; $('#tourp', box).textContent = s.p;
    buttons.innerHTML = '';
    const button = (label, kind, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + kind; b.textContent = label; b.onclick = fn; buttons.append(b); return b; };
    if (s.go) s.go.forEach(([label, to], i) => button(label, i ? ' ghost' : '', () => leave(to)));
    else if (!n) { button('Show me around', '', () => show(1)); button('Skip the tour', ' ghost', () => leave()); }
    else { button('Next', '', () => turning || show(n + 1)); if (n > 1) button('Back', ' ghost', () => turning || show(n - 1)); }
    $('.tourcard', box).scrollTop = 0; buttons.firstChild.focus({ preventScroll: true });      // (large text on a small screen: from its beginning)
    if (!same(s.page, location.hash)) { here = s.page; turning = true; put(); await new Promise(r => { window.addEventListener('hashchange', r, { once: true }); location.hash = s.page; }); turning = false; }
    for (const t = Date.now(); s.at && box === mine && list[k] === s && !s.at().length && Date.now() - t < 20000;) await soon(50);      // (a page that has to ask the server first)
    if (box === mine && list[k] === s) { const el = s.at && s.at()[0]; found = true; if (el && !el.closest('.top')) el.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
      if (!put()) { window.scrollBy(0, el.getBoundingClientRect().top - Math.max(0, $('.top').getBoundingClientRect().bottom) - 14); put(); } }      // no room beside it: the place goes to the top, and the card below it
  }
  // Puts the frame around the place, and the card beside it: below if there is room, or above, or else at the edge of the window that is further away
  // (false: it covers a part of the place).
  function put() {
    if (!box) return true;
    const s = list[k], card = $('.tourcard', box), hole = $('.tourhole', box), W = window.innerWidth, H = window.innerHeight, w = card.offsetWidth, h = card.offsetHeight, GAP = 14, EDGE = 8;
    const rs = (found && same(s.page, location.hash) && s.at ? s.at() : []).map(e => e.getBoundingClientRect()).filter(r => r.width && r.height), clamp = (v, a, b) => Math.max(a, Math.min(v, b));
    const set = (el, o) => Object.entries(o).forEach(([p, v]) => (el.style[p] = Math.round(v) + 'px'));
    hole.hidden = !rs.length;
    box.classList.toggle('dim', !rs.length);
    if (!rs.length) { set(card, { left: (W - w) / 2, top: Math.max(EDGE, (H - h) / 2.4) }); return true; }
    const x0 = Math.max(3, Math.min(...rs.map(r => r.left)) - 6), y0 = Math.max(3, Math.min(...rs.map(r => r.top)) - 6), x1 = Math.min(W - 3, Math.max(...rs.map(r => r.right)) + 6), y1 = Math.min(H - 3, Math.max(...rs.map(r => r.bottom)) + 6);
    set(hole, { left: x0, top: y0, width: x1 - x0, height: Math.max(0, y1 - y0) });
    const below = y1 + GAP + h <= H - EDGE, above = y0 - GAP - h >= EDGE;
    set(card, { left: clamp((x0 + x1 - w) / 2, EDGE, Math.max(EDGE, W - w - EDGE)), top: below ? y1 + GAP : above ? y0 - GAP - h : y0 > H - y1 ? EDGE : Math.max(EDGE, H - h - EDGE) });
    return below || above;
  }
  ['resize', 'scroll'].forEach(ev => window.addEventListener(ev, put, { passive: true }));
  // Another page than the tour's own (the browser's Back button, say): the tour gives way.
  window.addEventListener('hashchange', () => { if (box && !same(location.hash, here)) { const done = ended; stop(); if (done) done(); } });

  return { start, stop, steps, on: () => !!box };
})();
