// Checks the server control panel (manager.py): signing in, starting and stopping OpenEtude, accounts, the web
// address, HTTPS certificates, backups and restores, factory reset, CPU/memory figures, and its security.
// Run with:  node tests/manager.js      (spare ports, a throw-away folder; HTTPS checks need openssl, else skipped)
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), http = require('http'), https = require('https'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), APP = 8850, PANEL = 8851;
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function request(port, method, p, { body, headers = {}, cookie, raw, tls } = {}) {
  return new Promise(resolve => {
    const data = raw || (body == null ? null : Buffer.from(JSON.stringify(body)));
    const lib = tls ? https : http;
    const r = lib.request({ host: '127.0.0.1', port, path: p, method, agent: false, rejectUnauthorized: false,
      headers: { Host: 'localhost:' + port, ...(data ? { 'Content-Type': raw ? 'application/zip' : 'application/json', 'Content-Length': data.length } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers } }, res => {
      const chunks = []; res.on('data', d => chunks.push(d)); res.on('end', () => { const buf = Buffer.concat(chunks); let json = null; try { json = JSON.parse(buf.toString()); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json, buf, headers: res.headers }); });
    });
    r.on('error', e => resolve({ status: 0, error: e.message })); if (data) r.write(data); r.end();
  });
}
// the panel, as a signed-in browser
function panel() {
  let cookie = '';
  const go = async (method, p, opts = {}) => {
    const r = await request(PANEL, method, p, { ...opts, cookie, headers: { 'X-Music-Tutor': '1', ...(opts.headers || {}) } });
    const set = (r.headers && r.headers['set-cookie']) || [];
    set.forEach(c => { const kv = c.split(';')[0]; cookie = kv.endsWith('=') ? '' : kv; });
    return r;
  };
  return { get: p => go('GET', p), post: (p, body) => go('POST', p, { body: body || {} }), del: p => go('DELETE', p), raw: (p, buf) => go('POST', p, { raw: buf }), cookie: () => cookie };
}
const app = (p, opts) => request(APP, 'GET', p, opts);
const zipOf = files => spawnSync(PYTHON, [...PYARGS, '-c', 'import io,json,sys,zipfile\nb=io.BytesIO()\nz=zipfile.ZipFile(b,"w")\nfor k,v in json.load(sys.stdin).items(): z.writestr(k,v)\nz.close()\nsys.stdout.buffer.write(b.getvalue())'], { input: JSON.stringify(files) }).stdout;

(async () => {
  console.log('Server control panel checks');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-mgr-'));
  const mgr = spawn(PYTHON, [...PYARGS, '-u', 'manager.py'], { cwd: ROOT, env: { ...process.env, MUSIC_TUTOR_DATA: tmp, PORT: String(APP), MUSIC_TUTOR_PANEL_PORT: String(PANEL) } });
  let log = ''; mgr.stdout.on('data', d => (log += d)); mgr.stderr.on('data', d => (log += d));
  const stop = code => { try { mgr.kill(); } catch (e) { /* gone */ } setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ } console.log(failures ? `${failures} failure(s) in ${checks} checks` : `all passed (${checks} checks)`); process.exit(code); }, 500); };
  try {
    for (let k = 0; k < 80 && !/set-up code:\s*\n.*\d/.test(log); k++) await sleep(100);
    const code = (log.match(/\s([0-9A-F]{4}-[0-9A-F]{4})\s*$/m) || [])[1];
    if (!ok(code && /Server control panel: http:\/\/localhost:8851/.test(log), 'the panel starts OpenEtude and prints its address and the set-up code: ' + log.slice(0, 400))) return stop(1);

    // ---- signing in, before set-up ----
    const anon = panel(), p = panel();
    let r = await anon.get('/api/session');
    ok(r.status === 200 && r.json.signed_in === false && r.json.admin === false, 'before set-up the panel says nobody is signed in and there is no admin');
    ok((await anon.get('/api/status')).status === 401 && (await anon.get('/api/accounts')).status === 401, 'nothing is shown without signing in');
    const page = await request(PANEL, 'GET', '/');
    ok(page.status === 200 && /script-src 'self'/.test(page.headers['content-security-policy']) && /frame-ancestors 'none'/.test(page.headers['content-security-policy']) && page.headers['x-frame-options'] === 'DENY', 'the panel page has a strict security policy and cannot be framed');
    ok((await request(PANEL, 'GET', '/', { headers: { Host: 'evil.test' } })).status === 403, 'the panel answers only to localhost (no DNS rebinding)');
    ok((await request(PANEL, 'POST', '/api/login', { body: { code } })).status === 403, 'changes need the X-Music-Tutor header, which other sites cannot send');
    ok((await request(PANEL, 'GET', '/manager.py')).status === 404 && (await request(PANEL, 'GET', '/../profiles.json')).status === 404, 'the panel serves only its own page');
    ok((await app('/manager.py')).status === 404 && (await app('/panel/panel.js')).status === 404 && (await app('/sysinfo.py')).status === 404, 'OpenEtude does not serve the panel\'s files');
    ok((await p.post('/api/login', { code: 'AAAA-0000' })).status === 403, 'a wrong set-up code is refused');
    r = await p.post('/api/login', { code });
    ok(r.status === 200 && /mt_panel=.+; HttpOnly; SameSite=Strict/.test((r.headers['set-cookie'] || [])[0]), 'signing in with the set-up code (before set-up) sets an HttpOnly, SameSite=Strict cookie');
    r = await p.get('/api/status');
    ok(r.status === 200 && r.json.server.state === 'running' && r.json.server.answering && r.json.setup.done === false && r.json.setup.code === code, 'the status shows OpenEtude running and the set-up code');

    // ---- set up OpenEtude, then sign in as the admin ----
    const roster = 'name,email,role,teacher,class,username,password\nTess,tess@school.test,teacher,,,tess,tesspw1\nSam,sam@school.test,student,tess,Year 5,,\nLee,,student,tess,Year 5,lee,leepw12';
    r = await request(APP, 'POST', '/api/setup', { headers: { 'X-Music-Tutor': '1' }, body: { code, admin: { first: 'Pat', username: 'boss', password: 'bosspass1' }, settings: { school: { name: 'Riverside' } }, roster } });
    ok(r.status === 200, 'OpenEtude is set up through its own page');
    ok((await p.get('/api/status')).status === 401, 'once set up, the set-up code session ends');
    ok((await p.post('/api/login', { username: 'tess', password: 'tesspw1' })).status === 403, 'a teacher cannot sign in to the panel');
    ok((await p.post('/api/login', { username: 'boss', password: 'bosspass1' })).status === 200, 'the admin signs in to the panel');

    // ---- accounts, through OpenEtude's own admin rules ----
    r = await p.get('/api/accounts');
    ok(r.status === 200 && r.json.users.tess.role === 'teacher' && r.json.users.sam.login === 'sso' && !JSON.stringify(r.json).includes('"hash"'), 'the panel lists accounts (without password hashes)');
    r = await p.post('/api/accounts/create', { first: 'Ann', username: 'ann', password: 'annpw12', role: 'teacher' });
    ok(r.status === 200 && r.json.username === 'ann', 'the panel adds a teacher');
    ok((await p.post('/api/accounts/update', { username: 'lee', role: 'teacher' })).status === 200 && (await p.get('/api/accounts')).json.users.lee.role === 'teacher', 'the panel changes a role');
    ok((await p.post('/api/accounts/password', { username: 'ann', password: 'newpw12' })).status === 200, 'the panel resets a password');
    ok((await p.post('/api/accounts/update', { username: 'boss', role: 'teacher' })).status === 403, 'the admin account cannot be changed into something else (OpenEtude\'s own rule)');
    ok((await p.post('/api/accounts/delete', { username: 'ann' })).status === 200 && !(await p.get('/api/accounts')).json.users.ann, 'the panel deletes an account');
    r = await p.post('/api/accounts/import', { csv: 'name,email,role\nRay,ray@school.test,student' });
    ok(r.status === 200 && r.json.result.created.length === 1, 'the panel imports a roster');
    ok((await p.post('/api/accounts/hack', {})).status === 404, 'only the known account requests are passed on');
    // with single sign-on set up, no password resets for teachers and students
    const login = await request(APP, 'POST', '/api/login', { headers: { 'X-Music-Tutor': '1' }, body: { username: 'boss', password: 'bosspass1' } });
    let adminCookie = (login.headers['set-cookie'] || [])[0].split(';')[0];
    const sso = { providers: [{ kind: 'oidc', name: 'School', issuer: 'https://idp.school.test', client_id: 'x', client_secret: 'y' }] };
    ok((await request(APP, 'POST', '/api/admin/settings', { headers: { 'X-Music-Tutor': '1' }, cookie: adminCookie, body: sso })).status === 200, '(single sign-on is set up)');
    r = await p.get('/api/accounts');
    ok(r.json.sso === true, 'the panel knows single sign-on is set up');
    ok((await p.post('/api/accounts/password', { username: 'tess', password: 'newpw12' })).status === 403, 'with single sign-on, the panel cannot reset a teacher\'s or student\'s password');
    // changing the admin password signs the admin out everywhere else: in OpenEtude and in the panel
    const signIn = async password => (((await request(APP, 'POST', '/api/login', { headers: { 'X-Music-Tutor': '1' }, body: { username: 'boss', password } })).headers['set-cookie'] || [''])[0].split(';')[0]);
    const isAdmin = async cookie => (await request(APP, 'GET', '/api/admin/settings', { cookie })).status === 200;
    const p2 = panel();
    ok((await p2.post('/api/login', { username: 'boss', password: 'bosspass1' })).status === 200 && await isAdmin(adminCookie), '(the admin is also signed in to OpenEtude, and to the panel in another browser)');
    ok((await p.post('/api/accounts/password', { username: 'boss', password: 'x' })).status !== 200 && (await p2.get('/api/status')).status === 200 && await isAdmin(adminCookie), 'a refused password change signs nobody out');
    ok((await p.post('/api/accounts/password', { username: 'boss', password: 'bosspass2' })).status === 200, '... but the admin account\'s own password can still be changed');
    ok(!(await isAdmin(adminCookie)), 'changing the admin password in the panel ends the admin\'s sign-ins to OpenEtude');
    ok((await p2.get('/api/status')).status === 401 && (await p.get('/api/status')).status === 200, '... and other sign-ins to the panel, but not the one that changed it');
    ok((await p2.post('/api/login', { username: 'boss', password: 'bosspass1' })).status === 403 && (await p2.post('/api/login', { username: 'boss', password: 'bosspass2' })).status === 200, '... which need the new password');
    const c1 = await signIn('bosspass2'), c2 = await signIn('bosspass2');
    r = await request(APP, 'POST', '/api/admin/password', { headers: { 'X-Music-Tutor': '1' }, cookie: c1, body: { username: 'boss', password: 'bosspass1' } });
    adminCookie = ((r.headers['set-cookie'] || [''])[0]).split(';')[0];
    ok(r.status === 200 && adminCookie && adminCookie !== c1 && await isAdmin(adminCookie) && !(await isAdmin(c1)) && !(await isAdmin(c2)), 'changing it on the admin page ends every earlier sign-in and gives that browser a new one');
    ok((await p.get('/api/status')).status === 401 && (await p2.get('/api/status')).status === 401 && (await p.post('/api/login', { username: 'boss', password: 'bosspass1' })).status === 200, '... and the panel\'s sign-ins');
    ok((await request(APP, 'POST', '/api/admin/settings', { headers: { 'X-Music-Tutor': '1' }, cookie: adminCookie, body: { providers: [] } })).status === 200 && (await p.get('/api/accounts')).json.sso === false, '(single sign-on is switched off again)');
    ok((await request(APP, 'GET', '/api/admin/settings', { headers: { 'X-Music-Tutor-Manager': 'guess' } })).status === 401, 'a wrong manager key gets nothing from OpenEtude');

    // ---- start, stop, restart ----
    const pid1 = (await p.get('/api/status')).json.server.pid;
    r = await p.post('/api/server', { action: 'stop' });
    ok(r.json.server.state === 'stopped' && (await app('/api/store')).status === 0, 'stop: OpenEtude stops answering');
    await sleep(2500);
    ok((await p.get('/api/status')).json.server.state === 'stopped', '... and stays stopped (not restarted automatically)');
    r = await p.post('/api/server', { action: 'start' });
    ok(r.json.server.state === 'running' && (await app('/api/store')).status === 200, 'start: OpenEtude answers again');
    r = await p.post('/api/server', { action: 'restart' });
    ok(r.json.server.pid && r.json.server.pid !== pid1 && r.json.server.answering, 'restart: a new OpenEtude process, answering');
    ok((await p.post('/api/server', { action: 'explode' })).status === 400, 'unknown actions are refused');
    process.kill(r.json.server.pid, 'SIGKILL');                       // it crashes
    let back = false;
    for (let k = 0; k < 40 && !back; k++) { await sleep(250); const s = (await p.get('/api/status')).json.server; back = s.state === 'running' && s.answering && s.pid !== r.json.server.pid; }
    ok(back && (await p.get('/api/status')).json.server.restarts === 1, 'if OpenEtude crashes, the panel starts it again');
    r = await p.get('/api/log?lines=50');
    ok(r.status === 200 && r.json.lines.some(l => /stopped unexpectedly/.test(l)), 'the log shows what happened');

    // ---- web address ----
    ok((await p.post('/api/config', { hosts: 'music.school.test', access: 'network', base_url: 'https://music.school.test' })).status === 200, 'the panel saves the web address and opens OpenEtude to other computers');
    await sleep(300);
    ok((await app('/api/store', { headers: { Host: 'music.school.test' } })).status === 200 && (await app('/api/store', { headers: { Host: 'evil.test' } })).status === 403, 'OpenEtude (restarted) answers to the new name, and still not to others');
    r = await request(APP, 'GET', '/api/admin/settings', { headers: { 'X-Music-Tutor-Manager': 'x' } });
    const st = (await p.get('/api/status')).json;
    ok(st.config.base_url === 'https://music.school.test' && st.config.listen === '0.0.0.0' && st.server.urls.includes('http://music.school.test/'), 'the web address is saved in OpenEtude\'s own sign-in settings too');
    ok((await p.post('/api/config', { hosts: 'not a name!' })).status === 400, 'a malformed web address name is refused');
    ok((await p.post('/api/config', { port: PANEL })).status === 400, 'OpenEtude cannot be given the panel\'s own port');
    ok((await p.post('/api/config', { panel_remote: true })).status === 400, 'the panel cannot be opened to other computers without HTTPS');

    // ---- HTTPS certificate ----
    const certDir = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-cert-'));
    const mk = (name, cn) => spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '30', '-subj', '/CN=' + cn, '-addext', 'subjectAltName=DNS:' + cn, '-keyout', path.join(certDir, name + '.key'), '-out', path.join(certDir, name + '.pem')], { encoding: 'utf8' });
    if (mk('a', 'music.school.test').status === 0 && mk('b', 'other.test').status === 0) {
      const read = f => fs.readFileSync(path.join(certDir, f), 'utf8');
      ok((await p.post('/api/tls', { cert: read('a.pem'), key: read('b.key') })).status === 400, 'a key that doesn\'t belong to the certificate is refused');
      ok((await p.post('/api/tls', { cert: 'hello', key: read('a.key') })).status === 400, 'something that isn\'t a PEM certificate is refused');
      r = await p.post('/api/tls', { cert: read('a.pem'), key: read('a.key') });
      ok(r.status === 200 && r.json.tls.names.includes('music.school.test') && r.json.tls.days_left >= 28 && r.json.tls.self_signed === true && r.json.config.tls, 'the certificate is accepted, with its names, expiry and self-signed status shown');
      await sleep(400);
      const h = await request(APP, 'GET', '/api/store', { tls: true, headers: { Host: 'music.school.test' } });
      ok(h.status === 200, 'OpenEtude now answers over HTTPS');
      ok((await app('/api/store')).status !== 200, '... and no longer over plain HTTP');
      ok(!fs.readdirSync(path.join(tmp, 'tls')).some(f => f.endsWith('.new')) && (process.platform === 'win32' || (fs.statSync(path.join(tmp, 'tls', 'key.pem')).mode & 0o077) === 0), 'the private key is stored readable by the owner only');
      ok((await p.del('/api/tls')).status === 200 && (await app('/api/store')).status === 200, 'removing the certificate goes back to plain HTTP');
    } else console.log('  (openssl not found: HTTPS checks skipped)');

    // ---- backups and restores ----
    // (In a school everybody's progress has a file of its own, in progress/. A backup has everything in one file again.)
    const boss = await signIn('bosspass1'), save = xp => request(APP, 'PUT', '/api/data/boss', { headers: { 'X-Music-Tutor': '1' }, cookie: boss, body: { xp } }), mine = path.join(tmp, 'progress', 's-boss.json'), saved = () => JSON.parse(fs.readFileSync(mine, 'utf8')).data.xp;
    const inZip = (zip, f) => JSON.parse(spawnSync(PYTHON, [...PYARGS, '-c', `import io,sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())).read("${f}"))`], { input: zip }).stdout.toString());
    ok((await save(41)).status === 200 && saved() === 41 && !/"xp"/.test(fs.readFileSync(path.join(tmp, 'profiles.json'), 'utf8')), '(somebody\'s progress is saved, in a file of its own)');
    r = await p.get('/api/backup');
    const backup = r.buf, inside = inZip(backup, 'profiles.json');
    ok(inside.data.boss.xp === 41 && inside.users.ray && inside.users.boss.hash && !inside.files && !inZip(backup, 'music-tutor-backup.json').left_out.length, 'the backup holds the accounts and everybody\'s progress: ' + JSON.stringify(inside.data));
    await save(42);
    ok(r.status === 200 && r.headers['content-type'] === 'application/zip' && /attachment; filename="openetude-backup-/.test(r.headers['content-disposition']) && backup.slice(0, 2).toString() === 'PK', 'the panel downloads a backup zip');
    const names = spawnSync(PYTHON, [...PYARGS, '-c', 'import io,sys,zipfile;print(",".join(sorted(zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())).namelist())))'], { input: backup }).stdout.toString().trim();
    ok(/profiles\.json/.test(names) && /classroom-settings\.json/.test(names) && /server-config\.json/.test(names) && !/sessions\.json/.test(names), 'the backup holds profiles, settings and configuration, not the sign-in sessions: ' + names);
    ok((await p.post('/api/accounts/delete', { username: 'ray' })).status === 200, '(an account is deleted after the backup)');
    const p4 = panel(); await p4.post('/api/login', { username: 'boss', password: 'bosspass1' });
    ok((await p.post('/api/accounts/password', { username: 'boss', password: 'bosspass3' })).status === 200, '(the admin password is changed after the backup)');
    const p3 = panel(); await p3.post('/api/login', { username: 'boss', password: 'bosspass3' });
    r = await p.raw('/api/restore', backup);
    ok(r.status === 200 && /before-restore/.test(r.json.restore_point), 'the backup is restored, after a restore point is made');
    ok((await p.get('/api/accounts')).json.users.ray, 'the deleted account is back');
    ok(saved() === 41 && JSON.parse(fs.readFileSync(path.join(tmp, 'profiles.json'), 'utf8')).data === 'progress/', 'progress is as it was in the backup, in a file of its own again');
    const good = fs.readFileSync(mine); fs.writeFileSync(mine, '{"user":"bo'); r = await p.get('/api/backup');
    ok(r.status === 200 && inZip(r.buf, 'music-tutor-backup.json').left_out.join() === 'boss' && !inZip(r.buf, 'profiles.json').data.boss && inZip(r.buf, 'profiles.json').missing.join() === 'boss' && inZip(r.buf, 'profiles.json').users.boss, 'a damaged file doesn\'t prevent a backup, which says what it lacks');
    const without = r.buf; fs.writeFileSync(mine, JSON.stringify({ ...JSON.parse(good), user: 'ray' })); r = await p.get('/api/backup'); ok(!inZip(r.buf, 'profiles.json').data.boss, 'a file that belongs to somebody else is taken into the backup');
    fs.writeFileSync(mine, good); ok((await p.raw('/api/restore', without)).status === 200 && saved() === 41 && (await app('/api/store')).status === 200, 'a backup made without somebody\'s progress leaves theirs as it is');
    ok((await p.raw('/api/restore', zipOf({ 'profiles.json': '{"users":{"boss":{}},"data":"progress/","files":["boss"]}' }))).status === 400 && saved() === 41, 'accounts without the progress that belongs to them are no backup');
    ok((await p4.get('/api/status')).status === 401, 'a panel sign-in ended by a new password stays ended when a restore brings the old password back');
    ok((await p3.get('/api/status')).status === 401 && (await p3.post('/api/login', { username: 'boss', password: 'bosspass1' })).status === 200, 'a restore that brings back an earlier admin password ends the panel sign-ins made with the other one, except the one restoring');
    // a request still arriving when its sign-in ends is refused
    const slow = panel(); await slow.post('/api/login', { username: 'boss', password: 'bosspass1' });
    const late = await new Promise((done, bad) => {
      const text = JSON.stringify({ username: 'boss', password: 'stolen12' });
      const q = http.request({ host: '127.0.0.1', port: PANEL, method: 'POST', path: '/api/accounts/password', headers: { Host: 'localhost:' + PANEL, 'X-Music-Tutor': '1', Cookie: slow.cookie(), 'Content-Type': 'application/json', 'Content-Length': text.length } }, res => { res.resume(); done(res.statusCode); });
      q.on('error', bad); q.flushHeaders();
      sleep(300).then(() => p.post('/api/accounts/password', { username: 'boss', password: 'bosspass4' })).then(() => q.end(text));
    });
    ok(late === 401 && (await panel().post('/api/login', { username: 'boss', password: 'bosspass4' })).status === 200 && (await p.get('/api/status')).status === 200, 'a password change still arriving when its sign-in is ended is refused (status ' + late + ')');
    r = await p.raw('/api/restore', zipOf({ 'profiles.json': '{"users":{},"data":{}}' }));
    ok(r.status !== 200 || (await p.get('/api/status')).status === 200, 'restoring a backup without an admin account does not lock out the one restoring it');
    ok((await p.raw('/api/restore', backup)).status === 200 && (await p.get('/api/status')).status === 200, '(the backup is restored again)');
    ok((await p.raw('/api/restore', Buffer.from('not a zip'))).status === 400, 'a file that isn\'t a zip is refused');
    { const bad = Buffer.from(backup), at = bad.indexOf('profiles.json') + 60, was = fs.readFileSync(path.join(tmp, 'profiles.json'), 'utf8'); for (let k = 0; k < 40; k++) bad[at + k] ^= 0x5a; r = await p.raw('/api/restore', bad);
      ok(r.status === 400 && /damaged/.test(r.json.error) && fs.readFileSync(path.join(tmp, 'profiles.json'), 'utf8') === was && saved() === 41 && (await app('/api/store')).status === 200, 'a backup that was damaged on the way is refused before anything is replaced: ' + r.status + ' ' + JSON.stringify(r.json)); }
    ok((await p.raw('/api/restore', zipOf({ '../evil.py': 'x', 'profiles.json': '{"users":{}}' }))).status === 400, 'a backup holding unexpected files (or paths outside the folder) is refused');
    ok((await p.raw('/api/restore', zipOf({ 'profiles.json': 'nonsense' }))).status === 400, 'a backup without readable profiles is refused');
    r = await p.get('/api/backups');
    ok(r.status === 200 && r.json.points.length >= 1 && r.json.daily.length >= 1, 'the panel lists the daily copies and restore points');
    ok((await p.post('/api/backups/restore', { kind: 'daily', name: r.json.daily[0].name })).status === 200 && (await app('/api/store')).status === 200, 'the panel rolls back to a daily copy, and OpenEtude comes back');
    ok((await p.post('/api/backups/restore', { kind: 'point', name: '../../x.zip' })).status === 404, 'only real restore points can be restored');

    // ---- figures ----
    await sleep(5500);
    const m = (await p.get('/api/status')).json;
    ok(m.metrics.now.proc_rss > 1e6 && m.metrics.now.mem_total > m.metrics.now.mem_avail && m.metrics.history.length >= 2 && m.data.disk.free > 0, 'CPU, memory and disk figures are reported: ' + JSON.stringify(m.metrics.now));
    ok(m.counts.teachers >= 1 && m.counts.students >= 1, 'the status counts teachers and students');

    // ---- factory reset ----
    ok((await p.post('/api/factory-reset', { confirm: 'yes' })).status === 400, 'a factory reset needs RESET typed');
    r = await p.post('/api/factory-reset', { confirm: 'RESET' });
    ok(r.status === 200 && /before-factory-reset/.test(r.json.restore_point), 'factory reset, after a restore point');
    ok(!fs.existsSync(path.join(tmp, 'progress')), 'nobody\'s progress is left after a factory reset');
    r = await p.get('/api/status');
    ok(r.status === 401, 'the reset signs the panel out (the admin account is gone)');
    const s2 = await anon.get('/api/session');
    ok(s2.json.setup_done === false && s2.json.admin === false, 'OpenEtude is back to set-up');
    const newCode = JSON.parse(fs.readFileSync(path.join(tmp, 'classroom-settings.json'), 'utf8')).setup_code;
    ok(newCode && newCode !== code && (await p.post('/api/login', { code: newCode })).status === 200, 'with a new set-up code, which signs in to the panel');
    ok(JSON.parse(fs.readFileSync(path.join(tmp, 'server-config.json'), 'utf8')).hosts[0] === 'music.school.test', 'the web address survives a factory reset');

    // ---- guessing ----
    let last = 0;
    for (let k = 0; k < 9; k++) last = (await anon.post('/api/login', { code: 'ZZZZ-000' + k })).status;
    ok(last === 429, 'repeated wrong sign-ins are slowed down (status ' + last + ')');

    // ---- stopping the panel stops OpenEtude ----
    mgr.kill('SIGTERM');
    await sleep(2500);
    ok((await app('/api/store')).status === 0, 'stopping the panel stops OpenEtude too');
    try { fs.rmSync(certDir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
    stop(failures ? 1 : 0);
  } catch (e) { ok(false, 'the checks crashed: ' + (e.stack || e) + '\n' + log.slice(-1500)); stop(1); }
})();
