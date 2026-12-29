// Checks the home copy's emailed codes (classroom.py, home=True, with account emails set up): creating a profile,
// confirming an email address, changing the password or email, and resetting a forgotten password from another device.
// Emails go to a throw-away outbox folder (MUSIC_TUTOR_MAIL_OUTBOX) instead of being sent.
// Run with:  node tests/home-email.js      (starts its own server on a spare port, with a throw-away folder)
const { spawn, spawnSync } = require('child_process'), crypto = require('crypto'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), APP = 8836, AWAY = 'family.example.test';
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };

const profile = (first, pw, extra) => { const salt = crypto.randomBytes(16).toString('hex'); return { first, salt, hash: crypto.pbkdf2Sync(pw, Buffer.from(salt, 'hex'), 150000, 32, 'sha256').toString('hex'), created: '2026-01-01', ...(extra || {}) }; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oe-mail-')), outbox = path.join(dir, 'outbox');
fs.writeFileSync(path.join(dir, 'profiles.json'), JSON.stringify({ users: { ann: profile('Ann', 'ann-secret'), ben: profile('Ben', 'ben-secret', { email: 'ben@example.test' }), mum: profile('Mum', 'mum-secret', { role: 'admin' }) }, data: { ann: { xp: 11 } } }));

let visitors = 0;                                                   // each at an address of its own: several at one address run into the server's limits
function browser(ip, host = AWAY) {
  const jar = {}, from = ip || `198.51.100.${++visitors}`;
  const req = (method, p, body) => new Promise(resolve => {
    const data = body == null ? null : JSON.stringify(body);
    const head = { Host: host, 'X-Music-Tutor': '1', 'Cf-Connecting-Ip': from, 'X-Forwarded-For': from,
      ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...(Object.keys(jar).length ? { Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') } : {}) };
    const r = http.request({ host: '127.0.0.1', port: APP, path: p, method, agent: false, headers: head }, res => {
      (res.headers['set-cookie'] || []).forEach(c => { const [kv] = c.split(';'), [k, v] = kv.split('='); if (v) jar[k] = v; else delete jar[k]; });
      let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) { /* not JSON */ } if (j && /teacher|student|class/i.test(j.error || '')) ok(false, `the home copy answers “${j.error}”`); resolve({ status: res.statusCode, json: j, text: t }); });
    });
    r.on('error', e => resolve({ status: 0, error: e.message })); if (data) r.write(data); r.end();
  });
  return { get: p => req('GET', p, null), post: (p, body) => req('POST', p, body || {}) };
}
// Emails in the outbox, oldest first; `mail(to)` waits for the next one sent to that address.
const seen = new Set();
const letters = () => (fs.existsSync(outbox) ? fs.readdirSync(outbox).filter(f => f.endsWith('.json')).sort() : []);
async function mail(to, ms = 4000) {
  for (let t = 0; t < ms; t += 50) {
    for (const f of letters()) if (!seen.has(f)) { const m = JSON.parse(fs.readFileSync(path.join(outbox, f), 'utf8')); if (m.to === to) { seen.add(f); return m; } }
    await new Promise(r => setTimeout(r, 50));
  }
  return null;
}
const codeIn = m => ((m && m.text.match(/\b(\d{3} \d{3} \d{3})\b/)) || [])[1] || null;
const settle = () => new Promise(r => setTimeout(r, 400));          // long enough for an email that should not come
const unseen = () => letters().filter(f => !seen.has(f));

(async () => {
  const srv = spawn(PYTHON, [...PYARGS, 'server.py', String(APP)], { cwd: ROOT, env: { ...process.env, MUSIC_TUTOR_DATA: dir, MUSIC_TUTOR_HOSTS: AWAY, MUSIC_TUTOR_MAIL_OUTBOX: outbox, MUSIC_TUTOR_MAIL_FROM: 'noreply@example.test' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; srv.stdout.on('data', d => (log += d)); srv.stderr.on('data', d => (log += d));
  for (let i = 0; i < 50 && !(await browser().get('/')).status; i++) await new Promise(r => setTimeout(r, 200));
  try {
    ok((await browser().get('/api/store')).json.session.mail === true, 'the session should say account emails are set up');

    // ---- creating a profile: the email address is confirmed with a code ----
    const c = browser();
    ok((await c.post('/api/join', { first: 'Cat', username: 'cat', password: 'cat-secret' })).status === 400, 'a profile was created without an email address');
    ok((await c.post('/api/join', { first: 'Cat', username: 'cat', password: 'cat-secret', email: 'cat@example.test' })).status === 403, 'a profile was created without the emailed code');
    ok((await c.post('/api/code', { purpose: 'join', email: 'not-an-email' })).status === 400, 'a code was sent to something that is not an email address');
    ok((await c.post('/api/code', { purpose: 'join', email: 'a,b@example.test' })).status === 400, 'a code could be sent to two addresses at once');
    ok((await c.post('/api/code', { purpose: 'join', email: 'Cat@Example.test' })).status === 200, 'no code could be asked for to create a profile');
    const joinMail = await mail('cat@example.test'), joinCode = codeIn(joinMail);
    ok(joinCode && joinMail.subject.startsWith('[OpenEtude account]'), 'the code email did not arrive, has no code, or lacks the subject tag: ' + JSON.stringify(joinMail));
    ok((await c.post('/api/join', { first: 'Cat', username: 'cat', password: 'cat-secret', email: 'cat@example.test', code: '000 000 000' })).status === 403, 'a wrong code created a profile');
    ok((await c.post('/api/join', { first: 'Cat', username: 'cat', password: 'cat-secret', email: 'other@example.test', code: joinCode })).status === 403, 'a code worked for another email address');
    ok((await c.post('/api/join', { first: 'Cat', username: 'ann', password: 'cat-secret', email: 'cat@example.test', code: joinCode })).status === 409, 'a taken username was accepted');
    const c2 = browser(), made = await c2.post('/api/join', { first: 'Cat', username: 'cat', password: 'cat-secret', email: 'cat@example.test', code: joinCode });
    ok(made.status === 200, 'Cat could not create her profile with the code (after a taken username): ' + made.text);
    const cme = (await c2.get('/api/store')).json.session.me || {};
    ok(cme.username === 'cat' && cme.verified === true && cme.email === 'cat@example.test', 'the new profile should be signed in with a confirmed email: ' + JSON.stringify(cme));
    ok((await browser().post('/api/join', { first: 'Cat', username: 'cat2', password: 'cat-secret', email: 'cat@example.test', code: joinCode })).status === 403, 'a used code worked again');
    // an address that already has a profile: told so by email, no code, and the reply is the same
    const probe = await browser().post('/api/code', { purpose: 'join', email: 'cat@example.test' });
    ok(probe.status === 200, 'asking for a code for a taken address should look the same as any other: ' + probe.text);
    const taken = await mail('cat@example.test');
    ok(taken && !codeIn(taken) && /already has one/.test(taken.text), 'a taken address should get a notice, not a code: ' + JSON.stringify(taken));
    ok((await browser().post('/api/join', { first: 'Eve', username: 'eve', password: 'eve-secret', email: 'cat@example.test', code: '123456789' })).status === 403, 'joining with a taken address should look like a wrong code');

    // ---- an existing profile with no confirmed email: adds one before anything else ----
    const a = browser();
    ok((await a.post('/api/login', { username: 'ann', password: 'ann-secret' })).status === 200, 'Ann could not sign in');
    ok((await a.get('/api/store')).json.session.me.verified === false, 'Ann has no email yet, so she should be asked for one');
    ok((await a.post('/api/code', { purpose: 'email', email: 'ann@example.test' })).status === 403, 'an email code was sent without the password');
    const claim = await a.post('/api/code', { purpose: 'email', email: 'ben@example.test', password: 'ann-secret' });
    ok(claim.status === 200, 'asking to use a taken address should look like any other: ' + claim.text);
    const benNote = await mail('ben@example.test');
    ok(benNote && !codeIn(benNote) && /already has one/.test(benNote.text), 'a taken address should get a notice, not a code: ' + JSON.stringify(benNote));
    ok((await a.post('/api/me/profile', { first: 'Ann', email: 'ben@example.test', password: 'ann-secret', code: '123456789' })).status === 403, 'Ann could claim Ben\'s address');
    ok((await a.post('/api/code', { purpose: 'password' })).status === 409, 'a password code was sent to an address not confirmed');
    ok((await a.post('/api/code', { purpose: 'email', email: 'ann@example.test', password: 'ann-secret' })).status === 200, 'Ann could not ask for a code for her address');
    const annCode = codeIn(await mail('ann@example.test'));
    ok(annCode, 'Ann\'s code did not arrive');
    ok((await a.post('/api/me/profile', { first: 'Ann', email: 'ann@example.test', password: 'ann-secret' })).status === 403, 'an address was confirmed without the code');
    ok((await a.post('/api/me/profile', { first: 'Ann', email: 'ann2@example.test', password: 'ann-secret', code: annCode })).status === 403, 'a code for one address confirmed another');
    ok((await a.post('/api/me/profile', { first: 'Ann', email: 'ann@example.test', password: 'ann-secret', code: annCode })).status === 200, 'Ann could not confirm her address');
    ok((await a.get('/api/store')).json.session.me.verified === true, 'Ann\'s address should now be confirmed');
    ok((await a.post('/api/me/profile', { first: 'Annie', email: '', password: 'ann-secret' })).status === 400, 'the email address could be removed');
    ok((await a.post('/api/me/profile', { first: 'Annie', email: 'ann@example.test', password: 'ann-secret' })).status === 200, 'a name change alone should need no code');
    await settle();
    ok(!unseen().length, 'a name change sent an email');

    // ---- changing the email: a code to the new address, a notice to the old one ----
    ok((await a.post('/api/code', { purpose: 'email', email: 'ann@new.example.test', password: 'ann-secret' })).status === 200, 'Ann could not ask to change her address');
    const newCode = codeIn(await mail('ann@new.example.test')), oldMail = await mail('ann@example.test'), oldCode = codeIn(oldMail);
    ok(oldCode && /move the OpenEtude profile/.test(oldMail.text), 'the confirmed old address should get its own code: ' + JSON.stringify(oldMail));
    ok((await a.post('/api/me/profile', { first: 'Annie', email: 'ann@new.example.test', password: 'ann-secret', code: newCode })).status === 403, 'a confirmed address was replaced without the code sent to it');
    ok((await a.post('/api/me/profile', { first: 'Annie', email: 'ann@new.example.test', password: 'ann-secret', code: newCode, oldcode: newCode })).status === 403, 'the new address\'s code worked for the old one');
    ok((await a.post('/api/me/profile', { first: 'Annie', email: 'ann@new.example.test', password: 'ann-secret', code: newCode, oldcode: oldCode })).status === 200, 'Ann could not change her address with both codes (after a wrong one)');
    const notice = await mail('ann@example.test');
    ok(notice && /was just changed/.test(notice.text) && !notice.text.includes('ann@new.example.test'), 'the old address should be told of the change, without the new address: ' + JSON.stringify(notice));

    // ---- changing the password: the current password and a code (from another device: the wrong tries above count against this one) ----
    const a2 = browser();
    ok((await a2.post('/api/login', { username: 'ann', password: 'ann-secret' })).status === 200, 'Ann could not sign in on another device');
    ok((await a2.post('/api/me/password', { old: 'ann-secret', new: 'ann-new-1' })).status === 403, 'the password was changed without the emailed code');
    ok((await a2.post('/api/code', { purpose: 'password' })).status === 200, 'Ann could not ask for a password code');
    const pwCode = codeIn(await mail('ann@new.example.test'));
    ok((await a2.post('/api/me/password', { old: 'wrong-pw', new: 'ann-new-1', code: pwCode })).status === 403, 'the password was changed with the wrong current password');
    { const cp = await a2.post('/api/me/password', { old: 'ann-secret', new: 'ann-new-1', code: pwCode }); ok(cp.status === 200, 'Ann could not change her password with the code: ' + cp.text); }
    ok((await browser().post('/api/login', { username: 'ann', password: 'ann-new-1' })).status === 200, 'Ann\'s new password does not work');

    // ---- a forgotten password from another device ----
    const z = browser(), other = browser();
    await other.post('/api/login', { username: 'ann', password: 'ann-new-1' });
    ok((await z.post('/api/code', { purpose: 'recover', who: 'nobody' })).status === 200, 'asking for a code for an unknown profile should look the same');
    ok((await z.post('/api/code', { purpose: 'recover', who: 'mum' })).status === 200, 'asking for the admin\'s code should look the same');
    ok((await z.post('/api/code', { purpose: 'recover', who: 'ben' })).status === 200, 'asking for a profile with an unconfirmed address should look the same');
    await settle();
    ok(!unseen().length, 'a reset code went to an unknown profile, the admin or an unconfirmed address: ' + unseen().join());
    ok((await z.post('/api/code', { purpose: 'recover', who: 'ANN@new.example.test' })).status === 200, 'Ann could not ask for a reset code by email address');
    const r1 = codeIn(await mail('ann@new.example.test'));
    ok(r1, 'the reset code did not arrive');
    ok((await z.post('/api/recover', { who: 'ann', code: r1, password: 'x' })).status === 400, 'a too-short new password was accepted');
    const reset = await z.post('/api/recover', { who: 'ann', code: r1.replace(/ /g, '-'), password: 'ann-new-2' });
    ok(reset.status === 200, 'Ann could not reset her password with the emailed code (typed with dashes, after a too-short password): ' + reset.text);
    ok((await z.get('/api/store')).json.session.me.username === 'ann', 'a reset should sign Ann in');
    ok((await other.get('/api/store')).json.session.me === null, 'Ann\'s other sign-ins should end when her password is reset');
    ok((await browser().post('/api/recover', { who: 'ann', code: r1, password: 'ann-new-3' })).status === 403, 'a used reset code worked again');
    // five wrong tries end a code (tried from five addresses, so the per-address limit does not hide it)
    await browser().post('/api/code', { purpose: 'recover', who: 'cat' });
    const r2 = codeIn(await mail('cat@example.test'));
    for (let i = 0; i < 5; i++) await browser().post('/api/recover', { who: 'cat', code: '111111111', password: 'cat-new-2' });
    ok(r2 && (await browser().post('/api/recover', { who: 'cat', code: r2, password: 'cat-new-2' })).status === 403, 'a code still worked after five wrong tries');

    // ---- the admin asks somebody to choose a new password: they get an email, and the admin never knows the password ----
    {
      const boss = browser(), still = browser(), list = async () => (await boss.get('/api/store')).json; await boss.post('/api/login', { username: 'mum', password: 'mum-secret' });
      await still.post('/api/code', { purpose: 'join', email: 'dot@example.test' }); ok((await still.post('/api/join', { first: 'Dot', username: 'dot', password: 'dot-first-1', email: 'dot@example.test', code: codeIn(await mail('dot@example.test')) })).status === 200, '(a new profile for these checks)');
      const seenByAdmin = await list(); ok(JSON.stringify(seenByAdmin.users.dot) === '{"login":"password","mailable":true}' && seenByAdmin.users.ben.mailable === false && !Object.keys(seenByAdmin.data).length && !/Dot|Ann|Ben|example\.test/.test(JSON.stringify(seenByAdmin.users)), 'the admin should be told usernames, and whether an email can be sent, and nothing else: ' + JSON.stringify(seenByAdmin.users));
      ok((await boss.post('/api/admin/password', { username: 'dot', password: 'by-the-admin' })).status === 403 && (await browser().post('/api/login', { username: 'dot', password: 'by-the-admin' })).status === 403, 'the admin can set the password of somebody who can get an email');
      ok((await boss.post('/api/admin/reset', { username: ' Dot' })).status === 200, 'the admin could not send a password reset'); const m1 = await mail('dot@example.test'), code = codeIn(m1);
      ok(code && m1.text.includes(`http://${AWAY}/#/reset/dot\n`) && /@dot/.test(m1.text) && /24 hours/.test(m1.text) && /old password works until/.test(m1.text) && !/teacher|student/i.test(m1.text), 'the email should say what to do, with a link and a code: ' + JSON.stringify(m1));
      ok((await still.get('/api/store')).json.session.me.username === 'dot' && (await browser().post('/api/login', { username: 'dot', password: 'dot-first-1' })).status === 200, 'the old password should work until there is a new one');
      ok((await browser().post('/api/recover', { who: 'cat', code, password: 'cat-stolen' })).status === 403, 'the code works for somebody else'); const n = browser(), set = await n.post('/api/recover', { who: 'dot', code, password: 'dot-second-2' });
      ok(set.status === 200 && (await n.get('/api/store')).json.session.me.username === 'dot' && (await still.get('/api/store')).json.session.me === null && (await browser().post('/api/login', { username: 'dot', password: 'dot-first-1' })).status === 403, 'Dot could not choose a new password with the code, or the old one still works: ' + set.text);
      ok((await browser().post('/api/recover', { who: 'dot', code, password: 'dot-third-3' })).status === 403, 'the code works twice');
      // who may, and to whom
      ok((await n.post('/api/admin/reset', { username: 'cat' })).status === 403 && (await browser().post('/api/admin/reset', { username: 'cat' })).status === 401, 'somebody other than the admin can send a password reset');
      ok((await boss.post('/api/admin/reset', { username: 'ben' })).status === 409 && (await boss.post('/api/admin/reset', { username: 'nobody' })).status === 404 && (await boss.post('/api/admin/reset', { username: 'mum' })).status === 404 && (await boss.post('/api/admin/reset', {})).status === 404, 'a reset goes to an unconfirmed address, or to nobody');
      ok((await boss.post('/api/admin/password', { username: 'ben', password: 'ben-by-hand' })).status === 200 && (await browser().post('/api/login', { username: 'ben', password: 'ben-by-hand' })).status === 200, 'the admin can\'t help somebody who has no confirmed address');
      // opened on the OpenEtude computer itself there is no address to send: the email says where to go
      const local = browser('203.0.113.77', 'localhost:' + APP); await local.post('/api/login', { username: 'mum', password: 'mum-secret' }); await settle(); ok(!unseen().length, 'an email that should not have been sent: ' + unseen().length);
      ok((await local.post('/api/admin/reset', { username: 'cat' })).status === 200, 'a reset could not be sent from the OpenEtude computer'); const m2 = await mail('cat@example.test'); ok(codeIn(m2) && !/http|localhost/.test(m2.text) && /Forgot password/.test(m2.text) && /already have a code/.test(m2.text), 'an email with an address that leads nowhere: ' + JSON.stringify(m2));
      const odd = browser('203.0.113.78', AWAY + ':9999'); await odd.post('/api/login', { username: 'mum', password: 'mum-secret' }); await odd.post('/api/admin/reset', { username: 'cat' }); const m3 = await mail('cat@example.test'); ok(codeIn(m3) && !/http|9999/.test(m3.text), 'a link leads to another port, where somebody else may be listening: ' + JSON.stringify(m3));
      // an email that can't be sent: the admin is told, and its code is void
      fs.renameSync(outbox, outbox + '.away'); fs.writeFileSync(outbox, ''); const gone = await boss.post('/api/admin/reset', { username: 'ann' }); fs.rmSync(outbox); fs.renameSync(outbox + '.away', outbox); ok(gone.status === 503 && /could not be sent/.test(gone.json.error), 'an email that was not sent is reported as sent: ' + gone.text);
      let last = 0; for (let i = 0; i < 3; i++) last = (await boss.post('/api/admin/reset', { username: 'dot' })).status; ok(last === 429, 'there is no limit on how many resets one person is sent: ' + last); await settle(); letters().forEach(f => seen.add(f));
      // a code belongs to the password it replaces, whenever it was made; and an email that fails takes only its own code with it
      const race = spawnSync(PYTHON, [...PYARGS, '-c', `
import sys, threading
sys.path.insert(0, ${JSON.stringify(ROOT)})
import classroom as c
store = {'users': {'boss': {'role': 'admin'}, 'dot': {'first': 'Dot', 'salt': 'aa' * 16, 'hash': 'one', 'email': 'dot@b.test', 'everified': True}}, 'data': {}}
room = c.Classroom(${JSON.stringify(fs.mkdtempSync(path.join(dir, 'race-')))}, lambda: store, lambda s: None, threading.Lock(), home=True); room.mail = {'from': 'x@b.test'}; room._need = lambda h, role: 'boss'; room._may_send = lambda *a, **k: True
class H: headers = {'Host': 'family.test'}; client_address = ('127.0.0.1', 1); server = type('S', (), {'server_address': ('', 80), 'is_tls': False})
sent = []
def ok(to, subject, text, wait=False): sent.append(text.split('there:')[1].split()[:3]); return True
room._mail = ok; room.send_reset(H, {'username': 'dot'}); code = ' '.join(sent[-1]); r = store['users']['dot']
r['hash'] = 'two'; print(room._take_code('recover:dot', code, email='dot@b.test', pw=c.pw_tag(r)))
def fails(to, subject, text, wait=False): sent.append(room._new_code('recover:dot', email='dot@b.test', pw=c.pw_tag(r))); return False
room._mail = fails
try: room.send_reset(H, {'username': 'dot'})
except c.Refused as e: print(e.code)
print(room._take_code('recover:dot', sent[-1], email='dot@b.test', pw=c.pw_tag(r)))
room._mail = lambda *a, **k: False
try: room.send_reset(H, {'username': 'dot'})
except c.Refused: print('recover:dot' in room.codes)`], { encoding: 'utf8' }); ok(race.stdout.trim().split(/\s+/).join() === 'False,503,True,False', 'a code outlives the password it was for, or a failed email takes a newer code with it: ' + race.stdout + race.stderr.slice(-400));
      const clock = spawnSync(PYTHON, [...PYARGS, '-c', `
import sys, threading, time
sys.path.insert(0, ${JSON.stringify(ROOT)})
import classroom as c
room = c.Classroom(${JSON.stringify(fs.mkdtempSync(path.join(dir, 'clock-')))}, lambda: {'users': {}, 'data': {}}, lambda s: None, threading.Lock(), home=True); real = time.time
for hours in (23, 25):
    code = room._new_code('recover:ann', minutes=c.RESET_HOURS * 60, email='a@b.test'); c.time.time = lambda: real() + hours * 3600
    print(room._take_code('recover:ann', code, email='a@b.test')); c.time.time = real`], { encoding: 'utf8' }); ok(clock.stdout.trim().split(/\s+/).join() === 'True,False', 'the code in such an email should work for a day: ' + clock.stdout + clock.stderr.slice(-300));
    }

    // ---- limits on how many emails are sent ----
    const s = browser();
    let last = 0;
    for (let i = 0; i < 4; i++) last = (await s.post('/api/code', { purpose: 'recover', who: 'cat' })).status;
    ok(last === 429, 'a fourth code for one profile within 15 minutes was sent');
    ok((await browser().post('/api/code', { purpose: 'recover', who: 'cat@example.test' })).status === 200 && true, 'the address form should still answer');
    await new Promise(r => setTimeout(r, 400));
    ok(letters().filter(f => JSON.parse(fs.readFileSync(path.join(outbox, f), 'utf8')).to === 'cat@example.test').length <= 2 + 3, 'more reset codes than the limit reached Cat');

    // ---- the admin is not part of this ----
    const m = browser();
    await m.post('/api/login', { username: 'mum', password: 'mum-secret' });
    ok((await m.post('/api/code', { purpose: 'password' })).status === 403, 'the admin was sent a password code');
    ok((await m.post('/api/me/password', { old: 'mum-secret', new: 'mum-new-1' })).status === 200, 'the admin password change should need no code');

    // ---- no codes on disk, nothing secret sent ----
    const files = ['profiles.json', 'sessions.json'].map(f => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '').join('');
    ok(![joinCode, annCode, newCode, pwCode, r1].some(x => x && files.includes(x.replace(/ /g, ''))), 'an emailed code was saved in a file');
    ok(!/"(hash|salt|everified)"/.test((await a.get('/api/store')).text.replace(/"verified"/g, '')), 'a hash, salt or internal flag was sent to the browser');
  } catch (e) { ok(false, 'crashed: ' + (e.stack || e)); }
  srv.kill();
  fs.rmSync(dir, { recursive: true, force: true });
  if (failures) console.log(log.slice(-3000));
  console.log(`${checks} checks, ${failures} failure${failures === 1 ? '' : 's'}${failures ? '' : ' - all passed'}`);
  process.exit(failures ? 1 : 0);
})();
