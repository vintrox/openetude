// Checks the home copy's server-checked accounts (classroom.py with home=True): a browser is sent only what the
// signed-in person may see, never a password hash, and the list of names only on the computer running OpenEtude.
// Run with:  node tests/home-accounts.js      (starts its own server on a spare port, with a throw-away folder)
const { spawn, spawnSync } = require('child_process'), crypto = require('crypto'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), APP = 8834, AWAY = 'family.example.test';
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };

// Two existing profiles, made the way the app makes them (PBKDF2-SHA256, 150,000 rounds), with some progress each.
const profile = (first, pw) => { const salt = crypto.randomBytes(16).toString('hex'); return { first, salt, hash: crypto.pbkdf2Sync(pw, Buffer.from(salt, 'hex'), 150000, 32, 'sha256').toString('hex'), created: '2026-01-01' }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oe-home-'));
fs.writeFileSync(path.join(dir, 'profiles.json'), JSON.stringify({ users: { ann: { ...profile('Ann', 'ann-secret'), rhash: 'ab', rsalt: 'cd', rack: true }, ben: profile('Ben', 'ben-secret') }, data: { ann: { xp: 11 }, ben: { xp: 22 } } }));

// A browser that keeps its own cookie. `away` sends requests the way Cloudflare's tunnel would; without `cf`, the way a family's own web address would.
let visitors = 0;                                                   // each at an address of its own: several at one address run into the server's limits
function browser(away, ip, cf = true) {
  const jar = {}, from = ip || `198.51.100.${++visitors}`;
  const req = (method, p, body, extra = {}) => new Promise(resolve => {
    const data = body == null ? null : JSON.stringify(body);
    const head = { Host: away ? AWAY : 'localhost:' + APP, 'X-Music-Tutor': '1', ...(away ? { ...(cf ? { 'Cf-Connecting-Ip': from } : {}), 'X-Forwarded-For': from } : {}),
      ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(Object.keys(jar).length ? { Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...extra };
    const r = http.request({ host: '127.0.0.1', port: APP, path: p, method, agent: false, headers: head }, res => {
      (res.headers['set-cookie'] || []).forEach(c => { const [kv] = c.split(';'), [k, v] = kv.split('='); if (v) jar[k] = v; else delete jar[k]; });
      let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) { /* not JSON */ } if (j && /teacher|student|class/i.test(j.error || '')) ok(false, `the home copy answers “${j.error}”`); resolve({ status: res.statusCode, json: j, text: t }); });
    });
    r.on('error', e => resolve({ status: 0, error: e.message })); if (data) r.write(data); r.end();
  });
  return { get: (p, extra) => req('GET', p, null, extra), post: (p, body) => req('POST', p, body || {}), put: (p, body) => req('PUT', p, body), del: p => req('DELETE', p) };
}
const noSecrets = (r, where) => ok(!/"r?(hash|salt)"/.test(r.text || '') && !/secret/.test(r.text || ''), `${where}: a password hash or salt was sent`);

(async () => {
  const srv = spawn(PYTHON, [...PYARGS, 'server.py', String(APP)], { cwd: ROOT, env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MUSIC_TUTOR_MAIL_'))), MUSIC_TUTOR_DATA: dir, MUSIC_TUTOR_HOSTS: AWAY }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => (log += d)); srv.stderr.on('data', d => (log += d));
  for (let i = 0; i < 50 && !(await browser().get('/')).status; i++) await new Promise(r => setTimeout(r, 200));
  try {
    // ---- nobody signed in ----
    const here = await browser().get('/api/store');
    ok(here.status === 200 && here.json.mode === 'home' && here.json.session.home === true, 'the home copy should say it has server-checked accounts');
    ok(Object.keys(here.json.users).length === 0 && Object.keys(here.json.data).length === 0, 'nobody signed in, yet profiles or progress were sent: ' + here.text);
    ok(JSON.stringify(here.json.session.names) === JSON.stringify([{ username: 'ann', first: 'Ann' }, { username: 'ben', first: 'Ben' }]), 'this computer should get the list of names: ' + JSON.stringify(here.json.session.names));
    noSecrets(here, 'store on this computer');
    const away = await browser(true).get('/api/store');
    ok(away.status === 200 && !('names' in away.json.session) && !Object.keys(away.json.users).length, 'another device or the tunnel was sent the list of names: ' + away.text);
    noSecrets(away, 'store from away');
    for (const [k, v] of [['X-Forwarded-For', '203.0.113.9'], ['Cf-Connecting-Ip', '203.0.113.9'], ['Forwarded', 'for=203.0.113.9'], ['X-Forwarded-Proto', 'https']]) {
      const r = await browser().get('/api/store', { [k]: v });
      ok(!('names' in r.json.session), `a request passed on by a proxy (${k}) was sent the list of names`);
    }
    // the old open store is gone
    ok((await browser(true).put('/api/user/ann', { first: 'Mallory', salt: 'aa', hash: 'bb' })).status === 403, 'anyone could replace a profile\'s password');
    ok((await browser(true).put('/api/users', { ann: {} })).status === 403, 'anyone could replace the list of profiles');
    ok((await browser(true).put('/api/data/ann', { xp: 0 })).status === 401, 'someone not signed in could overwrite progress');
    ok((await browser(true).del('/api/data/ann')).status === 401, 'someone not signed in could delete progress');
    ok((await browser(true).post('/api/setup', { code: 'x' })).status === 403, 'the home copy accepted a classroom set-up');

    // ---- signing in ----
    const a = browser(true);
    ok((await a.post('/api/login', { username: 'ann', password: 'wrong' })).status === 403, 'a wrong password was accepted');
    const annIn = await a.post('/api/login', { username: 'ann', password: 'ann-secret' });
    ok(annIn.status === 200, 'Ann could not sign in with her existing password');
    ok(!('recovery' in (annIn.json || {})), 'a sign-in still hands out a recovery code: ' + annIn.text);
    ok(!/"r(hash|salt|ack)"/.test(fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8')), 'old recovery codes should be removed from the profile file');
    ok(annIn.json && (await a.get('/api/store')).json.session.mail === false, 'without account emails set up, the session should say so');
    const mine = await a.get('/api/store');
    ok(Object.keys(mine.json.users).join() === 'ann' && Object.keys(mine.json.data).join() === 'ann' && mine.json.data.ann.xp === 11, 'Ann should see only her own profile and progress: ' + mine.text);
    noSecrets(mine, 'Ann\'s store');
    ok((await a.put('/api/data/ann', { xp: 12 })).status === 200, 'Ann could not save her progress');
    ok((await a.put('/api/data/ben', { xp: 0 })).status === 403, 'Ann could overwrite Ben\'s progress');
    ok((await a.post('/api/admin/password', { username: 'ben', password: 'hacked1' })).status === 403, 'Ann could reset Ben\'s password');
    const b = browser(true);
    await b.post('/api/login', { username: 'ben', password: 'ben-secret' });
    ok((await b.get('/api/store')).json.data.ben.xp === 22, 'Ben\'s progress was changed by someone else');

    // ---- new profiles ----
    const far = await browser(true).post('/api/join', { first: 'Cat', username: 'cat', password: 'cat-secret' });
    ok(far.status === 403 && /made at home/.test(far.text) && !(await browser().get('/api/store')).json.users.cat, 'somebody made a profile over the internet, though the family hasn\'t allowed it: ' + far.text);
    ok((await browser(true).get('/api/store')).json.session.join === false && (await browser().get('/api/store')).json.session.join === true, 'the page doesn\'t know where new profiles can be made');
    const c = browser();
    const catJoin = await c.post('/api/join', { first: 'Cat', username: 'cat', password: 'cat-secret' });
    ok(catJoin.status === 200 && !('recovery' in catJoin.json), 'a new learner could not create a profile (no email is needed without account emails): ' + catJoin.text);
    ok((await c.get('/api/store')).json.session.me.username === 'cat', 'the new profile should be signed in');
    ok((await browser(true).post('/api/join', { first: 'Eve', username: 'eve', password: 'eve-secret', admin: true })).status === 403, 'an admin account was created from another device');
    ok((await browser().post('/api/join', { first: 'Mum', username: 'mum', password: 'mum-secret', admin: true })).status === 200, 'the admin account could not be created on this computer');
    ok((await browser().post('/api/join', { first: 'Two', username: 'two', password: 'two-secret', admin: true })).status === 403, 'a second admin account was created');
    // Everybody at home is a learner: there are no teachers, classes or invites, whatever is asked for (up to release 1.4 there were).
    const t = browser();
    ok((await t.post('/api/join', { first: 'Tess', username: 'tess', password: 'tess-secret', teacher: true })).status === 200, 'a profile from a page that still offers to be a teacher was refused');
    const me = (await t.get('/api/store')).json; ok(!('teacher' in me.users.tess) && !('role' in me.users.tess) && !('classes' in me.users.tess) && me.session.me.role === 'student' && me.session.invites === false, 'somebody became a teacher at home: ' + JSON.stringify([me.users, me.session.me]));
    for (const [op, body] of Object.entries({ 'class-create': { name: 'Cousins' }, live: { cls: null }, password: { student: 'ann', password: 'hacked1' }, delete: { student: 'ann' }, courses: { student: 'ann', allowed: [] }, 'notes-clear': { student: 'ann' }, invite: { cls: 'c1' }, move: { student: 'ann', cls: 'c1' } })) ok((await t.post('/api/teacher/' + op, body)).status === 404, `the home copy answers a teacher's request (${op})`);
    ok((await t.post('/api/me/join-class', { invite: 'abcdefgh' })).status === 403 && (await t.get('/api/invite/abcdefgh')).status === 404, 'the home copy still knows classes to join');
    const kid = browser(true); await kid.post('/api/login', { username: 'ben', password: 'ben-secret' });
    await kid.put('/api/data/ben', { xp: 22, log: { '2027-01-05': 80000 }, progress: { 'piano-1': { best: 100 } } }); const disk = JSON.parse(fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8'));
    ok(disk.data.ben.progress['piano-1'].best === 100 && !/"(saved|owed|notes)"/.test(JSON.stringify(disk.users)), 'the home copy compares people\'s saves: that is for schools');
    for (let i = 0; i < 5; i++) await browser(true, '198.51.100.7').post('/api/join', { first: 'X', username: 'x', password: 'xxxxxx' });   // refused (bad username) but counted
    ok((await browser(true, '198.51.100.7').post('/api/join', { first: 'Six', username: 'six', password: 'six-secret' })).status === 429, 'a sixth new profile from one address in five minutes was allowed');
    ok((await browser(true, '198.51.100.8', false).post('/api/join', { first: 'Sev', username: 'sev', password: 'sev-secret' })).status === 200, 'a new profile from another address was refused');
    // Azure App Service adds the visitor's port ("1.2.3.4:56789"), which changes with every connection: still one address.
    for (let i = 0; i < 5; i++) await browser(true, '198.51.100.9:' + (40000 + i)).post('/api/join', { first: 'X', username: 'x', password: 'xxxxxx' });
    ok((await browser(true, '198.51.100.9:41000').post('/api/join', { first: 'Ate', username: 'ate', password: 'ate-secret' })).status === 429, 'a different port let the same address past the join limit');

    // ---- the admin resets a forgotten password ----
    const m = browser();
    await m.post('/api/login', { username: 'mum', password: 'mum-secret' });
    const all = await m.get('/api/store');
    ok(Object.keys(all.json.users).length === 6 && !Object.keys(all.json.data).length, 'the admin should see every name and nobody\'s progress: ' + all.text);
    noSecrets(all, 'the admin\'s store');
    ok((await m.post('/api/admin/password', { username: 'ben', password: 'ben-new-1' })).status === 200, 'the admin could not reset a password');
    ok((await browser(true).post('/api/login', { username: 'ben', password: 'ben-new-1' })).status === 200, 'the reset password does not work');

    // ---- a forgotten password, without account emails: only on this computer (or by the admin) ----
    const z = browser(true);
    ok((await z.post('/api/recover', { who: 'ann', code: '123456789', password: 'ann-new-1' })).status === 403, 'a password was reset from another device without account emails');
    ok((await z.post('/api/code', { purpose: 'recover', who: 'ann' })).status === 409, 'a code was offered without account emails set up');
    ok((await a.post('/api/me/recovery', { password: 'ann-secret' })).status === 403, 'the old recovery-code route still answers');
    ok((await browser().post('/api/recover', { username: 'ben', password: 'ben-new-2' })).status === 200, 'on this computer a password could not be reset without a code, as before');
    ok((await browser().post('/api/recover', { who: 'ann', password: 'ann-new-1' })).status === 200, 'on this computer Ann\'s password could not be reset');
    ok((await a.get('/api/store')).json.session.me === null, 'Ann\'s other sign-ins should end when her password is reset');
    ok((await z.post('/api/login', { username: 'ann', password: 'ann-new-1' })).status === 200, 'Ann could not sign in with her new password');

    // ---- changing your own name and email (profile page; the password is needed again) ----
    const P = 'cat-secret';
    ok((await browser(true).post('/api/me/profile', { first: 'X', email: '', password: P })).status === 401, 'a signed-out person changed a profile');
    ok((await c.post('/api/me/profile', { first: 'Cat', email: 'thief@example.com' })).status === 403, 'an email was changed without the password');
    ok((await c.post('/api/me/profile', { first: 'Cat', email: 'thief@example.com', password: 'wrong-one' })).status === 403, 'an email was changed with the wrong password');
    ok((await c.post('/api/me/profile', { first: '  ', email: '', password: P })).status === 400, 'a profile was given an empty name');
    ok((await c.post('/api/me/profile', { first: 'Cat', email: 'not-an-email', password: P })).status === 400, 'a profile was given a bad email address');
    ok((await c.post('/api/me/profile', { first: 'Catherine', email: 'Cat@Example.com', password: P })).status === 200, 'Cat could not change her name and email');
    const cstore = (await c.get('/api/store')).json;
    ok(cstore.session.me.first === 'Catherine' && cstore.users.cat.email === 'cat@example.com', 'the new name and email were not saved');
    ok((await z.post('/api/me/profile', { first: 'Ann', email: 'cat@example.com', password: 'ann-new-1' })).status === 409, 'two profiles shared an email address');   // z is signed in as Ann after her reset
    ok((await c.post('/api/me/profile', { first: 'Catherine', email: '', password: P })).status === 200 && !('email' in (await c.get('/api/store')).json.users.cat), 'the email could not be removed');

    // ---- deleting your own profile ----
    ok((await c.post('/api/me/delete', { password: 'nope' })).status === 403, 'a profile was deleted with the wrong password');
    ok((await c.post('/api/me/delete', { password: 'cat-secret' })).status === 200, 'Cat could not delete her own profile');
    ok(!('cat' in JSON.parse(fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8')).users), 'Cat\'s profile is still in the file');
    ok(JSON.parse(fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8')).data.ann.xp === 12, 'Ann\'s saved progress was lost');

    // ---- profiles from release 1.4, which had teachers and classes at home (or a backup from then that was put back) ----
    {
      const file = path.join(dir, 'profiles.json'), read = () => JSON.parse(fs.readFileSync(file, 'utf8')), store = read(), v = browser(true), k = browser(true), see = async who => (await who.get('/api/store')).json;
      const taught = { role: 'teacher', classes: { c1: { name: 'Cousins', invite: 'abcd2345', classGoal: { min: 30, days: 3 }, classDefault: ['reading'] } } }, inClass = { teacher: 'vera', cls: 'c1', allowed: ['reading'], picks: { reading: ['reading-1'] } };
      store.users.vera = { ...profile('Vera', 'vera-secret'), ...taught }; store.users.kit = { ...profile('Kit', 'kit-secret'), ...inClass }; store.data.vera = { xp: 1 }; store.data.kit = { xp: 2 }; fs.writeFileSync(file, JSON.stringify(store));
      ok((await v.post('/api/login', { username: 'vera', password: 'vera-secret' })).status === 200 && (await k.post('/api/login', { username: 'kit', password: 'kit-secret' })).status === 200, 'profiles from release 1.4 could not sign in');
      const vera = await see(v), kit = await see(k);
      ok(Object.keys(vera.users).join() === 'vera' && Object.keys(vera.data).join() === 'vera' && vera.session.me.role === 'student', 'somebody who was a teacher still sees another person\'s profile or progress: ' + JSON.stringify(vera.users));
      ok(Object.keys(kit.users).join() === 'kit' && kit.data.kit.xp === 2 && !kit.session.me.teacher && !kit.session.me.allowed && !kit.session.me.picks, 'somebody who was in a class is still bound to it: ' + JSON.stringify(kit.session.me));
      ok(![vera, kit, await see(m)].some(x => /"(was|classes|invite)":|abcd2345|Cousins/.test(JSON.stringify(x))), 'something about an old class is sent to a browser');
      ok((await v.post('/api/teacher/password', { student: 'kit', password: 'hacked1' })).status === 404 && (await v.post('/api/teacher/delete', { student: 'kit' })).status === 404, 'somebody who was a teacher can still change another profile');
      ok((await browser(true).post('/api/join', { invite: 'abcd2345', first: 'New', username: 'newkid', password: 'new-secret' })).status === 404 && !read().users.newkid && (await browser(true).get('/api/invite/abcd2345')).status === 404, 'an old invite link still works');
      ok((await k.put('/api/data/kit', { xp: 3 })).status === 200, 'Kit could not save'); const now = read();
      ok(JSON.stringify(now.users.vera.was) === JSON.stringify(taught) && JSON.stringify(now.users.kit.was) === JSON.stringify(inClass) && !('role' in now.users.vera) && !('teacher' in now.users.kit) && now.users.mum.role === 'admin' && now.data.kit.xp === 3 && now.data.vera.xp === 1, 'what was known about the class should stay in the file, unused: ' + JSON.stringify([now.users.vera, now.users.kit]));
      for (const [op, body] of [['update', { username: 'kit', role: 'teacher', teacher: 'vera', cls: 'c1' }], ['create', { first: 'Nan', username: 'nan', password: 'nan-secret', role: 'teacher' }], ['import', { csv: 'name' }], ['settings', { invites: true }]]) ok([403, 404].includes((await m.post('/api/admin/' + op, body)).status), `the home admin can still do more than reset and delete (${op})`);
      ok(!read().users.nan && !('teacher' in read().users.kit) && JSON.stringify((await see(m)).users.kit) === '{"login":"password","mailable":false}', 'the admin is told more than a username: ' + JSON.stringify((await see(m)).users.kit));
      ok((await m.post('/api/admin/reset', { username: 'kit' })).status === 409, 'without account emails, a reset by email seems to work');
      ok((await v.post('/api/me/delete', { password: 'vera-secret' })).status === 200 && !read().users.vera && read().users.kit, 'a profile that was a teacher\'s could not be deleted');
    }
  } catch (e) { ok(false, 'crashed: ' + (e.stack || e)); }
  srv.kill();
  fs.rmSync(dir, { recursive: true, force: true });
  if (failures) console.log(log.slice(-3000));
  console.log(`${checks} checks, ${failures} failure${failures === 1 ? '' : 's'}${failures ? '' : ' - all passed'}`);
  process.exit(failures ? 1 : 0);
})();
