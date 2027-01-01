// Checks the classroom copy's server-side accounts (classroom.py): set-up, roster import, what each person may see,
// what each may change, password sign-in, and single sign-on against a stand-in OpenID Connect provider.
// Run with:  node tests/classroom.js      (starts its own server and provider on spare ports, with a throw-away folder)
const { spawn, spawnSync } = require('child_process'), crypto = require('crypto'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), APP = 8830, IDP = 8831;
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };

// ---- a stand-in sign-in service: signs in as whoever `idp.who` says ----
// It signs ID tokens for real, with the key named by `idp.kid`, and publishes the keys listed in `idp.published`.
const idp = { who: 'sam@school.test', verified: true, bad: null, codes: {}, kid: 'rsa-1', published: ['rsa-1', 'ec-1'], jwksReads: 0 };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const KEYS = {
  'rsa-1': ['RS256', crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })],
  'rsa-2': ['RS256', crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })],
  'ec-1': ['ES256', crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' })],
};
const stranger = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
function sign(claims) {
  const [alg, kp] = KEYS[idp.kid];
  if (idp.bad === 'unsigned') return `${b64({ alg: 'none' })}.${b64(claims)}.`;
  const head = b64({ alg, kid: idp.kid, typ: 'JWT' }) + '.' + b64(claims);
  const key = idp.bad === 'forged' ? stranger.privateKey : kp.privateKey;
  return head + '.' + crypto.sign('sha256', Buffer.from(head), alg === 'ES256' ? { key, dsaEncoding: 'ieee-p1363' } : key).toString('base64url');
}
const provider = http.createServer((req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${IDP}`), iss = `http://127.0.0.1:${IDP}`;
  if (u.pathname === '/.well-known/openid-configuration') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ issuer: iss, authorization_endpoint: iss + '/authorize', token_endpoint: iss + '/token', jwks_uri: iss + '/jwks' })); }
  if (u.pathname === '/jwks') {
    idp.jwksReads++;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ keys: idp.published.map(kid => ({ ...KEYS[kid][1].publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: KEYS[kid][0] })) }));
  }
  if (u.pathname === '/oembed') {           // stands in for YouTube's oEmbed check of a teacher's chosen video
    const id = new URL(u.searchParams.get('url')).searchParams.get('v');
    if (id === 'blockedVid01') { res.writeHead(401); return res.end('Unauthorized'); }
    if (id === 'missingVid01') { res.writeHead(404); return res.end('Not Found'); }
    res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ title: 'Mock video ' + id, author_name: 'Mock channel' }));
  }
  if (u.pathname === '/authorize') {
    const q = Object.fromEntries(u.searchParams), code = crypto.randomBytes(8).toString('hex');
    idp.codes[code] = { ...q, who: idp.who, verified: idp.verified };
    res.writeHead(302, { Location: `${q.redirect_uri}?code=${code}&state=${encodeURIComponent(q.state)}` }); return res.end();
  }
  if (u.pathname === '/token' && req.method === 'POST') {
    let body = ''; req.on('data', d => (body += d)); req.on('end', () => {
      const f = Object.fromEntries(new URLSearchParams(body)), c = idp.codes[f.code];
      delete idp.codes[f.code];
      const challenge = c && crypto.createHash('sha256').update(f.code_verifier || '').digest('base64url');
      if (!c || f.client_secret !== 'mock-secret' || challenge !== c.code_challenge || f.redirect_uri !== c.redirect_uri) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'bad code, secret or verifier' })); }
      const claims = { iss: idp.bad === 'iss' ? 'http://evil.test' : iss, aud: idp.bad === 'aud' ? 'someone-else' : 'mock-client', exp: Math.floor(Date.now() / 1000) + (idp.bad === 'exp' ? -600 : 300),
        nonce: idp.bad === 'nonce' ? 'wrong' : c.nonce, email: c.who, email_verified: c.verified, given_name: c.who.split('@')[0].replace(/^./, x => x.toUpperCase()) };
      res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ id_token: sign(claims), token_type: 'Bearer' }));
    }); return;
  }
  res.writeHead(404); res.end();
});

// ---- a browser: keeps its own cookie ----
function browser() {
  const jar = {};
  const req = (method, p, body, extra = {}) => new Promise(resolve => {
    const data = body == null ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port: APP, path: p, method, agent: false, headers: { Host: 'localhost:' + APP, 'X-Music-Tutor': '1', ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(Object.keys(jar).length ? { Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...extra } }, res => {
      (res.headers['set-cookie'] || []).forEach(c => { const [kv] = c.split(';'), [k, v] = kv.split('='); if (v) jar[k] = v; else delete jar[k]; b.cookies.push(c); });
      let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json: j, text: t, location: res.headers.location, headers: res.headers }); });
    });
    r.on('error', e => resolve({ status: 0, error: e.message })); if (data) r.write(data); r.end();
  });
  const b = { jar, cookies: [], get: p => req('GET', p), post: (p, body) => req('POST', p, body || {}), postFrom: (from, p, body) => req('POST', p, body || {}, { 'X-Forwarded-For': from }), put: (p, body, extra) => req('PUT', p, body, extra), del: p => req('DELETE', p), store: async () => (await req('GET', '/api/store')).json };
  // single sign-on, the way a browser would: start -> provider -> back to the callback
  b.sso = async (query = '') => {
    const start = await req('GET', '/auth/mock/start' + query);
    if (start.status !== 302) return { where: 'start ' + start.status + ' ' + start.text };
    const auth = await new Promise(r => http.get(start.location, res => { res.resume(); r(res.headers.location); }));
    const back = new URL(auth);
    const cb = await req('GET', back.pathname + back.search);
    return { where: cb.location, callback: back.pathname + back.search };
  };
  return b;
}

(async () => {
  console.log('Classroom server checks');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-room-'));
  await new Promise(r => provider.listen(IDP, '127.0.0.1', r));
  const srv = spawn(PYTHON, [...PYARGS, '-u', 'server.py', String(APP), '--classroom'], { cwd: ROOT, env: { ...process.env, MUSIC_TUTOR_DATA: tmp, MUSIC_TUTOR_OEMBED: `http://127.0.0.1:${IDP}/oembed` } });
  let log = ''; srv.stdout.on('data', d => (log += d)); srv.stderr.on('data', d => (log += d));
  const stop = code => { srv.kill(); provider.close(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ } console.log(failures ? `${failures} failure(s) in ${checks} checks` : `all passed (${checks} checks)`); process.exit(code); };
  const tess_probe = async () => { const t = browser(); await t.post('/api/login', { username: 'tess', password: 'teach12' }); return t.post('/api/admin/settings', { school: { name: 'Hacked' } }); };
  try {
    for (let k = 0; k < 60 && !/set-up code/.test(log); k++) await new Promise(r => setTimeout(r, 100));
    const code = (log.match(/^\s+([0-9A-F]{4}-[0-9A-F]{4})\s*$/m) || [])[1];
    if (!ok(code, 'the server prints a set-up code: ' + log.slice(0, 300))) return stop(1);

    // ---- set-up ----
    const admin = browser(), anon = browser();
    let s = await anon.store();
    ok(s.session.setup === true && !Object.keys(s.users).length, 'before set-up: the server says so, and holds nobody');
    ok((await anon.post('/api/login', { username: 'x', password: 'y' })).status === 409, 'nobody can sign in before set-up');
    ok((await anon.post('/api/setup', { code: 'AAAA-0000', admin: { username: 'boss', password: 'adminpw' } })).status === 403, 'set-up with the wrong code is refused');
    // ---- guessing the set-up code ----
    let lastGuess = 0;
    for (let k = 0; k < 9; k++) lastGuess = (await anon.postFrom('203.0.113.7', '/api/setup', { code: 'AAAA-000' + k, admin: { username: 'x', password: 'xxxxxxx' } })).status;
    ok(lastGuess === 429, 'guessing the set-up code is slowed down (status ' + lastGuess + ')');
    ok((await anon.postFrom('198.51.100.1, 203.0.113.7', '/api/setup', { code, admin: { username: 'x', password: 'xxxxxxx' } })).status === 429, 'a made-up address in front of the real one (X-Forwarded-For) does not get round the limit');
    ok((await anon.postFrom('203.0.113.7', '/api/setup/check', { code, provider: { kind: 'oidc', issuer: `http://127.0.0.1:${IDP}` } })).status === 429, 'the connection check is slowed down too');
    let ck = await anon.post('/api/setup/check', { code, provider: { kind: 'oidc', issuer: `http://127.0.0.1:${IDP}` } });
    ok(ck.status === 200 && ck.json.issuer === `http://127.0.0.1:${IDP}`, 'set-up checks that the sign-in service can be reached: ' + ck.text);
    ok((await anon.post('/api/setup/check', { code: 'AAAA-0000', provider: { kind: 'oidc', issuer: `http://127.0.0.1:${IDP}` } })).status === 403, 'the connection check needs the set-up code');
    ck = await anon.post('/api/setup/check', { code, provider: { kind: 'oidc', issuer: 'http://127.0.0.1:1' } });
    ok(ck.status === 502 && /Could not reach/.test(ck.json.error), 'an unreachable sign-in service is reported plainly');
    const roster = 'Name,Email,Role,Teacher,Class,Courses,Username,Password\nSam Okafor,sam@school.test,student,tess@school.test,Violin A,reading;theory,,\nTess Moreau,tess@school.test,teacher,,,,tess,teach12\nLee,,student,tess,,,lee,lee123\nBad Row,not-an-email,student,,,,,\nNo Teacher,nt@school.test,student,nobody@school.test,,,,';
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const settings = { base_url: 'http://localhost:' + APP, passwords: true, invites: true, school: { name: 'Riverside School', color: '#2a6f97', welcome: 'Welcome!', support: 'Helpdesk@School.test', logo: PNG }, providers: [{ kind: 'oidc', name: 'Mock', issuer: `http://127.0.0.1:${IDP}`, client_id: 'mock-client', client_secret: 'mock-secret' }] };
    const su = await admin.post('/api/setup', { code, admin: { username: 'boss', password: 'adminpw' }, settings, roster });
    ok(su.status === 200 && su.json.roster.created.length === 3 && su.json.roster.errors.length === 2, 'set-up creates the admin and imports the roster, reporting bad rows: ' + JSON.stringify(su.json));
    ok(admin.cookies.some(c => /mt_session=.+HttpOnly; SameSite=Lax/.test(c)), 'the session cookie is HttpOnly and SameSite=Lax');
    ok((await anon.post('/api/setup', { code, admin: { username: 'boss2', password: 'adminpw' } })).status === 409, 'set-up cannot be run twice');
    ok(!/set-up code/.test(fs.readFileSync(path.join(tmp, 'classroom-settings.json'), 'utf8')) && !JSON.parse(fs.readFileSync(path.join(tmp, 'classroom-settings.json'), 'utf8')).setup_code, 'the set-up code is discarded after set-up');

    // ---- the school's settings ----
    s = await anon.store();
    const sc = s.session.school;
    ok(sc.name === 'Riverside School' && sc.color === '#2a6f97' && sc.welcome === 'Welcome!' && sc.support === 'helpdesk@school.test' && !('courses' in sc) && !('goal' in sc) && /^\/api\/school\/logo\?v=/.test(sc.logo), 'set-up saves the school\'s name, colour, note, support email and logo, shown before sign-in');
    const logo = await new Promise(res => http.get({ host: '127.0.0.1', port: APP, path: sc.logo, headers: { Host: 'localhost:' + APP } }, r => { const b = []; r.on('data', d => b.push(d)); r.on('end', () => res({ status: r.statusCode, type: r.headers['content-type'], nosniff: r.headers['x-content-type-options'], len: Buffer.concat(b).length })); }));
    ok(logo.status === 200 && logo.type === 'image/png' && logo.nosniff === 'nosniff' && logo.len > 60, 'the logo is served as a PNG');
    ok((await admin.post('/api/admin/settings', { school: { logo: 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="alert(1)"/>').toString('base64') } })).status === 400, 'an SVG logo (which can carry script) is refused');
    ok((await admin.post('/api/admin/settings', { school: { logo: 'data:image/png;base64,' + Buffer.from('<html>not a png</html>').toString('base64') } })).status === 400, 'a file pretending to be a PNG is refused');
    ok((await admin.post('/api/admin/settings', { school: { color: 'red; background:url(x)' } })).status === 400, 'only a plain #rrggbb colour is accepted');
    ok((await admin.post('/api/admin/settings', { school: { support: 'the office' } })).status === 400, 'the support address must be an email address');
    ok((await tess_probe()).status === 403, 'only the admin changes school settings');
    ok((await admin.post('/api/admin/settings', { school: { name: 'Riverside Primary', logo: 'remove' } })).status === 200 && !(await anon.store()).session.school.logo && (await anon.store()).session.school.name === 'Riverside Primary', 'the admin renames the school and removes the logo');

    // ---- the admin ----
    s = await admin.store();
    ok(s.session.me.role === 'admin' && Object.keys(s.users).length === 4, 'the admin sees every account');
    ok(!/"(salt|hash)"/.test(JSON.stringify(s)), 'no password hashes are ever sent to a browser');
    ok(s.users.sam.email === 'sam@school.test' && s.users.sam.teacher === 'tess' && JSON.stringify(s.users.sam.allowed) === '["reading","theory"]' && s.users.sam.login === 'sso', 'roster rows become profiles with email, class and courses');
    let r = await admin.post('/api/admin/create', { first: 'Ann', username: 'ann', password: 'annpw12', role: 'teacher' });
    ok((await admin.post('/api/admin/create', { first: 'Kim', username: 'kim', password: 'kimpw12', teacher: 'ann' })).status === 400, 'a student cannot be put with a teacher who has no classes yet');
    const ann = browser(); await ann.post('/api/login', { username: 'ann', password: 'annpw12' });
    ok((await ann.post('/api/teacher/class-create', { name: 'Brass' })).status === 200, 'a teacher creates a class');
    ok(r.status === 200, 'the admin creates a teacher');
    r = await admin.post('/api/admin/create', { first: 'Kim', username: 'kim', password: 'kimpw12', teacher: 'ann' });
    ok(r.status === 200, 'the admin creates a student in a class');
    ok((await admin.post('/api/admin/delete', { username: 'boss' })).status === 403, 'the admin cannot delete itself');
    ok((await admin.put('/api/user/sam', { first: 'X' })).status === 403, 'the old whole-record saving is refused in the classroom copy');

    // ---- a teacher ----
    const tess = browser();
    ok((await tess.post('/api/login', { username: 'tess', password: 'teach12' })).status === 200, 'a teacher signs in with a password');
    s = await tess.store();
    ok(s.session.me.role === 'teacher' && s.users.sam && s.users.lee && !s.users.ann && !s.users.kim && !s.users.boss, 'a teacher sees themself and their own students only');
    const tc = s.users.tess.classes, violin = Object.keys(tc).find(k => tc[k].name === 'Violin A');
    ok(Object.keys(tc).length === 1 && violin && /^[a-z0-9]{8}$/.test(tc[violin].invite) && s.users.sam.cls === violin && s.users.lee.cls === violin, 'the roster created the class Violin A, and a blank class meant the teacher\'s first one');
    r = await tess.post('/api/teacher/class-create', { name: 'Theory Club' });
    const club = r.json.cls;
    ok(r.status === 200 && club && (await tess.post('/api/teacher/class-create', { name: 'theory club' })).status === 409, 'a teacher creates another class; names must differ');
    ok((await tess.post('/api/teacher/class-rename', { cls: club, name: 'Music Theory Club' })).status === 200, 'a teacher renames a class');
    ok((await tess.post('/api/teacher/move', { student: 'lee', cls: club })).status === 200 && (await tess.store()).users.lee.cls === club, 'a teacher moves a student between their classes');
    ok((await tess.post('/api/teacher/class-delete', { cls: club })).status === 409, 'a class with students cannot be deleted');
    ok((await tess.post('/api/teacher/move', { student: 'kim', cls: club })).status === 403, 'a teacher cannot move another teacher\'s student');
    ok((await ann.post('/api/teacher/class-goal', { cls: club, goal: { min: 30, days: 3 } })).status === 404, 'a teacher cannot change another teacher\'s class');
    const oldInv = (await tess.store()).users.tess.classes[club].invite;
    ok((await tess.post('/api/teacher/invite', { cls: club })).status === 200 && (await tess.store()).users.tess.classes[club].invite !== oldInv && (await anon.get('/api/invite/' + oldInv)).status === 404, 'a new invite link for one class replaces its old one');
    const iv = await anon.get('/api/invite/' + (await tess.store()).users.tess.classes[violin].invite);
    ok(iv.status === 200 && iv.json.first === 'Tess Moreau' && iv.json.className === 'Violin A', 'an invite link names the class and teacher');
    ok((await tess.post('/api/teacher/move', { student: 'lee', cls: violin })).status === 200 && (await tess.post('/api/teacher/class-delete', { cls: club })).status === 200, 'an empty class can be deleted');
    ok((await tess.post('/api/teacher/courses', { student: 'lee', allowed: ['piano'] })).status === 200, 'a teacher sets a student\'s courses');
    ok((await tess.post('/api/teacher/class-goal', { cls: violin, goal: { min: 60, days: 3 } })).status === 200 && JSON.stringify((await tess.store()).users.tess.classes[violin].classGoal) === '{"min":60,"days":3}', 'a teacher sets the weekly goal for a class');
    ok((await tess.post('/api/teacher/class-goal', { cls: violin, goal: { min: 5, days: 9 } })).status === 400, 'an impossible weekly goal is refused');
    const mine = async () => (await tess.store()).users.tess.classes, level = (g, who = tess, cls = violin) => who.post('/api/teacher/class-grade', { cls, grade: g });
    ok((await level(0)).status === 200 && (await mine())[violin].grade === 0 && (await level(12)).status === 200 && (await mine())[violin].grade === 12, 'a teacher sets a class\'s grade level, from kindergarten to grade 12');
    ok((await level(null)).status === 200 && !('grade' in (await mine())[violin]) && (await level(5)).status === 200, 'and can take it away again');
    for (const g of [-1, 13, 5.5, '5', true, [5], {}, 1e99]) ok((await level(g)).status === 400 && (await mine())[violin].grade === 5, `a grade level of ${JSON.stringify(g)} is refused`);
    ok((await level(3, ann)).status === 404 && (await level(3, tess, 'nope')).status === 404 && (await mine())[violin].grade === 5, 'a teacher cannot set the grade level of a class that is not theirs');
    ok((await tess.post('/api/teacher/class-create', { name: 'Choir', grade: 13 })).status === 400 && !Object.values(await mine()).some(k => k.name === 'Choir'), 'a new class with an impossible grade level is not created');
    r = await tess.post('/api/teacher/class-create', { name: 'Choir', grade: 0 });
    ok(r.status === 200 && (await mine())[r.json.cls].grade === 0 && (await tess.post('/api/teacher/class-delete', { cls: r.json.cls })).status === 200, 'a new class can have its grade level from the start');
    ok((await tess.post('/api/teacher/courses', { student: 'sam', allowed: ['reading'], picks: { reading: ['reading-1', 'reading-2', 'reading-5'] } })).status === 200, 'a teacher chooses particular lessons for a student');
    ok((await tess.post('/api/teacher/courses', { student: 'sam', allowed: ['reading'], picks: { reading: [] } })).status === 400, 'choosing no lessons in a course is refused');
    ok((await tess.post('/api/teacher/class-default', { cls: violin, allowed: null, picks: { reading: ['reading-1', '<x>'] } })).status === 400, 'lesson names are checked');
    ok((await tess.post('/api/teacher/class-default', { cls: violin, allowed: null, picks: { theory: ['theory-1'] } })).status === 200 && JSON.stringify((await tess.store()).users.tess.classes[violin].classPicks) === '{"theory":["theory-1"]}', 'a teacher chooses lessons for a whole class');
    ok((await tess.post('/api/teacher/courses', { student: 'kim', allowed: ['piano'] })).status === 403, 'a teacher cannot change another class\'s student');
    ok((await tess.post('/api/teacher/delete', { student: 'kim' })).status === 403, 'a teacher cannot delete another class\'s student');
    ok((await tess.post('/api/teacher/courses', { student: 'lee', allowed: ['<script>'] })).status === 400, 'course names are checked');
    ok((await tess.post('/api/admin/create', { first: 'Z', username: 'zzz', password: 'zzzzzz' })).status === 403, 'a teacher cannot use the admin\'s requests');

    // ---- a student ----
    const lee = browser();
    ok((await lee.post('/api/login', { username: 'lee', password: 'lee123' })).status === 200, 'a student signs in with a password');
    s = await lee.store();
    ok(Object.keys(s.users).sort().join() === 'lee,tess' && JSON.stringify(s.users.tess) === `{"first":"Tess Moreau","role":"teacher","classes":{"${s.session.me.cls}":{"name":"Violin A","classGoal":{"min":60,"days":3}}}}` && JSON.stringify(s.session.me.allowed) === '["piano"]', 'a student sees only themself (with their courses), their teacher\'s name and the class goal');
    ok((await lee.post('/api/teacher/class-goal', { cls: s.session.me.cls, goal: { min: 10, days: 1 } })).status === 403, 'a student cannot change the class goal');
    ok((await level(1, lee, s.session.me.cls)).status === 403 && !JSON.stringify(s).includes('"grade"'), 'a student cannot change the class\'s grade level, and is not told it');
    // shared music: a teacher shares a piece with a class; its students read it, and nobody else may change it
    const myCls = s.session.me.cls, piece = { id: 'abc1', title: 'Concert march', bpm: 96, time: '4/4', notes: 'C4 D4 E4/h | r/q G4/e. A4/s G4/h.' };
    ok((await lee.post('/api/teacher/music-save', { cls: myCls, piece })).status === 403, 'a student cannot share music with a class');
    ok((await ann.post('/api/teacher/music-save', { cls: myCls, piece })).status === 404, 'a teacher cannot share music with another teacher\'s class');
    ok((await tess.post('/api/teacher/music-save', { cls: myCls, piece })).status === 200, 'a teacher shares a piece with their class');
    ok((await tess.post('/api/teacher/music-save', { cls: myCls, piece: { ...piece, notes: 'C4 <script>' } })).status === 400, 'notes in a form the app cannot read are refused');
    ok((await tess.post('/api/teacher/music-save', { cls: myCls, piece: { ...piece, bpm: 999 } })).status === 400, 'an impossible tempo is refused');
    ok((await tess.post('/api/teacher/music-save', { cls: myCls, piece: { ...piece, title: '' } })).status === 400, 'a piece with no title is refused');
    ok((await tess.post('/api/teacher/music-save', { cls: myCls, piece: { ...piece, title: 'Concert march 2', id: 'abc1' } })).status === 200, 'sharing a piece again replaces it');
    const seen = ((await lee.store()).users.tess.classes[myCls] || {}).music;
    ok(seen && seen.length === 1 && seen[0].title === 'Concert march 2' && seen[0].notes === piece.notes, 'a student sees the piece their teacher shared with their class');
    ok((await lee.post('/api/teacher/music-delete', { cls: myCls, id: 'abc1' })).status === 403, 'a student cannot remove a shared piece');
    ok((await tess.post('/api/teacher/music-delete', { cls: myCls, id: 'abc1' })).status === 200 && !((await lee.store()).users.tess.classes[myCls] || {}).music, 'a teacher stops sharing a piece');
    s = await lee.store();
    ok(!JSON.stringify(s).includes('"invite"'), 'a student never receives invite codes');
    ok((await lee.put('/api/data/lee', { progress: { 'piano-1': { best: 88 } }, log: {} })).status === 200, 'a student saves their own progress');
    ok((await lee.put('/api/data/sam', { hacked: true })).status === 403, 'a student cannot save someone else\'s progress');
    {   // numbers that Python takes and no browser can read: saved, they would keep the teacher's page from opening
      const raw = text => new Promise(done => { const r = http.request({ host: '127.0.0.1', port: APP, path: '/api/data/lee', method: 'PUT', headers: { Host: 'localhost:' + APP, 'X-Music-Tutor': '1', 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text), Cookie: Object.entries(lee.jar).map(([k, v]) => `${k}=${v}`).join('; ') } }, res => { res.resume(); res.on('end', () => done(res.statusCode)); }); r.on('error', () => done(0)); r.end(text); });
      const said = []; for (const n of ['1e999', '-1e999', 'Infinity', '-Infinity', 'NaN']) said.push(await raw(`{"progress":{"piano-1":{"best":${n}}},"log":{}}`));
      ok(said.every(s => s === 400), 'a number that no browser can read is saved: ' + said); ok(await raw('{"a":'.repeat(200000) + '1' + '}'.repeat(200000)) === 400, 'a save nested without end is not refused in words');
      // a save edited by hand must not keep the teacher's page busy: no list is longer for them than the app ever makes it
      await lee.put('/api/data/lee', { progress: { 'piano-1': { best: 95, aDays: Array.from({ length: 40000 }, (_, k) => 'd' + k) } }, history: Array.from({ length: 5000 }, (_, k) => ({ d: '2026-12-01', id: 'x', pct: k % 100 })), log: {} });
      const got = (await tess.get('/api/store')).json.data.lee; ok(got && got.progress['piano-1'].aDays.length === 60 && got.progress['piano-1'].aDays[59] === 'd39999' && got.history.length === 600 && got.history[599].pct === 99, 'a teacher is sent endless lists: ' + (got && [got.progress['piano-1'].aDays.length, got.history.length]));
      ok(await raw('{"progress":{"piano-1":{"best":88}},"log":{"2026-12-01":61.5}}') === 200 && !/Infinity|NaN/.test((await tess.get('/api/store')).text), 'ordinary numbers are refused, or the teacher gets the others'); await lee.put('/api/data/lee', { progress: { 'piano-1': { best: 88 } }, log: {} });
    }

    // ---- does a student's save add up? (The clock is moved by setting back the time of the last save in the student's file.) ----
    {
      const file = path.join(tmp, 'progress', 's-lee.json'), stored = () => JSON.parse(fs.readFileSync(file, 'utf8')), now = () => Math.floor(Date.now() / 1000), copy = x => JSON.parse(JSON.stringify(x));
      const save = async (d, ago, joined) => { if (ago != null) { const s = stored(); if (ago === 'never') delete s.about.saved; else s.about.saved = now() - ago; fs.writeFileSync(file, JSON.stringify(s)); } return (await lee.put('/api/data/lee', d, joined ? { 'X-Music-Tutor-Joined': '1' } : {})).status; };
      const notes = async () => { const n = ((await tess.store()).users.lee || {}).notes || []; await tess.post('/api/teacher/notes-clear', { student: 'lee' }); return n; }, why = n => n.map(x => x.why.join('+')).join();
      // what the app writes: seconds of practice, and for each finished test its result, a line in the history and the test itself
      const add = (d, sec, tests = [], kept = true) => { d = copy(d); d.log['2027-01-05'] = (d.log['2027-01-05'] || 0) + sec; tests.forEach(([id, pct]) => { const p = d.progress[id] || { best: 0, attempts: 0 }; d.progress[id] = { best: Math.max(p.best, pct), last: pct, attempts: p.attempts + 1 }; d.history = [...d.history, { d: '2027-01-05', id, pct }].slice(-600); if (kept) d.papers = [...d.papers, { d: '2027-01-05', id, pct, k: String(Math.random()), q: [{ q: 'Which note?', s: pct / 100, a: 'E' }] }].slice(-30); }); return d; };
      const many = (n, from = 1) => Array.from({ length: n }, (_, i) => [`reading-${from + i}`, 100]), empty = { log: {}, progress: {}, history: [], papers: [] };
      let d = empty; await save(d, 0); await notes();
      // honest practice
      for (let i = 0; i < 12; i++) await save(d = add(d, 15), 15);
      await save(d = add(d, 0, [['piano-1', 45]]), 4); await save(d = add(d, 15), 11); await save(d = add(d, 0, [['piano-1', 85]]), 90); await save(d = add(d, 0, [['piano-2', 72]]), 60);
      let n = await notes(); ok(!n.length, `ordinary practice is noted for the teacher (${why(n)})`);
      await save(d = add(d, 2700, many(4, 40)), 90000); n = await notes(); ok(why(n) === 'late' && n[0].min === 45 && n[0].passed === 4, `45 minutes practised without a connection are noted as “${why(n)}”`);
      let full = copy(d); full.history = Array.from({ length: 600 }, (_, i) => ({ d: '2026-12-01', id: 'piano-1', pct: 40 + (i % 50) })); await save(full, 90000); await notes();
      await save(full = add(full, 15, [['piano-3', 90]]), 300); await save(full = add(full, 15, [['piano-4', 90], ['piano-5', 60]]), 900); n = await notes(); ok(!n.length && full.history.length === 600, `the oldest of 600 results dropping off is noted (${why(n)})`);
      await save(d, 90000); await notes();
      await save(add(d, 1200, [['piano-6', 80]]), 600, true); n = await notes(); ok(why(n) === 'late', `20 minutes from a device that reconnects 10 minutes after another one saved are noted as “${why(n)}”`);
      await save(d, 90000); await notes(); await save(add(d, 240), 200, true); n = await notes(); ok(!n.length, `a short stretch from another device is noted (${why(n)})`);
      await save(d, 90000); await notes(); const busy = add(d, 9000, Array.from({ length: 40 }, (_, i) => [`cello-${1 + i}`, 80])); await save(busy, 90000); n = await notes(); ok(why(n) === 'late' && n[0].passed === 40 && busy.papers.length === 30, `40 tests without a connection, of which the last 30 are kept, are noted as “${why(n)}”`);
      full.history = full.history.map(x => ({ ...x, d: '2026-11-01' })); await save(full, 90000); await notes(); const far = add(full, 60000, [['tuba-1', 97], ...Array.from({ length: 650 }, (_, i) => [`violin-${1 + (i % 12)}`, 40 + (i % 60)])]); await save(far, 9e6); n = await notes(); ok(why(n) === 'late', `650 tests without a connection, more than a history holds, are noted as “${why(n)}”`);
      const older = add(empty, 600, [['piano-1', 80], ['piano-2', 90]], false); delete older.papers; await save(empty, 90000); await notes(); await save(older, 'never'); n = await notes(); ok(!n.length, `progress from before tests were kept, arriving first, is noted (${why(n)})`);
      await save(d, 90000); await notes();
      // tricks: every one is saved as it was sent, and noted
      const trick = async (what, next, ago, expected, more = () => true) => { const s = await save(next, ago), list = await notes(); ok(s === 200 && JSON.stringify(stored().data) === JSON.stringify(next), `${what}: the save was refused or changed`); ok(why(list) === expected && more(list[0]), `${what}: noted as “${why(list)}” instead of “${expected}” ${JSON.stringify(list).slice(0, 200)}`); await save(d, 90000); await notes(); };
      await trick('an edited file with 30 grades and 315 minutes', add(d, 315 * 60, many(30), false), 5, 'fast+edit', x => x.min === 315 && x.passed === 30 && x.changed === 30 && x.gap < 10 && x.lessons.length === 5);
      await trick('the same with invented tests', add(d, 315 * 60, many(30)), 5, 'fast', x => x.min === 315 && x.passed === 30);
      await trick('the same after a week', add(d, 315 * 60, many(30)), 7 * 86400, 'late', x => x.min === 315 && x.passed === 30);
      await trick('five hours more after one hour', add(d, 5 * 3600), 3600, 'fast', x => x.min === 300 && x.gap >= 3600);
      const better = copy(d); better.progress['piano-2'].best = 95; await trick('a better grade without a test', better, 600, 'edit', x => x.changed === 1 && x.lessons.join() === 'piano-2' && !x.gone);
      const again = copy(d); again.progress['piano-2'] = { best: 95, last: 95, attempts: 2 }; again.history.push({ d: '2027-01-05', id: 'piano-2', pct: 95 }); await trick('a better grade with a line in the history, but no test', again, 600, 'edit', x => x.lessons.join() === 'piano-2');
      const clean = copy(d); clean.history = clean.history.filter(x => x.pct > 50); await trick('a bad result taken out', clean, 600, 'edit', x => x.gone && x.changed === 0);
      const nicer = copy(d); nicer.history[0].pct = 100; await trick('an old result changed', nicer, 600, 'edit', x => x.gone);
      const count = copy(d); count.progress['piano-2'] = { best: 95, last: 95, attempts: 2 }; count.progress['piano-1'].attempts += 31; count.history.push({ d: '2027-01-05', id: 'piano-2', pct: 95 }); await trick('a grade without a test, behind 31 invented attempts', count, 600, 'edit', x => x.lessons.join() === 'piano-2');
      const bare = copy(again); bare.papers.push({ d: '2027-01-05', id: 'piano-2', pct: 95 }); await trick('a test without questions', bare, 600, 'edit', x => x.lessons.join() === 'piano-2');
      const line = copy(d); line.progress['piano-2'] = { best: 95, last: 95, attempts: 2 }; line.papers.push({ d: '2027-01-05', id: 'piano-2', pct: 95, k: 'x', q: [{ q: 'x', s: 1 }] }); await trick('a test that is not in the history', line, 600, 'edit', x => x.lessons.join() === 'piano-2');
      const empty1 = copy(again); empty1.papers.push({ d: '2027-01-05', id: 'piano-2', pct: 95, k: 'x', q: [{}] }); await trick('a test with an empty question', empty1, 600, 'edit', x => x.lessons.join() === 'piano-2');
      const redone = copy(again); redone.papers.push({ d: '2027-01-05', id: 'piano-2', pct: 95, k: 'x', q: Array.from({ length: 10 }, (_, i) => ({ q: 'x', s: i < 6 ? 1 : 0 })) }); await trick('a test whose answers cannot give that grade', redone, 600, 'edit', x => x.lessons.join() === 'piano-2');
      const extra = copy(d); extra.history.push({ d: '2027-01-05', id: 'piano-1', pct: 99 }); await trick('a line added to the history', extra, 600, 'edit', x => x.changed === 1);
      await save(full, 90000); await notes(); const swapped = copy(full); swapped.history = [...swapped.history.slice(1), { d: '2027-01-05', id: 'piano-1', pct: 99 }]; await trick('the oldest of 600 results exchanged for a better one', swapped, 600, 'edit', x => x.gone);
      const moved = copy(d); moved.log = { '2026-12-01': 0, '2027-01-06': Object.values(d.log).reduce((a, x) => a + x, 0) }; await trick('old practice moved to this week', moved, 600, 'fast', x => x.min >= 45);
      const words = copy(d); words.progress['piano-3'] = { best: '100', attempts: 1 }; words.progress['piano-4'] = { best: [100], attempts: 1 }; await trick('grades that are not numbers', words, 600, 'edit', x => x.changed === 2);
      const wordy = copy(d); wordy.log['2027-01-06'] = '7200'; await trick('minutes that are not a number', wordy, 600, 'fast', x => x.min >= 120);
      await trick('the clock got round by claiming another device', add(d, 5 * 3600, many(30)), 5, 'fast', () => true);
      ok(await save(add(d, 5 * 3600, many(30)), 5, true) === 200); n = await notes(); ok(why(n) === 'late' && n[0].min === 300, `claiming another device leaves no note at all (${why(n)})`); await save(d, 90000); await notes();
      for (const slow of [{ history: [...Array(200000).fill(1), 2] }, { history: [...Array(200000).fill(1), 3] }, { progress: Object.fromEntries(Array.from({ length: 30000 }, (_, i) => ['l' + i, { best: 100 }])) }]) { const t = Date.now(); await save(slow, 1000); ok(Date.now() - t < 3000, `a save keeps the server busy for ${Date.now() - t} ms`); }
      await save(d, 90000); await notes();
      let e = d, steps = 0; for (; steps < 12 && !(((await tess.store()).users.lee || {}).notes || []).length; steps++) await save(e = add(e, 60), 1);
      n = await notes(); ok(why(n) === 'fast' && steps >= 5 && steps <= 7, `a minute more every second is noted after ${steps} saves (${why(n)})`);
      await save(e = d, 90000); await notes(); for (steps = 0; steps < 12 && !(((await tess.store()).users.lee || {}).notes || []).length; steps++) await save(e = add(e, 0, many(1, 10 + steps)), 1);
      n = await notes(); ok(why(n) === 'fast' && steps >= 3 && steps <= 5, `a lesson passed every second is noted after ${steps} saves (${why(n)})`);
      await save(d, 90000); await notes(); await save(add(d, 0, [['piano-6', 99]], false), 60); await save(add(d, 0, [['piano-6', 99], ['piano-7', 99]], false), 60); n = await notes(); ok(n.length === 1 && n[0].changed === 2 && n[0].lessons.join() === 'piano-6,piano-7', `the same trick twice makes ${n.length} notes (${JSON.stringify(n).slice(0, 160)})`);
      await save(d, 90000); await notes(); ok((await lee.del('/api/data/lee')).status === 200 && !('data' in stored()), 'a student deletes their own progress'); n = await notes(); ok(why(n) === 'edit' && n[0].gone, `deleting all progress is noted as “${why(n)}”`);
      for (let i = 0; i < 14; i++) { const s = stored(); if (s.about.notes) s.about.notes.forEach(x => (x.at -= 1000)); fs.writeFileSync(file, JSON.stringify(s)); await save(add(empty, 0, [[`piano-${1 + i % 9}`, 100]], false), 2000); await save(empty, 2000); }
      n = await notes(); ok(n.length === 10, `${n.length} notes are kept`);
      // a save can hold anything at all: it is stored, and the check neither fails nor passes rubbish on
      for (const junk of [{ log: 'x', progress: [1], history: {}, papers: 7 }, { log: { a: 'b', c: -5, d: 1e308, e: null, f: [9] }, progress: { a: null, b: { best: '100' }, '<img src=x>': { best: 100, attempts: 'many' }, ['x'.repeat(5000)]: { best: 99 } }, history: [null, 5, {}], papers: [null, 3, { id: [], pct: {} }, { id: {}, pct: 5 }] }, {}, { history: 'x'.repeat(700) }, { progress: { 'piano-1': { best: true } }, log: { a: true } }]) ok(await save(junk, 1000) === 200, `a save with ${JSON.stringify(junk).slice(0, 40)} is refused`);
      n = await notes(); ok(n.every(x => x.lessons.every(id => /^[a-z0-9-]{1,40}$/.test(id)) && ['at', 'min', 'passed', 'changed', 'gap'].every(k => Number.isInteger(x[k]))), `something from a save became part of a note (${JSON.stringify(n).slice(0, 200)})`);
      // only the student's own teacher sees the notes, and can remove them
      await save(add(empty, 0, [['violin-9', 100]], false), 2000);
      const own = JSON.stringify(await lee.store()), boss = JSON.stringify(await admin.store()), other = JSON.stringify(await ann.store());
      ok(![own, boss, other].some(x => /"(notes|saved|owed)"/.test(x)), 'somebody other than the teacher is sent the notes'); ok(!/"(saved|owed)"/.test(JSON.stringify(await tess.store())), 'the teacher is sent more than the notes');
      ok((await ann.post('/api/teacher/notes-clear', { student: 'lee' })).status === 403 && (await lee.post('/api/teacher/notes-clear', { student: 'lee' })).status === 403 && stored().about.notes.length === 1, 'somebody other than the teacher can remove the notes');
      ok((await tess.post('/api/teacher/notes-clear', { student: 'lee' })).status === 200 && !('notes' in stored().about), 'the teacher cannot remove the notes');
      await tess.put('/api/data/tess', add(empty, 9e5, many(30), false)); ok(!('about' in JSON.parse(fs.readFileSync(path.join(tmp, 'progress', 's-tess.json'), 'utf8'))), 'a teacher\'s own practice is checked');
      await tess.del('/api/data/tess'); await save({ progress: { 'piano-1': { best: 88 } }, log: {} }, 90000); await notes();      // (as before)
    }
    // ---- a teacher's open class page asks what is new ----
    {
      const live = (who, cls, since) => who.post('/api/teacher/live', { cls, since }), day = '2027-02-01', sec = n => ({ log: { [day]: n }, progress: { 'piano-1': { best: 88 } }, here: 'lesson/piano-1' }), save = (n, extra) => lee.put('/api/data/lee', sec(n), extra), pause = ms => new Promise(r => setTimeout(r, ms));
      await save(1000); await pause(1100);
      let r = (await live(tess, myCls, null)).json, first = r.now;
      ok(Math.abs(first - Date.now() / 1000) < 5 && r.all.includes('lee') && r.all.join() === [...r.all].sort().join() && !Object.keys(r.students).length, 'the first question should say who is in the class, and what time it is: ' + JSON.stringify(r));
      await pause(1100); await save(1015);
      r = (await live(tess, myCls, first)).json;
      ok(r.ago.lee <= 1 && r.students.lee && r.students.lee.data.log[day] === 1015 && r.students.lee.data.here === 'lesson/piano-1' && Array.isArray(r.students.lee.notes) && Object.keys(r.students).join() === 'lee', 'practice should reach the class page with the next question: ' + JSON.stringify(r).slice(0, 300));
      ok(!/"(saved|owed|hash|salt|email|uid)"/.test(JSON.stringify(r)), 'the class page is told more than it needs'); ok(r.again === false && (await live(tess, myCls, 5)).json.again === true, 'a page from before the server was started should be told to fetch everything again');
      await pause(1100); const then = (await live(tess, myCls, null)).json.now; await pause(1100);
      r = (await live(tess, myCls, then)).json; ok(!Object.keys(r.students).length && r.ago.lee >= 1 && r.ago.lee < 10, 'without news only the time since the last practice should come: ' + JSON.stringify(r));
      // the colours and accessibility settings a student chose are kept for them, and never sent to their teacher
      const had = (await lee.get('/api/store')).json.data.lee; await lee.put('/api/data/lee', { ...had, look: { theme: 'contrast-dark', read: 'easy' } });
      ok((await lee.get('/api/store')).json.data.lee.look.theme === 'contrast-dark', 'a student\'s own colours are not kept');
      const seen = [(await live(tess, myCls, then)).json.students.lee.data, (await tess.get('/api/store')).json.data.lee]; ok(seen.every(d => d && d.progress && !('look' in d)), 'a teacher is sent the accessibility settings of a student: ' + JSON.stringify(seen).slice(0, 200));
      await lee.put('/api/data/lee', had); await pause(1100);
      await save(1015 + 900); r = (await live(tess, myCls, then)).json; ok(r.students.lee && r.ago.lee >= 2, 'a quarter of an hour in one go is not practice at this moment: ' + JSON.stringify(r.ago));
      await save(1015 + 915, { 'X-Music-Tutor-Joined': '1' }); r = (await live(tess, myCls, then)).json; ok(r.ago.lee >= 2, 'work from a device that has just reconnected is not practice at this moment: ' + JSON.stringify(r.ago));
      await save(1015 + 925); r = (await live(tess, null, then)).json; ok(r.ago.lee <= 1 && r.students.lee, 'all of a teacher\'s classes at once');
      await pause(2100); const test = n => ({ ...sec(1015 + 925), open: { d: day, id: 'piano-1', k: 'abcde', n: 9, q: Array.from({ length: n }, () => ({ q: 'x', s: 1 })) } }), send = (n, extra) => lee.put('/api/data/lee', test(n), extra), since = async () => (await live(tess, myCls, null)).json.ago.lee;
      ok(await since() >= 2, '(two seconds without a sign)'); await send(1); ok(await since() <= 1, 'the first answer in a test is not taken for practice'); await pause(2100); await send(1); ok(await since() >= 2, 'the same save again is taken for practice'); await send(2, { 'X-Music-Tutor-Joined': '1' }); ok(await since() >= 2, 'a test from a device that has just reconnected is taken for practice at this moment'); await send(3); ok(await since() <= 1, 'another answer is not taken for practice');
      await pause(2100); await lee.put('/api/data/lee', { ...test(4), log: { [day]: 1015 + 925 + 900 } }); ok(await since() >= 2, 'a test that comes with a quarter of an hour of practice is taken for one at this moment'); await save(1015 + 925);
      ok(!JSON.stringify((await live(tess, 'c-none', then)).json).includes('lee'), 'a class that isn\'t theirs should be empty');
      const other = (await live(ann, null, 0)).json, wrong = await live(ann, myCls, 0); ok(!JSON.stringify([other, wrong.json]).includes('lee'), 'another teacher hears of a student who isn\'t theirs: ' + JSON.stringify([other, wrong.json]).slice(0, 200));
      ok((await live(lee, myCls, 0)).status === 403 && (await live(admin, myCls, 0)).status === 403 && [401, 403].includes((await live(anon, myCls, 0)).status), 'only teachers may ask');
      const one = path.join(tmp, 'progress', 's-lee.json'), file = fs.readFileSync(one), late = (await live(tess, myCls, null)).json.now + 60, ask = lost => tess.post('/api/teacher/live', { cls: myCls, since: late, lost });
      fs.writeFileSync(one, '{'); await pause(5); r = (await ask(['lee', 'ann', 5])).json; ok(!Object.keys(r.students).length && r.now < late, 'a file that can\'t be read is sent anyway'); fs.writeFileSync(one, file);
      r = (await ask(['lee', 'sam', 'nobody'])).json; ok(r.students.lee && r.students.lee.data.log && !r.students.nobody, 'a student the page couldn\'t be told about is still missing once the file can be read: ' + JSON.stringify(r).slice(0, 200)); ok(!Object.keys((await ask('lee')).json.students).length && !JSON.stringify((await ann.post('/api/teacher/live', { cls: null, since: late, lost: ['lee'] })).json).includes('lee'), 'another teacher gets a student\'s progress by calling it missing');
      const t1 = (await live(tess, myCls, null)).json.now; await pause(1100); await save(1015 + 940); const fresh = fs.readFileSync(one); fs.writeFileSync(one, '{'); await pause(1100); r = (await live(tess, myCls, t1)).json; fs.writeFileSync(one, fresh); const next = (await live(tess, myCls, r.now)).json;
      ok(r.now === t1 && !r.students.lee && next.students.lee && next.students.lee.data.log[day] === 1955 && next.now > t1, 'practice that arrived while its file could not be read is never shown: ' + JSON.stringify([t1, r.now, next.now]));
      for (const junk of [['x', 'y'], [[], {}], [{ a: 1 }, -5], [myCls, 1e300], [myCls, true]]) ok((await live(tess, ...junk)).status === 200, 'an odd question fails: ' + JSON.stringify(junk));
      await lee.put('/api/data/lee', { progress: { 'piano-1': { best: 88 } }, log: {} }); await tess.post('/api/teacher/notes-clear', { student: 'lee' });      // (as before)
    }
    ok((await lee.post('/api/teacher/courses', { student: 'lee', allowed: null })).status === 403, 'a student cannot give themself every course');
    ok((await lee.post('/api/admin/update', { username: 'lee', role: 'teacher' })).status === 403, 'a student cannot make themself a teacher');
    ok((await lee.post('/api/me/password', { old: 'nope', new: 'newpw12' })).status === 403 && (await lee.post('/api/me/password', { old: 'lee123', new: 'mine123' })).status === 200, 'a student changes their own password only with the current one');
    s = await tess.store();
    ok(s.data.lee && s.data.lee.progress['piano-1'].best === 88 && !s.data.kim, 'the teacher sees their student\'s progress (and no other class\'s)');
    s = await admin.store();
    ok(!Object.keys(s.data).length, 'the admin sees nobody\'s progress');
    // password resets by a teacher, with single sign-on switched off for the moment (with it, there are none)
    ok((await admin.post('/api/admin/settings', { providers: [] })).status === 200, '(single sign-on switched off for the password checks)');
    ok((await tess.post('/api/teacher/password', { student: 'lee', password: 'reset12' })).status === 200, 'a teacher resets a student\'s password');
    ok((await lee.store()).session.me === null, 'resetting a password signs that student out everywhere');
    ok((await lee.post('/api/login', { username: 'lee', password: 'reset12' })).status === 200, 'the student signs in with the new password');
    ok((await tess.post('/api/teacher/password', { student: 'sam', password: 'x12345' })).status === 400, 'a school-account student has no password to reset');
    ok((await admin.post('/api/admin/settings', { providers: settings.providers })).status === 200, '(single sign-on switched back on)');

    // ---- single sign-on ----
    const sam = browser();
    let out = await sam.sso();
    ok(out.where === '/#/', 'single sign-on with a listed school account: ' + out.where);
    s = await sam.store();
    ok(s.session.me && s.session.me.username === 'sam' && s.session.me.login === 'sso', 'single sign-on signs the matching roster profile in');
    ok(JSON.stringify(s.session.me.picks) === '{"reading":["reading-1","reading-2","reading-5"]}', 'the student receives the lessons their teacher chose');
    ok((await sam.post('/api/teacher/courses', { student: 'sam', allowed: null, picks: null })).status === 403, 'a student cannot change their own lessons');
    ok((await browser().get(out.callback)).location === '/#/signin-error/expired', 'a sign-in reply cannot be used twice');
    idp.who = 'stranger@school.test';
    out = await browser().sso();
    ok(out.where === '/#/signin-error/not-found', 'a school account not on the roster is turned away: ' + out.where);
    const inv = (await tess.store()).users.tess.classes[violin].invite, joiner = browser();
    out = await joiner.sso('?invite=' + inv);
    s = await joiner.store();
    ok(out.where === '/#/' && s.session.me && s.session.me.teacher === 'tess' && s.session.me.cls === violin && s.session.me.login === 'sso', 'an unlisted school account with a class\'s invite joins that class');
    for (const [bad, want] of [['aud', 'untrusted'], ['iss', 'untrusted'], ['nonce', 'expired'], ['exp', 'expired']]) {
      idp.bad = bad; idp.who = 'sam@school.test';
      out = await browser().sso();
      ok(out.where === '/#/signin-error/' + want, `a token with the wrong ${bad} is refused (${out.where})`);
    }
    // ---- the token's signature ----
    idp.bad = 'forged';
    out = await browser().sso();
    ok(out.where === '/#/signin-error/untrusted', 'a token signed with someone else\'s key is refused: ' + out.where);
    idp.bad = 'unsigned';
    out = await browser().sso();
    ok(out.where === '/#/signin-error/untrusted', 'an unsigned token (alg "none") is refused: ' + out.where);
    idp.bad = null;
    const reads = idp.jwksReads;
    ok((await browser().sso()).where === '/#/' && idp.jwksReads === reads, 'the provider\'s keys are cached, not fetched for every sign-in');
    idp.kid = 'rsa-2'; idp.published = ['rsa-1', 'rsa-2', 'ec-1'];
    out = await browser().sso();
    ok(out.where === '/#/' && idp.jwksReads === reads + 1, 'after the provider rotates to a new key, its keys are re-read once and sign-in works: ' + out.where);
    idp.kid = 'ec-1';
    out = await browser().sso();
    ok(out.where === '/#/', 'a provider that signs with an elliptic-curve key (ES256) works: ' + out.where);
    idp.kid = 'rsa-1'; idp.published = ['rsa-1', 'ec-1'];
    idp.verified = false;
    out = await browser().sso();
    ok(out.where === '/#/signin-error/no-email', 'an email the provider marks unverified is refused: ' + out.where);
    idp.verified = true;
    ok((await admin.post('/api/admin/settings', { domains: 'school.test' })).status === 200, 'the admin limits sign-in to the school\'s domain');
    idp.who = 'outsider@gmail.test';
    out = await browser().sso('?invite=' + inv);
    ok(out.where === '/#/signin-error/domain', 'an account outside the school\'s domain is refused, even with an invite');
    const st = await admin.get('/api/admin/settings');
    ok(st.status === 200 && !/mock-secret/.test(st.text) && st.json.providers[0].has_secret === true, 'the settings page never shows the client secret');
    // ---- with single sign-on set up, the admin doesn't set teachers' and students' passwords ----
    ok((await admin.post('/api/admin/password', { username: 'tess', password: 'whatever1' })).status === 403, 'with single sign-on, the admin cannot reset a teacher\'s password');
    ok((await admin.post('/api/admin/password', { username: 'sam', password: 'whatever1' })).status === 403, '... or add one for a student');
    ok((await tess.post('/api/teacher/password', { student: 'lee', password: 'whatever1' })).status === 403, '... nor can a teacher reset a student\'s password');
    ok((await admin.post('/api/admin/password', { username: 'boss', password: 'adminpw' })).status === 200, '... but can still change the admin account\'s own password');
    ok((await admin.store()).session.me.username === 'boss', '... and stays signed in in that browser');
    const hashBefore = JSON.parse(fs.readFileSync(path.join(tmp, 'profiles.json'), 'utf8')).users.tess.hash;
    const imp = await admin.post('/api/admin/import', { csv: 'name,email,role,username,password\nTess Moreau,tess@school.test,teacher,tess,sneaky12' });
    ok(imp.status === 200 && imp.json.result.updated.includes('tess') && /not their password/.test(imp.json.result.errors.join(' ')) && JSON.parse(fs.readFileSync(path.join(tmp, 'profiles.json'), 'utf8')).users.tess.hash === hashBefore, '... and a roster import cannot change a password either (it says so)');
    ok((await tess.get('/api/admin/settings')).status === 403, 'only the admin reads the sign-in settings');

    // ---- security ----
    const page = await anon.get('/');
    const csp = page.headers['content-security-policy'] || '';
    ok(/script-src 'self';/.test(csp) && /frame-ancestors 'self'/.test(csp) && /object-src 'none'/.test(csp) && /frame-src 'self' https:\/\/www\.youtube-nocookie\.com;/.test(csp), 'pages carry a security policy: scripts only from this server, no framing by other sites: ' + csp);
    ok(page.headers['x-content-type-options'] === 'nosniff' && page.headers['x-frame-options'] === 'SAMEORIGIN' && page.headers['referrer-policy'] === 'same-origin', 'pages carry nosniff, X-Frame-Options and Referrer-Policy');
    ok(!/<script>|<script(?![^>]*\bsrc=)[^>]*>|\son[a-z]+="/i.test(page.text), 'the page has no inline script or inline event handlers, so the policy can forbid them');
    ok((await anon.get('/api/store')).headers['x-content-type-options'] === 'nosniff', 'data replies carry nosniff too');
    ok((await anon.get('/js/')).status === 404 && (await anon.get('/guides/')).status === 404, 'folders are not listed');
    // a sign-in reply opened in a different browser from the one that started it (a link sent to a classmate)
    idp.who = 'sam@school.test';
    const starter = browser(), st0 = await starter.get('/auth/mock/start');
    ok((st0.headers['set-cookie'] || []).some(c => /^mt_sso=[^;]+; Path=\/auth\/; HttpOnly; SameSite=Lax/.test(c)), 'starting single sign-on sets a short-lived, HttpOnly cookie for this browser');
    const back0 = new URL(await new Promise(r => http.get(st0.location, res => { res.resume(); r(res.headers.location); })));
    ok((await browser().get(back0.pathname + back0.search)).location === '/#/signin-error/expired', 'a sign-in reply only works in the browser that started it');
    const there = await starter.get(back0.pathname + back0.search); ok(there.location === '/#/', '... and still works there afterwards: ' + there.location);
    // password guessing from many made-up addresses
    ok((await admin.post('/api/admin/create', { first: 'Pat', username: 'pat', password: 'patpw12', role: 'student' })).status === 200, 'the admin adds a password student');
    let lastPw = 0;
    for (let k = 0; k < 11; k++) lastPw = (await anon.postFrom('192.0.2.' + (k + 10), '/api/login', { username: 'pat', password: 'wrong' + k })).status;
    ok(lastPw === 429, 'wrong passwords for one account from many addresses are slowed down (status ' + lastPw + ')');
    ok((await anon.postFrom('192.0.2.200', '/api/login', { username: 'pat', password: 'patpw12' })).status === 429, '... even with the right password, until five minutes have passed');
    ok((await anon.postFrom('192.0.2.201', '/api/login', { username: 'nobody-here', password: 'whatever' })).status === 403, 'an unknown username gets the same answer as a wrong password');
    // own password change signs out the other devices
    const lee1 = browser(), lee2 = browser();
    await lee1.post('/api/login', { username: 'lee', password: 'reset12' }); await lee2.post('/api/login', { username: 'lee', password: 'reset12' });
    ok((await lee1.post('/api/me/password', { old: 'reset12', new: 'reset34' })).status === 200 && (await lee2.store()).session.me === null && (await lee1.store()).session.me.username === 'lee', 'changing your own password signs you out on other devices, not this one');
    ok((await lee1.put('/api/data/lee', { progress: {}, junk: 'x'.repeat(1100 * 1024) })).status === 413, 'one profile cannot save more than 1 MB of progress');
    // ---- a teacher's own choice of lesson video ----
    s = await tess.store();
    const leeCls = s.users.lee.cls, otherCls = Object.keys(s.users.tess.classes).find(k => k !== leeCls);
    let v = await tess.post('/api/teacher/video', { lesson: 'guitar-1', url: 'https://youtu.be/AbCdEfGhIj1?si=share', cls: 'all' });
    s = await tess.store();
    ok(v.status === 200 && v.json.video.title === 'Mock video AbCdEfGhIj1' && Object.values(s.users.tess.classes).every(c => c.videos && c.videos['guitar-1'].id === 'AbCdEfGhIj1'), 'a teacher replaces a lesson\'s video for all their classes, with its title from YouTube: ' + v.text);
    v = await tess.post('/api/teacher/video', { lesson: 'guitar-1', url: 'https://www.youtube.com/watch?v=ZyXwVuTsRq2&t=10', cls: leeCls });
    s = await tess.store();
    ok(v.status === 200 && s.users.tess.classes[leeCls].videos['guitar-1'].id === 'ZyXwVuTsRq2' && (!otherCls || s.users.tess.classes[otherCls].videos['guitar-1'].id === 'AbCdEfGhIj1'), '... or for one class only');
    const leeView = await lee1.store();
    ok(leeView.users.tess.classes[leeCls].videos['guitar-1'].id === 'ZyXwVuTsRq2', 'the class\'s students receive their teacher\'s choice');
    ok((await tess.post('/api/teacher/video', { lesson: 'guitar-1', url: 'https://www.youtube.com/watch?v=blockedVid01', cls: leeCls })).status === 400, 'a video whose owner blocks playing it on other sites is refused');
    ok((await tess.post('/api/teacher/video', { lesson: 'guitar-1', url: 'https://www.youtube.com/watch?v=missingVid01', cls: leeCls })).status === 400, 'a video that doesn\'t exist is refused');
    ok((await tess.post('/api/teacher/video', { lesson: 'guitar-1', url: 'https://evil.test/watch?v=AbCdEfGhIj1', cls: leeCls })).status === 400, 'only YouTube addresses are accepted');
    ok((await tess.post('/api/teacher/video', { lesson: '../x', url: 'AbCdEfGhIj1', cls: leeCls })).status === 400, 'an unknown lesson id is refused');
    ok((await lee1.post('/api/teacher/video', { lesson: 'guitar-1', url: 'AbCdEfGhIj1', cls: leeCls })).status === 403, 'a student cannot choose videos');
    ok((await ann.post('/api/teacher/video', { lesson: 'guitar-1', url: 'AbCdEfGhIj1', cls: leeCls })).status === 404, 'a teacher cannot change another teacher\'s class');
    ok((await tess.post('/api/teacher/video', { lesson: 'guitar-1', url: null, cls: 'all' })).status === 200 && Object.values((await tess.store()).users.tess.classes).every(c => !c.videos), 'back to the default video for all classes');
    // which address a Microsoft sign-in vouches for
    const emailOf = spawnSync(PYTHON, [...PYARGS, '-c', `import classroom, json
m = {"kind": "microsoft"}
print(json.dumps([classroom.Classroom._email_of(m, {"email": "head@school.test", "preferred_username": "eve@evil.test"}),
  classroom.Classroom._email_of(m, {"email": "Head@School.test", "xms_edov": True, "preferred_username": "x@y.test"}),
  classroom.Classroom._email_of({"kind": "google"}, {"email": "a@b.test", "preferred_username": "c@d.test"})]))`], { cwd: ROOT, encoding: 'utf8' });
    ok(emailOf.stdout.trim() === '["eve@evil.test", "head@school.test", "a@b.test"]', 'Microsoft: an unverified email claim is ignored in favour of the sign-in name: ' + emailOf.stdout + emailOf.stderr);

    // ---- passwords off, rate limit, sign-out ----
    ok((await admin.post('/api/admin/settings', { passwords: false })).status === 200, 'the admin turns student and teacher passwords off');
    ok((await browser().post('/api/login', { username: 'lee', password: 'reset12' })).status === 403, 'with passwords off, a student cannot use one');
    ok((await browser().post('/api/login', { username: 'boss', password: 'adminpw' })).status === 200, 'the admin can always sign in with a password');
    ok((await admin.post('/api/admin/settings', { passwords: false, providers: [] })).status === 400, 'the last way to sign in cannot be turned off');
    const robot = browser();
    let last = 0;
    for (let k = 0; k < 9; k++) last = (await robot.post('/api/login', { username: 'tess', password: 'guess' + k })).status;
    ok(last === 429, 'repeated wrong passwords are slowed down (status ' + last + ')');
    // one address may have 8 wrong passwords and 5 new accounts in five minutes, unless the admin sets other numbers on the admin page
    ok((await admin.post('/api/admin/settings', { passwords: true, invites: true })).status === 200, 'passwords and invite links are switched on again');
    { const limits = async () => (await admin.get('/api/admin/settings')).json.password_settings, both = l => `${l.guesses.now},${l.joins.now}`, file = () => JSON.stringify(JSON.parse(fs.readFileSync(path.join(tmp, 'classroom-settings.json'), 'utf8')).password_settings), set = b => admin.post('/api/admin/password-settings', b);
      const code = Object.values((await tess.store()).users.tess.classes)[0].invite, join = (from, u) => browser().postFrom(from, '/api/join', { invite: code, first: 'Kid', username: u, password: 'kid-secret' }).then(r => r.status);
      const sign = (from, u, password) => browser().postFrom(from, '/api/login', { username: u, password }).then(r => r.status), right = (from, u) => sign(from, u, 'kid-secret'), mistype = (from, n, who) => Promise.all(Array.from({ length: n }, (_, k) => sign(from, who(k), 'mistyped')));
      const six = []; for (let k = 0; k < 6; k++) six.push(await join('198.51.100.70', 'early' + k));
      ok(both(await limits()) === '8,5' && file() === undefined && six.join() === '200,200,200,200,200,429', 'five may join from one address, not six: ' + six);
      await mistype('198.51.100.71', 7, k => 'early' + k % 5); ok(await right('198.51.100.71', 'early0') === 200, 'seven wrong passwords already stop an address');
      await mistype('198.51.100.72', 8, k => 'early' + k % 5); ok(await right('198.51.100.72', 'early0') === 429, 'eight wrong passwords do not stop an address');
      for (const [who, b] of [['a teacher', tess], ['a student', sam], ['a stranger', browser()]]) ok([401, 403].includes((await b.post('/api/admin/password-settings', { guesses: 50, joins: 50 })).status), who + ' can change the limits');
      for (const bad of [{ guesses: 2 }, { guesses: 501 }, { joins: 0 }, { joins: 501 }, { guesses: '40' }, { guesses: 8.5 }, { guesses: true }, { guesses: null }, { joins: [30] }, { guesses: 40, joins: -1 }, { length: 5 }, { length: 65 }, { number: 'yes' }, { symbol: 1 }, { cases: null }]) ok((await set(bad)).status === 400, 'taken as a limit: ' + JSON.stringify(bad));
      ok(both(await limits()) === '8,5' && file() === undefined, 'numbers that were refused changed something: ' + file());
      const told = await set({ guesses: 40, joins: 30 }); ok(told.status === 200 && both(told.json.settings) === '40,30' && file() === '{"guesses":40,"joins":30}', 'the admin cannot set the limits: ' + JSON.stringify(told.json));
      ok((await admin.post('/api/admin/settings', { passwords: true, invites: true })).status === 200 && both(await limits()) === '40,30', 'saving the sign-in settings loses the limits');
      const one = '198.51.100.77', kids = await Promise.all(Array.from({ length: 30 }, (_, k) => join(one, 'kid' + (100 + k)))); ok(kids.every(x => x === 200) && await join(one, 'kid200') === 429, 'with 30 allowed, a class of 30 cannot join from one address, or a 31st can: ' + kids);
      await mistype(one, 12, k => 'kid' + (100 + k)); ok(await right(one, 'kid120') === 200, 'with 40 allowed, twelve mistyped passwords keep the rest of the class out');
      await mistype(one, 28, k => 'kid' + (100 + k)); ok(await right(one, 'kid129') === 429, 'with 40 allowed, the 41st try is not stopped');
      await mistype('198.51.100.78', 10, () => 'kid128'); ok(await right('198.51.100.78', 'kid128') === 429 && await right('198.51.100.78', 'kid129') === 200, 'higher limits also loosen the limit of 10 for one account');
      // complexity and minimum length: 6 characters and nothing else, unless the admin asks for more. Then every new password needs it, wherever it is chosen; the old ones go on.
      const rule = async () => (await browser().store()).session.rule, says = 'at least 10 characters, with uppercase and lowercase letters, a number and a symbol like # or +'; let n = 0;
      const joinWith = password => browser().postFrom('198.51.100.' + (30 + n++), '/api/join', { invite: code, first: 'Kid', username: 'pass' + n, password });
      ok(await rule() === undefined && (await joinWith('abcdef')).status === 200 && (await joinWith('abcde')).status === 400, 'the usual rule is not 6 characters');
      ok((await set({ length: 10, cases: true, number: true, symbol: true })).status === 200 && both(await limits()) === '40,30' && (await rule()).say === says, 'the rule: ' + JSON.stringify(await rule()));
      for (const [why, pw] of Object.entries({ 'no uppercase letter': 'kid-secret-1', 'no lowercase letter': 'KID-SECRET-1', 'no number': 'Kid-secret-x', 'no symbol': 'Kidsecret123', 'a space for a symbol': 'Kid secret 1', 'nine characters': 'Kid-sec-1' })) { const r = await joinWith(pw); ok(r.status === 400 && r.json.error === `Please choose a password of ${says}.`, `a new password with ${why}: ${r.status} ${r.json.error}`); }
      ok((await joinWith('Kid-secret-1')).status === 200 && (await joinWith('Ünï-sécrét-9')).status === 200, 'a new password that fits is refused');
      const kid = browser(); ok((await kid.postFrom('198.51.100.29', '/api/login', { username: 'early1', password: 'kid-secret' })).status === 200, 'an old password ends when the rule changes');
      const twice = async (b, p, body, key) => `${(await b.post(p, { ...body, [key]: 'kid-secret2' })).status},${(await b.post(p, { ...body, [key]: 'Kid-secret-2' })).status}`;
      ok(await twice(kid, '/api/me/password', { old: 'kid-secret' }, 'new') === '400,200', 'the rule does not count for one\'s own new password');
      ok(await twice(tess, '/api/teacher/password', { student: 'early2' }, 'password') === '400,200', 'the rule does not count for what a teacher sets');
      ok(await twice(admin, '/api/admin/password', { username: 'early3' }, 'password') === '400,200' && await twice(admin, '/api/admin/create', { first: 'New', username: 'newcomer', role: 'teacher' }, 'password') === '400,200', 'the rule does not count for what the admin sets');
      ok((await set({ length: 6, cases: false, number: false, symbol: false })).status === 200 && await rule() === undefined && file() === '{"guesses":40,"joins":30}' && (await joinWith('abcdef')).status === 200, 'back to the usual rule: ' + file());
      ok((await set({ guesses: 8, joins: 5 })).status === 200 && file() === undefined && both(await limits()) === '8,5' && await right('198.51.100.78', 'kid127') === 429, 'back to the usual limits'); }
    await sam.post('/api/logout');
    ok((await sam.store()).session.me === null, 'signing out ends the session');
    ok((await tess.post('/api/teacher/delete', { student: 'lee' })).status === 200 && !(await admin.store()).users.lee, 'a teacher deletes their student');
    stop(failures ? 1 : 0);
  } catch (e) { ok(false, 'the checks crashed: ' + (e.stack || e) + '\n' + log.slice(-800)); stop(1); }
})();
