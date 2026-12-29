// Checks the account rules in js/auth.js: profiles and the admin account when OpenEtude is opened without its server (they are kept in
// the browser then), and what the school edition's pages ask of a school's server. The servers' own rules: tests/home-accounts.js and
// tests/classroom.js.
// Run with:  node tests/accounts.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
// A browser on its own, with what it has stored so far.
function browser(ls = {}, more = {}) {
  const box = { console, JSON, Promise, Set, Object, String, Error, TextEncoder, Uint8Array, crypto: globalThis.crypto, setTimeout, clearTimeout,
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => (ls[k] = String(v)), removeItem: k => delete ls[k] },
    XMLHttpRequest: function () { this.open = () => {}; this.send = () => { throw new Error('no server'); }; },
    BroadcastChannel: function () { this.postMessage = () => {}; }, document: { addEventListener() {}, visibilityState: 'visible' }, ...more };
  box.window = box; box.addEventListener = () => {};
  vm.createContext(box);
  vm.runInContext((more.DB ? '' : read('db.js') + '\n;globalThis.DB = DB;\n') + read('auth.js') + '\n;globalThis.ACCOUNT = ACCOUNT;', box);
  return box;
}
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } };
const throws = async (fn, re, m) => { try { await fn(); ok(false, m + ' (did not refuse)'); } catch (e) { ok(!re || re.test(e.message), `${m} (wrong message: ${e.message})`); } };
const PW = 'secret1';

(async () => {
  console.log('Account rule checks');
  const box = browser(), A = box.ACCOUNT, DB = box.DB, as = (u, p = PW) => A.signIn(u, p);

  // ---- profiles, without the server ----
  await A.signUp('Lee', 'Lee ', PW);
  ok(A.current().username === 'lee' && A.current().first === 'Lee' && !A.record('lee').role && A.allowed() === null && A.picks() === null, 'a new profile is signed in, and has every course');
  await throws(() => A.signUp('Lee', 'lee', PW), /already taken/, 'the same username twice');
  await throws(() => A.signUp('', 'nobody', PW), /first name/, 'a profile without a name');
  await throws(() => A.signUp('X', 'x', PW), /3–20 characters/, 'a username that is too short');
  await throws(() => A.signUp('Xan', 'xan', '12345'), /at least 6/, 'a password that is too short');
  await throws(() => as('lee', 'wrong-one'), /don't match/, 'signing in with a wrong password'); await throws(() => as('nobody'), /don't match/, 'signing in with an unknown username');
  await A.signUp('Admin', 'boss', PW, { admin: true });
  ok(A.role('boss') === 'admin' && A.hasAdmin(), 'the admin account is created');
  ok(!A.list().some(p => p.username === 'boss') && A.list().map(p => p.first).join() === 'Lee', 'the admin is not offered on the sign-in screen');
  await throws(() => A.signUp('Admin2', 'boss2', PW, { admin: true }), /already an admin/, 'a second admin account');

  // ---- there are no teachers and no classes here ----
  const tess = await A.signUp('Tess', 'tess', PW, { teacher: true, invite: 'abcdefgh' });
  ok(!A.record('tess').role && !A.record('tess').classes && !A.record('tess').teacher && !('teacher' in tess) && A.current().role === 'student' && A.teacherByInvite('abcdefgh') === null, 'a profile becomes a teacher\'s or joins a class: ' + JSON.stringify(A.record('tess')));
  ok(!A.mayManage('lee') && A.studentsOf('tess').length === 0 && A.classes().length === 0 && A.myClass() === null && A.classGoal() === null && A.classVideo('reading-1') === null && A.classMusic().length === 0, 'something of a class is left');
  await throws(() => A.viewAs('lee', () => 1), /cannot see/, 'seeing another profile\'s progress'); await throws(() => A.removeManaged('lee'), /cannot delete/, 'deleting another profile'); await throws(() => A.accounts(), /Only the admin/, 'listing all accounts');
  // profiles from release 1.4 and earlier, when there were: they carry on as ordinary ones, and lose nothing
  const ls = {}; ls['musicTutor:users'] = JSON.stringify({ old: { ...A.record('tess'), first: 'Olga', role: 'teacher', classes: { c1: { name: 'Cousins', invite: 'abcdefgh', classGoal: { min: 30, days: 3 } } } }, stu: { ...A.record('tess'), first: 'Stu', teacher: 'old', cls: 'c1', allowed: ['piano'], picks: { piano: ['piano-1'] } } }); ls['musicTutor:u:stu'] = '{"xp":5}'; const was = ls['musicTutor:users'];
  const O = browser(ls).ACCOUNT;
  await O.signIn('old', PW); ok(O.current().role === 'student' && !O.mayManage('stu') && !O.classes().length && !O.studentsOf('old').length, 'somebody who was a teacher still is'); await throws(() => O.viewAs('stu', () => 1), /cannot see/, 'somebody who was a teacher seeing a former student\'s progress');
  await O.signIn('stu', PW); ok(O.allowed() === null && O.picks() === null && O.myClass() === null && !O.current().teacher && O.classGoal() === null, 'somebody who was in a class is still bound to it'); ok(ls['musicTutor:users'] === was && ls['musicTutor:u:stu'] === '{"xp":5}', 'profiles from an earlier release were changed');

  // ---- the admin ----
  await as('boss'); DB.setItem('musicTutor:u:tess', JSON.stringify({ progress: { 'reading-1': { best: 95 } } }));
  const accts = A.accounts();
  ok(accts.length === 3 && accts[0].role === 'admin' && accts.every(a => a.role === 'admin' || a.role === 'student'), 'the admin lists every account, admin first');
  ok(!('progress' in accts[1]) && !('hash' in accts[1]), 'the account list holds no progress and no password hashes');
  await throws(() => A.viewAs('tess', () => 1), /cannot see/, 'the admin reading somebody\'s progress');
  const nan = await A.signUp('Nan', 'nan', PW, { byAdmin: true, teacher: true }); ok(nan.username === 'nan' && A.current().username === 'boss' && !A.record('nan').role, 'the admin adds a profile, and stays signed in');
  await A.resetPassword('lee', 'newpass'); await as('lee', 'newpass'); ok(A.current().username === 'lee', 'the admin resets another profile\'s password');
  await throws(() => A.signUp('Zoe', 'zoe', PW, { byAdmin: true }), /Only the admin/, 'somebody else adding a profile as the admin');
  await throws(() => A.resetPassword('boss', 'hacked1'), /only be changed by the admin/, 'a non-admin resetting the admin password');
  await as('boss'); await throws(() => A.removeManaged('boss'), /cannot delete/, 'the admin deleting itself');
  A.removeManaged('tess'); ok(!A.record('tess') && DB.getItem('musicTutor:u:tess') === null && A.record('lee'), 'the admin deletes a profile and all of its progress');

  // ---- your own profile ----
  await as('lee', 'newpass'); await A.changePassword('newpass', 'newer-1'); await throws(() => A.changePassword('newpass', 'newer-2'), /not right/, 'changing a password with the old one wrong'); await as('lee', 'newer-1');
  await A.updateProfile('Leigh', 'Leigh@Example.com', 'newer-1'); ok(A.current().first === 'Leigh' && A.myEmail() === 'leigh@example.com', 'a profile\'s name and email are changed');
  await throws(() => A.remove('lee', 'wrong-one'), /don't match/, 'deleting a profile with a wrong password'); await A.remove('lee', 'newer-1'); ok(!A.record('lee') && A.current() === null, 'a profile is deleted, and signed out');

  // ---- a school: every request goes to its server, in the form it expects ----
  {
    const asked = [], people = { tess: { first: 'Tess', role: 'teacher', classes: { c1: { name: 'Year 5 Violin', music: [{ id: 'm1' }] }, c2: { name: 'Choir' } } }, sam: { first: 'Sam', teacher: 'tess', cls: 'c1', trouble: true }, kim: { first: 'Kim', teacher: 'tess', cls: 'c1' } }; let me = { username: 'tess', first: 'Tess', role: 'teacher' }, fetched = 0;
    const S = browser({}, { fetch: async (p, o) => { asked.push([p.replace('/api/', ''), JSON.parse(o.body)]); return { ok: true, status: 200, json: async () => ({ ok: true, cls: 'c9', video: { id: 'x' }, username: 'new' }) }; },
      DB: { mode: () => 'classroom', checked: () => true, session: () => ({ me }), getItem: k => (k === 'musicTutor:users' ? JSON.stringify(people) : null), setItem: () => ok(false, 'a school\'s accounts were changed in the browser'), refresh: async () => { fetched++; }, reload: async () => {} } }).ACCOUNT;
    const asks = async (what, fn, path, body) => { asked.length = 0; const n = fetched, r = await fn(); ok(JSON.stringify(asked) === JSON.stringify([[path, body]]), `${what} asks for ${JSON.stringify(asked)}`); ok(fetched === n + (path === 'teacher/live' ? 0 : 1), `${what} does not fetch what the server now holds`); return r; };
    ok(await asks('a new class', () => S.createClass(' Recorders ', 5), 'teacher/class-create', { name: 'Recorders', grade: 5 }) === 'c9', 'a new class\'s id is not passed on'); await asks('a class without a grade', () => S.createClass('Brass'), 'teacher/class-create', { name: 'Brass' });
    await throws(() => S.createClass('year 5 violin'), /already have a class/, 'two classes with the same name'); await throws(() => S.createClass('  '), /name/, 'a class without a name'); await throws(() => S.renameClass('c2', 'Year 5 violin'), /already have a class/, 'a class renamed like another');
    await asks('a new name', () => S.renameClass('c1', 'Year 5 violin'), 'teacher/class-rename', { cls: 'c1', name: 'Year 5 violin' });
    await throws(() => S.deleteClass('c1'), /Move or delete/, 'deleting a class that still has students'); await asks('deleting a class', () => S.deleteClass('c2'), 'teacher/class-delete', { cls: 'c2' });
    await asks('an invite link', () => S.newInvite('c1'), 'teacher/invite', { cls: 'c1' }); await asks('a goal', () => S.setClassGoal('c1', { min: 45, days: 5 }), 'teacher/class-goal', { cls: 'c1', goal: { min: 45, days: 5 } }); await asks('no goal', () => S.setClassGoal('c1', null), 'teacher/class-goal', { cls: 'c1', goal: null });
    await asks('a class\'s lessons', () => S.setClassDefault('c1', ['reading'], { reading: ['reading-1'] }), 'teacher/class-default', { cls: 'c1', allowed: ['reading'], picks: { reading: ['reading-1'] } }); await asks('every lesson', () => S.setAllowed('Sam', null, {}), 'teacher/courses', { student: 'sam', allowed: null, picks: null });
    await asks('a grade level', () => S.setClassGrade('c1', 0), 'teacher/class-grade', { cls: 'c1', grade: 0 }); await asks('moving a student', () => S.moveStudent('sam', 'c2'), 'teacher/move', { student: 'sam', cls: 'c2' }); await asks('clearing notes', () => S.clearNotes('sam'), 'teacher/notes-clear', { student: 'sam' });
    await asks('news of a class', () => S.live('c1', 5), 'teacher/live', { cls: 'c1', since: 5, lost: ['sam'] }); await asks('another video', () => S.setVideo('piano-1', 'https://youtu.be/x', 'c1'), 'teacher/video', { lesson: 'piano-1', url: 'https://youtu.be/x', cls: 'c1' });
    asked.length = 0; await S.setMusic('all', { id: 'm2' }); ok(JSON.stringify(asked) === JSON.stringify([['teacher/music-save', { cls: 'c2', piece: { id: 'm2' } }], ['teacher/music-save', { cls: 'c1', piece: { id: 'm2' } }]]), 'a piece for all classes: ' + JSON.stringify(asked)); await asks('no longer sharing', () => S.setMusic('c1', null, 'm1'), 'teacher/music-delete', { cls: 'c1', id: 'm1' });
    await asks('a student\'s new password', () => S.resetPassword('sam', 'reset12'), 'teacher/password', { student: 'sam', password: 'reset12' }); await asks('deleting a student', () => S.removeManaged('kim'), 'teacher/delete', { student: 'kim' });
    ok(S.classes().map(c => c.name + c.students).join() === 'Choir0,Year 5 Violin2' && S.studentsOf('tess', 'c1').map(s => s.first).join() === 'Kim,Sam' && S.classMusic('c1').length === 1 && !S.classMusic('c2').length, 'a teacher\'s classes and students'); ok(S.viewAs('sam', () => S.current().username) === 'sam' && S.current().username === 'tess', 'a teacher reads a student\'s saved data through viewAs, and is themself again afterwards');
    me = { username: 'boss', first: 'Admin', role: 'admin' }; await asks('a new teacher', () => S.signUp('Mia', 'mia', PW, { byAdmin: true, teacher: true, email: 'mia@school.test' }), 'admin/create', { first: 'Mia', username: 'mia', password: PW, email: 'mia@school.test', role: 'teacher', teacher: null });
    await asks('another role', () => S.setRole('sam', 'teacher'), 'admin/update', { username: 'sam', role: 'teacher' }); await asks('another class', () => S.setTeacher('sam', 'Tess', 'c2'), 'admin/update', { username: 'sam', teacher: 'tess', cls: 'c2' }); await asks('no class', () => S.setTeacher('sam', null), 'admin/update', { username: 'sam', teacher: null, cls: null }); await asks('the admin deleting', () => S.removeManaged('sam'), 'admin/delete', { username: 'sam' });
    me = { username: 'sam', first: 'Sam', role: 'student', teacher: 'tess', cls: 'c1', allowed: ['reading'], picks: { reading: ['reading-1'] } }; ok(S.allowed().join() === 'reading' && S.picks().reading.length === 1 && S.myClass().name === 'Year 5 Violin' && S.classMusic().length === 1, 'a student\'s class, courses and shared pieces'); await throws(() => S.resetPassword('kim', 'hacked1'), /by your teacher/, 'a student resetting another\'s password');
  }

  // ---- your own music: the notation check is the same one the page uses ----
  const CP = vm.runInContext(read('compose.js') + '\n;COMPOSE', box), good = { id: 'm1', title: 'March', bpm: 96, time: '4/4', notes: 'C4 D4 E4/h | r/q G4/e. A4/s' };
  ok(CP.check(good) === null && CP.check({ ...good, notes: 'C4 H9' }) && CP.check({ ...good, notes: 'C4 <b>' }) && CP.check({ ...good, bpm: 10 }) && CP.check({ ...good, time: '7/16' }) && CP.check({ ...good, title: ' ' }) && CP.check({ ...good, notes: '' }), 'the notation check accepts good music and refuses bad notes, tempo, time and title');
  // tap-on-the-staff entry builds notation the same check accepts
  { let t = ''; for (const o of [{ name: 'E4' }, { name: 'C4', len: 'h' }, { name: 'F#4', len: 'e', dot: true }, { bar: true }, { rest: true, len: 'q' }, { name: 'Bb3', len: 's' }]) t = CP.addNote(t, o);
    ok(t === 'E4 C4/h F#4/e. | r Bb3/s' && CP.check({ ...good, notes: t }) === null, 'tapped notes, rests and bar lines are written as notation the check accepts'); }

  console.log(failures ? `${failures} failure(s) in ${checks} checks` : `all passed (${checks} checks)`);
  process.exit(failures ? 1 : 0);
})().catch(e => { console.log('  FAIL the checks crashed: ' + (e.stack || e)); process.exit(1); });
