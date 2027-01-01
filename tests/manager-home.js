// Checks the home copy's control panel (manager.py --home): no sign-in but this computer only, start/stop/restart,
// the port and access switches, backups, and that the school-only parts are absent.
// Run with:  node tests/manager-home.js      (spare ports and a throw-away folder; the tunnel itself isn't started)
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), APP = 8860, PANEL = 8862;
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const req = (port, method, p, { body, raw, headers = {} } = {}) => new Promise(resolve => {
  const data = raw || (body == null ? null : Buffer.from(JSON.stringify(body)));
  const r = http.request({ host: '127.0.0.1', port, path: p, method, agent: false, headers: { Host: 'localhost:' + port, ...(data ? { 'Content-Type': raw ? 'application/zip' : 'application/json', 'Content-Length': data.length } : {}), ...headers } }, res => {
    const c = []; res.on('data', d => c.push(d)); res.on('end', () => { const buf = Buffer.concat(c); let json = null; try { json = JSON.parse(buf); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json, buf, headers: res.headers }); });
  });
  r.on('error', e => resolve({ status: 0, error: e.message })); if (data) r.write(data); r.end();
});
const H = { 'X-Music-Tutor': '1' };
const panel = { get: p => req(PANEL, 'GET', p), post: (p, body) => req(PANEL, 'POST', p, { body: body || {}, headers: H }), raw: (p, buf) => req(PANEL, 'POST', p, { raw: buf, headers: H }) };

(async () => {
  console.log('Home control panel checks');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-home-'));
  fs.writeFileSync(path.join(tmp, 'profiles.json'), JSON.stringify({ users: { ada: { first: 'Ada' }, bo: { first: 'Bo' } }, data: { ada: { log: { [new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)]: 600 } } } }));
  let mgr = spawn(PYTHON, [...PYARGS, '-u', 'manager.py', '--home'], { cwd: ROOT, env: { ...process.env, MUSIC_TUTOR_DATA: tmp, PORT: String(APP), MUSIC_TUTOR_PANEL_PORT: String(PANEL), MUSIC_TUTOR_CLOUDFLARED: path.join(tmp, 'not-there') } });
  let log = ''; mgr.stdout.on('data', d => (log += d)); mgr.stderr.on('data', d => (log += d));
  const stop = code => { try { mgr.kill(); } catch (e) { /* gone */ } setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ } console.log(failures ? `${failures} failure(s) in ${checks} checks` : `all passed (${checks} checks)`); process.exit(code); }, 500); };
  try {
    for (let k = 0; k < 60 && !/is running at/.test(log); k++) await sleep(100);
    ok(/Server control panel: http:\/\/localhost:8862\/\s+\(this computer only\)/.test(log) && !/classroom/.test(log), 'the home panel starts the home copy (not the classroom one): ' + log.slice(0, 300));
    let r = await panel.get('/api/session');
    ok(r.json.signed_in === true && r.json.mode === 'home', 'no sign-in is needed on this computer');
    ok((await req(PANEL, 'GET', '/api/status', { headers: { Host: 'music.school.test' } })).status === 403 && (await req(PANEL, 'GET', '/', { headers: { Host: '192.168.1.5:8862' } })).status === 403, 'it answers to localhost only, whatever name is used');
    ok((await req(PANEL, 'POST', '/api/server', { body: { action: 'stop' } })).status === 403, 'changes still need the X-Music-Tutor header (other sites can\'t send it)');
    r = await panel.get('/api/status');
    ok(r.json.mode === 'home' && r.json.server.answering && r.json.counts.profiles === 2 && r.json.counts.active_week === 1 && r.json.config.remote === false, 'the status shows the home copy running, with 2 profiles, 1 practised this week');
    ok((await req(APP, 'GET', '/api/store')).json.mode === 'home', 'OpenEtude runs as the home copy');
    for (const p of ['/api/accounts', '/api/tls', '/api/factory-reset']) ok((await panel.post(p, {})).status === 404 || (await panel.get(p)).status === 404, `${p} isn't part of the home panel`);
    r = await panel.post('/api/server', { action: 'restart' });
    ok(r.json.server.answering, 'restart works');
    r = await panel.post('/api/config', { port: APP + 3 });
    ok(r.status === 200 && r.json.config.port === APP + 3 && (await req(APP + 3, 'GET', '/api/store')).status === 200 && (await req(APP, 'GET', '/api/store')).status === 0, 'changing the port restarts OpenEtude on the new port');
    ok((await panel.post('/api/config', { port: PANEL - 1 })).status === 400, 'a port that would clash with the panel is refused');
    // from anywhere, on a computer without the tunnel's program (MUSIC_TUTOR_CLOUDFLARED above names one that isn't there): it says so instead of waiting for ever
    ok(r.json.access.trouble === null && r.json.access.getting === null, 'the tunnel\'s program is missed before anybody asked for the tunnel');
    const t0 = Date.now(); r = await panel.post('/api/config', { remote: true }); for (let k = 0; k < 50 && !r.json.access.trouble; k++) { await sleep(100); r = await panel.get('/api/status'); }
    ok(r.status === 200 && r.json.config.remote === true && /MUSIC_TUTOR_CLOUDFLARED/.test(r.json.access.trouble) && r.json.access.remote === null && r.json.server.answering && Date.now() - t0 < 15000, 'the panel does not say why there is no address: ' + JSON.stringify(r.json.access));
    r = await panel.post('/api/config', { remote: false }); ok(r.json.access.trouble === null, 'and it is forgotten again');
    ok(JSON.parse(fs.readFileSync(path.join(tmp, 'server-config.json'), 'utf8')).port === APP + 3, 'the choice is remembered');
    r = await panel.get('/api/backup');
    ok(r.status === 200 && r.buf.slice(0, 2).toString() === 'PK', 'a backup downloads');
    fs.writeFileSync(path.join(tmp, 'profiles.json'), JSON.stringify({ users: {}, data: {} }));
    ok((await panel.raw('/api/restore', r.buf)).status === 200 && Object.keys(JSON.parse(fs.readFileSync(path.join(tmp, 'profiles.json'), 'utf8')).users).length === 2, 'and restores');
    r = await panel.post('/api/server', { action: 'stop' });
    ok(r.json.server.state === 'stopped', 'stop works');
    ok(r.json.one === false && r.json.link === '', 'two people, and it has a private link');
    // for one person: a private link instead of accounts. A new one ends the old one; a backup holds none, and does not change for how many people a copy is
    const conf = () => JSON.parse(fs.readFileSync(path.join(tmp, 'server-config.json'), 'utf8')), put = (f, x) => fs.writeFileSync(path.join(tmp, f), JSON.stringify(x));
    const again = async people => { const ended = new Promise(r => mgr.once('exit', r)); mgr.kill('SIGTERM'); await ended; put('server-config.json', { ...conf(), port: APP, people }); mgr = spawn(PYTHON, [...PYARGS, '-u', 'manager.py', '--home'], { cwd: ROOT, env: { ...process.env, MUSIC_TUTOR_DATA: tmp, PORT: String(APP), MUSIC_TUTOR_PANEL_PORT: String(PANEL), MUSIC_TUTOR_CLOUDFLARED: path.join(tmp, 'not-there') } }); log = ''; mgr.stdout.on('data', d => (log += d)); mgr.stderr.on('data', d => (log += d)); for (let k = 0; k < 80 && !/is running at/.test(log); k++) await sleep(100); };
    const open = link => req(APP, 'POST', '/api/open', { body: { link: String(link).slice(7) }, headers: { ...H, Host: '127.0.0.1:' + APP, 'X-Forwarded-For': '203.0.113.9' } });
    put('profiles.json', { users: { me: { first: '', open: true } }, data: { me: { xp: 5 } } }); await again('one'); r = await panel.get('/api/status'); const first = r.json.link;
    ok(r.json.one === true && /^#\/link\/[\w-]{20,}$/.test(first) && conf().link === first.slice(7) && (await open(first)).status === 200 && (await open('#/link/')).status === 403, 'one person has no private link that works: ' + JSON.stringify([r.json.one, first]));
    const pid = r.json.server.pid; r = await panel.post('/api/config', { new_link: true });
    ok(r.status === 200 && r.json.link !== first && /^#\/link\/[\w-]{20,}$/.test(r.json.link) && r.json.server.pid !== pid && r.json.server.answering && (await open(first)).status === 403 && (await open(r.json.link)).status === 200, 'a new link: ' + JSON.stringify([r.status, first === r.json.link]));
    ok((await req(PANEL, 'POST', '/api/config', { body: { new_link: true } })).status === 403, 'another website can make a new link');
    const copy = (await panel.get('/api/backup')).buf, zip = path.join(tmp, 'b.zip'); fs.writeFileSync(zip, copy); const inside = spawnSync(PYTHON, [...PYARGS, '-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print({n: z.read(n) for n in z.namelist()})', zip], { encoding: 'utf8' }).stdout; fs.rmSync(zip);
    ok(/"people": "one"/.test(inside) && !/"link"/.test(inside) && !inside.includes(conf().link), 'a backup holds the private link: ' + inside.slice(0, 400));
    const kept = conf().link; await again('several'); ok((await panel.raw('/api/restore', copy)).status === 200, 'the backup of one person can\'t be put into a copy for several'); r = await panel.get('/api/status');
    ok(conf().people === 'several' && conf().link === kept && r.json.one === false && r.json.link === '' && (await open('#/link/' + kept)).status === 403, 'a backup of one person makes a copy for several people one for one person: ' + JSON.stringify([conf().people, r.json.one]));
    const mine = (await req(APP, 'GET', '/api/store')).json.session; ok(mine.earlier === true && !mine.one && mine.join, 'what one person practised waits for an account after that: ' + JSON.stringify(mine));
    mgr.kill('SIGTERM');
    await sleep(1500);
    stop(failures ? 1 : 0);
  } catch (e) { ok(false, 'the checks crashed: ' + (e.stack || e) + '\n' + log.slice(-1200)); stop(1); }
})();
