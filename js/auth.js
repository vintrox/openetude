// Local profiles: first name, username and password, so several people can share the app without mixing progress.
// Profiles and progress are kept by DB (db.js): in a file on the computer when the OpenEtude server is running,
// otherwise in this browser. With the server, the server checks every password and sends each browser only what the
// signed-in person may see (classroom.py; see checked() below). Without it (the app opened on its own) profiles live in
// this browser, and their salted PBKDF2 hashes are a convenience lock between people sharing it, nothing more.
const ACCOUNT = (() => {
  const USERS = 'musicTutor:users', SESSION = 'musicTutor:session', LEGACY = 'musicTutor';
  const read = (k, d) => { try { return JSON.parse(DB.getItem(k)) || d; } catch (e) { return d; } };
  const users = () => read(USERS, {});
  const norm = u => String(u || '').trim().toLowerCase();
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  async function derive(password, saltHex) {
    const enc = new TextEncoder(), salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256));
  }

  // Roles, kept on each profile's record. At home there are only the first and the last; teachers and classes are for schools.
  //   (none)           an ordinary learner, who sees every course
  //   role 'teacher'   has classes, each with an invite code; profiles created with it join the class (record.teacher = the
  //                    teacher's username). The teacher sees their weekly summaries, chooses which courses each one may use
  //                    (record.allowed, a list of course ids; missing = all) and can delete them.
  //   role 'admin'     one account that manages accounts and nothing else: no lessons, no progress, no summaries.
  // With the OpenEtude server the server enforces these roles (classroom.py); the checks here only give quicker messages.
  // Classroom copy (server.py --classroom): the SERVER keeps the accounts and decides (classroom.py). Signing in is a
  // server session (a password it checks, or single sign-on with the school's accounts); the browser only receives
  // what the signed-in person may see, and every change below is a request the server may refuse. The checks made
  // here as well only give quicker, friendlier messages.
  const classroom = () => DB.mode && DB.mode() === 'classroom';
  // The home copy run with its server uses the same server-checked accounts, with home rules (classroom.py, home=True):
  // anyone may create their own profile, there is no school set-up, and the list of names is only sent to the computer
  // running OpenEtude. checked() = the server decides (either copy); home() = the home copy with its server.
  const checked = () => classroom() || !!(DB.checked && DB.checked());
  const home = () => checked() && !classroom();
  const srv = () => (DB.session && DB.session()) || {};
  // What a new password needs: 6 characters, unless the admin asks for more (Password settings). The server checks it again.
  const passwordRule = () => (srv().rule || {}).say || 'at least 6 characters';
  const goodPassword = p => {
    const r = srv().rule || {}; p = String(p || '');
    if ([...p].length < (r.length || 6) || (r.cases && !(/\p{Lu}/u.test(p) && /\p{Ll}/u.test(p))) || (r.number && !/\p{Nd}/u.test(p)) || (r.symbol && !/[^\p{L}\p{N}\s]/u.test(p))) throw new Error(`Please choose a password of ${passwordRule()}.`);
  };
  async function post(path, body) {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Music-Tutor': '1', ...(typeof EDITION === 'undefined' ? {} : { 'X-Music-Tutor-Edition': EDITION.id }) }, body: JSON.stringify(body || {}) });
    let j = {};
    try { j = await r.json(); } catch (e) { /* no reply body */ }
    if (!r.ok) throw Object.assign(new Error(j.error || `The OpenEtude server refused (${r.status}).`), { status: r.status });
    return j;
  }
  const after = () => DB.refresh();                            // fetch what the server now holds after a change
  let viewing = null;                                       // set by viewAs while a teacher's page reads a student's data
  const current = () => {
    if (checked() && !viewing) { const m = srv().me; return m ? { username: m.username, first: m.first, role: m.role || 'student', teacher: m.teacher || null, cls: m.cls || null, allowed: m.allowed || null, picks: m.picks || null, login: m.login } : null; }
    const u = viewing || localStorage.getItem(SESSION), r = users()[u], school = classroom();      // (profiles in this browser may still say something about a class: it isn't used)
    return u && r ? { username: u, first: r.first, role: (school || r.role === 'admin') && r.role ? r.role : 'student', teacher: (school && r.teacher) || null, cls: (school && r.cls) || null, allowed: (school && r.allowed) || null, picks: (school && r.picks) || null } : null;
  };
  // Where the signed-in person's data lives; null when nobody is signed in.
  const key = () => { const c = current(); return c ? 'musicTutor:u:' + c.username : null; };
  // Profiles offered on the sign-in screen (the admin account is never listed: its username has to be typed).
  const list = () => (checked() ? (srv().names || []).map(p => ['' + p.username, { first: '' + p.first }]) : Object.entries(users())).filter(([, u]) => u.role !== 'admin').map(([username, u]) => ({ username, first: u.first })).sort((a, b) => a.first.localeCompare(b.first));
  const record = u => { const r = users()[norm(u)]; return r ? { ...r } : null; };
  const role = u => (users()[norm(u)] || {}).role || 'student';
  const hasAdmin = () => (classroom() ? !srv().setup : home() ? !!srv().hasAdmin : Object.values(users()).some(u => u.role === 'admin'));
  const teacherByInvite = c => {
    c = String(c || '').trim().toLowerCase();                // (the server knows the teachers; this browser may not)
    if (!classroom() || !/^[a-z0-9]{8}$/.test(c)) return null;
    try { const x = new XMLHttpRequest(); x.open('GET', '/api/invite/' + c, false); x.send(); if (x.status !== 200) return null; const j = JSON.parse(x.responseText); return { username: null, first: j.first, className: j.className || '' }; } catch (e) { return null; }
  };

  // Which profiles the signed-in person may manage: the admin manages every other account, a teacher their students.
  function mayManage(target) {
    const c = current(), all = users(), t = all[norm(target)];
    if (!c || viewing || !t || norm(target) === c.username) return false;
    if (c.role === 'admin') return true;
    return c.role === 'teacher' && t.teacher === c.username && !t.role;
  }
  const save = all => DB.setItem(USERS, JSON.stringify(all));
  function update(target, fn) {
    if (!mayManage(target) && norm(target) !== (current() || {}).username) throw new Error('You cannot change that profile.');
    const all = users(), r = all[norm(target)];
    if (!r) throw new Error('That profile no longer exists.');
    fn(r, all);
    save(all);
  }

  // opts: admin (the one admin account), byAdmin (the admin creating a profile for someone else: the admin stays signed in);
  // in a school also invite (a teacher's code) and teacher (make a teacher account).
  async function signUp(first, username, password, opts = {}) {
    first = String(first || '').trim(); username = norm(username);
    if (checked()) {
      if (opts.byAdmin) {
        const r = await post('/api/admin/create', { first, username, password: password || null, email: opts.email || null, ...(classroom() ? { role: opts.teacher ? 'teacher' : 'student', teacher: opts.teacherOf || null } : {}) });
        await after();
        return { username: r.username, first };
      }
      if (home()) {                                         // your own profile
        if (password !== undefined) goodPassword(password);
        await post('/api/join', { first, username, password, admin: !!opts.admin, email: opts.email || null, code: opts.code || null, earlier: !!opts.earlier });
        await DB.reload().catch(() => { throw new Error('Your profile was made, but OpenEtude could not load it. Reload the page and sign in.'); });
        return { username, first, adopted: false };
      }
      if (!opts.invite) throw new Error(opts.admin ? 'Set up the classroom copy from its set-up page.' : 'In the classroom, profiles are created with a teacher\'s invite link. Ask your teacher for one.');
      if (password !== undefined) goodPassword(password);
      const t = teacherByInvite(opts.invite);
      await post('/api/join', { invite: opts.invite, first, username, password });
      await DB.reload();
      return { username, first, teacher: t };
    }
    const admin = (current() || {}).role === 'admin';
    if (opts.byAdmin && !admin) throw new Error('Only the admin can create profiles for other people.');
    if (!first) throw new Error('Please enter a first name.');
    if (first.length > 40) throw new Error('That first name is too long.');
    if (!/^[a-z0-9_.-]{3,20}$/.test(username)) throw new Error('Usernames are 3–20 characters: letters, numbers, dot, dash or underscore.');
    goodPassword(password);
    const all = users();
    if (all[username]) throw new Error('That username is already taken on this computer.');
    if (!crypto.subtle) throw new Error('This page must be opened from http://localhost (or https) for passwords to work.');
    if (opts.admin && hasAdmin()) throw new Error('There is already an admin account.');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const firstAccount = !Object.keys(all).length;
    const rec = { first, salt, hash: await derive(password, salt), created: new Date().toISOString().slice(0, 10) };
    if (opts.admin) rec.role = 'admin';
    all[username] = rec;
    DB.setItem(USERS, JSON.stringify(all));
    // Progress made before accounts existed goes to the first person who signs up.
    let adopted = false;
    const legacy = localStorage.getItem(LEGACY);
    if (firstAccount && !opts.admin && !opts.byAdmin && legacy && legacy !== '{}') { DB.setItem('musicTutor:u:' + username, legacy); localStorage.removeItem(LEGACY); adopted = true; }
    if (!opts.byAdmin) localStorage.setItem(SESSION, username);
    return { username, first, adopted };
  }
  async function signIn(username, password) {
    username = norm(username);
    if (checked()) { await post('/api/login', { username, password }); await DB.reload(); return { username }; }
    const u = users()[username];
    // Same message either way, so the form doesn't reveal which usernames exist.
    if (!u || (await derive(String(password || ''), u.salt)) !== u.hash) throw new Error('That username and password don\'t match.');
    localStorage.setItem(SESSION, username);
    return { username, first: u.first };
  }
  // In the classroom copy this also empties the browser's copy of the class (shared school computers).
  // anyway: although the latest progress could not be saved or kept (the person was asked)
  const signOut = ({ anyway } = {}) => {
    if (!checked()) return localStorage.removeItem(SESSION);
    // Unsent progress waits in this browser for the next sign-in (db.js); a sign-out the server did not confirm is reported.
    return DB.flushNow().catch(e => { if (!anyway) throw e; }).then(() => post('/api/logout')).then(() => DB.reload().catch(() => DB.forget()))
      .catch(e => { throw e && e.unsaved ? e : new Error('OpenEtude could not reach its server to sign you out. Check the connection and try again.'); });
  };
  // The classroom copy's one-time set-up, and the admin's sign-in settings and roster import.
  async function setup(payload) { const r = await post('/api/setup', payload); await DB.reload(); return r; }
  async function settings() { const r = await fetch('/api/admin/settings', { cache: 'no-store' }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Could not read the settings.'); return j; }
  const setPasswords = s => post('/api/admin/password-settings', s).then(async r => { await DB.reload(); return r.settings; });      // attempts, complexity and minimum length, from the admin page
  async function saveSettings(s) { const r = await post('/api/admin/settings', s); await DB.reload(); return r; }
  async function importRoster(csv) { const r = await post('/api/admin/import', { csv }); await after(); return r.result; }
  const providers = () => srv().providers || [];
  // The school's name, logo, colour, sign-in note and support email (classroom copy; {} elsewhere).
  const school = () => (classroom() ? srv().school || {} : {});
  // Which release this copy is: “1.4” (see edition.py). '' if that isn't known, or isn't for this person to see (classroom.py).
  const releaseNumber = () => (/^\d+(\.\d+){1,2}$/.test(srv().release) ? srv().release : '');
  const checkProvider = (code, provider) => post('/api/setup/check', { code, provider });
  const passwordsOn = () => (classroom() ? srv().passwords !== false : true);
  const invitesOn = () => (classroom() ? srv().invites !== false : true);
  // Forgotten password: give a profile a new one, keeping all of its progress. Deliberately needs no proof of
  // identity — profiles separate people's progress, they are not private — so anyone at this computer can do it.
  // Home copy with its server, nobody signed in: the code emailed to the profile (`username` may be its username or
  // email address; no code is needed on the OpenEtude computer itself). It signs that profile in.
  async function resetPassword(username, password, code) {
    username = norm(username);
    if (home() && !current()) {
      goodPassword(password);
      await post('/api/recover', { who: username, password, code: code || '' });
      return DB.reload().catch(() => {});
    }
    if (checked()) {
      const me = current() || {};
      if (me.role === 'admin') await post('/api/admin/password', { username, password });
      else if (me.role === 'teacher') await post('/api/teacher/password', { student: username, password });
      else throw new Error(home() ? 'A forgotten password is reset by the admin. Ask them.' : 'In the classroom, a password is reset by your teacher (or the admin). Ask them.');
      return after();
    }
    const all = users();
    if (!all[username]) throw new Error('Choose a profile first.');
    if (all[username].role === 'admin' && (current() || {}).role !== 'admin') throw new Error('The admin password can only be changed by the admin.');
    goodPassword(password);
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    all[username] = { ...all[username], salt, hash: await derive(password, salt), reset: new Date().toISOString().slice(0, 10) };
    DB.setItem(USERS, JSON.stringify(all));
    if (localStorage.getItem(SESSION) === username && !viewing && (current() || {}).role !== 'admin') signOut();
  }
  // Home copy with account emails (classroom.py, mail_settings): a 9-digit code is emailed for creating a profile,
  // a forgotten password, changing the password and changing the email address. purpose: join | recover | password | email.
  const mailOn = () => home() && !!srv().mail;
  const mayJoin = () => !home() || srv().join !== false;      // not over the internet through the tunnel, unless the family allows it (classroom.py, may_join)
  const sendCode = (purpose, extra) => post('/api/code', { purpose, ...(extra || {}) });
  // The signed-in profile's email address, and whether it has been confirmed with a code.
  const myEmail = () => (checked() ? (srv().me || {}).email || '' : ((users()[(current() || {}).username] || {}).email || ''));
  const emailConfirmed = () => !!(srv().me || {}).verified;
  // A home profile that must add (or confirm) its email address before anything else.
  const needsEmail = () => { const m = srv().me; return mailOn() && !!m && m.role !== 'admin' && m.login === 'password' && !m.verified; };
  // True when this page is open on the computer running OpenEtude (home copy): resets there need no code.
  const onThisComputer = () => !!srv().local;
  // An installation for one person has no accounts (classroom.py, one_person). 'open': on its own computer, and on a device that has opened the private link;
  // 'away': on any other; 'ask': on its own computer, while nobody has said for how many people it is. '': there are accounts, and everybody signs in.
  const one = () => (home() && srv().one) || '';
  const openHere = (answer = {}) => post('/api/open', answer).then(() => DB.reload()), reopen = () => post('/api/open');      // (the sign-in had ended, and the page goes on)
  // earlier: somebody has practised here while it was for one person, and that can go into an account.
  const alone = () => (srv().me || {}).login === 'open', earlier = () => !!srv().earlier;
  // A change by the one person. If the sign-in has run out, it is renewed without a word: nobody signs in here.
  const mine = (path, body) => post(path, body).catch(e => { if (e.status !== 401 || !alone()) throw e; return reopen().then(() => post(path, body)); });
  const setName = first => mine('/api/me/name', { first }).then(() => DB.reload());
  // Change your own password, knowing the old one (and, with account emails, the code sent to your address).
  async function changePassword(oldPw, newPw, code) {
    if (checked()) return post('/api/me/password', { old: oldPw, new: newPw, code: code || null });
    const c = current();
    if (!c || viewing) throw new Error('Sign in first.');
    const all = users(), r = all[c.username];
    if ((await derive(String(oldPw || ''), r.salt)) !== r.hash) throw new Error('Your current password is not right.');
    goodPassword(newPw);
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    r.salt = salt; r.hash = await derive(newPw, salt);
    save(all);
  }
  // Change your own first name and optional email address (home copy and browser-only; the classroom's are set by the school).
  // The password must be given again, because the email is used to sign in.
  async function updateProfile(first, email, password, code, oldcode) {
    first = String(first || '').trim(); email = String(email || '').trim().toLowerCase();
    if (!first || first.length > 40) throw new Error('Please give a first name (up to 40 characters).');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error(`${email} is not an email address.`);
    if (classroom()) throw new Error('In the classroom, names and email addresses are set by your teacher or the admin.');
    if (!password) throw new Error('Please enter your password.');
    if (home()) { await post('/api/me/profile', { first, email, password, code: code || null, oldcode: oldcode || null }); return DB.reload(); }
    const c = current();
    if (!c || viewing) throw new Error('Sign in first.');
    await signIn(c.username, password);
    update(c.username, (r, all) => {
      if (email && Object.entries(all).some(([u, x]) => u !== c.username && (x.email || '').toLowerCase() === email)) throw new Error(`Another profile already uses ${email}.`);
      r.first = first;
      if (email) r.email = email; else delete r.email;
    });
  }
  // Remove a profile and all of its saved progress (the password must be given again).
  async function remove(username, password) {
    if (classroom()) throw new Error('In the classroom, profiles are deleted by a teacher or the admin.');
    if (home()) { if (!alone()) await signIn(username, password); await mine('/api/me/delete', { password }); return DB.reload({ drop: true }); }
    await signIn(username, password);
    const all = users();
    delete all[norm(username)];
    DB.setItem(USERS, JSON.stringify(all));
    DB.removeItem('musicTutor:u:' + norm(username));
    signOut();
  }

  // ---- a school's teachers and classes ----
  // (The school's server decides on all of it and keeps it. At home there is none of this, and nothing here is ever asked for.)
  // Run fn with a student's saved data in place of the signed-in person's, to draw their summary. Reading only.
  function viewAs(target, fn) {
    if (!mayManage(target) || (current() || {}).role !== 'teacher') throw new Error('You cannot see that profile.');
    viewing = norm(target);
    try { return fn(); } finally { viewing = null; }
  }
  const teach = (op, body) => post('/api/teacher/' + op, body), chosen = pk => (pk && Object.keys(pk).length ? pk : null);
  // A teacher's students, optionally in one class only.
  const studentsOf = (t, cls) => (!classroom() ? [] : Object.entries(users())).filter(([, u]) => u.teacher === norm(t) && !u.role && (!cls || u.cls === cls)).map(([username, u]) => ({ username, ...u })).sort((a, b) => a.first.localeCompare(b.first));
  // Courses the signed-in person may use: null means all of them.
  const allowed = () => { const c = current(); return c && c.role === 'student' && c.teacher && Array.isArray(c.allowed) ? c.allowed : null; };
  // Lessons the teacher chose within courses for the current student ({course: [lesson ids]}), or null. A course
  // listed shows only those lessons, all open at once; other courses open one lesson at a time as before.
  const picks = () => { const c = current(); return c && c.role === 'student' && c.teacher && c.picks && typeof c.picks === 'object' ? c.picks : null; };
  // The teacher sets each student's lessons (students cannot choose their own).
  const setAllowed = (target, ids, pk) => teach('courses', { student: norm(target), allowed: ids || null, picks: chosen(pk) }).then(after);

  // A teacher has named classes; each has its own invite link, weekly goal (classGoal) and the lessons new
  // students start with (classDefault). Each student belongs to one class (record.cls).
  function classes(t) {
    if (!classroom()) return [];
    const r = users()[norm(t || (current() || {}).username)];
    return Object.entries((r && r.classes) || {}).map(([id, c]) => ({ id, ...c, students: studentsOf(t || current().username, id).length })).sort((a, b) => a.name.localeCompare(b.name));
  }
  const className = (name, cls) => {
    name = String(name || '').trim().slice(0, 60);
    if (!name) throw new Error('Give the class a name, such as Grade 5 Violin.');
    if (classes().some(c => c.id !== cls && c.name.toLowerCase() === name.toLowerCase())) throw new Error(`You already have a class called ${name}.`);
    return name;
  };
  async function createClass(name, grade) {                  // grade: if the teacher has said (see setClassGrade)
    name = className(name);
    const r = await teach('class-create', grade == null ? { name } : { name, grade }); await after(); return r.cls;
  }
  const renameClass = async (cls, name) => { name = className(name, cls); await teach('class-rename', { cls, name }); return after(); };
  const deleteClass = async cls => { if (studentsOf(current().username, cls).length) throw new Error('Move or delete this class\'s students first.'); await teach('class-delete', { cls }); return after(); };
  const newInvite = cls => teach('invite', { cls }).then(after);
  const setClassDefault = (cls, ids, pk) => teach('class-default', { cls, allowed: ids || null, picks: chosen(pk) }).then(after);
  const setClassGoal = (cls, g) => teach('class-goal', { cls, goal: g || null }).then(after);
  // The school grade a class is in (0: kindergarten; null: not set). Only its teacher sees it: lessons for that grade
  // come first when they choose lessons (js/grades.js).
  const setClassGrade = (cls, grade) => teach('class-grade', { cls, grade }).then(after);
  // Who in a class (null: in any of this teacher's) is practising, and the progress that has arrived since the server's time `since`.
  // (lost: students whose progress the server couldn't read so far.)
  const live = (cls, since) => teach('live', { cls, since, lost: studentsOf(current().username, cls).filter(s => s.trouble).map(s => s.username) });
  const clearNotes = target => teach('notes-clear', { student: norm(target) }).then(after);      // what the server noted about a student's saves
  const moveStudent = (target, cls) => teach('move', { student: norm(target), cls }).then(after);
  // The class the current student is in ({name, classGoal}), and the weekly goal they work to.
  const myClass = () => { const c = current(); if (!c || !c.teacher) return null; const t = users()[c.teacher]; return t && t.classes && t.classes[c.cls] ? { id: c.cls, ...t.classes[c.cls] } : null; };
  const classGoal = () => { const k = myClass(); return k && k.classGoal ? { ...k.classGoal } : null; };
  // A teacher may replace a lesson's video for one class (cls) or all of theirs (cls 'all'); url null goes back to the
  // default. The server checks it's a YouTube video that may play inside the lesson page, and fills in its title.
  async function setVideo(lesson, url, cls) { const r = await teach('video', { lesson, url: url || null, cls }); await after(); return r.video || null; }
  // The video the current student's teacher chose for this lesson, or null.
  const classVideo = lesson => { const k = myClass(), v = k && k.videos && k.videos[lesson]; return v && /^[\w-]{11}$/.test(v.id) ? v : null; };
  // Music a teacher shares with a class (cls), or with all of theirs (cls 'all'): pieces { id, title, bpm, time, notes }.
  // piece null with an id removes it. The server checks the piece again (classroom.py); students only read these.
  async function setMusic(cls, piece, id) {
    for (const c of cls === 'all' ? classes().map(k => k.id) : [cls]) await teach(piece ? 'music-save' : 'music-delete', piece ? { cls: c, piece } : { cls: c, id });
    return after();
  }
  // The pieces the current student's teacher shared with their class (read-only), or for a teacher the pieces on one of their classes.
  const classMusic = cls => { const k = cls ? classes().find(c => c.id === cls) : myClass(); return k && Array.isArray(k.music) ? k.music.map(m => ({ ...m })) : []; };
  // Admin only: make a profile a teacher or an ordinary learner, and move learners between teachers' classes.
  const setRole = (target, to) => post('/api/admin/update', { username: norm(target), role: to }).then(after);
  const setTeacher = (target, teacher, cls) => post('/api/admin/update', { username: norm(target), teacher: teacher ? norm(teacher) : null, cls: cls || null }).then(after);

  // ---- the admin ----
  // At home: email somebody a code and a link, so that they choose a new password themselves. (Only for an account that is `mailable`.)
  const sendReset = username => post('/api/admin/reset', { username: norm(username) });
  // Delete a profile the signed-in person manages (any account for the admin; in a school also a teacher's student), with all its data.
  function removeManaged(target) {
    target = norm(target);
    if (checked()) { const boss = (current() || {}).role === 'admin'; return post(boss ? '/api/admin/delete' : '/api/teacher/delete', boss ? { username: target } : { student: target }).then(after); }
    if (!mayManage(target)) throw new Error('You cannot delete that profile.');
    const all = users();
    delete all[target];
    save(all);
    DB.removeItem('musicTutor:u:' + target);
  }
  // Everyone, for the admin's page: names and roles only, never progress.
  function accounts() {
    if ((current() || {}).role !== 'admin') throw new Error('Only the admin can list accounts.');
    const all = users();
    return Object.entries(all).map(([username, u]) => ({ username, first: u.first || username, mailable: !!u.mailable, role: classroom() || u.role === 'admin' ? u.role || 'student' : 'student', teacher: u.teacher || null, cls: u.cls || null, className: u.teacher && all[u.teacher] && all[u.teacher].classes && all[u.teacher].classes[u.cls] ? all[u.teacher].classes[u.cls].name : '', classes: u.role === 'teacher' ? Object.entries(u.classes || {}).map(([id, c]) => ({ id, name: c.name })) : [], created: u.created || '', email: u.email || '', login: u.login || 'password', students: Object.values(all).filter(x => x.teacher === username && !x.role).length })).sort((a, b) => (a.role === b.role ? a.first.localeCompare(b.first) : a.role === 'admin' ? -1 : b.role === 'admin' ? 1 : a.role === 'teacher' ? -1 : 1));
  }

  return { setPasswords, passwordRule, goodPassword, one, openHere, reopen, alone, earlier, setName, mailOn, mayJoin, sendCode, myEmail, emailConfirmed, needsEmail, onThisComputer, checked, home, picks, school, releaseNumber, classGoal, setClassGoal, setClassGrade, live, clearNotes, setVideo, classVideo, setMusic, classMusic, checkProvider, setup, settings, saveSettings, importRoster, providers, passwordsOn, invitesOn, classroom, changePassword, updateProfile, current, key, list, signUp, signIn, signOut, remove, resetPassword, record, role, hasAdmin, teacherByInvite, mayManage, viewAs, studentsOf, allowed, setAllowed, setClassDefault, newInvite, classes, createClass, renameClass, deleteClass, moveStudent, myClass, removeManaged, sendReset, setRole, setTeacher, accounts };
})();
