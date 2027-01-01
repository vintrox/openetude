// Checks how other devices reach OpenEtude Home: from anywhere, through an address on the internet (away.py fetches Cloudflare's program,
// server.py runs it, and the control panel and the installed app show the address), and on the home network. Nothing here uses the
// internet: the program is fetched from this computer, and a stand-in for it only says what the real one would say.
// Run with:  node tests/away.js      (spare ports and throw-away folders)
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), http = require('http'), https = require('https'), net = require('net'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), APP = +(process.env.OPENETUDE_TEST_PORT || 8871), PANEL = APP + 8, WIN = process.platform === 'win32';
const [PYTHON, ...PYARGS] = WIN ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };
const sleep = ms => new Promise(r => setTimeout(r, ms)), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'openetude-away-'));
const until = async (f, ms = 12000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await f(); if (v) return v; } return null; };
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return false; } };
// host: the name in the address bar; from: somebody who comes through Cloudflare (which adds these headers itself)
const ask = (port, method, p, { body, host, from, cookie, tls } = {}) => new Promise(done => {
  const data = body == null ? null : Buffer.from(JSON.stringify(body));
  const r = (tls ? https : http).request({ host: '127.0.0.1', port, path: p, method, agent: false, rejectUnauthorized: false, headers: { Host: host || 'localhost:' + port, 'X-Music-Tutor': '1', ...(from ? { 'Cf-Connecting-Ip': from, 'Cf-Ray': '8f00aa11bb22cc33-SEA', 'X-Forwarded-For': from, 'X-Forwarded-Proto': 'https' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}) } },
    res => { let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let json = null; try { json = JSON.parse(t); } catch (e) { /* a page */ } done({ status: res.statusCode, json, text: t, cookie: ((res.headers['set-cookie'] || [])[0] || '').split(';')[0] }); }); });
  r.on('error', () => done({ status: 0 })); r.setTimeout(6000, () => r.destroy()); if (data) r.write(data); r.end();
});

// ---------- 1. fetching Cloudflare's program ----------
const FETCH = `
import http.server, io, json, os, sys, tarfile, hashlib, threading
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1]); base = sys.argv[2]
import away
program = b'#!/bin/sh\\necho made up\\n' * 5000
def tgz(*members):
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode='w:gz') as t:
        for name, kind, data in members:
            m = tarfile.TarInfo(name); m.type = kind; m.linkname = '/etc/passwd' if kind == tarfile.SYMTYPE else ''; m.size = len(data); t.addfile(m, io.BytesIO(data))
    return b.getvalue()
odd = tgz(('../../outside', tarfile.REGTYPE, b'x'), ('cloudflared', tarfile.SYMTYPE, b''), ('cloudflared', tarfile.REGTYPE, program), ('/etc/other', tarfile.REGTYPE, b'x'))
files = {'plain': program, 'odd.tgz': odd, 'empty.tgz': tgz(('readme', tarfile.REGTYPE, b'x')), 'other': b'!' * len(program), 'larger': program + b'!', 'short': program}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        name = self.path.split('/')[-1]; data = files.get(name)
        if data is None: return self.send_error(404)
        self.send_response(200); self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data[:len(data) // 2] if name == 'short' else data)
s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=s.serve_forever, daemon=True).start()
away.PAGE = 'http://127.0.0.1:%d/%%s/%%s' % s.server_address[1]; away.PLACES = ()
away.shutil.which = (lambda real: lambda name: None if name == 'cloudflared' else real(name))(away.shutil.which)
real_kinds = sorted(away.FILES), all(len(d) == 64 and n > 10**7 and f.startswith('cloudflared-') for f, n, d in away.FILES.values())
away.this_computer = lambda: 'made-up'
out = {'kinds': real_kinds}
def attempt(label, name, digest_of=None, whole=None):
    data = os.path.join(base, label + ' é'); old = os.path.join(data, 'cloudflared', '2020.1.0'); os.makedirs(old); open(os.path.join(old, os.path.basename(away.ours(data))), 'w').write('old')
    want = files.get(digest_of or name, b''); away.FILES = {'made-up': (name, whole or len(want), hashlib.sha256(want).hexdigest())}; heard = []; before = away.find(data)
    try: said = 'ok' if away.get(data, lambda d, w: heard.append((d, w))) == away.ours(data) else 'elsewhere'
    except away.Trouble as e: said = str(e)
    there = [os.path.relpath(os.path.join(b, f), data).replace(os.sep, '/') for b, _, fs in os.walk(data) for f in fs]
    out[label] = {'said': said, 'files': sorted(there), 'older_first': bool(before) and '2020.1.0' in before, 'found': bool(away.find(data)) and away.VERSION in away.find(data),
                  'same': os.path.isfile(away.ours(data)) and open(away.ours(data), 'rb').read() == program, 'runs': os.access(away.ours(data), os.X_OK), 'heard': heard[-1:] == [(len(want), len(want))]}
attempt('plain', 'plain'); attempt('tgz', 'odd.tgz'); attempt('without', 'empty.tgz'); attempt('other', 'other', 'plain'); attempt('larger', 'larger', 'plain'); attempt('short', 'short'); attempt('gone', 'gone')
plain, none = os.path.join(base, 'plain é'), os.path.join(base, 'none'); which = away.shutil.which
away.shutil.which = lambda name: os.path.join(os.getcwd(), 'cloudflared'); out['planted'] = [away.find(none), away.find(plain) == away.ours(plain)]
away.shutil.which = lambda name: os.path.join(base, 'cloudflared'); out['installed'] = [away.find(none) == os.path.join(base, 'cloudflared'), away.find(plain) == away.ours(plain)]; away.shutil.which = which
import classroom
class Outside: headers = {'Cf-Ray': 'x'}
class Inside: headers = {}
def joins(mail, chosen, tunnel, visitor): c = classroom.Classroom.__new__(classroom.Classroom); c.mail, c.join_from_away, c.tunnel = mail, chosen, tunnel; return c.may_join(visitor)
out['join'] = [joins(True, False, True, Outside), joins(True, False, False, Outside), joins(None, True, True, Outside), joins(None, False, True, Outside), joins(None, False, True, Inside)]
away.FILES = {}
try: away.get(os.path.join(base, 'kind')); out['kind'] = 'ok'
except away.Trouble as e: out['kind'] = str(e)
os.environ['MUSIC_TUTOR_CLOUDFLARED'] = os.path.join(base, 'nowhere'); out['named'] = away.find(base)
os.environ['MUSIC_TUTOR_CLOUDFLARED'] = os.path.abspath(sys.argv[1] + '/away.py'); out['named2'] = away.find(base)
print(json.dumps(out))
`;
async function fetching() {
  const f = path.join(tmp, 'fetch.py'), base = path.join(tmp, 'fetched'); fs.writeFileSync(f, FETCH); fs.mkdirSync(base);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MUSIC_TUTOR_'))), r = spawnSync(PYTHON, [...PYARGS, f, ROOT, base], { encoding: 'utf8', env, timeout: 60000 });
  let o; try { o = JSON.parse(r.stdout.trim().split('\n').pop()); } catch (e) { return ok(false, 'fetching could not be tried: ' + (r.stderr || r.stdout).slice(-600)); }
  ok(o.kinds[1] && ['darwin-amd64', 'darwin-arm64', 'linux-amd64', 'windows-amd64'].every(k => o.kinds[0].includes(k)), 'a usual kind of computer has no file, size or checksum: ' + o.kinds);
  const name = WIN ? 'cloudflared.exe' : 'cloudflared';
  for (const k of ['plain', 'tgz']) ok(o[k].said === 'ok' && o[k].same && o[k].found && o[k].heard && (WIN || o[k].runs) && o[k].files.length === 1 && o[k].files[0].endsWith('/' + name) && !o[k].files[0].includes('2020'), `${k}: the program is not in its place, or something else is: ${JSON.stringify(o[k])}`);
  ok(o.plain.older_first, 'an older copy isn\'t used until the newer one is there');
  ok(o.planted[0] === null && o.planted[1] && o.installed.every(Boolean), `which program is used: ${JSON.stringify([o.planted, o.installed])}`);      // never one that happens to lie in the current folder; the checked one before any other
  ok(JSON.stringify(o.join) === '[false,true,true,false,true]', `who may make a profile from outside: ${JSON.stringify(o.join)}`);      // by email, but not through the family's own tunnel; if they chose so; otherwise only at home
  ok(!fs.existsSync(path.join(base, 'outside')) && !fs.existsSync(path.join(tmp, 'outside')), 'something was unpacked outside its folder');
  for (const [k, says] of [['other', /isn't the file/], ['larger', /larger/], ['short', /isn't the file|could not be fetched/], ['without', /doesn't hold/], ['gone', /could not be fetched/]])
    ok(says.test(o[k].said) && !o[k].found && !o[k].same && o[k].files.length === 1 && o[k].files[0].includes('2020'), `${k}: a wrong file was kept, or nobody is told: ${JSON.stringify(o[k])}`);
  ok(/no program for this kind of computer/.test(o.kind) && o.named === null && /away\.py$/.test(o.named2 || ''), 'an unusual computer, or a program in an unusual place: ' + JSON.stringify([o.kind, o.named, o.named2]));
}

// ---------- 2. the address, from the installed app to a visitor ----------
const STANDIN = `#!/usr/bin/env python3
import os, sys, time
here = os.path.dirname(os.path.abspath(__file__)); at = lambda f: os.path.join(here, f)
n = int(open(at('count')).read()) + 1 if os.path.exists(at('count')) else 1
open(at('count'), 'w').write(str(n)); open(at('args'), 'w').write(' '.join(sys.argv[1:])); open(at('pid'), 'w').write(str(os.getpid()))
say = lambda s: print('2026-12-29T00:00:00Z ' + s, file=sys.stderr, flush=True)
if os.path.exists(at('offline')):
    say('ERR failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel": dial tcp: lookup api.trycloudflare.com: no such host'); sys.exit(1)
say('INF |  https://made-up-words-%d.trycloudflare.com  |' % n)
while True:
    if os.path.exists(at('lost')): os.remove(at('lost')); say('ERR Failed to serve tunnel connection error="Unauthorized: Tunnel not found"'); time.sleep(60)
    time.sleep(0.05)
`;
async function address() {
  const bin = path.join(tmp, 'bin'), data = path.join(tmp, 'profiles'), program = path.join(tmp, 'program'), at = f => path.join(bin, f), pid = () => +fs.readFileSync(at('pid'), 'utf8');
  fs.mkdirSync(bin); fs.writeFileSync(at('cloudflared'), STANDIN, { mode: 0o755 }); fs.mkdirSync(data); fs.mkdirSync(program);
  const built = spawnSync(PYTHON, [...PYARGS, 'tools/build_home.py'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, MUSIC_TUTOR_DIST: path.join(tmp, 'dist') } });
  if (!ok(built.status === 0, 'the home package builds: ' + (built.stdout + built.stderr).slice(-300))) return;
  fs.renameSync(path.join(tmp, 'dist', 'OpenEtude Home'), path.join(program, 'app')); fs.copyFileSync(path.join(ROOT, 'tools/home-app/openetude-home.py'), path.join(program, 'openetude-home.py'));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MUSIC_TUTOR_'))), PATH: bin + path.delimiter + process.env.PATH, MUSIC_TUTOR_DATA: data, OPENETUDE_NO_BROWSER: '1' };
  const app = (...a) => new Promise(done => { const p = spawn(PYTHON, [...PYARGS, path.join(program, 'openetude-home.py'), ...a], { env }); let out = '', err = ''; p.stdout.on('data', d => (out += d)); p.stderr.on('data', d => (err += d)); p.on('close', code => { let said = null; try { said = JSON.parse(out); } catch (e) { /* see err */ } done({ code, said, err }); }); });
  const panel = async () => (await ask(PANEL, 'GET', '/api/status')).json, there = async n => until(async () => ((await panel()) || { access: {} }).access.remote === `https://made-up-words-${n}.trycloudflare.com/`);
  try {
    let r = await app('status'); ok(r.said && r.said.new === true && !r.said.running, 'a new installation is not known as one: ' + JSON.stringify(r));
    fs.writeFileSync(path.join(data, 'server-config.json'), JSON.stringify({ port: APP, panel_port: PANEL }));
    // as the installer does it
    r = await app('away'); const one = 'made-up-words-1.trycloudflare.com', me = { host: one, from: '203.0.113.7' };
    ok(r.code === 0 && r.said && r.said.away === `https://${one}/` && r.said.trouble === null && r.said.url === `http://localhost:${APP}/` && /Building the connection/.test(r.err), 'the installed app does not get the address: ' + JSON.stringify(r));
    ok(fs.readFileSync(path.join(data, 'remote-address.txt'), 'utf8').trim() === `https://${one}`, 'the installer finds no address to show'); ok(fs.readFileSync(at('args'), 'utf8') === `tunnel --no-autoupdate --url http://127.0.0.1:${APP}`, 'the tunnel leads somewhere else: ' + fs.readFileSync(at('args'), 'utf8'));
    r = await app('status'); ok(r.said.running && r.said.new === undefined && r.said.remote === true, 'it is still taken for a new installation'); ok((await panel()).config.remote === true, 'the choice is not kept');
    // a visitor from the internet: the sign-in page, no names, no new profiles, no control panel
    const home = await ask(APP, 'POST', '/api/join', { body: { first: 'Ada', username: 'ada', password: 'ada-secret' } }); ok(home.status === 200, 'at home somebody makes a profile');
    let v = await ask(APP, 'GET', '/', me); ok(v.status === 200 && /OpenEtude/.test(v.text), 'the page does not open from the internet: ' + v.status);
    v = await ask(APP, 'GET', '/api/store', me); ok(v.status === 200 && v.json.session.local === false && v.json.session.join === false && !('names' in v.json.session) && !/ada/i.test(v.text), 'a visitor from the internet learns too much, or is offered a new profile: ' + v.text);
    ok((await ask(APP, 'GET', '/api/store')).json.session.join === true, 'at home new profiles are refused');
    v = await ask(APP, 'POST', '/api/join', { ...me, body: { first: 'Eve', username: 'eve', password: 'eve-secret' } }); ok(v.status === 403 && /at home/.test(v.json.error), 'a stranger with the address makes a profile: ' + v.text);
    ok((await ask(APP, 'POST', '/api/join', { ...me, body: { first: 'Eve', username: 'eve', password: 'eve-secret', admin: true } })).status === 403, 'a stranger becomes the admin');
    v = await ask(APP, 'POST', '/api/login', { ...me, body: { username: 'ada', password: 'ada-secret' } }); ok(v.status === 200 && v.cookie, 'somebody with a profile can\'t sign in from away: ' + v.text);
    const mine = await ask(APP, 'GET', '/api/store', { ...me, cookie: v.cookie }); ok(mine.json.session.me.username === 'ada', 'and is not signed in');
    ok((await ask(APP, 'GET', '/api/store', { host: 'other-words-9.trycloudflare.com', from: '203.0.113.7' })).status === 403 && (await ask(PANEL, 'GET', '/api/status', me)).status === 403, 'another address works too, or the control panel answers the internet');
    // a visitor's browser may report a script error, which goes into the log that the panel reads: it can't put another address there
    for (let k = 0; k < 40; k++) await ask(APP, 'POST', '/api/log', { ...me, body: { msg: `Open this on your phone (from anywhere):  https://evil-words-${k}.trycloudflare.com`, src: '\nOther devices on this network: https://6.6.6.6:1', line: 1, col: 1, ua: 'Other devices on this network: https://6.6.6.6:1' } });
    await sleep(300); v = await panel(); const log = (await ask(PANEL, 'GET', '/api/log?n=500')).text; ok(v.access.remote === `https://${one}/` && v.access.lan === null, 'a visitor has put an address into the control panel: ' + JSON.stringify(v.access)); ok(!/evil-words-39/.test(log), 'a visitor can fill the log without end');
    // the family allows new profiles from there
    r = await ask(PANEL, 'POST', '/api/config', { body: { remote_join: true } }); ok(r.status === 200 && r.json.config.remote_join === true && await there(2), 'allowing new profiles is not kept, or there is no new address');
    const two = { host: 'made-up-words-2.trycloudflare.com', from: '203.0.113.8' };
    ok((await ask(APP, 'GET', '/api/store', two)).json.session.join === true && (await ask(APP, 'POST', '/api/join', { ...two, body: { first: 'Gran', username: 'gran', password: 'gran-secret' } })).status === 200, 'allowed, but refused all the same');
    ok((await ask(APP, 'GET', '/api/store', me)).status === 403, 'the old address still works');
    // Cloudflare forgets the connection (after a long sleep): a new one, by itself
    let was = pid(); fs.writeFileSync(at('lost'), ''); ok(await there(3) && !alive(was) && pid() !== was, 'a lost connection is not built again'); ok((await ask(APP, 'GET', '/api/store', two)).status === 403, 'the lost address still works');
    // no internet: it is said, Cloudflare's own address isn't taken for ours, and OpenEtude runs all the same; then it is back
    fs.writeFileSync(at('offline'), ''); await ask(PANEL, 'POST', '/api/server', { body: { action: 'restart' } }); r = await until(async () => { const s = await panel(); return s && s.access.trouble && s; });
    ok(r && r.access.remote === null && /connected to the internet/.test(r.access.trouble) && (await ask(APP, 'GET', '/api/store')).status === 200, 'without internet: ' + JSON.stringify(r && r.access));
    ok((await ask(APP, 'GET', '/api/store', { host: 'api.trycloudflare.com', from: '203.0.113.7' })).status === 403 && !/api\./.test(fs.readFileSync(path.join(data, 'remote-address.txt'), 'utf8')), 'Cloudflare\'s own address, from an error message, is taken for ours');
    fs.rmSync(at('offline')); ok(await until(async () => { const s = await panel(); return s && /^https:\/\/made-up-words-\d+\./.test(s.access.remote || '') && !s.access.trouble; }, 30000), 'the address does not come back with the internet');
    // no more
    was = pid(); r = await app('only-here'); ok(r.code === 0 && r.said.running && r.said.remote === false && await until(() => !alive(was)) && (await panel()).config.remote === false && (await panel()).access.remote === null, 'it can\'t be switched off: ' + JSON.stringify(r));
    await app('away'); was = pid(); ok(alive(was), 'nor on again'); r = await app('stop'); ok(r.code === 0 && await until(() => !alive(was)), 'stopping OpenEtude leaves the tunnel open');
    r = await app('start'); ok(r.said && r.said.remote === true && await until(async () => /made-up-words/.test(((await panel()) || { access: {} }).access.remote || '')), 'the next start has no address');
    // one person has no account: the address alone opens nothing, and with their private link behind it OpenEtude opens
    r = await app('remove-all'); ok(r.code === 0 && !fs.existsSync(data), 'removing it with everything: ' + r.err); fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'server-config.json'), JSON.stringify({ port: APP, panel_port: PANEL }));
    r = await app('away', '--one'); const link = (await panel()).link, own = { host: new URL(r.said.away).host, from: '203.0.113.7' };
    ok(r.code === 0 && r.said.private === true && /^#\/link\/[\w-]{20,}$/.test(link) && r.said.away === `https://${own.host}/${link}` && fs.readFileSync(path.join(data, 'remote-address.txt'), 'utf8').trim() === r.said.away, 'the installer does not get the private link: ' + JSON.stringify([r, link]));
    v = await ask(APP, 'GET', '/api/store', own); ok(v.json.session.one === 'away' && !v.json.session.me && v.json.session.join === false && v.json.session.local === false, 'a stranger with the address of one person: ' + v.text.slice(0, 300));
    v = await ask(APP, 'POST', '/api/open', { ...own, body: {} }); ok(v.status === 403 && !v.cookie, 'the address alone opens it');
    v = await ask(APP, 'POST', '/api/open', { ...own, body: { link: link.slice(7) } }); ok(v.status === 200 && v.cookie && (await ask(APP, 'GET', '/api/store', { ...own, cookie: v.cookie })).json.session.me.login === 'open', 'the private link does not open it');
    ok(!(await ask(PANEL, 'GET', '/api/log?n=500')).text.includes(link.slice(7)), 'the log, which people pass on when they ask for help, holds the private link');
    if (!WIN) for (const f of ['server-config.json', 'remote-address.txt']) ok((fs.statSync(path.join(data, f)).mode & 0o77) === 0, `other people on this computer can read the private link in ${f}`);
  } finally { await app('stop'); }
}

// ---------- 3. on the home network ----------
const NETWORK = `
import sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1]); port = sys.argv[2]; sys.argv = ['server.py', port, '--lan']
import server
whole = server.Server
class Here(whole):                                    # this computer only, so that it doesn't ask whether the network may come in
    def __init__(self, at, handler): super().__init__(('127.0.0.1', at[1]), handler)
server.Server = Here
server.main()
`;
async function network() {
  const f = path.join(tmp, 'network.py'), data = path.join(tmp, 'network'); fs.writeFileSync(f, NETWORK); fs.mkdirSync(data);
  const p = spawn(PYTHON, [...PYARGS, '-u', f, ROOT, String(APP + 2)], { env: { ...process.env, MUSIC_TUTOR_DATA: data } }); let log = ''; p.stdout.on('data', d => (log += d)); p.stderr.on('data', d => (log += d));
  try {
    const at = await until(() => (/Leave this window open/.test(log) ? /Other devices on this network: https:\/\/([\d.]+:\d+)/.exec(log) || ['', ''] : null), 20000);
    if (!ok(at, 'it does not start: ' + log.slice(-400)) || !at[1]) return;             // (no network here: nothing to check)
    const visit = () => ask(APP + 3, 'GET', '/api/store', { host: at[1], tls: true });
    let v = await visit(); ok(v.status === 200 && v.json.session.join === true && !('names' in v.json.session), 'a tablet at home can\'t open it, or can\'t make a profile: ' + v.status);
    const silent = [1, 2, 3].map(() => net.connect(APP + 3, '127.0.0.1')); silent.forEach(s => s.on('error', () => {})); await sleep(400);
    const t = Date.now(); v = await visit(); ok(v.status === 200 && Date.now() - t < 3000, `a device that connects and says nothing holds up all the others (${v.status} after ${Date.now() - t} ms)`); silent.forEach(s => s.destroy());
  } finally { p.kill(); }
}

(async () => {
  console.log('Other devices: from anywhere, and at home');
  try { await Promise.all([fetching(), WIN ? null : address(), network()]); } catch (e) { ok(false, 'the checks crashed: ' + (e.stack || e)); }
  for (let k = 0; k < 10; k++) try { fs.rmSync(tmp, { recursive: true, force: true }); break; } catch (e) { await sleep(300); }
  console.log(failures ? `${failures} failure(s) in ${checks} checks` : `all passed (${checks} checks)`); process.exit(failures ? 1 : 0);
})();
