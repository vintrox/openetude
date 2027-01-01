// Checks the installation for one person (classroom.py, one_person): there are no accounts and no passwords. OpenEtude opens on its own computer, and on a
// device that has opened the private link; nowhere else. The attempts to get in all the same come from a phone at home, through Cloudflare's tunnel, through
// a proxy, and from another website. Then OpenEtude is installed again, for several people and back.
// Run with:  node tests/one-person.js      (starts its own servers on a spare port, with throw-away folders)
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), http = require('http'), net = require('net'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), APP = 8842, AWAY = 'family.example.test';
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const KEY = 'Zk3_x-9QpLm2Vb7TnR4wYA', KEY2 = 'another-link-1234567890';      // what the control panel hands over
const no = r => [403, 429].includes(r.status);                       // refused, or too many guesses by now
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };
const LAN = Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address)[0];

// A browser with its own cookie. from: '' on this computer, 'lan' a device at home (over this computer's own network address), 'tunnel', 'proxy'.
let visitors = 0;
function browser(from = '', jar = {}) {
  const ip = `198.51.100.${++visitors}`;
  const extra = { '': {}, lan: { Host: `${LAN}:${APP}` }, tunnel: { Host: AWAY, 'Cf-Connecting-Ip': ip, 'Cf-Ray': 'x', 'X-Forwarded-For': ip }, proxy: { Host: AWAY, 'X-Forwarded-For': ip } }[from];
  const req = (method, p, body, more = {}) => new Promise(resolve => {
    const data = body == null ? null : JSON.stringify(body);
    const head = { Host: 'localhost:' + APP, 'X-Music-Tutor': '1', ...extra, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(Object.keys(jar).length ? { Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...more };
    Object.keys(head).forEach(k => { if (head[k] == null) delete head[k]; });
    const r = http.request({ host: from === 'lan' ? LAN : '127.0.0.1', port: APP, path: p, method, agent: false, headers: head }, res => {
      (res.headers['set-cookie'] || []).forEach(c => { const [kv] = c.split(';'), [k, v] = kv.split('='); if (v) jar[k] = v; else delete jar[k]; });
      let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json: j, text: t }); });
    });
    r.on('error', e => resolve({ status: 0, json: {}, error: e.message })); if (data) r.write(data); r.end();
  });
  return { jar, get: (p, more) => req('GET', p, null, more), post: (p, body, more) => req('POST', p, body || {}, more), put: (p, body) => req('PUT', p, body), state: async () => (await req('GET', '/api/store')).json.session };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// A server of its own for each part: people is what the installer has written down ('' = nobody has asked).
async function serve(people, work, { link = KEY, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oe-one-')), school = false, keep = false } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MUSIC_TUTOR_')));
  const srv = spawn(PYTHON, [...PYARGS, 'server.py', String(APP), ...(school ? ['--classroom'] : [])], { cwd: ROOT, env: { ...env, MUSIC_TUTOR_DATA: dir, MUSIC_TUTOR_PEOPLE: people, MUSIC_TUTOR_LINK: link, MUSIC_TUTOR_HOSTS: [AWAY, LAN].filter(Boolean).join(','), MUSIC_TUTOR_LISTEN: '0.0.0.0' } });
  let log = ''; srv.stdout.on('data', d => (log += d)); srv.stderr.on('data', d => (log += d));
  for (let i = 0; i < 60 && !(await browser().get('/')).status; i++) await wait(150);
  const file = () => JSON.parse(fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8'));
  try { await work({ dir, file }); } catch (e) { ok(false, `the part "${people || 'ask'}" stopped: ${e.stack}\n${log.slice(-1500)}`); }
  const ended = new Promise(r => srv.once('exit', r)); srv.kill(); await ended;
  if (!keep) fs.rmSync(dir, { recursive: true, force: true });
  return dir;
}

const ADMIN = { first: 'Admin', username: 'boss', password: 'boss-secret', admin: true }, FAR = ['tunnel', 'proxy', ...(LAN ? ['lan'] : [])];
const made = (users, data = {}) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'oe-one-')); fs.writeFileSync(path.join(d, 'profiles.json'), JSON.stringify({ users, data })); return d; };
// Everything that has to do with an account: none of it may do anything in a copy for one person, wherever it comes from.
const ACCOUNTS = [['/api/login', { username: 'me', password: '' }], ['/api/login', { username: 'ada', password: 'ada-secret' }], ['/api/join', { first: 'Eve', username: 'eve', password: 'eve-secret' }], ['/api/join', { first: 'Eve', username: 'eve', password: 'eve-secret', earlier: true }],
  ['/api/join', ADMIN], ['/api/recover', { username: 'me', password: 'evil-secret' }], ['/api/recover', { username: 'ada', password: 'evil-secret' }], ['/api/code', { username: 'me' }], ['/api/me/password', { current: '', new: 'evil-secret' }], ['/api/me/profile', { first: 'Eve', password: '' }],
  ['/api/admin/reset', { username: 'me', password: 'evil-secret' }], ['/api/admin/delete', { username: 'me' }], ['/api/admin/password-settings', { guesses: 50, joins: 50, length: 20 }], ['/api/admin/anything', {}]];
(async () => {
  if (!LAN) console.log('  (this computer is in no network, so a device at home could not be tried)');
  const last = {};                                           // the cookies of browsers that it opened for: on this computer (here), with the private link (phone)
  // ---- one person, chosen in the installer ----
  const kept = await serve('one', async ({ file, dir }) => {
    const me = browser(), s0 = await me.state();
    ok(s0.one === 'open' && !s0.me && s0.join === false && !s0.earlier && !s0.hasAdmin, 'before the first opening: ' + JSON.stringify(s0));
    ok((await me.get('/api/store')).status === 200 && !(await me.state()).me, 'only looking at the page let somebody in');
    // everybody else, before anybody has practised here: without the link nothing opens, whatever is sent instead of it
    for (const from of FAR) {
      const b = browser(from), s = await b.state();
      ok(s.one === 'away' && !s.me && s.join === false && !s.names, `${from}, new: ` + JSON.stringify(s));
      for (const body of [{}, { one: true }, { link: '' }, { link: null }, { link: true }, { link: {} }, { link: [KEY] }, { link: KEY.slice(1) }, { link: KEY + ' ' }, { link: KEY.toLowerCase() }, { link: KEY2 }, { link: '\ud800' }, { link: 'é'.repeat(22) }, { one: true, link: 'x' }]) { const r = await b.post('/api/open', body); ok(r.status === 403 && /private link/.test(r.text), `${from}: ${JSON.stringify(body)} opened it: ${r.status} ${r.text.slice(0, 100)}`); }
      ok(!Object.keys(b.jar).length && !fs.existsSync(path.join(dir, 'profiles.json')), `${from}: a refused opening left something behind`);
    }
    // another website in the same browser, and everything that shows that a request was passed on
    ok((await me.post('/api/open', {}, { 'X-Music-Tutor': null })).status === 403 && (await me.post('/api/open', { link: KEY }, { 'X-Music-Tutor': null })).status === 403, 'another website could open it (no header)');
    ok((await me.post('/api/open', {}, { Host: 'evil.example:' + APP })).status === 403, 'another website could open it (its own name)');
    for (const [k, v] of [['X-Forwarded-For', '203.0.113.9'], ['X-Forwarded-For', ''], ['X-Forwarded-For', ['', '203.0.113.9']], ['X-Real-Ip', '203.0.113.9'], ['Forwarded', 'for=203.0.113.9'], ['X-Forwarded-Proto', 'https'], ['X-Forwarded-Host', 'a.example'], ['Cf-Ray', 'x'], ['Via', '1.1 a'], ['Origin', 'https://' + AWAY]]) ok((await me.post('/api/open', {}, { [k]: v })).status === 403, `a request that was passed on (${k}) counts as this computer`);
    // a web server that passes everybody on without a word, as nginx does until it is told to: it speaks HTTP/1.0, and names this computer itself
    const plain = await new Promise(r => { const s = net.connect(APP, '127.0.0.1', () => s.write(`POST /api/open HTTP/1.0\r\nHost: 127.0.0.1:${APP}\r\nX-Music-Tutor: 1\r\nContent-Type: application/json\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}`)); let t = ''; s.on('data', d => (t += d)); s.on('close', () => r(t)); s.on('error', () => r('')); });
    ok(/^HTTP\/1\.\d 403/.test(plain) && !/Set-Cookie/i.test(plain), 'a visitor of a web server that says nothing got in: ' + plain.slice(0, 120));
    ok(!Object.keys(me.jar).length, 'a refused opening gave a cookie');
    // on this computer it just opens
    ok((await me.post('/api/open', {}, { Origin: 'http://localhost:' + APP })).status === 200, 'it did not open on this computer');
    let s = await me.state();
    ok(s.me && s.me.username === 'me' && s.me.first === '' && s.me.login === 'open' && s.one === 'open' && s.join === false && !('haspw' in s.me) && !s.names.length, 'after opening: ' + JSON.stringify(s));
    ok((await me.put('/api/data/me', { xp: 5, note: 'mine' })).status === 200, 'progress is not saved');
    ok(JSON.stringify(Object.keys(file().users.me).sort()) === '["created","first","open"]', 'what is on disk: ' + JSON.stringify(file().users));
    const second = browser(); await second.post('/api/open');
    ok((await second.get('/api/store')).json.data.me.note === 'mine' && Object.keys(file().users).length === 1, 'another browser on this computer got something of its own');
    // the cookie of this computer is worth nothing elsewhere
    for (const from of FAR) {
      const b = browser(from, { ...me.jar }), st = await b.state();
      ok(!st.me && st.one === 'away' && !/mine/.test((await b.get('/api/store')).text), `${from}: the cookie of this computer opens it there: ` + JSON.stringify(st));
      ok((await b.put('/api/data/me', { xp: 0 })).status === 401 && (await b.post('/api/me/name', { first: 'Eve' })).status === 401 && (await b.post('/api/me/delete', {})).status === 401, `${from}: could change something with the cookie of this computer`);
    }
    // there are no accounts: nothing about them does anything, from here or from elsewhere, with the cookie or without
    const before = JSON.stringify(file());
    for (const b of [browser(), me, ...FAR.map(f => browser(f)), ...FAR.map(f => browser(f, { ...me.jar }))]) for (const [p, body] of ACCOUNTS) { const r = await b.post(p, body); ok(r.status === 403 && /no accounts/.test(r.text), `${p} ${JSON.stringify(body)}: ${r.status} ${r.text.slice(0, 120)}`); }
    ok((await me.post('/api/me/one', { one: false })).status === 404 || (await me.post('/api/me/one', { one: false })).status === 403, 'the way can still be changed from the page');
    ok(JSON.stringify(file()) === before, 'one of them changed something');
    // the private link opens it on a phone or tablet, at home and away, and for good
    const phones = {};
    for (const from of FAR) {
      const b = phones[from] = browser(from), r = await b.post('/api/open', { link: KEY }), st = await b.state();
      ok(r.status === 200 && st.me && st.me.username === 'me' && st.me.login === 'open' && st.one === 'open' && st.join === false && (await b.get('/api/store')).json.data.me.note === 'mine', `${from}: the private link does not open it: ${r.status} ` + JSON.stringify(st));
      ok(!r.text.includes(KEY) && !JSON.stringify((await b.get('/api/store')).json).includes(KEY), `${from}: the link itself is sent back`);
      ok((await b.put('/api/data/me', { xp: 6, note: 'mine', from })).status === 200 && file().data.me.from === from, `${from}: progress is not saved`);
      for (const [p, body] of ACCOUNTS) ok((await b.post(p, body)).status === 403, `${from}, linked: ${p} does something`);
    }
    const age = await new Promise(r => { const q = http.request({ host: '127.0.0.1', port: APP, path: '/api/open', method: 'POST', agent: false, headers: { Host: AWAY, 'Cf-Ray': 'x', 'X-Forwarded-Proto': 'https', 'X-Music-Tutor': '1', 'Content-Type': 'application/json' } }, res => { res.resume(); r(String(res.headers['set-cookie'])); }); q.end(JSON.stringify({ link: KEY })); });
    ok(/Max-Age=34560000/.test(age) && /HttpOnly/.test(age) && /SameSite=Lax/.test(age) && /Secure/.test(age), 'the cookie of a linked phone: ' + age.replace(/=[^;]{20,};/, '=…;'));
    ok((await browser('tunnel', { ...phones.tunnel.jar }).state()).me && (await browser('', { ...phones.tunnel.jar }).state()).me, 'a linked device does not stay linked');
    // the name: optional, up to 40 letters
    ok((await me.post('/api/me/name', { first: '  Mia ' })).status === 200 && (await phones.tunnel.state()).me.first === 'Mia', 'the name was not kept');
    ok((await me.post('/api/me/name', { first: 'x'.repeat(41) })).status === 400 && file().users.me.first === 'Mia', 'a name of 41 letters was accepted');
    ok((await browser('tunnel').post('/api/me/name', { first: 'Eve' })).status === 401 && (await browser().post('/api/me/name', { first: 'Eve' })).status === 401, 'a name from somebody it has not opened for');
    ok((await phones.proxy.post('/api/me/name', { first: '' })).status === 200 && file().users.me.first === '', 'the name can\'t be taken away again');
    // start again from the beginning: at once here, and every other device needs the link again
    ok((await browser('tunnel').post('/api/me/delete', {})).status === 401 && file().data.me.note === 'mine', 'somebody else could delete it');
    ok((await me.post('/api/me/delete', {})).status === 200, 'could not start again'); s = await me.state();
    ok(s.me && s.me.username === 'me' && s.one === 'open' && !(file().data.me || {}).note && Object.keys(file().users).join() === 'me', 'after starting again: ' + JSON.stringify([s, file()]));
    for (const from of FAR) { const st = await phones[from].state(); ok(!st.me && st.one === 'away' && (await phones[from].put('/api/data/me', { xp: 9 })).status === 401, `${from}: still open after starting again`); }
    ok((await phones.tunnel.post('/api/open', { link: KEY })).status === 200 && (await me.put('/api/data/me', { xp: 5 })).status === 200 && (await phones.tunnel.post('/api/me/delete', {})).status === 403 && file().data.me.xp === 5, 'a phone with the link can clear everything');
    await me.post('/api/open'); await me.put('/api/data/me', { xp: 7, note: 'later' });
    Object.assign(last, { here: { ...me.jar }, phone: { ...phones.tunnel.jar } });
  }, { keep: true });
  // ---- the same folder, started again; an update asks nobody, and keeps the choice and the link ----
  await serve('one', async () => {
    ok((await browser('', { ...last.here }).state()).me && (await browser('tunnel', { ...last.phone }).state()).me && !(await browser('tunnel', { ...last.here }).state()).me, 'after a restart a device has to be linked again, or the cookie of this computer opens it elsewhere');
  }, { dir: kept, keep: true });
  // ---- a new link was made in the control panel: the old one is worth nothing, and neither is what was opened with it ----
  await serve('one', async () => {
    const b = browser('tunnel', { ...last.phone }), st = await b.state(), r = await b.post('/api/open', { link: KEY });
    ok(!st.me && st.one === 'away' && (await b.put('/api/data/me', { xp: 0 })).status === 401 && r.status === 403 && /not valid any more/.test(r.text), 'the old link still works: ' + JSON.stringify([st, r.text]));
    ok((await b.post('/api/open', { link: KEY2 })).status === 200 && (await b.get('/api/store')).json.data.me.note === 'later' && (await browser('', { ...last.here }).state()).me, 'the new link does not work');
  }, { dir: kept, link: KEY2, keep: true });
  // ---- installed again, for several people: everybody has an account from now on, and what was practised goes into the first ----
  await serve('several', async ({ file }) => {
    const me = browser(), s = await me.state();
    ok(!s.one && s.join === true && s.earlier === true && !s.me && !s.names.length, 'installed again for several people: ' + JSON.stringify(s));
    for (const [from, jar] of [['', last.here], ['', last.phone], ['tunnel', last.phone], ['tunnel', last.here]]) { const b = browser(from, { ...jar }), st = await b.state(); ok(!st.me && (await b.put('/api/data/me', { xp: 0 })).status === 401, `an old cookie still opens it (${from || 'here'})`); }
    for (const from of ['', ...FAR]) for (const body of [{}, { one: true }, { link: KEY }, { link: KEY2 }]) ok((await browser(from).post('/api/open', body)).status === 403, `${from || 'here'}: it still opens without an account: ${JSON.stringify(body)}`);
    for (const from of FAR) { const b = browser(from), st = await b.state(); ok(!st.earlier && !st.names && !/later/.test((await b.get('/api/store')).text), `${from}: is told about the practice so far`); }
    ok((await browser().post('/api/login', { username: 'me', password: '' })).status === 403 && [400, 403].includes((await browser().post('/api/recover', { username: 'me', password: 'evil-secret' })).status), 'a way into the old practice without an account');
    if (LAN) { const eve = browser('lan'), r = await eve.post('/api/join', { first: 'Eve', username: 'eve', password: 'eve-secret', earlier: true }); ok(!(file().data.eve || {}).note && file().data.me.note === 'later' && (r.status !== 200 || !(await eve.state()).me.formerly), 'a device at home took over the practice so far'); }
    const boss = browser(); ok((await boss.post('/api/join', { ...ADMIN, earlier: true })).status === 200 && (await boss.state()).me.role === 'admin' && file().data.me.note === 'later', 'the admin account took over the practice so far, or could not be made');
    ok(!/"me"/.test(JSON.stringify((await boss.get('/api/store')).json.users)), 'the admin sees the old practice as an account');
    ok((await me.post('/api/join', { first: 'Mia', username: 'mi', password: 'mia-secret', earlier: true })).status === 400 && file().users.me && file().data.me.note === 'later' && (await me.state()).earlier, 'a refused account cost the practice so far');
    const cy = browser(); ok((await cy.post('/api/join', { first: 'Cy', username: 'cyrus', password: 'cy-secret' })).status === 200 && !(file().data.cyrus || {}).note && file().data.me.note === 'later' && (await cy.state()).earlier && !(await cy.state()).me.formerly, 'somebody who had unchecked the box got the practice so far'); await cy.post('/api/me/delete', { password: 'cy-secret' });
    ok((await me.post('/api/join', { first: 'Mia', username: 'mia', password: 'mia-secret', earlier: true })).status === 200, 'the first account was refused');
    const st = await me.state();
    ok(st.me.username === 'mia' && st.me.login === 'password' && JSON.stringify(st.me.formerly) === '["me"]' && !st.earlier && (await me.get('/api/store')).json.data.mia.note === 'later' && !file().users.me && !file().data.me && !file().users.mia.open && file().users.mia.hash, 'the practice so far did not go into the first account: ' + JSON.stringify(st));
    const bo = browser(); ok((await bo.post('/api/join', { first: 'Bo', username: 'bobo', password: 'bo-secret', earlier: true })).status === 200 && !(file().data.bobo || {}).note && file().data.mia.note === 'later', 'the second account got something, too');
    ok((await browser('tunnel').post('/api/login', { username: 'mia', password: 'mia-secret' })).status === 200, 'nobody can sign in from elsewhere');
    await bo.post('/api/me/delete', { password: 'bo-secret' }); if (LAN) { const eve = browser('lan'); await eve.post('/api/login', { username: 'eve', password: 'eve-secret' }); await eve.post('/api/me/delete', { password: 'eve-secret' }); }
    ok((await boss.post('/api/logout')).status === 200 && Object.keys(file().users).sort().join() === 'boss,mia', 'who is left: ' + Object.keys(file().users)); last.boss = browser(); await last.boss.post('/api/login', { username: 'boss', password: 'boss-secret' }); last.mia = { ...me.jar };
  }, { dir: kept, keep: true });
  // ---- and for one person again: the only account that was left opens without a password, and its password is gone. An admin account does nothing any more ----
  await serve('one', async ({ file }) => {
    ok(!(await browser('', { ...last.mia }).state()).me && !(await browser('tunnel', { ...last.mia }).state()).me && !(await browser('', { ...last.boss.jar }).state()).me, 'a sign-in with a password still counts');
    for (const [u, w] of [['mia', 'mia-secret'], ['boss', 'boss-secret']]) for (const from of ['', ...FAR]) ok((await browser(from).post('/api/login', { username: u, password: w })).status === 403, `${from || 'here'}: ${u} can still sign in with a password`);
    const me = browser(), s = await me.state(); ok(s.one === 'open' && !s.earlier && (await browser('tunnel').state()).one === 'away', 'one person again: ' + JSON.stringify(s));
    ok((await me.post('/api/open')).status === 200 && (await me.get('/api/store')).json.data.mia.note === 'later' && (await me.state()).me.login === 'open', 'the only account does not open');
    const u = file().users.mia; ok(u.open === true && !u.hash && !u.salt && !u.email && !u.everified, 'its password is still there: ' + JSON.stringify(u));
    ok((await me.post('/api/me/delete', {})).status === 200 && Object.keys(file().users).sort().join() === 'boss,me' && (await me.state()).me.username === 'me', 'starting again after that');
  }, { dir: kept });
  // ---- nobody has asked yet (the .zip) ----
  await serve('', async ({ file, dir }) => {
    const me = browser(), s = await me.state();
    ok(s.one === 'ask' && s.join === true, 'new, nobody asked: ' + JSON.stringify(s));
    ok((await me.post('/api/open')).status === 403 && (await me.post('/api/open', { link: KEY })).status === 403, 'it opened before the question was answered');
    for (const from of FAR) { const b = browser(from), st = await b.state(); ok(!st.one && (await b.post('/api/open', { one: true })).status === 403 && (await b.post('/api/open', { one: true, link: KEY })).status === 403, `${from}: answered the question from elsewhere: ` + JSON.stringify(st)); }
    ok((await me.post('/api/open', { one: true })).status === 200 && (await me.state()).me.login === 'open' && file().users.me.open === true && JSON.parse(fs.readFileSync(path.join(dir, 'home-accounts.json'), 'utf8')).people === 'one', 'the answer "one person" did not open it');
    ok((await browser('tunnel').post('/api/open', { link: KEY })).status === 200 && (await browser('tunnel').state()).one === 'away', 'the private link after that');
  });
  const asked = await serve('', async () => {
    const me = browser(); ok((await me.post('/api/join', { first: 'Ann', username: 'ann', password: 'ann-secret' })).status === 200, 'the first of several people could not make an account');
    ok(!(await me.state()).one && (await browser().post('/api/open', { one: true })).status === 403, 'an account with a password opened by itself');
    ok((await me.post('/api/me/name', { first: 'Eve' })).status === 403 && (await me.state()).me.first === 'Ann', 'a name without the password');
    ok((await me.post('/api/me/delete', {})).status === 403 && (await me.post('/api/me/delete', { password: 'ann-secret' })).status === 200, 'deleting an account asks for its password');
    const s = await me.state(); ok(!s.me && !s.one && s.join === true, 'after deleting the last account the choice for several people is forgotten: ' + JSON.stringify(s));
  }, { keep: true });
  await serve('', async () => { const s = await browser().state(); ok(!s.one && s.join === true, 'after a restart the choice for several people is forgotten: ' + JSON.stringify(s)); }, { dir: asked, keep: true });
  await serve('one', async () => ok((await browser().state()).one === 'open', 'the answer in the installer is newer than the one on the first page, and counts'), { dir: asked });
  await serve('', async () => { const b = browser(), me = browser(); ok((await b.post('/api/join', ADMIN)).status === 200, 'no admin account in a new copy'); const s = await me.state(); ok(!s.one && s.join === true && (await me.post('/api/open', { one: true })).status === 403, 'whoever makes an admin account has chosen several people: ' + JSON.stringify(s)); });
  // a backup of one person, put into a new copy where nobody has been asked (the .zip, unpacked again): it asks, and keeps the practice either way
  const BACKUP = () => made({ ann: { first: 'Ann', open: true } }, { ann: { xp: 5 } });
  await serve('', async ({ file }) => {
    const me = browser(), s = await me.state(); ok(s.one === 'ask' && s.join === true && s.earlier === true && !s.names.length, 'a backup of one person in a new copy: ' + JSON.stringify(s));
    for (const from of FAR) { const b = browser(from), st = await b.state(); ok(!st.one && !st.earlier && (await b.post('/api/open', { one: true, link: KEY })).status === 403, `${from}: opened it before anybody was asked: ` + JSON.stringify(st)); }
    ok((await me.post('/api/open', { one: true })).status === 200 && (await me.get('/api/store')).json.data.ann.xp === 5 && Object.keys(file().users).join() === 'ann', 'for one person again: the practice in the backup is gone, or there are two now: ' + Object.keys(file().users));
  }, { dir: BACKUP() });
  await serve('', async ({ file }) => {
    const me = browser(); ok((await me.post('/api/join', { first: 'Ann', username: 'annie', password: 'ann-secret', earlier: true })).status === 200 && (await me.get('/api/store')).json.data.annie.xp === 5 && Object.keys(file().users).join() === 'annie' && !(await me.state()).one, 'for several people: the practice in the backup is not in the first account');
  }, { dir: BACKUP() });
  // four tabs, and a phone, that open it for the first time at the same moment: one record
  await serve('one', async ({ file }) => {
    const all = await Promise.all([browser(), browser(), browser(), browser(), browser('tunnel')].map(b => b.post('/api/open', { link: KEY })));
    ok(all.every(r => r.status === 200) && Object.keys(file().users).join() === 'me', 'opened by five at once: ' + all.map(r => r.status) + ' ' + Object.keys(file().users));
  });
  // one tab answers the question while others make an account (or the admin's) at the same moment: either the one or the other
  for (const late of [0, 1, 2, 3]) await serve('', async ({ file }) => {
    const tabs = [browser(), browser(), browser(), browser()]; await Promise.all(tabs.map(b => b.state()));
    const r = await Promise.all([tabs[0].post('/api/open', { one: true }), ...tabs.slice(1).map((b, k) => wait(late).then(() => b.post('/api/join', k ? { first: 'Ann', username: 'ann' + k, password: 'ann-secret' } : ADMIN)))]), who = Object.keys(file().users).sort().join(), s = await browser().state();
    ok(r[0].status === 200 ? who === 'me' && s.one === 'open' && r.slice(1).every(x => x.status === 403) : /ann|boss/.test(who) && !/me/.test(who) && !s.one, 'for one person and with an account at once: ' + r.map(x => x.status) + ' ' + who);
  });
  // ---- profiles from before there were two ways ----
  const HASHED = { salt: 'ab'.repeat(16), hash: 'cd'.repeat(32) };
  await serve('', async ({ file }) => { const me = browser(), s = await me.state(); ok(!s.one && s.join === true && (await me.post('/api/open', { one: true })).status === 403 && file().users.ann.hash, 'after an update, an account with a password opens by itself: ' + JSON.stringify(s)); }, { dir: made({ ann: { first: 'Ann', ...HASHED } }) });
  await serve('one', async ({ file }) => {
    const me = browser(), s = await me.state(); ok(!s.one && s.join === true, 'two accounts, and it is still for one person: ' + JSON.stringify(s));
    for (const from of ['', ...FAR]) ok((await browser(from).post('/api/open', { link: KEY, one: true })).status === 403 && file().users.ann.hash && file().users.ben.hash, `${from || 'here'}: with two accounts it opens without a login`);
  }, { dir: made({ ann: { first: 'Ann', ...HASHED }, ben: { first: 'Ben', ...HASHED } }) });
  // one with an account and one without (put together from two backups): everybody signs in, and the one without goes into a new account
  await serve('one', async ({ file }) => {
    const me = browser(), s = await me.state(); ok(!s.one && s.earlier === true && (await me.post('/api/open')).status === 403 && (await browser('tunnel').post('/api/open', { link: KEY })).status === 403, 'two, and one of them still opens by itself');
    ok(JSON.stringify(s.names) === '[{"username":"ben","first":"Ben"}]', 'the list of names: ' + JSON.stringify(s.names));
    for (const from of ['', ...FAR]) ok([400, 403, 429].includes((await browser(from).post('/api/recover', { username: 'ann', password: 'evil-secret' })).status) && !file().users.ann.hash, `${from || 'here'}: its first password could be chosen`);
    ok((await me.post('/api/join', { first: 'Ann', username: 'ann', password: 'ann-secret', earlier: true })).status === 200 && (await me.get('/api/store')).json.data.ann.xp === 5 && Object.keys(file().users).sort().join() === 'ann,ben', 'its own username could not be chosen again');
  }, { dir: made({ ann: { first: 'Ann', open: true }, ben: { first: 'Ben', ...HASHED } }, { ann: { xp: 5 } }) });
  // a profile from a release that still had classes at home: what is left of its class stays on the server
  await serve('one', async ({ file }) => {
    const me = browser(); ok((await me.post('/api/open')).status === 200, 'an old profile with a class does not open'); const all = JSON.stringify([await me.state(), (await me.get('/api/store')).json]);
    ok(!/"was"|Cousins|abcd2345/.test(all) && (await me.get('/api/store')).json.data.vera.xp === 5 && file().users.vera, 'something about an old class is sent to a browser: ' + all.slice(0, 300));
  }, { dir: made({ vera: { first: 'Vera', open: true, role: 'teacher', classes: { c1: { name: 'Cousins', invite: 'abcd2345' } } } }, { vera: { xp: 5 } }) });
  // ---- a family's admin may set how many wrong passwords and new accounts one address may have: 8 and 5 otherwise, and what was set survives a restart ----
  { const set = (b, guesses, joins) => b.post('/api/admin/password-settings', { guesses, joins }), now = async b => { const l = (await b.get('/api/admin/settings')).json.password_settings; return l ? `${l.guesses.now},${l.joins.now}` : 'nothing'; }, KID = { first: 'Kid', username: 'kid', password: 'kid-secret-1' };
    const tries = async (b, n) => { for (let k = 0; k < n; k++) await b.post('/api/login', { ...KID, password: 'mistyped' }); return (await b.post('/api/login', KID)).status; }, joins = async (b, n, name) => { const r = []; for (let k = 0; k < n; k++) r.push((await b.post('/api/join', { ...KID, username: name + k })).status); return r.join(); };
    const home = await serve('several', async () => {
      const boss = browser(), kid = browser(); ok((await boss.post('/api/join', ADMIN)).status === 200 && (await kid.post('/api/join', KID)).status === 200 && await now(boss) === '8,5', `the family's limits are ${await now(boss)}`);
      for (const [who, b] of [['somebody who is not the admin', kid], ['a stranger', browser('proxy')]]) ok([401, 403].includes((await set(b, 50, 50)).status) && await now(b) === 'nothing', who + ' can see or change the limits');
      const usual = [await tries(browser('proxy'), 7), await tries(browser('proxy'), 2), await joins(browser('proxy'), 6, 'ann')].join(' | '); ok(usual === '200 | 200 | 200,200,200,200,200,429', 'the usual limits at home are not 8 and 5: ' + usual);
      ok((await set(boss, 2, 5)).status === 400 && (await set(boss, 8, 0)).status === 400 && await now(boss) === '8,5', 'numbers that were refused changed the limits'); ok((await set(boss, 3, 7)).status === 200 && await now(boss) === '3,7', 'the admin cannot set the limits');
      ok((await boss.post('/api/admin/password-settings', { length: 8, number: true })).status === 200 && await now(boss) === '3,7', 'the admin cannot set what a new password needs');
    }, { keep: true });
    await serve('several', async () => {
      const boss = browser(); ok((await boss.post('/api/login', ADMIN)).status === 200 && await now(boss) === '3,7', `after a restart the limits are ${await now(boss)}`);
      const own = [await tries(browser('proxy'), 2), await tries(browser('proxy'), 3), await joins(browser('proxy'), 8, 'ben')].join(' | '); ok(own === '200 | 429 | 200,200,200,200,200,200,200,429', 'after a restart the admin\'s own limits do not count: ' + own); ok((await set(boss, 8, 5)).status === 200 && await now(boss) === '8,5', 'back to the usual limits');
      const rule = async () => (await browser('proxy').state()).rule, join = (username, password) => browser('proxy').post('/api/join', { ...KID, username, password }).then(r => `${r.status} ${r.json.error || ''}`), no = '400 Please choose a password of at least 8 characters, with a number.';
      ok((await rule() || {}).say === 'at least 8 characters, with a number' && await join('cara', 'kid-secret') === no && await join('cara', 'kid-1') === no && await join('cara', 'kidsecret1') === '200 ', 'after a restart a new password does not need what the admin asks for: ' + JSON.stringify(await rule()));
      ok((await boss.post('/api/admin/password-settings', { length: 6, number: false })).status === 200 && await rule() === undefined && await join('dora', 'abcdef') === '200 ', 'back to 6 characters');
    }, { dir: home }); }
  // ---- a school's copy knows nothing of this ----
  await serve('one', async () => { const me = browser(), s = await me.state(); ok(!s.one && !s.earlier && [403, 404, 409].includes((await me.post('/api/open', { one: true, link: KEY })).status) && [401, 403, 404, 409].includes((await me.post('/api/me/name', { first: 'x' })).status), 'a school: ' + JSON.stringify(s)); }, { school: true });
  console.log(`${checks} checks, ${failures} failure${failures === 1 ? '' : 's'}${failures ? '' : ' - all passed'}`);
  process.exit(failures ? 1 : 0);
})();
