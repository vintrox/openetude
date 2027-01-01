// Checks what the installed home app runs (tools/home-app/openetude-home.py: the Windows installer's items and the Mac app): it starts
// OpenEtude once however often it is asked, finds a free port, says what went wrong, and stops without leaving anything running. Also the
// certificate for phones and tablets at home, for a computer that has no openssl, such as an ordinary Windows PC.
// Run with:  node tests/home-app.js      (spare ports and throw-away folders)
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), http = require('http'), https = require('https'), net = require('net'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8890, PANEL = 8898, WIN = process.platform === 'win32';
const [PYTHON, ...PYARGS] = WIN ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };
const sleep = ms => new Promise(r => setTimeout(r, ms)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-installed-')), HERE = path.join(tmp, 'program');
const run = (args, env = {}, cwd = tmp) => new Promise(done => { const p = spawn(PYTHON, [...PYARGS, ...args], { cwd, env: { ...process.env, ...env } }); let out = '', err = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (err += d)); p.on('close', code => { let said = null; try { said = JSON.parse(out); } catch (e) { /* words */ } done({ code, out, err, said }); }); });
const ask = (port, method, p, body, headers = {}) => new Promise(done => {
  const data = body == null ? null : Buffer.from(JSON.stringify(body)), r = http.request({ host: '127.0.0.1', port, path: p, method, agent: false, headers: { Host: 'localhost:' + port, 'X-Music-Tutor': '1', ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}), ...headers } }, res => { let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let json = null; try { json = JSON.parse(t); } catch (e) { /* not JSON */ } done({ status: res.statusCode, json }); }); });
  r.on('error', () => done({ status: 0 })); r.setTimeout(8000, () => r.destroy()); if (data) r.write(data); r.end();
});
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return false; } }, until = async (f, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await f()) return true; return false; };
// one installed copy with a data folder of its own
const copy = (name, port = PORT, panel = PANEL) => {
  const data = path.join(tmp, name); fs.mkdirSync(data, { recursive: true }); fs.writeFileSync(path.join(data, 'server-config.json'), JSON.stringify({ port, panel_port: panel }));
  return { data, conf: () => JSON.parse(fs.readFileSync(path.join(data, 'server-config.json'), 'utf8')), do: (...a) => run([path.join(HERE, 'openetude-home.py'), ...a], { MUSIC_TUTOR_DATA: data, MUSIC_TUTOR_HOSTS: 'music.example.org', PORT: '8790' }), status: async () => (await ask(panel, 'GET', '/api/status')).json };
};

(async () => {
  console.log('Installed home app checks');
  let code = 1; const all = [];
  try {
    const built = await run(['tools/build_home.py'], { MUSIC_TUTOR_DIST: path.join(tmp, 'dist') }, ROOT);
    if (!ok(built.code === 0, 'the home package builds: ' + (built.out + built.err).slice(0, 300))) throw new Error('nothing to check');
    fs.mkdirSync(HERE); fs.renameSync(path.join(tmp, 'dist', 'OpenEtude Home'), path.join(HERE, 'app')); fs.copyFileSync(path.join(ROOT, 'tools/home-app/openetude-home.py'), path.join(HERE, 'openetude-home.py'));

    const a = copy('profiles å 1'); all.push(a);                                      // (a name with a space and a letter outside ASCII, as user folders have)
    let r = await a.do('status'); ok(r.code === 0 && r.said && r.said.running === false, 'before anything: not running: ' + r.out + r.err);
    ok((await a.do('stop')).code === 0, 'stopping what doesn\'t run is no error');
    const twice = await Promise.all([a.do('start'), a.do('start'), a.do('start')]);
    ok(twice.every(x => x.code === 0 && x.said && x.said.url === `http://localhost:${PORT}/` && x.said.panel === `http://localhost:${PANEL}/`), 'three starts at once all give the address: ' + JSON.stringify(twice.map(x => x.said || x.err)));
    let s = await a.status(); const first = [s.panel_pid, s.server.pid];
    ok(s.server.answering && s.server.restarts === 0 && fs.realpathSync(s.data.folder) === fs.realpathSync(a.data), 'one copy runs, on its own profiles: ' + s.data.folder);
    ok((await ask(PORT, 'GET', '/api/store')).json.mode === 'home' && (await ask(PORT, 'GET', '/api/store', null, { Host: 'music.example.org' })).status === 403, 'it is the home edition, for this computer only, whatever settings the computer has');
    ok((await ask(PORT, 'POST', '/api/join', { first: 'Ada', username: 'ada', password: 'ada-secret' })).status === 200, 'somebody makes a profile');
    await a.do('start'); s = await a.status(); ok(s.panel_pid === first[0] && s.server.pid === first[1], 'starting again changes nothing');
    ok((await a.do('status')).said.running === true, 'its status says that it runs');
    ok(!fs.readdirSync(path.join(HERE, 'app')).includes('data') && !fs.existsSync(path.join(HERE, 'app', '__pycache__')), 'nothing is written into the program\'s own folder');

    // it was stopped in the control panel; it crashed; the panel crashed
    await ask(PANEL, 'POST', '/api/server', { action: 'stop' }); ok((await ask(PORT, 'GET', '/api/store')).status === 0, 'stopped in the panel');
    r = await a.do('start'); ok(r.code === 0 && (await ask(PORT, 'GET', '/api/store')).status === 200, 'opening it starts it again');
    s = await a.status(); process.kill(s.server.pid, 'SIGKILL'); ok(await until(async () => { const t = await a.status(); return t && t.server.answering && t.server.pid !== s.server.pid; }, 15000), 'after a crash it is started again by itself');
    if (!WIN) { s = await a.status(); process.kill(s.panel_pid, 'SIGKILL'); ok(await until(() => !alive(s.server.pid)), 'without its panel OpenEtude ends too'); r = await a.do('start'); ok(r.code === 0 && r.said.url === `http://localhost:${PORT}/`, 'and can be started again: ' + r.err); }

    // only this computer, with the app's own header, can end it
    ok((await ask(PANEL, 'POST', '/api/server', { action: 'quit' }, { 'X-Music-Tutor': '' })).status === 403 && (await ask(PANEL, 'POST', '/api/server', { action: 'quit' }, { Host: 'music.example.org' })).status === 403, 'another site can\'t end it');
    s = await a.status(); const pids = [s.panel_pid, s.server.pid];
    r = await a.do('stop'); ok(r.code === 0 && r.said.running === false && !pids.some(alive), 'after stopping nothing is left running');
    ok((await ask(PORT, 'GET', '/')).status === 0 && (await ask(PANEL, 'GET', '/')).status === 0, 'and nothing answers');

    // for how many people it is: what the installer and the Mac app were told. For one person the control panel has a private link, for their phone
    const o = copy('one person', PORT + 40, PANEL + 40); all.push(o); const store = async () => (await ask(PORT + 40, 'GET', '/api/store')).json.session, panel = async () => (await ask(PANEL + 40, 'GET', '/api/status')).json;
    r = await o.do('start'); let w = await panel(); ok(r.code === 0 && (await store()).one === 'ask' && w.one === false && w.link === '', 'nobody was asked: the first page asks'); await o.do('stop');
    r = await o.do('start', '--several'); w = await panel(); ok(r.code === 0 && o.conf().people === 'several' && !(await store()).one && w.one === false && w.link === '', 'several people, chosen while installing'); await o.do('stop');
    r = await o.do('only-here', '--one'); ok(r.code === 0 && o.conf().people === 'one' && o.conf().remote === false, 'one person, as the Windows installer writes it down'); await o.do('start');
    w = await panel(); const link = w.link; ok((await store()).one === 'open' && w.one === true && /^#\/link\/[\w-]{20,}$/.test(link) && w.counts.profiles === 0, 'one person: it opens by itself: ' + JSON.stringify([w.one, w.link]));
    r = await ask(PORT + 40, 'POST', '/api/open', {}); ok(r.status === 200 && (await panel()).counts.profiles === 1, 'and it opens');
    await o.do('stop'); await o.do('start'); ok(o.conf().people === 'one' && (await store()).one === 'open' && (await panel()).link === link, 'it is remembered, and the link with it');
    // removed (the Mac app does this) and installed again: it is new, asks once more, and what was practiced is still there
    ok((await o.do('status')).said.new === undefined, 'it runs, and is new all the same'); await ask(PORT + 40, 'GET', '/'); r = await o.do('remove');
    ok(r.code === 0 && r.said.running === false && (await ask(PORT + 40, 'GET', '/')).status === 0 && fs.existsSync(path.join(o.data, 'profiles.json')) && !fs.existsSync(path.join(o.data, 'cloudflared')) && o.conf().remote === false, 'removing it: ' + (r.err || r.out).slice(0, 200));
    r = await o.do('status'); ok(r.said.new === true && r.said.several === false, 'installed again, nobody is asked: ' + r.out);
    r = await o.do('start', '--several'); ok(!(await store()).one && (await store()).earlier === true && (await panel()).one === false && (await panel()).link === '', 'installed again for several people');
    r = await ask(PORT + 40, 'POST', '/api/join', { first: 'Ada', username: 'ada', password: 'ada-secret', earlier: true }); ok(r.status === 200 && !(await store()).earlier, 'the first account'); await o.do('remove'); r = await o.do('status'); ok(r.said.new === true && r.said.several === true, 'the question does not know that people have accounts: ' + r.out);
    // asked on the first page instead (home-accounts.json): the page and the panel both know
    fs.writeFileSync(path.join(o.data, 'profiles.json'), JSON.stringify({ users: {}, data: {} })); fs.writeFileSync(path.join(o.data, 'home-accounts.json'), JSON.stringify({ people: 'one' })); fs.writeFileSync(path.join(o.data, 'server-config.json'), JSON.stringify({ port: PORT + 40, panel_port: PANEL + 40 }));
    await o.do('start'); ok((await store()).one === 'open' && (await panel()).one === true && (await panel()).link, 'the panel does not know what was chosen on the first page');
    // and removed with everything; but never a folder that isn't OpenEtude's
    r = await o.do('remove-all'); ok(r.code === 0 && !fs.existsSync(o.data) && (await ask(PORT + 40, 'GET', '/')).status === 0, 'removing it with everything: ' + (r.err || r.out).slice(0, 200));
    const photos = path.join(tmp, 'photos'); fs.mkdirSync(photos); fs.writeFileSync(path.join(photos, 'cat.jpg'), 'x'); for (const how of ['remove', 'remove-all']) await run([path.join(HERE, 'openetude-home.py'), how], { MUSIC_TUTOR_DATA: photos }); ok(fs.readdirSync(photos).join() === 'cat.jpg', 'a folder of somebody else was changed: ' + (fs.existsSync(photos) && fs.readdirSync(photos)));

    // a port that is kept back by the system: nobody answers there, and nobody may use it
    if (!WIN) { const e = copy('kept back', PORT + 20, PANEL + 20); all.push(e); const hold = spawn(PYTHON, ['-c', `import socket,sys,time; s=socket.socket(); s.bind(('127.0.0.1',${PORT + 20})); print('held',flush=True); time.sleep(60)`]); await new Promise(r => hold.stdout.once('data', r));
      r = await e.do('start'); ok(r.code === 0 && r.said && +new URL(r.said.url).port !== PORT + 20 && e.conf().port !== PORT + 20, 'a port that nobody may use is tried all the same: ' + (r.err || r.out).slice(0, 300));
      // the panel is slow to answer, as on an old computer that has just woken up: no second copy, and no other address
      const was = r.said && r.said.url, stat = async () => (await ask(e.conf().panel_port, 'GET', '/api/status')).json; s = await stat(); process.kill(s.panel_pid, 'SIGSTOP'); setTimeout(() => process.kill(s.panel_pid, 'SIGCONT'), 6500); r = await e.do('start'); const now = await stat();
      ok(r.code === 0 && r.said.url === was && now.panel_pid === s.panel_pid && now.server.pid === s.server.pid, 'a slow answer starts a second copy: ' + JSON.stringify([was, r.said || r.err]));
      // and whoever starts one by hand on the same profiles is told
      const twin = spawnSync(PYTHON, [path.join(HERE, 'app', 'server.py'), String(PORT + 30)], { encoding: 'utf8', timeout: 30000, env: { ...process.env, MUSIC_TUTOR_DATA: e.data } }); ok(twin.status === 1 && /another copy is running/.test(twin.stderr + twin.stdout), 'two copies share the same profiles: ' + (twin.stderr + twin.stdout).slice(0, 300)); await e.do('stop'); hold.kill(); }

    // another program has the port: it moves, and stays there
    const other = net.createServer(c => c.end()).listen(PORT, '127.0.0.1'); await sleep(200);
    r = await a.do('start'); const moved = r.said && +new URL(r.said.url).port;
    ok(r.code === 0 && moved && moved !== PORT && a.conf().port === moved && a.conf().panel_port === moved + 8, 'with its port taken it finds another: ' + (r.err || r.out));
    ok(moved && 'ada' in (await (async () => { const login = await ask(moved, 'POST', '/api/login', { username: 'ada', password: 'ada-secret' }); return login.status === 200 ? { ada: 1 } : {}; })()), 'the profile is still there');
    await a.do('stop'); other.close(); r = await a.do('start'); ok(r.said && +new URL(r.said.url).port === moved, 'and it stays at that address, where browsers know it'); await a.do('stop');

    // a second copy with other profiles (from the zip, say) is not taken for this one
    const b = copy('b', PORT, PANEL), c = copy('c', PORT, PANEL); all.push(b, c); await b.do('start'); r = await c.do('start');
    ok(r.code === 0 && +new URL(r.said.url).port !== PORT && (await b.status()).server.answering, 'another copy\'s profiles are left alone: ' + (r.err || r.out)); await Promise.all([b.do('stop'), c.do('stop')]);

    // it can't start: the person is told why
    const d = copy('d', 8886, 8894); all.push(d); fs.writeFileSync(path.join(d.data, 'edition.txt'), 'classroom\n'); fs.writeFileSync(path.join(d.data, 'classroom-settings.json'), '{"setup_done": true}');
    r = await d.do('start'); ok(r.code === 1 && /could not start/.test(r.err) && /belongs to the classroom edition/.test(r.err), 'it says why it can\'t start: ' + r.err.slice(0, 300));
    ok((await d.do('nonsense')).code !== 0, 'an unknown command is refused');
    // it hangs (its profiles can't be read): the person is told, and nothing is left behind
    const h = copy('h', 8886, 8894); all.push(h); fs.mkdirSync(path.join(h.data, 'profiles.json'));
    r = await run([path.join(HERE, 'openetude-home.py'), 'start'], { MUSIC_TUTOR_DATA: h.data, OPENETUDE_WAIT: '4' }); ok(r.code === 1 && /could not start/.test(r.err), 'a start that hangs is given up: ' + (r.err || r.out).slice(0, 200));
    ok(WIN || !spawnSync('/bin/ps', ['-axww', '-o', 'command='], { encoding: 'utf8' }).stdout.split('\n').some(l => l.includes(HERE) && /manager\.py|server\.py/.test(l)), 'and leaves nothing running');

    // the certificate for phones and tablets at home, as made on a computer without openssl (tried inside this computer only)
    const made = await run(['-c', `import json, sys\nsys.path.insert(0, '.')\nimport lan_cert\nprint(json.dumps(lan_cert.make('127.0.0.1', ['family-pc.local'])))`], {}, path.join(HERE, 'app')), [cert, key] = made.said || [];
    if (ok(cert && key, 'a certificate is made: ' + made.err.slice(-300))) {
      const secure = https.createServer({ cert, key }, (q, a) => a.end('hello')).listen(0, '127.0.0.1'); await sleep(200);
      const visit = options => new Promise(done => { const q = https.get({ host: '127.0.0.1', port: secure.address().port, agent: false, ca: cert, ...options }, x => { const c = x.socket.getPeerCertificate(); x.resume(); x.on('end', () => done({ status: x.statusCode, days: (new Date(c.valid_to) - Date.now()) / 864e5 })); }); q.on('error', e => done({ status: 0, why: e.code })); q.setTimeout(8000, () => q.destroy()); });
      const [byAddress, byName, wrongName, unknown] = [await visit({}), await visit({ servername: 'family-pc.local' }), await visit({ servername: 'other.local' }), await visit({ ca: [] })];
      ok(byAddress.status === 200 && byName.status === 200 && byAddress.days > 800 && byAddress.days < 826, 'it is right for this computer\'s address and name: ' + JSON.stringify([byAddress, byName]));
      ok(wrongName.status === 0 && unknown.status === 0, 'for no other name, and only for those who accept it: ' + JSON.stringify([wrongName, unknown])); secure.close();
    }
    code = failures ? 1 : 0;
  } catch (e) { ok(false, 'the checks crashed: ' + (e.stack || e)); }
  await Promise.all(all.map(x => x.do('stop')));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  console.log(failures ? `${failures} failure(s) in ${checks} checks` : `${checks} checks, 0 failures`); process.exit(code || (failures ? 1 : 0));
})();
