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
