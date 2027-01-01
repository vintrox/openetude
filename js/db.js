// Where profiles and progress are kept.
// With the OpenEtude server running (server.py) they live in a file on the computer and this module keeps an
// in-memory copy, saving each change back within a moment. If the app is opened without that server, it falls
// back to the browser's own storage so it still works.
// The interface mirrors localStorage: getItem / setItem / removeItem with string values.
const DB = (() => {
  const USERS = 'musicTutor:users', PRE = 'musicTutor:u:';
  const HEAD = { 'Content-Type': 'application/json', 'X-Music-Tutor': '1', ...(typeof EDITION === 'undefined' ? {} : { 'X-Music-Tutor-Edition': EDITION.id }) };
  const mem = {}, dirty = new Set();
  const api = { onStatus: null };
  let server = false, failing = false, timer = 0, offline = false;
  // Which edition this is, 'home' or 'classroom': known from the start (js/edition.js), so the classroom rules apply even
  // when the server can't be reached. (Without edition.js, as in some tests: home, unless the server says otherwise.)
  const ED = typeof EDITION === 'undefined' ? 'home' : EDITION.id;
  let mode = ED;
  // A page of one edition never works with the other's server (a tab left open while the server at this address was changed).
  const wrong = s => typeof EDITION !== 'undefined' && !!s && !!s.mode && s.mode !== ED;
  let unreached = false;                                     // the classroom edition, opened where nothing is kept and its server doesn't answer
  // The classroom copy's sign-in state, from the server: { me, setup, passwords, invites, providers } (see classroom.py).
  // There the server returns only what the signed-in person may see, and decides every change.
  const SESSION_KEY = 'musicTutor:sessioninfo';
  let session = null;
  // True when the server keeps the accounts and decides (classroom.py): the classroom copy, and the home copy whenever
  // it runs with its server. Then this browser holds only what the signed-in person may see, never a password hash.
  const checked = () => mode === 'classroom' || !!(session && session.home);
  // Offline use: a copy of everything last loaded from the server is kept in this browser ("mirror"), together with
  // the list of changes not yet sent ("pending"). If the server cannot be reached, the app runs from the mirror and
  // sends the pending changes when the server is back.
  const MIRROR = 'musicTutor:mirror', PENDING = 'musicTutor:pending';
  // Server-checked accounts: progress that could not be sent for someone who is not signed in here right now (made
  // offline before an update, or a save that failed while signing out) waits in CARRY until they next sign in.
  const CARRY = 'musicTutor:carry';
  // Both editions may be used at the same address (one after the other on one computer). What the classroom edition keeps
  // in the browser has names of its own, so that neither ever sends or shows progress kept by the other.
  const named = k => (ED === 'classroom' ? k.replace('musicTutor', 'musicTutorClassroom') : k);
  const lsGet = k => { try { return localStorage.getItem(named(k)); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(named(k), v); return true; } catch (e) { return false; } };      // (false: storage full or blocked)
  // Until 2026-12-23 both used the same names, with a note of whose they were: a classroom copy's move to theirs. If those are
  // in use already (an older tab was still open), what the older tab had not sent waits for its owner instead (CARRY).
  try {
    if (localStorage.getItem('musicTutor:mode') === 'classroom') {
      const SYN = 'musicTutor:sync', to = k => k.replace('musicTutor', 'musicTutorClassroom'), all = [MIRROR, PENDING, CARRY, SYN];
      const old = k => JSON.parse(localStorage.getItem(k) || 'null') || {}, move = (k, v) => localStorage.setItem(to(k), v);
      let left = false;
      if (localStorage.getItem(to(MIRROR)) == null) all.forEach(k => { if (localStorage.getItem(k) != null) move(k, localStorage.getItem(k)); });
      else {
        const mir = old(MIRROR), rev = old(SYN), waiting = { ...old(CARRY) }, now = old(to(CARRY));
        [].concat(old(PENDING)).forEach(k => { if (typeof k === 'string' && k.startsWith(PRE) && k in mir) { waiting[k] = mir[k]; waiting['~' + k] = rev[k] || {}; } });
        Object.keys(waiting).filter(k => k[0] !== '~').forEach(k => { if (k in now) left = left || now[k] !== waiting[k]; else { now[k] = waiting[k]; now['~' + k] = waiting['~' + k] || {}; } });
        move(CARRY, JSON.stringify(now));
      }
      if (!left) [...all, 'musicTutor:mode'].forEach(k => localStorage.removeItem(k));      // (otherwise the rest follows next time)
    } else localStorage.removeItem('musicTutor:mode');
  } catch (e) { /* storage blocked or full: nothing was removed */ }
  // Which version of the signed-in person's progress this browser started from: { k: { rev, base, sent } }. `rev` is the
  // server's name for it, `base` its contents, `sent` the last saves made from here ({ id, body }), arrived or not. If the server turns out
  // to have a newer one (another device saved meanwhile), the two are combined (merge) rather than one replacing the other.
  const SYNC = 'musicTutor:sync';
  let sync = {};
  try { sync = JSON.parse(lsGet(SYNC) || '{}') || {}; } catch (e) { sync = {}; }
  const setSync = (k, v) => { if (v) sync[k] = v; else delete sync[k]; lsSet(SYNC, JSON.stringify(sync)); };
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  // Combine what this browser has (mine) with what the server has (theirs), knowing what both started from (base; left
  // out if that isn't known). Changed on one side only: that change. On both: minutes and attempts add up, a best score
  // is the better one, lists get both sides' additions, the later date counts, and for anything else this browser's.
  function merge(base, mine, theirs, key, inLog) {
    const counts = (inLog || key === 'attempts') && typeof mine === 'number' && typeof theirs === 'number';
    if (counts) return typeof base === 'number' ? Math.max(mine, theirs, theirs + mine - base) : Math.max(mine, theirs);
    if (same(mine, theirs) && !(obj(mine) && obj(base)) && !(key === 'history' && base)) return mine;      // (both may have done the same amount: look inside)
    if (base !== undefined && same(mine, base)) return theirs;
    if (base !== undefined && same(theirs, base)) return mine;
    if (key === 'open') return mine;                         // a test that is going on is one test, not a mixture of two
    if (obj(mine) && obj(theirs)) {
      if (key === 'plan' && mine.date !== theirs.date) return String(mine.date) > String(theirs.date) ? mine : theirs;      // today's plan, not yesterday's
      const out = {}, b = obj(base) ? base : undefined;
      new Set([...Object.keys(theirs), ...Object.keys(mine)]).forEach(k => {
        // Gone on one side: gone, except for what the other side has added or changed since.
        const was = b ? b[k] : undefined, left = x => (same(x, was) ? undefined : obj(x) && obj(was) ? merge(was, x, {}, k) : x);
        const v = !(k in mine) ? (b && k in b ? left(theirs[k]) : theirs[k])
          : !(k in theirs) ? (b && k in b ? left(mine[k]) : mine[k])
          : merge(b && was === undefined ? nothing(mine[k]) : was, mine[k], theirs[k], k, key === 'log');
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    if (typeof mine === 'number' && typeof theirs === 'number') return key === 'best' ? Math.max(mine, theirs) : mine;
    if (Array.isArray(mine) && Array.isArray(theirs)) {
      const b = Array.isArray(base) ? base : [], has = (list, x) => list.some(y => same(x, y));
      if (key === 'music') {                                 // pieces have an id: an edited one is still the same piece
        const by = (list, id) => list.find(x => x && x.id === id);
        return [...theirs.filter(x => by(mine, x.id) || !by(b, x.id)).map(x => (by(mine, x.id) && !same(by(mine, x.id), by(b, x.id)) ? by(mine, x.id) : x)), ...mine.filter(x => !by(theirs, x.id) && !(by(b, x.id) && same(x, by(b, x.id))))];
      }
      if (key === 'history' && base) return [...theirs, ...mine.slice(shared(b, mine))];      // the same result twice in a day is two results
      return [...theirs.filter(x => has(mine, x) || !has(b, x)), ...mine.filter(x => !has(theirs, x) && !has(b, x))];
    }
    if (/^\d{4}-\d\d-\d\d/.test(mine) && /^\d{4}-\d\d-\d\d/.test(theirs)) return mine > theirs ? mine : theirs;
    return mine;
  }
  // What something new on both sides started from: nothing done yet.
  const nothing = x => (typeof x === 'number' ? 0 : Array.isArray(x) ? [] : obj(x) ? {} : undefined);
  const merged = (base, mine, theirs) => JSON.stringify(merge(base == null ? undefined : JSON.parse(base), JSON.parse(mine), JSON.parse(theirs)));
  // How much of `mine` was already in `base` (a history only grows, but its oldest entries drop off at 600).
  function shared(base, mine) {
    for (let n = Math.min(base.length, mine.length); n > 0; n--) if (same(base.slice(-n), mine.slice(0, n))) return n;
    return 0;
  }
  // Bring what is waiting for `k` up to date with the server's `theirs` (a JSON string, or null for none) and `rev`.
  // `saves` lists the server's last saves, oldest first: [version, id]. The newest one this browser knows the contents of
  // is what both sides started from, so a save that did arrive, although its answer didn't, is not counted twice.
  // `joined` stays with it until the result has arrived: a school's server is told, so that older work isn't taken for made-up work.
  function combine(k, mine, theirs, rev, saves, from) {
    const st = from || sync[k] || {}, text = theirs == null ? '{}' : theirs, sent = st.sent || [];
    let base = null;
    (saves || []).forEach(([r, id]) => { const x = sent.find(y => y.id === id); if (x) base = x.body; else if (r === st.rev && st.base != null) base = st.base; });
    if (base == null) base = sent.some(x => same(JSON.parse(x.body), JSON.parse(text))) ? text : st.base;      // (the server has restarted since)
    setSync(k, { rev, base: text, sent, joined: 1 });
    return merged(base, mine, text);
  }
  let saves = [];                                            // as the server listed them when the page last loaded everything
  const mineKey = () => (session && session.me ? PRE + session.me.username : null);
  const saveMirror = () => lsSet(MIRROR, JSON.stringify(mem));
  const gone = new Set();                                  // progress deleted here on purpose: only that is ever deleted on the server
  const busy = new Set();                                  // being sent right now: still pending until the server has it
  const savePending = () => lsSet(PENDING, JSON.stringify([...new Set([...dirty, ...busy])]));
  let why = '';                                              // what the server says is wrong with a save: 'signin' (this sign-in has ended) or 'big' (more than one person may save)
  const state = () => ({ server, failing, offline, unreached, why }), status = () => api.onStatus && api.onStatus(state());
  const carried = () => { try { return JSON.parse(lsGet(CARRY) || '{}') || {}; } catch (e) { return {}; } };
  // (false if this browser has no room for it, not even without the copies that are made again anyway)
  const carry = (k, v) => { const c = carried(), st = sync[k] || {}, put = about => { c[k] = v; c['~' + k] = about; return lsSet(CARRY, JSON.stringify(c)); };
    if (put(st) || put({ rev: st.rev, base: st.base })) return true;
    [MIRROR, SYNC].forEach(x => { try { localStorage.removeItem(named(x)); } catch (e) { /* blocked */ } });
    return put({ rev: st.rev, base: st.base }); };
  // The signed-in person's waiting progress goes back in, combined with what the server has now, and is sent.
  const unCarry = () => { const me = mineKey(), c = carried();
    if (!me) return;
    [me, ...(session.me.formerly || []).map(u => PRE + u)].filter(k => k in c).forEach(k => {      // (formerly: usernames they had before, in an installation for one person)
      const now = sync[me];
      if (now && now.rev) mem[me] = combine(me, c[k], mem[me], now.rev, saves, c['~' + k] || {}); else if (k === me || mem[me] == null) mem[me] = c[k];
      delete c[k]; delete c['~' + k]; lsSet(CARRY, JSON.stringify(c)); queue(me); }); };

  // Load everything once, before the app starts (a single small request to this computer).
  try {
    const x = new XMLHttpRequest();
    x.open('GET', '/api/store', false);
    x.send();
    if (x.status === 200) {
      const s = JSON.parse(x.responseText);
      if (s && s.users && !wrong(s)) {
        server = true;
        mode = s.mode === 'classroom' ? 'classroom' : 'home';
        if (s.session) { session = s.session; mem[SESSION_KEY] = JSON.stringify(session); }
        if (Object.keys(s.users).length) mem[USERS] = JSON.stringify(s.users);
        Object.entries(s.data || {}).forEach(([u, blob]) => (mem[PRE + u] = JSON.stringify(blob)));
        // changes made while offline are still waiting: they take the place of what the server has, and are sent now
        let pend = [], mir = {};
        try { pend = JSON.parse(lsGet(PENDING) || '[]'); mir = JSON.parse(lsGet(MIRROR) || '{}'); } catch (e) { pend = []; }
        const me = mineKey();
        saves = s.saves || [];
        if (checked()) {                                     // only your own progress is yours to send; keep the rest for its owner
          pend.filter(k => k.startsWith(PRE) && k !== me && k in mir).forEach(k => carry(k, mir[k]));
          pend = pend.filter(k => k === me);
        }
        pend.forEach(k => { if (k.startsWith('U:')) { const all = JSON.parse(mem[USERS] || '{}'), old = JSON.parse(mir[USERS] || '{}'), n = k.slice(2); if (old[n]) all[n] = old[n]; else delete all[n]; mem[USERS] = JSON.stringify(all); }
          else if (k in mir) mem[k] = k === me && s.rev ? combine(k, mir[k], mem[k], s.rev, saves) : mir[k];      // (another device may have saved since)
          else { delete mem[k]; gone.add(k); }
          dirty.add(k); });
        if (me && s.rev) setSync(me, { ...sync[me], rev: s.rev, base: JSON.stringify((s.data || {})[session.me.username] || {}) });
        saveMirror();
      }
    }
  } catch (e) { /* no server: use the offline copy if there is one, otherwise browser storage */ }
  if (!server) {
    try { const mir = JSON.parse(lsGet(MIRROR) || 'null');
      if (mir && (mir[USERS] || mir[SESSION_KEY])) { Object.assign(mem, mir); try { session = JSON.parse(mir[SESSION_KEY] || 'null'); } catch (e) { session = null; } JSON.parse(lsGet(PENDING) || '[]').forEach(k => dirty.add(k)); server = true; failing = true; offline = true; }
    } catch (e) { /* no usable copy */ }
    // The classroom edition never runs on the browser's own storage: a profile made there would never reach the school.
    if (!server && ED === 'classroom') { server = true; failing = true; offline = true; unreached = true; }
  }

  // The list of profiles is saved one profile at a time ("U:name"), never as a whole, so a browser holding an
  // older copy of the list cannot undo a sign-up, password change or deletion made somewhere else.
  const reg = () => { try { return JSON.parse(mem[USERS] || '{}'); } catch (e) { return {}; } };
  const SENT = 4;                                            // how many of the last saves to remember
  const line = {};                                           // one save at a time for each profile, so they arrive in order
  function send(k, keepalive) {
    if (!k || k === 'null' || k === 'undefined' || k === SESSION_KEY) return Promise.resolve();
    if (checked() && k.startsWith('U:')) return Promise.resolve();      // accounts change only through the server's own requests
    busy.add(k); savePending();
    const p = (line[k] && !keepalive ? line[k].catch(() => {}).then(() => put(k, keepalive, 3)) : put(k, keepalive, 3));      // (a closing page can't wait)
    const done = () => { if (line[k] === p) { delete line[k]; busy.delete(k); } };
    line[k] = p;
    return p.then(done, e => { done(); throw e; });
  }
  function put(k, keepalive, tries) {
    const one = k.startsWith('U:'), name = one ? k.slice(2) : k.slice(PRE.length), url = (one ? '/api/user/' : '/api/data/') + encodeURIComponent(name);
    const body = one ? (reg()[name] ? JSON.stringify(reg()[name]) : null) : (mem[k] != null ? mem[k] : null);
    if (!one && body == null && !gone.has(k)) return Promise.resolve();      // signed out since: nothing to send
    const small = body == null || body.length < 60000;       // browsers cap keep-alive requests at 64 KB
    const st = !one && sync[k] && sync[k].rev ? sync[k] : null, id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const headers = st && body != null ? { ...HEAD, 'X-Music-Tutor-Rev': st.rev, 'X-Music-Tutor-Save': id, ...(st.joined ? { 'X-Music-Tutor-Joined': '1' } : {}) } : HEAD;
    if (st && body != null) { setSync(k, { ...st, sent: [...(st.sent || []), { id, body }].slice(body.length > 100000 ? -1 : -SENT) }); tell(k); }      // (a browser has only so much room)
    return fetch(url, body == null ? { method: 'DELETE', headers: HEAD, keepalive } : { method: 'PUT', headers, body, keepalive: keepalive && small })
      .then(r => {
        if (st && r.status === 409 && tries > 0) return r.json().then(j => {      // another device saved first: combine, and send that
          if (!j.rev || k !== mineKey() || mem[k] == null) return;
          const was = mem[k];
          mem[k] = combine(k, was, j.data == null ? null : JSON.stringify(j.data), j.rev, j.saves);
          saveMirror(); tell(k, { was });
          return put(k, keepalive, tries - 1);
        });
        if (!r.ok) { const e = new Error('save failed: ' + r.status); e.status = r.status; e.body = body; throw e; }
        if (body == null && mem[k] == null) gone.delete(k);
        if (st) return r.json().then(j => { if (j.rev && k === mineKey()) { setSync(k, { ...sync[k], rev: j.rev, base: body == null ? '{}' : body, joined: st.joined ? undefined : (sync[k] || {}).joined }); tell(k); } });
      });
  }
  function flush(keepalive) {
    clearTimeout(timer); timer = 0;
    const keys = [...dirty];
    dirty.clear();
    savePending();
    keys.forEach(k => send(k, keepalive)
      .then(() => { savePending(); if (failing && !dirty.size) { failing = false; offline = false; why = ''; status(); } })
      .catch(err => { if (checked() && err && err.status === 403) {      // someone else is signed in now (in another tab), or nobody: kept for its owner
          if (k.startsWith(PRE) && err.body != null) carry(k, mem[k] != null ? mem[k] : err.body);      // (there may be more by now than what was sent)
          savePending(); return anew(); }
        const said = err && err.status === 401 ? 'signin' : err && err.status === 413 ? 'big' : '';
        dirty.add(k); savePending(); if (!failing || said !== why) { failing = true; why = said; status(); } if (!timer) timer = setTimeout(flush, offline ? 15000 : 5000); }));
  }
  const queue = k => { dirty.add(k); saveMirror(); savePending(); if (!timer) timer = setTimeout(flush, 300); };

  // Other tabs of the app stay in step, so two open tabs don't overwrite each other's progress.
  // (With what the progress was combined from, so that a tab doesn't take another tab's saves for another device's.)
  let bc = null;
  try { bc = new BroadcastChannel(named('musicTutor')); bc.onmessage = e => hear(e.data || {}); } catch (e) { /* older browser */ }
  // tell(k): what this tab knows of the server's version. tell(k, { was }): also its new contents, and what they were before.
  function tell(k, change) { if (bc) bc.postMessage({ k, st: sync[k], ...(change ? { v: k in mem ? mem[k] : null, was: change.was } : {}) }); }
  // Somebody signed in or out in another tab. This page is still the last person's, and nothing done here from now on would reach the
  // right one, so it starts again as whoever is signed in now. What it had not sent waits for its owner.
  // (Also if this copy asks for a login from now on, or no longer.)
  const whose = () => (session && session.me ? session.me.username + (session.me.login === 'open' ? ' *' : '') : null), announce = () => { if (bc && checked()) bc.postMessage({ who: whose() }); };
  function anew() {
    try { const at = +sessionStorage.getItem(named('musicTutor:anew')) || 0; if (Date.now() - at < 20000) return; sessionStorage.setItem(named('musicTutor:anew'), Date.now()); } catch (e) { return; }      // (never round and round)
    location.reload();
  }
  function hear({ k, v, was, st, who }) {
    if (who !== undefined && checked() && who !== whose()) {
      new Set([...dirty, ...busy]).forEach(x => { if (x.startsWith(PRE) && mem[x] != null) carry(x, mem[x]); });
      dirty.clear(); savePending();
      try { sessionStorage.removeItem(named('musicTutor:anew')); } catch (e) { /* blocked */ }
      return anew();
    }
    if (!k) return;
    if (st) { const own = (sync[k] && sync[k].sent) || [], theirs = st.sent || [];
      sync[k] = { ...st, sent: [...own.filter(x => !theirs.some(y => y.id === x.id)), ...theirs].slice(-SENT) }; }
    if (v === undefined) return;
    if (v === null) { delete mem[k]; dirty.delete(k); }
    else if (k.startsWith(PRE) && mem[k] != null && mem[k] !== was && (dirty.has(k) || busy.has(k))) mem[k] = merged(was, mem[k], v);      // both tabs changed it at the same moment
    else mem[k] = v;
  }

  api.session = () => session;
  // Server-checked accounts: after signing in or out, replace everything with what the server now allows this browser to see.
  api.reload = ({ drop } = {}) => fetch('/api/store', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(new Error('status ' + r.status)))).then(s => {
    if (wrong(s)) throw new Error('OpenEtude has changed at this address. Reload the page.');
    if (!drop) new Set([...dirty, ...busy]).forEach(k => { if (k.startsWith(PRE) && mem[k] != null) carry(k, mem[k]); });      // not sent yet: kept for its owner (unCarry, below), unless the profile was just deleted
    else if (mineKey()) { const k = mineKey(); delete mem[k]; tell(k, {}); }      // (other tabs forget it too)
    Object.keys(mem).forEach(k => delete mem[k]);
    dirty.clear();
    if (Object.keys(s.users || {}).length) mem[USERS] = JSON.stringify(s.users);
    Object.entries(s.data || {}).forEach(([u, blob]) => (mem[PRE + u] = JSON.stringify(blob)));
    session = s.session || null;
    mem[SESSION_KEY] = JSON.stringify(session);
    sync = {}; saves = s.saves || [];
    if (mineKey() && s.rev) setSync(mineKey(), { rev: s.rev, base: mem[mineKey()] || '{}' }); else lsSet(SYNC, '{}');
    server = true; offline = false; failing = false; unreached = false; why = '';
    saveMirror(); savePending(); status();
    unCarry(); announce();
  });
  // Signed out, but the server can't say what to show now: nothing of the last person's may stay in this browser.
  // (Their unsent progress was already put aside by flushNow.)
  api.forget = () => {
    Object.keys(mem).forEach(k => delete mem[k]);
    dirty.clear();
    sync = {}; lsSet(SYNC, '{}');
    session = { ...session, me: null };
    delete session.names;
    mem[SESSION_KEY] = JSON.stringify(session);
    saveMirror(); savePending(); status(); announce();
  };
  api.sendAgain = () => { if (dirty.size) flush(); else if (failing) { failing = false; why = ''; status(); } };        // what could not be saved a moment ago (the sign-in is there again)
  // Send anything waiting now (before signing out), and wait for it.
  // Progress that cannot be sent now waits for its owner's next sign-in (CARRY) rather than being lost. If there is no room for that either, it says so.
  api.flushNow = () => { const keys = [...new Set([...dirty, ...busy])], lost = []; dirty.clear(); savePending();
    return Promise.all(keys.map(k => send(k).catch(() => { if (k.startsWith(PRE) && mem[k] != null && !carry(k, mem[k])) { lost.push(k); dirty.add(k); } })))
      .then(() => { if (!lost.length) return; savePending(); throw Object.assign(new Error('Your latest practice could not be saved, and this browser has no room to keep it for the next time.'), { unsaved: true }); }); };
  api.merge = merge;                                         // (for the tests)
  api.isServer = () => server;
  api.mode = () => mode;
  api.checked = checked;
  api.state = state;
  api.getItem = k => (server ? (k in mem ? mem[k] : null) : localStorage.getItem(k));
  api.setItem = (k, v) => {
    if (!server) return localStorage.setItem(k, v);
    if (k == null || k === 'null') return;                 // nobody signed in: nothing to save
    const was = mem[k];
    if (k === USERS) {                                     // work out which profiles changed and save only those
      const before = reg(); mem[k] = String(v); const after = reg();
      new Set([...Object.keys(before), ...Object.keys(after)]).forEach(n => { if (JSON.stringify(before[n]) !== JSON.stringify(after[n])) queue('U:' + n); });
    } else if (was === String(v) && !gone.has(k)) return;    // nothing new: nothing to send
    else { mem[k] = String(v); gone.delete(k); queue(k); }
    tell(k, { was });
  };
  api.removeItem = k => { if (!server) return localStorage.removeItem(k); if (k == null) return; delete mem[k]; gone.add(k); queue(k); tell(k, {}); };
  api.flush = () => flush(false);
  // Fetch the latest copy of everyone's profile and progress (a teacher's page uses this to see work done on other
  // devices since this page was opened). Anything changed here and not yet saved is kept as it is.
  api.refresh = () => {
    if (!server || offline) return Promise.resolve(false);
    const me = mineKey(), had = me && sync[me] && sync[me].rev;
    return fetch('/api/store', { cache: 'no-store' }).then(r => (r.ok ? r.json() : Promise.reject(new Error('status ' + r.status)))).then(s => {
      if (!s || !s.users || wrong(s)) return false;
      if (s.session) { session = s.session; mem[SESSION_KEY] = JSON.stringify(session); }
      const pendingUsers = [...dirty].filter(k => k.startsWith('U:')).map(k => k.slice(2)), mine = reg(), next = { ...s.users };
      pendingUsers.forEach(n => { if (mine[n]) next[n] = mine[n]; else delete next[n]; });
      mem[USERS] = JSON.stringify(next);
      // Left as it is: anything still being sent, and your own progress if a save finished since this was asked for.
      const keep = new Set([...dirty, ...busy]);
      if (me && (me !== mineKey() || had !== (sync[me] && sync[me].rev))) keep.add(me);
      Object.keys(mem).forEach(k => { if (k.startsWith(PRE) && !keep.has(k) && !(k.slice(PRE.length) in (s.data || {}))) delete mem[k]; });
      Object.entries(s.data || {}).forEach(([u, blob]) => { if (!keep.has(PRE + u)) mem[PRE + u] = JSON.stringify(blob); });
      if (me && s.rev && !keep.has(me)) setSync(me, { ...sync[me], rev: s.rev, base: mem[me] || '{}' });
      saveMirror();
      return true;
    }).catch(() => false);
  };

  // News of a student, for their teacher's open class page: their progress, and what the server noted about it.
  api.received = (name, blob, notes) => {
    const all = reg();
    if (!server || !checked() || !all[name] || PRE + name === mineKey()) return;
    mem[PRE + name] = JSON.stringify(blob || {});
    all[name].notes = notes; delete all[name].trouble;
    mem[USERS] = JSON.stringify(all);
  };

  if (server && !offline && checked()) unCarry();
  if (server && dirty.size && !timer) timer = setTimeout(flush, offline ? 3000 : 500);        // changes left over from an offline session
  if (server && !offline) {
    // Save anything pending when the page is hidden or closed.
    // (With server-checked accounts, profiles kept only in this browser stay there: the server makes new profiles.)
    const last = () => { if (dirty.size) flush(true); };
    window.addEventListener('pagehide', last);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') last(); });

    // One-time move: profiles created in this browser before the server existed go into the file.
    if (!checked()) try {
      const local = JSON.parse(localStorage.getItem(USERS) || '{}'), reg = JSON.parse(mem[USERS] || '{}'), moved = [];
      Object.entries(local).forEach(([u, info]) => {
        if (reg[u]) return;                                  // the server already has this username; leave the browser copy alone
        reg[u] = info; moved.push(u);
        const blob = localStorage.getItem(PRE + u);
        if (blob) mem[PRE + u] = blob;
      });
      if (moved.length) {
        mem[USERS] = JSON.stringify(reg);
        api.moved = moved;
        Promise.all([...moved.map(u => send('U:' + u)), ...moved.filter(u => mem[PRE + u]).map(u => send(PRE + u))])
          .then(() => {                                      // only delete the browser copies once the file has them
            const left = JSON.parse(localStorage.getItem(USERS) || '{}');
            moved.forEach(u => { delete left[u]; localStorage.removeItem(PRE + u); });
            if (Object.keys(left).length) localStorage.setItem(USERS, JSON.stringify(left)); else localStorage.removeItem(USERS);
          })
          .catch(() => { failing = true; status(); moved.forEach(u => { dirty.add(PRE + u); dirty.add('U:' + u); }); timer = setTimeout(flush, 5000); });
      }
    } catch (e) { /* nothing to move */ }
  }
  return api;
})();
