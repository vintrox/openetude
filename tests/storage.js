// Checks that trouble with the storage never loses anyone's progress: while profiles.json can't be read (or saved),
// OpenEtude says so and changes nothing; a damaged file is put back from the newest good daily copy, once.
// Run with:  node tests/storage.js      (starts its own servers on a spare port, each with a throw-away folder)
const { spawn, spawnSync } = require('child_process'), crypto = require('crypto'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8846;
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
const CAN_LOCK = process.platform !== 'win32' && process.getuid() !== 0;      // taking away permission is how a file is made unreadable here
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await fn()) return true; return false; };

const profile = first => { const salt = crypto.randomBytes(16).toString('hex'); return { first, salt, hash: crypto.pbkdf2Sync('secret-1', Buffer.from(salt, 'hex'), 150000, 32, 'sha256').toString('hex'), created: '2026-01-01' }; };
const people = { ann: profile('Ann'), ben: profile('Ben') };
const store = xp => JSON.stringify({ users: people, data: { ann: { xp }, ben: { xp: 5 } } });

const temps = [];
function folder(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oe-storage-')); temps.push(dir);
  fs.mkdirSync(path.join(dir, 'backups'));
  Object.entries(files).forEach(([f, text]) => fs.writeFileSync(path.join(dir, f), text));
  return { dir, file: path.join(dir, 'profiles.json'), read: () => fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8'), xp: () => JSON.parse(fs.readFileSync(path.join(dir, 'profiles.json'), 'utf8')).data.ann.xp,
    damaged: () => fs.readdirSync(dir).filter(f => f.startsWith('profiles.damaged-')) };
}
function request(method, p, body, cookie, extra = {}) {
  return new Promise(resolve => {
    const data = body == null ? null : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, agent: false, headers: { Host: 'localhost:' + PORT, 'X-Music-Tutor': '1', ...extra, ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}) } }, res => {
      let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch (e) { /* not JSON */ } resolve({ status: res.statusCode, json: j, cookie: (res.headers['set-cookie'] || [''])[0].split(';')[0] }); });
    });
    r.on('error', e => resolve({ status: 0, error: e.message })); r.setTimeout(20000, () => r.destroy(new Error('timeout'))); if (data) r.write(data); r.end();
  });
}
async function server(dir, fn, args = [], waitForIt = true) {
  const srv = spawn(PYTHON, [...PYARGS, '-u', 'server.py', String(PORT), ...args], { cwd: ROOT, env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MUSIC_TUTOR_'))), MUSIC_TUTOR_DATA: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  const it = { log: '', code: null }; srv.stdout.on('data', d => (it.log += d)); srv.stderr.on('data', d => (it.log += d));
  const gone = new Promise(r => srv.on('close', c => { it.code = c; r(); }));
  it.up = () => /is running at/.test(it.log);
  try { if (waitForIt) ok(await until(it.up), 'the server did not start: ' + it.log); await fn(it); } finally { srv.kill(); await gone; }
}
const signIn = async (who = 'ann') => (await request('POST', '/api/login', { username: who, password: 'secret-1' })).cookie;

(async () => {
  // ---- a new installation: no file and no daily copies is simply empty ----
  let f = folder({});
  await server(f.dir, async () => {
    ok((await request('GET', '/api/store')).status === 200, 'a new, empty installation should work');
    ok((await request('POST', '/api/join', { first: 'Cat', username: 'cat', password: 'secret-1' })).status === 200, 'the first profile could not be created');
    ok('cat' in JSON.parse(f.read()).users, 'the first profile was not saved');
    fs.renameSync(f.file, f.file + '.away');
    ok((await request('GET', '/api/store')).status === 503, 'a file that disappears while running should not look like an empty installation');
    fs.renameSync(f.file + '.away', f.file);
    ok((await request('GET', '/api/store')).status === 200, 'it should carry on once the file is back');
  });

  // ---- the file can't be read for a while: nothing is changed, and nothing older is used ----
  if (CAN_LOCK) {
    f = folder({ 'profiles.json': store(100), 'backups/profiles-2026-01-01.json': store(1) });
    await server(f.dir, async () => {
      const ann = await signIn(), ben = await signIn('ben'); ok(ann && ben, 'Ann and Ben could not sign in');
      await request('PUT', '/api/data/ann', { xp: 101 }, ann); await request('PUT', '/api/data/ann', { xp: 150 }, ann);   // today's daily copy now has an older score
      const before = f.read();
      fs.chmodSync(f.file, 0);
      const get = await request('GET', '/api/store', null, ann), put = await request('PUT', '/api/data/ben', { xp: 6 }, ben), join = await request('POST', '/api/join', { first: 'Dan', username: 'dan', password: 'secret-1' });
      ok(get.status === 503 && put.status === 503 && join.status === 503, `while the file can't be read, reading, saving and signing up should say so (503): ${get.status} ${put.status} ${join.status}`);
      ok(!/profiles\.json|Permission|oe-storage/.test(JSON.stringify([get.json, put.json, join.json])), 'the reply gives away file details: ' + JSON.stringify(get.json));
      fs.chmodSync(f.file, 0o600);
      ok(f.read() === before, 'the file was changed while it could not be read (Ann had 150, now ' + f.xp() + ')');
      ok(!f.damaged().length, 'a file that only could not be read was treated as damaged');
      ok((await request('PUT', '/api/data/ann', { xp: 102 }, ann)).status === 200 && f.xp() === 102, 'saving should work again afterwards');
      // a moment's trouble isn't noticed at all
      fs.chmodSync(f.file, 0); setTimeout(() => fs.chmodSync(f.file, 0o600), 250);
      ok((await request('PUT', '/api/data/ann', { xp: 103 }, ann)).status === 200 && f.xp() === 103, 'a quarter of a second\'s trouble should be ridden out');
      // the folder can't be written to
      fs.chmodSync(f.dir, 0o500);
      const full = await request('PUT', '/api/data/ann', { xp: 104 }, ann);
      fs.chmodSync(f.dir, 0o700);
      ok(full.status === 503 && f.xp() === 103, `a save that fails should say so and leave the file alone: ${full.status}, ${f.xp()}`);
    });

    // ---- the same at start-up: it waits ----
    fs.chmodSync(f.file, 0);
    await server(f.dir, async it => {
      await wait(3000);
      ok(!it.up() && it.code === null, 'it should wait for the file at start-up: ' + it.log);
      fs.chmodSync(f.file, 0o600);
      ok(await until(it.up), 'it should start once the file can be read: ' + it.log);
      ok(f.xp() === 103, 'progress changed over a start-up with storage trouble: ' + f.xp());
    }, [], false);
  } else console.log('  (skipped the unreadable-file checks: they need an ordinary account on macOS or Linux)');

  // ---- the file is missing, but there are daily copies: not a new installation ----
  f = folder({ 'profiles.json': store(100) });
  fs.renameSync(f.file, path.join(f.dir, 'backups', 'profiles-2026-01-01.json'));
  await server(f.dir, async it => {
    await wait(2500);
    ok(!it.up() && !fs.existsSync(f.file), 'with daily copies but no profiles.json it should not start with no profiles');
  }, [], false);

  // ---- the file is damaged: back to the newest good copy, once ----
  f = folder({ 'profiles.json': store(100), 'backups/profiles-2026-01-01.json': store(1), 'backups/profiles-2026-01-02.json': store(2), 'backups/profiles-2026-01-03.json': '{"users": {"an', 'backups/profiles-2026-01-04.json': '[]', 'backups/notes.json': store(9) });
  await server(f.dir, async () => {
    const ann = await signIn();
    fs.writeFileSync(f.file, '{"users": {"ann": {"fir');
    const all = await Promise.all(Array.from({ length: 8 }, () => request('GET', '/api/store', null, ann)));
    ok(all.every(r => r.status === 200 && r.json.data.ann.xp === 2), 'it should go back to the newest daily copy that is whole: ' + all.map(r => r.status + ':' + (r.json && r.json.data && r.json.data.ann && r.json.data.ann.xp)).join(' '));
    ok(f.xp() === 2, 'the restored copy should be saved as profiles.json');
    ok(f.damaged().length === 1 && fs.readFileSync(path.join(f.dir, f.damaged()[0]), 'utf8') === '{"users": {"ann": {"fir', 'the damaged file should be kept, once: ' + f.damaged().join());
    ok((await request('PUT', '/api/data/ann', { xp: 3 }, ann)).status === 200 && f.xp() === 3, 'saving should work after a restore');
  });

  // ---- damaged, with nothing whole to go back to: left exactly as it is ----
  f = folder({ 'profiles.json': store(100) });
  await server(f.dir, async () => {
    const ann = await signIn();
    fs.writeFileSync(f.file, '{"users": {"ann"');
    ok((await request('PUT', '/api/data/ann', { xp: 1 }, ann)).status === 503 && (await request('POST', '/api/join', { first: 'Dan', username: 'dan', password: 'secret-1' })).status === 503, 'with no copy to go back to, it should stop rather than start again with no profiles');
    ok(f.read() === '{"users": {"ann"', 'a damaged file with no copy to go back to was overwritten');
  });

  // ---- the school copy's settings: never replaced by a new set-up because they could not be read ----
  f = folder({ 'profiles.json': store(100), 'classroom-settings.json': '{"setup_done": true, "prov' });
  await server(f.dir, async it => {
    await wait(2500);
    ok(!it.up() && fs.readFileSync(path.join(f.dir, 'classroom-settings.json'), 'utf8') === '{"setup_done": true, "prov', 'school settings that could not be read were replaced');
  }, ['--classroom'], false);

  // ---- the file turns up while the first profile is being made: never written over ----
  f = folder({});
  await server(f.dir, async () => {
    await request('GET', '/api/store');
    fs.writeFileSync(f.file, store(100));                    // as if the storage had only just appeared
    const r = await request('POST', '/api/join', { first: 'Dan', username: 'dan', password: 'secret-1' });
    ok(f.xp() === 100 && 'ann' in JSON.parse(f.read()).users, `profiles that appeared late were overwritten (${r.status})`);
  });
  const race = spawnSync(PYTHON, [...PYARGS, '-c', `
import os, sys
sys.path.insert(0, ${JSON.stringify(ROOT)}); sys.argv = ['server.py']
import server
empty = server.load()
open(server.FILE, 'w').write('{"users": {"ann": {}}}')
try:
    server.save(empty); print('OVERWRITTEN')
except server.StorageTrouble:
    print('refused', 'ann' in server.load()['users'])`], { env: { ...process.env, MUSIC_TUTOR_DATA: folder({}).dir }, encoding: 'utf8' });
  ok(/refused True/.test(race.stdout), 'a save began from "no profiles" wrote over profiles that had appeared: ' + race.stdout + race.stderr);

  // ---- progress from a browser that has not seen the newest: handed back to combine, never written over it ----
  f = folder({ 'profiles.json': store(100) });
  await server(f.dir, async () => {
    const ann = await signIn(), first = (await request('GET', '/api/store', null, ann)).json;
    ok(/^[0-9a-f]{24}$/.test(first.rev), 'the store should say which version of the progress it is: ' + first.rev);
    const put = (xp, rev) => request('PUT', '/api/data/ann', { xp }, ann, rev == null ? {} : { 'X-Music-Tutor-Rev': rev });
    const a = await put(110, first.rev);
    ok(a.status === 200 && a.json.rev && a.json.rev !== first.rev, 'a save from the newest version should work and say the new version');
    const b = await put(105, first.rev);
    ok(b.status === 409 && b.json.saves.length === 1 && b.json.saves[0][0] === a.json.rev && b.json.data.xp === 110 && b.json.rev === a.json.rev && f.xp() === 110, 'a save from an older version should be handed the newest and change nothing: ' + JSON.stringify(b.json));
    ok((await put(111, b.json.rev)).status === 200 && f.xp() === 111, 'a save after combining should work');
    ok((await put(112)).status === 200 && f.xp() === 112, 'a page from before this change can still save');
  });

  // ---- a school: the accounts in profiles.json, and a file for each student's progress ----
  {
    const kid = first => ({ ...profile(first), teacher: 'tess', cls: 'c1' }), crowd = { boss: { ...profile('Boss'), role: 'admin' }, tess: { ...profile('Tess'), role: 'teacher', classes: { c1: { name: 'One', invite: 'inv1' } } }, ann: kid('Ann'), ben: kid('Ben'), con: kid('Con') };
    const whole = (xp, more = {}) => JSON.stringify({ users: crowd, data: { ann: { xp, song: 'half a character: \ud83c' }, ben: { xp: 5 }, tess: { xp: 7 }, ...more } }, null, 1), conf = { 'classroom-settings.json': '{"setup_done": true, "passwords": true, "invites": true}' };
    const room = files => { const x = folder({ ...conf, ...files }), of = u => path.join(x.dir, 'progress', `s-${u}.json`), read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
      return { ...x, of, accounts: () => read(x.file), kid: u => (fs.existsSync(of(u)) ? read(of(u)) : null), files: () => (fs.existsSync(path.join(x.dir, 'progress')) ? fs.readdirSync(path.join(x.dir, 'progress')).sort().join(' ') : ''), copies: () => fs.readdirSync(path.join(x.dir, 'backups')).filter(n => /^profiles-/.test(n)).sort(), copy: n => read(path.join(x.dir, 'backups', n)) }; };
    const school = (x, fn, wait) => server(x.dir, fn, ['--classroom'], wait), get = async c => (await request('GET', '/api/store', null, c)), put = (u, body, c, extra) => request('PUT', '/api/data/' + u, body, c, extra), today = () => { const d = new Date(); return `profiles-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`; };

    // an update from release 1.3: everything was in profiles.json
    let x = room({ 'profiles.json': whole(100) }); const before = x.read();
    await school(x, async it => {
      const a = x.accounts();
      ok(x.files() === 's-ann.json s-ben.json s-tess.json' && a.data === 'progress/' && a.files.join() === 'ann,ben,tess' && !/"xp"/.test(x.read()), `an update should give each student's progress its own file: ${x.files()} ${JSON.stringify(a).slice(-80)}`);
      ok(JSON.stringify(a.users, (k, v) => (k === 'uid' ? undefined : v)) === JSON.stringify(crowd) && x.kid('ann').data.xp === 100 && x.kid('ann').data.song === JSON.parse(whole(1)).data.ann.song && x.kid('ann').user === 'ann', 'accounts or progress changed on the way');
      ok(x.copies().join() === today() && fs.readFileSync(path.join(x.dir, 'backups', today()), 'utf8') === before, 'the file from before the update should be kept as today\'s copy');
      if (process.platform !== 'win32') ok([x.file, x.of('ann'), path.join(x.dir, 'backups', today())].every(p => (fs.statSync(p).mode & 0o77) === 0), 'other people on this computer can read the profiles');
      const ann = await signIn(), ben = await signIn('ben'), tess = await signIn('tess'), inode = p => fs.statSync(p).ino, was = [x.file, x.of('ben')].map(inode);
      ok((await get(ann)).json.data.ann.xp === 100 && Object.keys((await get(tess)).json.data).sort().join() === 'ann,ben,tess', 'a student and their teacher should see the progress as before');
      for (let i = 1; i <= 3; i++) await put('ann', { xp: 100 + i }, ann);
      ok(x.kid('ann').data.xp === 103 && x.kid('ann').about.saved > 0 && [x.file, x.of('ben')].map(inode).join() === was.join(), 'saving one student\'s progress should touch nothing but their own file');
      // many at once, as in a lesson
      const all = await Promise.all(Array.from({ length: 40 }, (_, i) => (i % 2 ? put('ann', { xp: 200 + i }, ann) : put('ben', { xp: 300 + i }, ben))).concat(Array.from({ length: 10 }, () => get(tess))));
      ok(all.every(r => r.status === 200) && x.kid('ann').data.xp >= 200 && x.kid('ben').data.xp >= 300, 'forty saves and ten views at once: ' + all.map(r => r.status).join(' '));
      // a username Windows can't use for a file; half a character; deleting
      const con = await signIn('con'); ok((await put('con', { xp: 1, t: '\udfb5' }, con)).status === 200 && x.files().includes('s-con.json') && (await get(con)).json.data.con.t === '\udfb5' && x.accounts().files.includes('con'), 'a first save should make the student\'s file');
      fs.writeFileSync(x.of('con') + '.damaged-1', '{'); fs.writeFileSync(path.join(x.dir, 'progress', 's-con.json.damaged-1.json'), '{}');      // (the second would be another student's, called con.json.damaged-1)
      ok((await request('POST', '/api/teacher/delete', { student: 'con' }, tess)).status === 200 && x.files() === 's-ann.json s-ben.json s-con.json.damaged-1.json s-tess.json' && !x.accounts().files.includes('con'), 'deleting a student should delete their file, and nobody else\'s: ' + x.files());
      ok((await request('DELETE', '/api/data/ben', null, ben)).status === 200 && !('data' in x.kid('ben')) && !(await get(tess)).json.data.ben && (await get(ben)).status === 200, 'a student\'s own deletion should leave no progress');
      await put('ben', { xp: 6 }, ben);
    });

    // the next day: the copy of the day has everything in one file, and can be put back by hand
    fs.renameSync(path.join(x.dir, 'backups', today()), path.join(x.dir, 'backups', 'profiles-2026-01-01.json'));
    await school(x, async () => {
      const ann = await signIn(); await put('ann', { xp: 500 }, ann); await put('ann', { xp: 501 }, ann);
      const c = x.copy(today()); ok(c.data.ann.xp >= 200 && c.data.ann.xp < 300 && c.data.ben.xp === 6 && c.data.tess.xp === 7 && c.checks.ann.saved > 0 && !('con' in c.users) && c.users.ann.hash === crowd.ann.hash, 'the copy of the day should hold everything as it was before the first change: ' + JSON.stringify(c.data));
    });
    fs.copyFileSync(path.join(x.dir, 'backups', 'profiles-2026-01-01.json'), x.file);
    await school(x, async () => {
      const con = await signIn('con'), s = (await get(await signIn('tess'))).json; ok(con && s.data.ann.xp === 100 && s.data.ben.xp === 5 && x.kid('ann').data.xp === 100 && x.accounts().data === 'progress/', 'a daily copy put back by hand should replace accounts and progress: ' + JSON.stringify(s.data));
      ok(!(await get(con)).json.data.con, 'a student without progress in the copy should have none');
    });

    // a power cut half-way through the update: some files are there, profiles.json is still the old one
    x = room({ 'profiles.json': whole(100) }); fs.mkdirSync(path.join(x.dir, 'progress')); fs.writeFileSync(x.of('ann'), '{"user":"ann","data":{"xp":3}}'); fs.writeFileSync(x.of('ben') + '.tmp', '{"us');
    await school(x, async () => ok(x.kid('ann').data.xp === 100 && x.kid('ben').data.xp === 5 && x.accounts().files.join() === 'ann,ben,tess', 'an update that was interrupted should start again'));

    // damage: the accounts, one student's file, a missing file
    fs.writeFileSync(path.join(x.dir, 'backups', 'profiles-2026-01-02.json'), whole(90, { ann: { xp: 90 } })); fs.rmSync(path.join(x.dir, 'backups', today()));
    await school(x, async it => {
      let ann = await signIn(); const tess = await signIn('tess'), ben = await signIn('ben');
      await put('ann', { xp: 120 }, ann); fs.rmSync(path.join(x.dir, 'backups', today()));
      fs.writeFileSync(x.file, '{"users": {"ann"');
      const many = await Promise.all(Array.from({ length: 6 }, () => get(ann)));
      ok(many.every(r => r.status === 200 && r.json.data.ann.xp === 120) && x.damaged().length === 1 && x.accounts().files.join() === 'ann,ben,tess', 'with only the accounts damaged, they should come from the daily copy and the progress should stay: ' + many.map(r => r.status + ':' + JSON.stringify((r.json.data || {}).ann)).join(' '));
      fs.writeFileSync(x.of('ann'), '{"user":"ann","da');
      const some = await Promise.all(Array.from({ length: 6 }, () => get(ann)));
      ok(some.every(r => r.status === 200 && r.json.data.ann.xp === 90) && /s-ann\.json\.damaged-\d+/.test(x.files()) && x.kid('ben').data.xp === 5, 'one student\'s damaged file should come from the newest copy, and be kept once: ' + x.files());
      ok(x.files().match(/damaged/g).length === 1, 'the damaged file was kept more than once');
      fs.rmSync(x.of('ben')); ok((await get(tess)).json.data.ben.xp === 5 && x.kid('ben').data.xp === 5, 'a missing file should come from the newest copy');
      // nothing to go back to: only this student has to wait
      fs.readdirSync(path.join(x.dir, 'backups')).forEach(n => fs.rmSync(path.join(x.dir, 'backups', n)));
      fs.writeFileSync(x.of('ben'), '{"user":"ann","data":{"xp":1}}');      // (somebody else's)
      const mine = await put('ben', { xp: 1 }, ben), view = await get(tess), other = await put('ann', { xp: 91 }, ann);
      ok(mine.status === 503 && (await get(ben)).status === 503 && fs.readFileSync(x.of('ben'), 'utf8') === '{"user":"ann","data":{"xp":1}}', 'a damaged file with no copy to go back to should be left alone');
      ok(view.status === 200 && view.json.users.ben.trouble === true && !view.json.data.ben && view.json.data.ann.xp === 90 && other.status === 200, 'and the rest of the class should carry on: ' + view.status + ' ' + other.status);
      ok((it.log.match(/progress of ben/g) || []).length <= 3 && /write \{"user": "ben", "uid": "old-[0-9a-f]{12}"\}/.test(it.log), 'the server\'s window should say what is wrong, but not for every request: ' + (it.log.match(/progress of ben/g) || []).length);
      ok(!('ben' in x.copy(today()).data) && x.copy(today()).data.ann.xp === 90 && x.copy(today()).missing.join() === 'ben', 'the copy of the day should be made without them, and say so');
      fs.writeFileSync(x.of('ben'), /write (\{"user": "ben"[^}]*\})/.exec(it.log)[1]); ok((await put('ben', { xp: 2 }, ben)).status === 200 && x.kid('ben').data.xp === 2, 'after that is put right, saving should work');
      // the whole folder is missing: a drive that isn't there, or an incomplete move
      const con = await signIn('con'); fs.renameSync(path.join(x.dir, 'progress'), path.join(x.dir, 'away'));
      const none = await get(ann); fs.rmSync(path.join(x.dir, 'backups', today())); ok(none.status === 503 && (await put('ann', { xp: 1 }, ann)).status === 503 && (await put('con', { xp: 1 }, con)).status === 503 && (await request('POST', '/api/teacher/class-goal', { cls: 'c1', goal: { min: 50, days: 3 } }, tess)).status === 503 && !fs.existsSync(path.join(x.dir, 'progress')) && !x.copies().length, 'without the folder nothing should be saved, no copy made and nobody taken for a beginner: ' + none.status);
      fs.renameSync(path.join(x.dir, 'away'), path.join(x.dir, 'progress')); ok((await get(ann)).json.data.ann.xp === 91, 'it should carry on once the folder is back');
      // leftovers go after two weeks
      const [old, young, theirs] = ['s-gone.json', 's-new.json', 'ann before the repair.json'].map(n => path.join(x.dir, 'progress', n)), then = Date.now() / 1000 - 15 * 86400; [old, young, theirs].forEach(p => fs.writeFileSync(p, '{}')); [old, theirs, x.of('ben')].forEach(p => fs.utimesSync(p, then, then));
      fs.rmSync(path.join(x.dir, 'backups', today()), { force: true }); await put('ann', { xp: 92 }, ann); ok(!fs.existsSync(old) && fs.existsSync(young) && fs.existsSync(x.of('ben')) && fs.existsSync(theirs), 'only the app\'s own files that belong to nobody and are two weeks old should be tidied away: ' + x.files()); fs.rmSync(theirs);
    });
    if (CAN_LOCK) await school(x, async () => {
      const ann = await signIn(), ben = await signIn('ben'); fs.chmodSync(x.of('ann'), 0); const a = await put('ann', { xp: 1 }, ann), b = await put('ben', { xp: 3 }, ben); fs.chmodSync(x.of('ann'), 0o600);
      ok(a.status === 503 && b.status === 200 && x.kid('ann').data.xp === 92 && !x.files().match(/ann\S*damaged/g).slice(1).length, 'a file that can\'t be read for a while should only hold up its student, and not be taken for damaged');
      fs.chmodSync(x.of('ann'), 0); setTimeout(() => fs.chmodSync(x.of('ann'), 0o600), 250); ok((await put('ann', { xp: 93 }, ann)).status === 200, 'a quarter of a second\'s trouble with a student\'s file should be ridden out');
    });
    // more than a few files can't be read: the others go on, nobody waits for long, and there is no copy without half the school
    if (CAN_LOCK) {
      const more = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['kid' + i, kid('Kid ' + i)])); Object.assign(crowd, more);
      x = room({ 'profiles.json': whole(100, Object.fromEntries(Object.keys(more).map(u => [u, { xp: 1 }]))) });
      await school(x, async it => {
        const tess = await signIn('tess'), ann = await signIn(), files = Object.keys(more).map(x.of), time = async p => { const t = Date.now(), r = await p; return [r.status, Date.now() - t < 7000]; }; fs.rmSync(path.join(x.dir, 'backups', today()));
        files.forEach(f => fs.chmodSync(f, 0)); const view = await time(get(tess)), save = await time(put('ann', { xp: 101 }, ann)), again = await time(put('ann', { xp: 102 }, ann)), seen = (await get(tess)).json; files.forEach(f => fs.chmodSync(f, 0o600));
        ok(view.join() === '200,true' && save.join() === '200,true' && again.join() === '200,true' && !x.copies().length && x.kid('ann').data.xp === 102, `with twelve files that can't be read, the class page says ${view}, a save ${save} and the next ${again}`);
        ok(Object.keys(more).every(u => seen.users[u].trouble && !(u in seen.data)) && seen.data.ann.xp === 102 && !seen.users.ann.trouble, 'the class page should say whose progress is missing'); ok(/no copy of today yet/.test(it.log) && Object.values((await get(tess)).json.users).every(u => !u.trouble), 'and show them again once they can be read');
      });
      Object.keys(more).forEach(u => delete crowd[u]);
    }
    // a username that is used again: one person's progress never becomes another's, whatever has to be put back
    x = room({ 'profiles.json': whole(100) });
    await school(x, async () => {
      const tess = await signIn('tess'), first = await signIn(), uid = () => x.accounts().users.ann.uid, again = async () => { await request('POST', '/api/teacher/delete', { student: 'ann' }, tess); const r = await request('POST', '/api/join', { first: 'Anna', username: 'ann', password: 'secret-1', invite: 'inv1' }); return r.cookie; };
      await put('ann', { xp: 110 }, first); const one = uid(); ok(/^old-[0-9a-f]{12}$/.test(one) && x.kid('ann').uid === one && new Set(Object.values(x.accounts().users).map(u => u.uid)).size === 5, 'every account should have a mark of its own'); ok(!/"uid"/.test(JSON.stringify([(await get(first)).json, (await get(tess)).json, (await get(await signIn('boss'))).json])), 'the mark is sent to a browser');
      const c = JSON.parse(whole(90)); Object.entries(x.accounts().users).forEach(([u, r]) => (c.users[u].uid = r.uid)); fs.writeFileSync(path.join(x.dir, 'backups', today()), JSON.stringify(c));      // (a copy from release 1.4)
      let anna = await again(); ok(/^[0-9a-f]{12}$/.test(uid()) && !x.kid('ann') && !(await get(anna)).json.data.ann, 'somebody new with the username should start from nothing'); ok((await put('ann', { xp: 1 }, anna)).status === 200, 'and be able to save');
      fs.writeFileSync(x.of('ann'), '{"user":"ann'); let r = await get(anna); ok(r.status === 503 && !JSON.stringify(r.json).includes('90'), 'a damaged file was put back from somebody else\'s who had the username before: ' + JSON.stringify(r.json).slice(0, 200));
      fs.writeFileSync(x.of('ann'), JSON.stringify({ user: 'ann', uid: uid(), data: { xp: 2 } })); fs.writeFileSync(x.file, '{"users"');
      r = (await get(tess)).json; ok(r.data.ann.xp === 90 && uid() === one && x.kid('ann').uid === one, 'accounts put back from a copy should come with their own progress: ' + JSON.stringify(r.data.ann));
      // a student whose file is damaged can still be deleted
      fs.readdirSync(path.join(x.dir, 'backups')).forEach(n => fs.rmSync(path.join(x.dir, 'backups', n))); fs.writeFileSync(x.of('ben'), '{'); ok((await request('POST', '/api/teacher/delete', { student: 'ben' }, tess)).status === 200 && !fs.existsSync(x.of('ben')), 'a student whose file is damaged cannot be deleted');
    });
    // the same on the day of the update, when the only copy is from release 1.3 and has no marks
    for (const what of ['the accounts are', 'the file is']) {
      x = room({ 'profiles.json': whole(100) });
      await school(x, async () => {
        const tess = await signIn('tess'); await signIn(); await request('POST', '/api/teacher/delete', { student: 'ann' }, tess); const anna = (await request('POST', '/api/join', { first: 'Anna', username: 'ann', password: 'secret-1', invite: 'inv1' })).cookie; await put('ann', { xp: 1 }, anna);
        const a = x.accounts(); a.users.ann.created = '2026-01-01'; fs.writeFileSync(x.file, JSON.stringify(a));      // (as if both had been created on the same day)
        if (what === 'the file is') { fs.rmSync(x.of('ann')); const r = await get(anna); return ok(r.status === 503 && !fs.existsSync(x.of('ann')), 'on the day of the update, somebody new was given the progress of the one before: ' + JSON.stringify((r.json || {}).data)); }
        fs.writeFileSync(x.file, '{'); const s = (await get(tess)).json; ok(s.users.ann.first === 'Ann' && s.data.ann.xp === 100 && /s-ann\.json\.damaged-\d+/.test(x.files()), 'on the day of the update, the one before was given somebody new\'s progress: ' + JSON.stringify(s.data.ann));
      });
    }
    // damaged, but still readable as JSON; several files missing at once; a copy that was made without somebody
    x = room({ 'profiles.json': whole(100) });
    await school(x, async it => {
      const ann = await signIn(), tess = await signIn('tess'); await put('ann', { xp: 120 }, ann); await put('ben', { xp: 60 }, await signIn('ben')); fs.rmSync(path.join(x.dir, 'backups', today())); await put('ann', { xp: 121 }, ann);
      for (const [what, harm] of [['data', a => { delete a.data; }], ['files', a => { delete a.files; }], ['data and files', a => { delete a.data; delete a.files; }], ['everything but the accounts, with no progress', a => { a.data = {}; }]]) {
        const a = x.accounts(); harm(a); fs.writeFileSync(x.file, JSON.stringify(a)); const s = (await get(tess)).json; ok(s && s.data.ann.xp === 121 && s.data.ben.xp === 60 && x.accounts().files.length === 3, `profiles.json without ${what} makes everybody a beginner: ${JSON.stringify(s && s.data)}`);
      }
      { const a = x.accounts(), was = a.users.ann.uid; delete a.users.ann.uid; fs.writeFileSync(x.file, JSON.stringify(a)); await put('ben', { xp: 60 }, await signIn('ben')); ok(x.accounts().users.ann.uid === was && x.kid('ann').data.xp === 121 && (await get(ann)).json.data.ann.xp === 121, 'an account that lost its mark lost its progress too: ' + x.files()); }
      if (CAN_LOCK) { fs.writeFileSync(x.file, '{'); fs.chmodSync(x.of('ann'), 0); const s = await get(tess); fs.chmodSync(x.of('ann'), 0o600); ok(s.status === 200 && s.json.users.ann.trouble && s.json.data.ben.xp === 60 && (await get(ann)).json.data.ann.xp === 121, 'a file that could not be read while the accounts were put back was replaced by an older one: ' + s.status); }
      const bare = x.kid('ben'); delete bare.uid; delete bare.data; fs.writeFileSync(x.of('ben'), JSON.stringify(bare)); ok((await get(tess)).json.data.ben.xp === 60, 'a file with the username and nothing else is taken for no progress');
      ['ann', 'ben', 'tess'].forEach(u => fs.rmSync(x.of(u))); ok((await get(ann)).json.data.ann.xp === 120 && x.kid('ben').data.xp === 60 && x.kid('tess').data.xp === 7 && /the progress of ann, ben, tess, which was missing/.test(it.log), 'files that are missing should be put back together');
      await put('ann', { xp: 130 }, ann);
    });
    // the newest copy that has somebody, for each of them; a copy from release 1.3 while a file can't be read
    { const c = x.copy(today()), newer = JSON.parse(JSON.stringify(c)), dir = path.join(x.dir, 'backups'); c.data.ann.xp = 10; c.data.ben.xp = 20; newer.data.ben.xp = 21; delete newer.data.ann; newer.missing = ['ann'];
      fs.writeFileSync(path.join(dir, 'profiles-2026-02-01.json'), JSON.stringify(c)); fs.writeFileSync(path.join(dir, 'profiles-2026-02-02.json'), JSON.stringify(newer)); const kept = fs.readFileSync(path.join(dir, today())); fs.rmSync(path.join(dir, today())); const files = ['ann', 'ben'].map(u => [x.of(u), fs.readFileSync(x.of(u))]); files.forEach(([f]) => fs.rmSync(f));
      await school(x, async () => { const s = (await get(await signIn('tess'))).json; ok(s.data.ann.xp === 10 && s.data.ben.xp === 21, 'each missing file should come from the newest copy that has it: ' + JSON.stringify([s.data.ann, s.data.ben])); });
      files.forEach(([f, t]) => fs.writeFileSync(f, t)); ['profiles-2026-02-01.json', 'profiles-2026-02-02.json'].forEach(n => fs.rmSync(path.join(dir, n))); fs.writeFileSync(path.join(dir, today()), kept); }
    if (CAN_LOCK) { const y = room({ 'profiles.json': whole(100) });
      await school(y, async () => { const ann = await signIn(); await put('ann', { xp: 140 }, ann); fs.writeFileSync(y.file, '{'); fs.chmodSync(y.of('ann'), 0); const r = await get(ann); fs.chmodSync(y.of('ann'), 0o600); ok(r.status === 503 && (await get(ann)).json.data.ann.xp === 140, 'with a copy from release 1.3, a file that could not be read was replaced by an older one: ' + r.status); }); }
    { const c = x.copy(today()); delete c.data.ann; delete c.data.ben; c.missing = ['ann', 'ben']; fs.writeFileSync(x.file, JSON.stringify(c)); fs.rmSync(x.of('ben')); fs.rmSync(path.join(x.dir, 'backups', today()));
      await school(x, async () => { const ann = await signIn(), ben = await signIn('ben'); ok((await get(ann)).json.data.ann.xp === 130, 'after a copy without her was put back, Ann\'s own file should stay'); ok((await get(ben)).status === 503 && (await put('ben', { xp: 1 }, ben)).status === 503, 'and Ben, whose file is gone too, should not be taken for a beginner'); }); }
    x = room({}); await school(x, async () => { const r = await get(); ok(r.status === 200 && !fs.existsSync(x.file), 'a new school should start empty'); });
    // Windows can't replace a file that is being read at that moment: it is tried again, for as long as a second
    const busy = spawnSync(PYTHON, [...PYARGS, '-c', `
import os, sys, time
sys.path.insert(0, ${JSON.stringify(ROOT)}); sys.argv = ['server.py', '--classroom']
import server
server.PROGRESS and os.makedirs(server.PROGRESS); real, tries = os.replace, [0]
def replace(a, b):
    tries[0] += 1
    if tries[0] <= wait: raise PermissionError(13, 'in use')
    return real(a, b)
server.os.replace = replace; path = server.progress_file(server.DATA_DIR, 'ann'); nt = os.name
for name, wait in (('nt', 3), ('nt', 99), ('posix', 1)):
    os.name, tries[0] = name, 0
    try:
        server._swap_in(path, ['x']); said = 'saved'
    except PermissionError:
        said = 'refused'
    os.name = nt; print(name, wait, said, tries[0])`], { env: { ...process.env, MUSIC_TUTOR_DATA: folder({}).dir }, encoding: 'utf8' });
    ok(busy.stdout.trim().split('\n').join() === 'nt 3 saved 4,nt 99 refused 6,posix 1 refused 1', 'on Windows, a file that is in use for a moment should be replaced a moment later: ' + busy.stdout + busy.stderr.slice(-400));
  }

  // ---- a change that can't be saved signs nobody out; a new password ends older sign-ins even if the list can't be written ----
  if (CAN_LOCK) {
    const sess = path.join(f.dir, 'sessions.json');
    let annOld, ben;
    await server(f.dir, async () => {
      annOld = await signIn(); ben = await signIn('ben'); const annHere = await signIn();
      const signedIn = async c => !!(await request('GET', '/api/store', null, c)).json.session.me;
      fs.chmodSync(f.dir, 0o500);
      ok((await request('POST', '/api/me/delete', { password: 'secret-1' }, ben)).status === 503, 'deleting a profile while nothing can be saved should be refused');
      fs.chmodSync(f.dir, 0o700);
      ok(await signedIn(ben), 'a deletion that could not be saved signed the person out');
      const list = fs.readFileSync(sess);
      ok((await request('POST', '/api/me/password', { old: 'secret-1', new: 'secret-2' }, annHere)).status === 200, 'the password could not be changed');
      ok(await signedIn(annHere) && !(await signedIn(annOld)), 'a new password should keep this sign-in and end the others');
      fs.writeFileSync(sess, list);                          // as if the new list had never reached the disk
    });
    await server(f.dir, async () => {
      ok(!(await request('GET', '/api/store', null, annOld)).json.session.me, 'after a restart, a sign-in from before the new password worked again');
      ok(!!(await request('GET', '/api/store', null, ben)).json.session.me, 'other people should stay signed in over a restart');
    });
    // sign-ins from before this change have no tag: they go on working
    const old = JSON.parse(fs.readFileSync(sess, 'utf8')); Object.values(old).forEach(x => delete x.pw); fs.writeFileSync(sess, JSON.stringify(old));
    await server(f.dir, async () => ok(!!(await request('GET', '/api/store', null, ben)).json.session.me, 'an update signed everyone out'));
  }
  // an emailed code used by a change that could not be saved can be used again
  const codes = spawnSync(PYTHON, [...PYARGS, '-c', `
import sys, threading
sys.path.insert(0, ${JSON.stringify(ROOT)})
import classroom as c
broken = [True]
def save(store):
    if broken[0]: raise c.StorageTrouble()
room = c.Classroom(${JSON.stringify(folder({}).dir)}, lambda: {'users': {}, 'data': {}}, lambda s: None, threading.Lock(), home=True)
room._save = save
code = room._new_code('recover:ann', email='a@b.test')
print(room._take_code('recover:ann', code, email='a@b.test'))
try: room.save({})
except c.StorageTrouble: print('refused')
broken[0] = False
print(room._take_code('recover:ann', code, email='a@b.test')); room.save({})
print(room._take_code('recover:ann', code, email='a@b.test'))`], { encoding: 'utf8' });
  ok(codes.stdout.trim().split(/\s+/).join() === 'True,refused,True,False', 'an emailed code should work again after a failed save, and only once in all: ' + codes.stdout + codes.stderr.slice(-300));

  // ---- the browser: an error reply must not empty what it holds, and a good one keeps what is still to be sent ----
  const db = fs.readFileSync(path.join(ROOT, 'js', 'db.js'), 'utf8');
  const part = re => (re.exec(db) || [''])[0];
  const code = part(/api\.reload = [\s\S]*?\n  \}\);/) + '\n' + part(/api\.forget = [\s\S]*?\n  \};/) + '\nreturn () => session;';
  const page = answer => {
    const p = { mem: { 'd:ann': '{"xp":7}', u: '{"ann":{}}' }, dirty: new Set(['d:ann']), api: {}, put: {} }, none = () => {};
    p.session = new Function('api', 'mem', 'dirty', 'fetch', 'carry', 'USERS', 'PRE', 'SESSION_KEY', 'saveMirror', 'savePending', 'status', 'unCarry', 'session', 'server', 'offline', 'failing', 'let sync = {}, saves = [], why = ""; const SYNC = "y", busy = new Set(), lsSet = () => {}, setSync = () => {}, tell = () => {}, announce = () => {}, wrong = () => false, mineKey = () => (session && session.me ? PRE + session.me.username : null);\n' + code)(
      p.api, p.mem, p.dirty, async () => answer, (k, v) => { p.put[k] = v; }, 'u', 'd:', 's', none, none, none, none, { home: true, me: { username: 'ann' }, names: [] }, true, false, false);
    return p;
  };
  let p = page({ ok: false, status: 503, json: async () => ({ error: 'x' }) }), refused = false;
  await p.api.reload().catch(() => { refused = true; });
  ok(refused && p.dirty.size === 1 && p.mem['d:ann'], 'an error reply emptied the browser\'s copy and its unsent progress');
  p.api.forget();
  ok(!p.mem['d:ann'] && !p.mem.u && !p.session().me && p.session().home === true && !('names' in p.session()), 'after signing out during storage trouble, the last person\'s profile stayed in the browser');
  p = page({ ok: true, status: 200, json: async () => ({ users: { ann: {} }, data: { ann: { xp: 1 } }, session: { me: { username: 'ann' } } }) });
  await p.api.reload();
  ok(p.put['d:ann'] === '{"xp":7}', 'progress still waiting to be sent was dropped by a reload');
  p = page({ ok: true, status: 200, json: async () => ({ users: {}, data: {}, session: { me: null } }) });
  await p.api.reload({ drop: true });
  ok(!Object.keys(p.put).length, 'a deleted profile\'s progress was kept in the browser');
})().catch(e => { failures++; console.log('  FAIL the test itself crashed: ' + (e.stack || e)); }).finally(() => {
  temps.forEach(d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* ignore */ } });
  console.log(failures ? `FAILED: ${failures} of ${checks} storage checks` : `all ${checks} storage checks passed`);
  process.exit(failures ? 1 : 0);
});
