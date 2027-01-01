// Runs every OpenEtude test and writes one report:   node tests/all.js [--quick] [--no-ui]
//
//   (no options)   everything; about 10 minutes with eight processor cores, longer with fewer
//   --quick        click-through tests try every tenth lesson only; about 8 minutes
//   --no-ui        skip the click-through tests (they need Google Chrome or Microsoft Edge); about 4 minutes
//
// The report is saved as tests/report.txt (and a dated copy in tests/reports/, the last 10 are kept).
// It says what ran, what passed, and every failure in full.
// Nothing here touches data/profiles.json: the parts that need a server start their own with a throw-away folder.
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..'), QUICK = process.argv.includes('--quick'), NO_UI = process.argv.includes('--no-ui');
// Python is "python3" on macOS and Linux, and "py -3" or "python" on Windows.
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
const REPORT = path.join(__dirname, 'report.txt'), KEEP = path.join(__dirname, 'reports');
const started = new Date(), suites = [];
const secs = t => ((Date.now() - t) / 1000).toFixed(1) + 's';
const stamp = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

// Run a command to the end, collecting what it prints.
function run(cmd, args, opts = {}) {
  return new Promise(resolve => {
    const p = spawn(cmd, args, { cwd: ROOT, ...opts });
    let out = '';
    p.stdout.on('data', d => (out += d));
    p.stderr.on('data', d => (out += d));
    p.on('error', e => resolve({ code: 127, out: out + `\ncould not start ${cmd}: ${e.message}` }));
    p.on('close', code => resolve({ code, out }));
  });
}
async function suite(name, what, fn) {
  process.stdout.write(`${name} … `);
  const t = Date.now();
  let r;
  try { r = await fn(); } catch (e) { r = { pass: false, summary: 'the test itself crashed: ' + e.message, failures: [String(e.stack || e)], raw: '' }; }
  suites.push({ name, what, time: secs(t), ...r });
  console.log(`${r.skipped ? 'skipped' : r.pass ? 'passed' : 'FAILED'} (${secs(t)})${r.pass ? '' : ' — ' + r.summary}`);
}
const failLines = out => out.split('\n').filter(l => /\bFAIL\b|^! |Error:|Traceback/.test(l)).map(l => l.trim());

// ---- 1. every file is valid code ----
async function syntax() {
  const bad = [];
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const listed = [...html.matchAll(/<script src="(js\/[^"]+)"/g)].map(m => m[1]);
  const files = [...new Set([...listed, ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f), 'sw.js', 'tests/run.js', 'tests/lessons.js', 'tests/offline.js', 'tests/sound.js', 'tests/listening.js', 'tests/look.js', 'tests/about.js', 'tools/about.js', 'tools/guides.js', 'tests/tuner.js', 'tests/accounts.js', 'tests/classroom.js', 'tests/home-accounts.js', 'tests/one-person.js', 'tests/home-email.js', 'tests/storage.js', 'tests/two-devices.js', 'tests/manager.js', 'tests/manager-home.js', 'tests/home-app.js', 'tests/away.js', 'tests/mac-app.js', 'tests/ui.js', 'tests/ui-tests.js', 'tests/editions.js', 'panel/panel.js', 'editions/home/web/js/edition.js', 'editions/classroom/web/js/edition.js'])];
  for (const f of files) {
    if (!fs.existsSync(path.join(ROOT, f))) { bad.push(`${f}: listed in index.html but missing`); continue; }
    const r = spawnSync(process.execPath, ['--check', f], { cwd: ROOT, encoding: 'utf8' });
    if (r.status) bad.push(`${f}: ${(r.stderr || '').trim().split('\n').slice(0, 5).join(' | ')}`);
  }
  fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js') && !listed.includes('js/' + f)).forEach(f => bad.push(`js/${f}: exists but index.html does not load it`));
  for (const f of ['server.py', 'classroom.py', 'manager.py', 'sysinfo.py', 'edition.py', 'lan_cert.py', 'away.py', 'tools/build_edition.py', 'tools/build_home.py', 'tools/build_classroom.py', 'tools/build_windows.py', 'tools/build_mac.py', 'tools/pythons.py', 'tools/home-app/openetude-home.py', 'tools/windows/openetude-service.py', 'tools/windows/openetude-tools.py']) { const py = spawnSync(PYTHON, [...PYARGS, '-c', `import ast; ast.parse(open(${JSON.stringify(f)}, encoding='utf-8').read())`], { cwd: ROOT, encoding: 'utf8' }); if (py.status) bad.push(f + ': ' + (py.stderr || '').trim().split('\n').slice(-2).join(' | ')); }
  for (const m of ['editions/home/web/manifest.json', 'editions/classroom/web/manifest.json']) try { JSON.parse(fs.readFileSync(path.join(ROOT, m), 'utf8')); } catch (e) { bad.push(m + ': ' + e.message); }
  return { pass: !bad.length, summary: bad.length ? `${bad.length} file(s) with problems` : `${files.length + 2} files are valid`, failures: bad, raw: '' };
}

// ---- 2 and 3. the existing node tests ----
async function nodeTest(file, summaryRe, args = []) {
  const r = await run(process.execPath, [file, ...args]);
  const last = r.out.trim().split('\n').filter(l => summaryRe.test(l)).pop() || r.out.trim().split('\n').pop() || 'no output';
  return { pass: r.code === 0, summary: last.trim(), failures: r.code === 0 ? [] : failLines(r.out), raw: r.out };
}

// A long test in several parts that don't depend on each other, side by side
async function inParts(file, summaryRe, n) {
  const all = await Promise.all(Array.from({ length: n }, (_, k) => nodeTest(file, summaryRe, [`--part=${k + 1}/${n}`]))), bad = all.filter(r => !r.pass);
  const [checks, failures] = all.map(r => (/(\d+) checks, (\d+) failure/.exec(r.summary) || [0, 0, 1]).slice(1).map(Number)).reduce((a, b) => [a[0] + b[0], a[1] + b[1]]);
  return { pass: !bad.length, summary: `${checks} checks, ${failures} failure${failures === 1 ? '' : 's'}`, failures: all.flatMap(r => r.failures), raw: (bad.length ? bad : all).map(r => r.raw).join('\n') };
}

// ---- 4. the server: answers a burst, hides the data folder, sends the right caching rules ----
async function serverTest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-srv-')), PORT = 8795, bad = [];
  const srv = spawn(PYTHON, [...PYARGS, '-u', 'server.py', String(PORT)], { cwd: ROOT, env: { ...process.env, MUSIC_TUTOR_DATA: path.join(tmp, 'data') } });
  let log = '';
  srv.stdout.on('data', d => (log += d)); srv.stderr.on('data', d => (log += d));
  const get = (p, headers = {}) => new Promise(res => { const q = http.get({ host: '127.0.0.1', port: PORT, path: p, headers: { Host: 'localhost:' + PORT, ...headers }, agent: false }, r => { let n = 0; r.on('data', d => (n += d.length)); r.on('end', () => res({ status: r.statusCode, headers: r.headers, size: n })); }); q.on('error', e => res({ status: 0, error: e.code || e.message })); q.setTimeout(8000, () => q.destroy(new Error('timeout'))); });
  try {
    for (let k = 0; k < 50 && !/is running at/.test(log); k++) await new Promise(r => setTimeout(r, 100));
    if (!/is running at/.test(log)) return { pass: false, summary: 'the server did not start', failures: [log.trim()], raw: log };
    const want = (cond, msg) => { if (!cond) bad.push(msg); };
    const page = await get('/');
    want(page.status === 200 && page.headers['cache-control'] === 'no-store', `the page: status ${page.status}, cache-control ${page.headers['cache-control']} (want 200, no-store)`);
    const pics = (/img-src ([^;]*)/.exec(page.headers['content-security-policy'] || '') || [])[1];
    want(pics === "'self' data: blob:", `pages may load pictures from ${pics || 'anywhere'} (want only the server itself and uploaded pictures)`);
    const js = await get('/js/app.js?v=1');
    want(js.status === 200 && /immutable/.test(js.headers['cache-control'] || ''), `a stamped script: status ${js.status}, cache-control ${js.headers['cache-control']} (want 200, immutable)`);
    const photo = fs.readdirSync(path.join(ROOT, 'photos')).find(f => /\.jpe?g$/.test(f));
    if (photo) { const ph = await get('/photos/' + photo); want(ph.status === 200 && /max-age=86400/.test(ph.headers['cache-control'] || ''), `a photo: status ${ph.status}, cache-control ${ph.headers['cache-control']} (want 200, max-age=86400)`); }
    fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
    for (const hidden of ['/data/', '/data/profiles.json', '/DATA/profiles.json', '/js/../data/profiles.json', '/%64ata/profiles.json', '//data/profiles.json', '/server.py', '/Server.py', '/SERVER.PY', '/.DS_Store', '/tests/../.DS_Store', '/settings.json', '/dist/', '/tools/build_classroom.py', '/classroom.py', '/lan_cert.py']) { const h = await get(hidden); want(h.status === 404, `${hidden} is served (status ${h.status}); it must be hidden`); }
    // asking only about a file (HEAD) must not tell its size or date either; an ordinary file still answers
    const head = p => new Promise(res => { const q = http.request({ host: '127.0.0.1', port: PORT, path: p, method: 'HEAD', agent: false, headers: { Host: 'localhost:' + PORT } }, r => { r.resume(); res(r); }); q.on('error', () => res({ statusCode: 0, headers: {} })); q.end(); });
    for (const hidden of ['/server.py', '/js/../classroom.py', '/edition.py', '/editions/classroom/web/guides/admin.html', '/api/store']) { const h = await head(hidden); want(h.statusCode === 404 && !h.headers['last-modified'], `a HEAD request for ${hidden} is answered (status ${h.statusCode})`); }
    want((await head('/js/app.js')).statusCode === 200, 'a HEAD request for an ordinary file is refused');
    const store = await get('/api/store');
    want(store.status === 200, `the profile store: status ${store.status}`);
    const foreign = await get('/api/store', { Host: 'example.com' });
    want(foreign.status === 403, `the profile store answers a request addressed to another site (status ${foreign.status}, want 403)`);
    const bundle = await get('/js/bundle.js', { 'Accept-Encoding': 'gzip' });
    want(bundle.status === 200 && bundle.headers['content-encoding'] === 'gzip' && bundle.size > 100000, `the phone bundle: status ${bundle.status}, ${bundle.size} bytes, encoding ${bundle.headers['content-encoding']}`);
    // 400 requests, 100 at a time: none may be refused (this is what left the app half-loaded on a phone)
    let next = 0, refused = 0;
    const worker = async () => { while (next < 400) { const n = next++; const r = await get('/js/music.js?n=' + n); if (r.status !== 200) refused++; } };
    await Promise.all(Array.from({ length: 100 }, worker));
    want(refused === 0, `${refused} of 400 requests in a burst were refused or failed`);
    want(JSON.parse(await new Promise(res => http.get({ host: '127.0.0.1', port: PORT, path: '/api/store', headers: { Host: 'localhost:' + PORT } }, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res(b)); }))).mode === 'home', 'the ordinary copy does not report itself as "home"');
    // the classroom copy: its own folder and its own mode
    const room = spawn(PYTHON, [...PYARGS, '-u', 'server.py', String(PORT + 10), '--classroom'], { cwd: ROOT, env: { ...process.env, MUSIC_TUTOR_DATA: '' } });
    let rlog = ''; room.stdout.on('data', d => (rlog += d)); room.stderr.on('data', d => (rlog += d));
    try {
      for (let k = 0; k < 50 && !/is running at/.test(rlog); k++) await new Promise(r => setTimeout(r, 100));
      want(/^OpenEtude Classroom( [\d.]+)? is running/m.test(rlog), 'the classroom copy did not start: ' + rlog.trim().slice(0, 200));
      want(/data[\\/]classroom[\\/]profiles\.json/.test(rlog), 'the classroom copy does not keep its profiles in data/classroom');
      const body = await new Promise(res => { const q = http.get({ host: '127.0.0.1', port: PORT + 10, path: '/api/store', headers: { Host: 'localhost:' + (PORT + 10) } }, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res(b)); }); q.on('error', () => res('{}')); });
      want(JSON.parse(body || '{}').mode === 'classroom', 'the classroom copy does not report classroom mode');
      const leak = await new Promise(res => { const q = http.get({ host: '127.0.0.1', port: PORT, path: '/data/classroom/profiles.json', headers: { Host: 'localhost:' + PORT } }, r => { r.resume(); res(r.statusCode); }); q.on('error', () => res(0)); });
      want(leak === 404, `the ordinary copy serves the classroom profiles (status ${leak})`);
    } finally { room.kill(); }
    return { pass: !bad.length, summary: bad.length ? `${bad.length} problem(s)` : 'caching rules right, private files hidden, 400-request burst answered in full, classroom copy separate', failures: bad, raw: log };
  } finally { srv.kill(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ } }
}

// ---- 5. click-through tests in a hidden Chrome ----
async function uiTest() {
  if (NO_UI) return { pass: true, skipped: true, summary: 'skipped (--no-ui)', failures: [], raw: '' };
  const r = await run(process.execPath, ['tests/ui.js', ...(QUICK ? ['--quick'] : [])]);
  if (r.code === 2) return { pass: true, skipped: true, summary: 'skipped: no Chrome or Edge was found', failures: [], raw: r.out };
  const last = r.out.trim().split('\n').filter(l => /^(all passed|FAILED)/.test(l)).pop() || 'no result line';
  return { pass: r.code === 0, summary: last, failures: r.code === 0 ? [] : failLines(r.out), raw: r.out };
}

// ---- the report ----
function changedSince(when) {
  const out = [];
  const walk = dir => fs.readdirSync(path.join(ROOT, dir)).forEach(f => { const rel = dir ? dir + '/' + f : f, st = fs.statSync(path.join(ROOT, rel));
    if (st.isDirectory()) { if (!/^(data|photos|samples|\..*)$/.test(f) && rel !== 'tests/reports') walk(rel); } else if (/\.(js|css|html|py|json|command)$/.test(f) && st.mtimeMs > when) out.push([st.mtimeMs, rel]); });
  walk('');
  return out.sort((a, b) => b[0] - a[0]).map(([t, f]) => `${stamp(new Date(t))}  ${f}`);
}
function writeReport() {
  const ver = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: 'utf8' }); return r.status === 0 ? (r.stdout || r.stderr).trim().split('\n')[0] : 'not found'; };
  const failed = suites.filter(s => !s.pass), skipped = suites.filter(s => s.skipped);
  const prev = fs.existsSync(REPORT) ? fs.statSync(REPORT).mtimeMs : 0, prevText = prev ? fs.readFileSync(REPORT, 'utf8') : '';
  const prevVerdict = (prevText.match(/^RESULT: (.*)$/m) || [])[1];
  const L = [];
  L.push('OPENETUDE — TEST REPORT');
  L.push(`Run on ${stamp(started)}, took ${secs(started.getTime())}. Mode: ${NO_UI ? 'without click-through tests' : QUICK ? 'quick (every tenth lesson clicked through)' : 'full'}.`);
  L.push(`Node ${process.version} · ${ver(PYTHON, [...PYARGS, '--version'])} · ${{ darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[process.platform] || process.platform} ${os.release()} · ${os.cpus()[0].model}`);
  L.push('');
  L.push(`RESULT: ${failed.length ? `FAILED — ${failed.length} of ${suites.length} parts failed: ${failed.map(s => s.name).join(', ')}` : `ALL PASSED — ${suites.length - skipped.length} parts${skipped.length ? `, ${skipped.length} skipped` : ''}`}`);
  if (prevVerdict) L.push(`Previous report (${stamp(new Date(prev))}): ${prevVerdict}`);
  L.push('');
  L.push('PARTS');
  suites.forEach((s, k) => L.push(`  ${k + 1}. ${(s.skipped ? 'SKIPPED' : s.pass ? 'passed ' : 'FAILED ')}  ${s.name.padEnd(22)} ${s.time.padStart(7)}   ${s.summary}`));
  L.push('');
  L.push('WHAT EACH PART CHECKS');
  suites.forEach((s, k) => L.push(`  ${k + 1}. ${s.name}: ${s.what}`));
  L.push('');
  if (failed.length) {
    L.push('FAILURES IN FULL');
    failed.forEach(s => {
      L.push(`--- ${s.name} — ${s.summary}`);
      (s.failures.length ? s.failures.slice(0, 200) : ['(no failure lines were printed; see the output below)']).forEach(f => L.push('  ' + f));
      if (s.failures.length > 200) L.push(`  … and ${s.failures.length - 200} more`);
      const tail = (s.raw || '').trim().split('\n').slice(-25);
      if (tail.length && tail[0]) { L.push('  last lines of its output:'); tail.forEach(t => L.push('    ' + t.slice(0, 400))); }
      L.push('');
    });
  } else L.push('No failures.', '');
  const changed = prev ? changedSince(prev) : [];
  L.push(prev ? `FILES CHANGED SINCE THE PREVIOUS REPORT (${changed.length})` : 'FILES CHANGED SINCE THE PREVIOUS REPORT: this is the first report');
  changed.slice(0, 40).forEach(c => L.push('  ' + c));
  if (changed.length > 40) L.push(`  … and ${changed.length - 40} more`);
  L.push('');
  L.push('NOT COVERED BY ANY OF THIS: the microphone (pitch detection, intonation, recording), a real instrument or');
  L.push('MIDI keyboard, real phones, the Cloudflare tunnel, and how anything sounds or looks. Those need a person.');
  const text = L.join('\n') + '\n';
  fs.writeFileSync(REPORT, text);
  fs.mkdirSync(KEEP, { recursive: true });
  fs.writeFileSync(path.join(KEEP, `report-${stamp(started).replace(/[: ]/g, '-')}.txt`), text);
  fs.readdirSync(KEEP).filter(f => /^report-.*\.txt$/.test(f)).sort().slice(0, -10).forEach(f => fs.unlinkSync(path.join(KEEP, f)));
  return { text, failed };
}

(async () => {
  console.log(`OpenEtude tests — ${NO_UI ? 'without click-through' : QUICK ? 'quick' : 'full (about 10 minutes)'}\n`);
  await suite('Valid code', 'every script, the server and the manifest parse, and index.html loads exactly the scripts in js/', syntax);
  await suite('Lessons and logic', 'tests/run.js — every lesson, exercise, piece and practice-room generator produces well-formed, playable material', () => nodeTest('tests/run.js', /checks, \d+ failure/));
  await suite('Teaching', 'tests/lessons.js — every lesson teaches before it asks; theory answers, listening questions, fingerings, chord shapes, scales and keys are right; no lesson has lost its id', () => inParts('tests/lessons.js', /checks, \d+ failure/, 3));
  await suite('Offline storage', 'tests/offline.js — progress survives the server being unreachable and syncs when it returns', () => nodeTest('tests/offline.js', /all passed|failure/));
  await suite('Accounts and classes', 'tests/accounts.js — teachers, invite links, assigned courses, who may see or delete which profile, and the admin account', () => nodeTest('tests/accounts.js', /all passed|failure/));
  await suite('Classroom server', 'tests/classroom.js — the classroom copy\'s server-side accounts: set-up, roster import, what each person may see and change, passwords, and single sign-on against a stand-in provider', () => nodeTest('tests/classroom.js', /all passed|failure/));
  await suite('One person', 'tests/one-person.js — a home copy for one person has no accounts: it opens on its own computer and on a device that has opened the private link, and nowhere else; and installing it again, for several people and back', () => nodeTest('tests/one-person.js', /all passed|failure/));
  await suite('Home accounts', 'tests/home-accounts.js — the home copy\'s server-checked accounts: nobody is sent a password hash or anyone else\'s progress, the list of names only on this computer, sign-in, new profiles, the admin, deleting your own profile', () => nodeTest('tests/home-accounts.js', /all passed|failure/));
  await suite('Home email codes', 'tests/home-email.js — the home copy\'s emailed codes: creating a profile, confirming and changing the email address, changing the password and resetting a forgotten one, the limits on codes and emails, and that codes are never saved or sent back', () => nodeTest('tests/home-email.js', /all passed|failure/));
  await suite('Listening', 'tests/listening.js — fast, very high and very low notes, and two strings at once, played to the listening code', () => nodeTest('tests/listening.js', /listening checks passed|FAILED/));
  await suite('Sound on phones', 'tests/sound.js — an iPhone or iPad switched to silent still plays the sounds, and the microphone is not cut off', () => nodeTest('tests/sound.js', /sound checks passed|FAILED/));
  await suite('Tuner', 'tests/tuner.js — played to like a learner would, the tuner brings every string of every string instrument into tune, notices a wrong string and a peg turned the wrong way, and never passes a string that is an octave low', () => nodeTest('tests/tuner.js', /tuner checks/));
  await suite('Colours and accessibility', 'tests/look.js — every colour theme is readable and keeps right, wrong and the note to play apart, also for colour-blind people; a choice is kept with its owner and never shown to the next person', () => nodeTest('tests/look.js', /look checks/));
  await suite('About page', 'tests/about.js — the page with every source is up to date and complete, and nothing else in the app names a school or an examination board', () => nodeTest('tests/about.js', /about checks/));
  await suite('Two devices', 'tests/two-devices.js — progress made on two devices, offline or in two tabs is combined, never replaced by an older copy or counted twice', () => nodeTest('tests/two-devices.js', /two-device checks/));
  await suite('Storage trouble', 'tests/storage.js — while profiles.json can\'t be read or saved nothing is changed and nothing older is used; a damaged file is put back from the newest good daily copy; in a school one student\'s file never becomes another\'s, and trouble with it only holds up that student; the browser keeps progress it could not send', () => nodeTest('tests/storage.js', /storage checks/));
  await suite('Control panel', 'tests/manager.js — the server control panel: sign-in, start/stop/restart and crash recovery, accounts, web address, HTTPS certificates, backups and restores, factory reset, CPU/memory figures, and its security', () => nodeTest('tests/manager.js', /all passed|failure/));
  await suite('Home control panel', 'tests/manager-home.js — the home copy\'s control panel: this computer only, start/stop/restart, port and access switches, backups', () => nodeTest('tests/manager-home.js', /all passed|failure/));
  await suite('Installed home app', 'tests/home-app.js — what the Windows installer and the Mac app run: OpenEtude starts once however often it is asked, finds a free port, says why it can\'t start, and stops without leaving anything running', () => nodeTest('tests/home-app.js', /checks, \d+ failure|failure\(s\)/));
  await suite('Other devices', 'tests/away.js — OpenEtude Home from anywhere and on the home network: Cloudflare\'s program is fetched and checked, the address reaches the installer and the control panel, a visitor from the internet can sign in but learns nothing and makes no profile, and one silent device can\'t hold up the others', () => nodeTest('tests/away.js', /all passed|failure\(s\)/));
  await suite('Separate editions', 'tests/editions.js — packages of the home and classroom editions: each holds and serves only its own guides and settings, neither can become the other or open its data or backups, and they share nothing in a browser', () => nodeTest('tests/editions.js', /all passed|failure\(s\)/, NO_UI ? ['--no-ui'] : []));
  await suite('Server', 'a throw-away server: caching rules, private files hidden, other sites refused, a burst of 400 requests all answered, and the classroom copy using its own folder and rules', serverTest);
  await suite('Click-through', 'tests/ui.js — a hidden Chrome plays every exercise of every lesson perfectly (must score full marks) and wrongly (score must drop)', uiTest);
  const { failed } = writeReport();
  console.log(`\n${failed.length ? 'FAILED' : 'ALL PASSED'} — report saved in tests/report.txt`);
  process.exit(failed.length ? 1 : 0);
})();
