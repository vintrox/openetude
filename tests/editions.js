// Checks that the home and classroom editions stay separate apps. Builds a packaged copy of each, then checks that:
// each holds and serves only its own guides, name and settings; neither can be turned into the other by a flag, a
// setting, or a missing or damaged settings.json; both say which release they are, to people who have signed in (in a school: to teachers and the admin); neither opens the other's data folder or backups; and what they keep in a browser
// is never shared. Run with:  node tests/editions.js [--no-ui]      (spare ports and throw-away folders)
const { spawn, spawnSync, execFile } = require('child_process'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), PORTS = { home: 8870, classroom: 8872 }, NO_UI = process.argv.includes('--no-ui');
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-editions-')), DIST = path.join(tmp, 'dist'), running = new Set();
const COPY = { home: path.join(DIST, 'OpenEtude Home'), classroom: path.join(DIST, 'OpenEtude Classroom') };
const other = e => (e === 'home' ? 'classroom' : 'home');
const clean = extra => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('MUSIC_TUTOR_'))), ...extra });
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]));
// American English in everything people read. What keeps its old name: ids that profiles hold, names in code, the British words that lessons explain, and titles by others.
function british(root) {
  const words = /\b(practis(e|ed|es|ing)|colour\w*|programmes?|licen[c]es?|(centi|milli|kilo)?metres?|centred?|neighbour\w*|favourites?|behaviour|humour|flavour|(recogn|memor|real|organ|harmon|apolog|summar|emphas|special)is(e|ed|es|ing|ation\w*)|analysed?|travell\w+|pedall\w+|labell(?!edby)\w+|grey|anticlockwise|whilst|learnt|spelt|catalogues?|theatres?|judgement|towards|afterwards|straight away|for ever|leading notes?|(im)?perfect cadences?|interrupted cadence|\d ?cm|\d{1,2} (January|February|March|April|May|June|July|August|September|October|November|December)\b(?! \w*measure))\b/gi;
  const kept = /\(British: [^)]*\)|theory-(metre|harmonise)|perform-programme|#licence|["'(]licence["')]|licence\.txt|licences["/]|-licences|\brealise\(|\brealise = |function (realise|metre)\(|[[(, ]metre(?=[,\]()])|\b[A-Z]{4,}\b|\.metre\(|\bmetre: \(|\bspelt\b(?= = |\)\.)|saved, practised = |if practised:|now - practised|'colour'|\bpractised\b(?=["']|\s*=)/g;
  const files = [...['js', 'panel', 'editions', 'tools/home-app', 'tools/windows'].filter(d => fs.existsSync(path.join(root, d))).flatMap(d => walk(path.join(root, d))), ...['index.html', 'server.py', 'classroom.py', 'manager.py', 'away.py'].map(f => path.join(root, f))];
  return files.filter(f => /\.(js|html|css|py|nsi|swift)$/.test(f) && !/videos\.js$|about\.html$|vendor/.test(f) && fs.existsSync(f)).flatMap(f => (read(f).replace(kept, '').match(words) || []).map(w => `${path.relative(root, f)}: ${w}`));
}
const python = (cwd, args, env) => new Promise(res => execFile(PYTHON, [...PYARGS, ...args], { cwd, env: clean(env), timeout: 60000 }, (err, out, errs) => res({ code: err ? err.code || 1 : 0, out: out + errs })));
const get = (port, p, host) => new Promise(res => { const q = http.get({ host: '127.0.0.1', port, path: p, agent: false, headers: { Host: host || 'localhost:' + port } }, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res({ status: r.statusCode, body: b })); }); q.on('error', e => res({ status: 0, body: e.message })); });
const ask = (port, method, p, body, cookie) => new Promise(res => {
  const d = body ? JSON.stringify(body) : '', q = http.request({ host: '127.0.0.1', port, path: p, method, agent: false, headers: { Host: 'localhost:' + port, 'X-Music-Tutor': '1', ...(d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {}), ...(cookie ? { Cookie: cookie } : {}) } },
    r => { let b = ''; r.on('data', x => (b += x)); r.on('end', () => res({ status: r.statusCode, body: b, cookie: (r.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ') })); });
  q.on('error', err => res({ status: 0, body: String(err), cookie: '' })); q.end(d);
});
// Start a copy's server: resolves when it is up, or when it has stopped by itself.
async function serve(cwd, args, env) {
  const p = spawn(PYTHON, [...PYARGS, '-u', ...args], { cwd, env: clean(env) }), it = { p, log: '', over: false };
  running.add(p);
  p.stdout.on('data', d => (it.log += d)); p.stderr.on('data', d => (it.log += d));
  p.on('close', () => { it.over = true; running.delete(p); });
  for (let k = 0; k < 150 && !it.over && !/Leave this window open/.test(it.log); k++) await sleep(100);
  it.stop = async () => { p.kill(); for (let k = 0; k < 50 && !it.over; k++) await sleep(100); };
  return it;
}
// Run something that should refuse to start.
async function refuses(what, cwd, args, env, why) {
  const it = await serve(cwd, args, env), refused = it.over;
  if (!refused) await it.stop();
  ok(refused && why.test(it.log) && !/Traceback/.test(it.log), `${what}: it should have refused to start; it said: ${it.log.trim().slice(0, 300)}`);
}
// js/db.js in a browser of its own making: `edition` as the page's js/edition.js says, `store` what the server answers (null: no answer).
function browser(edition, ls, store) {
  const box = { console, setTimeout: () => 1, clearTimeout() {}, encodeURIComponent, sent: [],
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => (ls[k] = String(v)), removeItem: k => delete ls[k] },
    XMLHttpRequest: function () { this.open = () => {}; this.send = () => { if (!store) throw new Error('offline'); this.status = 200; this.responseText = JSON.stringify(store); }; },
    fetch: () => Promise.reject(new Error('offline')), BroadcastChannel: function (n) { box.channel = n; this.postMessage = () => {}; }, document: { addEventListener() {}, visibilityState: 'visible' } };
  box.window = box; box.addEventListener = () => {};
  vm.createContext(box);
  vm.runInContext(read(ROOT, 'editions', edition, 'web', 'js', 'edition.js') + '\n;' + read(ROOT, 'js', 'db.js') + '\n;globalThis.DB = DB; globalThis.EDITION = EDITION;', box);
  return box;
}

async function edition(e) {
  const copy = COPY[e], port = PORTS[e], o = other(e), files = walk(copy).map(f => path.relative(copy, f).split(path.sep).join('/'));
  // ---- what is in the package ----
  ok(files.includes(`editions/${e}/web/js/edition.js`) && !files.some(f => f.startsWith(`editions/${o}`) || f.startsWith('data') || f.startsWith('tests/') || f.startsWith('tools/')), `the ${e} package holds its own edition only, and no data, tests or tools`);
  const words = { home: /classroom/i, classroom: /home network|server panel\.command/i }[e];
  ok(!files.some(f => !f.includes('/') && /\.(command|bat)$/.test(f) && words.test(f)) && files.some(f => /^Start OpenEtude.*\.command$/.test(f)) && files.includes('README.md'), `the ${e} package has its own launchers and README, not the ${o} edition's`);
  const launchers = files.filter(f => !f.includes('/') && /\.(command|bat)$/.test(f)).map(f => read(copy, f)).join('\n');
  ok(!(e === 'home' ? /--classroom/ : /--home/).test(launchers), `no ${e} launcher asks for the ${o} edition`);

  // ---- what it serves ----
  const data = path.join(tmp, 'data-' + e), it = await serve(copy, ['server.py', String(port)], { MUSIC_TUTOR_DATA: data, MUSIC_TUTOR_HOSTS: 'phone.test' });
  try {
    ok(!it.over && JSON.parse((await get(port, '/api/store')).body).mode === e, `the packaged ${e} copy runs as the ${e} edition: ` + it.log.slice(0, 200));
    const page = await get(port, '/'), ed = await get(port, '/js/edition.js'), bundle = await get(port, '/js/bundle.js', 'phone.test'), phone = await get(port, '/', 'phone.test');
    ok(page.status === 200 && !/editions\//.test(page.body) && page.body.indexOf('js/edition.js?v=') < page.body.indexOf('js/db.js') && new RegExp(`js/edition\\.js\\?v=\\d+-${e}"`).test(page.body), `the ${e} page loads its edition first, at an address the other edition never uses`);
    ok(ed.status === 200 && ed.body.includes(`id: '${e}'`), `the ${e} copy serves its own js/edition.js`);
    ok(bundle.body.includes(`id: '${e}'`) && !bundle.body.includes(`id: '${o}'`) && new RegExp(`bundle\\.js\\?v=\\d+-${e}"`).test(phone.body), `phones get the ${e} edition in the one-file bundle`);
    ok(JSON.parse((await get(port, '/manifest.json')).body).name === { home: 'OpenEtude Home', classroom: 'OpenEtude Classroom' }[e], `the ${e} copy installs under its own name`);
    ok(['LICENSE', 'LICENSE-CONTENT.txt', 'LICENSES.md'].every(f => fs.existsSync(path.join(copy, f))), `the ${e} copy goes out without its licenses`);
    const mine = fs.readdirSync(path.join(ROOT, 'editions', e, 'web', 'guides')), theirs = fs.readdirSync(path.join(ROOT, 'editions', o, 'web', 'guides')).filter(f => !mine.includes(f));
    for (const g of mine) ok((await get(port, '/guides/' + g)).status === 200, `the ${e} copy serves guides/${g}`);
    for (const g of mine.filter(f => f.endsWith('.html'))) for (const [, l] of (await get(port, '/guides/' + g)).body.matchAll(/(?:src|href)="\.\.\/([^"#]+)"/g)) ok((await get(port, '/' + l)).status === 200, `the ${e} copy doesn't serve ${l}, which guides/${g} uses`);
    for (const g of theirs) ok((await get(port, '/guides/' + g)).status === 404, `the ${e} copy does not serve the ${o} edition's guides/${g}`);
    for (const p of [`/editions/${e}/web/js/edition.js`, `/editions/${o}/web/js/edition.js`, `/EDITIONS/${e}/web/guides/guide.css`, '/guides/../server.py', '/guides/%2e%2e/%2e%2e/%2e%2e/server.py', '/guides/', '/edition.py', '/guides/.x', '/settings.json']) ok((await get(port, p)).status === 404, `the ${e} copy does not serve ${p}`);
    // every guide the app can link to is there, down to the section
    const E = browser(e, {}, null).EDITION, links = [E.help(), E.help('student'), E.help('teacher'), E.about(), E.about('steps'), ...[...E.adminHelp().matchAll(/href="([^"]+)"/g)].map(m => m[1])];
    ok(links.length >= 4, `the ${e} edition has a guide for everyone`);
    for (const l of links) { const [f, id] = l.split('#'), r = await get(port, '/' + f); ok(r.status === 200 && (!id || r.body.includes(`id="${id}"`)), `the ${e} app's link to ${l} works`); }
    const send = as => new Promise(res => { const q = http.request({ host: '127.0.0.1', port, path: '/api/data/sam', method: 'PUT', agent: false, headers: { Host: 'localhost:' + port, 'Content-Type': 'application/json', 'X-Music-Tutor': '1', ...(as ? { 'X-Music-Tutor-Edition': as } : {}) } }, r => { let t = ''; r.on('data', d => (t += d)); r.on('end', () => res(r.statusCode + t)); }); q.end('{}'); });
    ok(/^403.*has changed at this address/.test(await send(o)) && !/has changed/.test(await send(e)) && !/has changed/.test(await send('')), `the ${e} copy refuses progress sent by a page of the ${o} edition`);
    // what it says: nothing about the other edition, in its window or in an answer to a change it doesn't take
    const nope = await new Promise(res => { const q = http.request({ host: '127.0.0.1', port, path: '/api/no-such-change', method: 'POST', agent: false, headers: { Host: 'localhost:' + port, 'X-Music-Tutor': '1' } }, r => { let t = ''; r.on('data', d => (t += d)); r.on('end', () => res(t)); }); q.end('{}'); });
    const admin = await python(copy, ['server.py', '--reset-admin'], { MUSIC_TUTOR_DATA: path.join(tmp, 'admin-' + e) }), said = it.log.split(tmp).join('') + nope + admin.out;
    ok(/no admin account yet/.test(admin.out) && !(e === 'home' ? /classroom|school|sign-in method|set-up/i : /\bhome\b/i).test(said.replace(/OpenEtude (Home|Classroom)/g, '')), `the ${e} copy speaks only of itself: ` + said.slice(0, 500));
    ok(read(data, 'edition.txt').trim() === e, `the ${e} copy marks its data folder as its own`);
  } finally { await it.stop(); }
  return data;
}

// Which release it is: in the package, in the server's window, in the control panel and, once somebody has signed in, in the app. The two
// editions are released separately, so each has a number of its own.
const NUMBER = { home: '1.5', classroom: '1.4' };
async function release(e, port) {
  const N = NUMBER[e], no = N.replace('.', '\\.');
  const copy = COPY[e], data = path.join(tmp, 'release-' + e), it = await serve(copy, ['server.py', String(port)], { MUSIC_TUTOR_DATA: data });
  try {
    ok(read(copy, 'release.txt') === N + '\n' && new RegExp(`^OpenEtude ${e === 'home' ? 'Home' : 'Classroom'} ${no} is running at `, 'm').test(it.log), `the ${e} copy says which release it is when it starts: ` + it.log.slice(0, 160));
    const me = { username: 'sam', password: 'sam-secret' }, session = async cookie => JSON.parse((await ask(port, 'GET', '/api/store', null, cookie)).body).session, before = await session('');
    const start = e === 'home' ? await ask(port, 'POST', '/api/join', { first: 'Sam', ...me }) : await ask(port, 'POST', '/api/setup', { code: (/^ +([0-9A-F]{4}-[0-9A-F]{4})$/m.exec(it.log) || [])[1], admin: me, settings: { passwords: true, providers: [] }, roster: 'Name,Email,Role,Teacher,Class,Courses,Username,Password\nTess,,teacher,,,,tess,tess-secret\nKid,,student,tess,Band,reading,kid,kid-secret' });
    const after = await session(start.cookie || (await ask(port, 'POST', '/api/login', me)).cookie);
    ok(before && !('release' in before) && !JSON.stringify(before).includes(`"${N}"`), `the ${e} copy tells people who haven't signed in which release it is`);
    ok(after && after.me && after.me.username === 'sam' && after.release === N, `the ${e} copy doesn't tell somebody who has signed in which release it is: ` + start.body.slice(0, 160));
    if (e === 'classroom') {                                  // sam is the admin here
      const as = async username => session((await ask(port, 'POST', '/api/login', { username, password: username + '-secret' })).cookie), tess = await as('tess'), kid = await as('kid');
      ok(tess.me && tess.me.role === 'teacher' && tess.release === N, 'a teacher can\'t see which release it is: ' + JSON.stringify(tess).slice(0, 160));
      ok(kid.me && kid.me.role === 'student' && !('release' in kid) && !JSON.stringify(kid).includes(`"${N}"`), 'a student is told which release it is: ' + JSON.stringify(kid).slice(0, 160));
    }
    ok((await get(port, '/release.txt')).status === 404, `the ${e} copy serves its release.txt to anyone`);
  } finally { await it.stop(); }
  const panel = await python(copy, ['-c', 'import sys\nsys.argv = ["manager.py"]\nsys.path.insert(0, ".")\nimport manager\nmanager.STATE["conf"] = manager.load_config()\nclass Stopped:\n    wanted = False; started = None; restarts = 0; remote_url = None; lan_url = None; getting = None; trouble = None\n    def running(self): return False\n    def answering(self): return False\n    def pid(self): return None\nmanager.CHILD = Stopped()\nprint(manager.status()["release"])'], { MUSIC_TUTOR_DATA: data });
  ok(panel.out.trim() === N, `the ${e} control panel doesn't know the release: ` + panel.out.trim().slice(-200));
}

(async () => {
  { const w = british(ROOT); ok(!w.length, `${w.length} British words, or dates with the day first: ${[...new Set(w)].slice(0, 8).join(', ')}`); }
  console.log('Separate editions checks');
  let code = 1;
  try {
    const built = await Promise.all(['home', 'classroom'].map(e => python(ROOT, [`tools/build_${e}.py`], { MUSIC_TUTOR_DIST: DIST, MUSIC_TUTOR_RELEASE: NUMBER[e] })));
    if (!ok(built.every(b => b.code === 0), 'both packages build: ' + built.map(b => b.out).join('\n').slice(0, 600))) throw new Error('nothing to check');
    ok(fs.readdirSync(DIST).filter(f => /\.zip$/.test(f)).sort().join() === 'OpenEtude-Classroom.zip,OpenEtude-Home.zip', 'the downloads have the names that the public page links to: ' + fs.readdirSync(DIST));
    const [homeData, roomData] = await Promise.all([edition('home'), edition('classroom'), release('home', 8883), release('classroom', 8884)]);
    // made by hand without a number, a package has none; and a mistake in the number stops the build before anything is made
    const [none, wrong] = await Promise.all([[path.join(tmp, 'none'), {}], [path.join(tmp, 'wrong'), { MUSIC_TUTOR_RELEASE: '2026-12-23' }]].map(async ([dir, env]) => ({ ...(await python(ROOT, ['tools/build_home.py'], { MUSIC_TUTOR_DIST: dir, ...env })), files: fs.existsSync(dir) ? fs.readdirSync(dir) : [], dir })));
    const own14 = fs.existsSync(path.join(ROOT, 'release.txt'));             // (the published source has a number of its own)
    ok(own14 || (none.code === 0 && none.files.includes('OpenEtude-Home.zip') && !fs.existsSync(path.join(none.dir, 'OpenEtude Home', 'release.txt'))), 'a package made without a number: ' + none.files);
    ok(wrong.code !== 0 && /should be a release number such as 1\.4/.test(wrong.out) && !wrong.files.length, 'a wrong release number stops the build: ' + wrong.out.slice(0, 200));
    const read14 = await python(ROOT, ['-c', 'import sys, os, json, tempfile\nsys.dont_write_bytecode = True\nsys.path.insert(0, ".")\nimport edition\nout = []\nfor t in json.loads(sys.argv[1]):\n    d = tempfile.mkdtemp(dir=sys.argv[2])\n    open(os.path.join(d, "release.txt"), "w", encoding="utf-8").write(t)\n    out.append([edition.release(e, d) for e in ("home", "classroom")])\nfor e in ("home", "classroom"):\n    os.makedirs(os.path.join(d, "editions", e, "web", "js"))\n    open(os.path.join(d, "editions", e, "web", "js", "edition.js"), "w").close()\nfor t in ("1.4", "home 1.5"):\n    open(os.path.join(d, "release.txt"), "w", encoding="utf-8").write(t)\n    out.append([edition.release(e, d) for e in ("home", "classroom")])\nprint(json.dumps(out + [edition.release("home", sys.argv[2])]))',
      JSON.stringify(['1.4\n', '1.4.1', 'home 1.5\n', 'classroom 1.4.2\n', 'home 1.5\nclassroom 1.4.2\n', 'both 1.6', '1.4+2\n', '', '1', 'v1.4', '1.4 <b>x</b>', '1.4\n<script>', 'home <b>1.4', 'home  1.5', 'home', '2026-12-23']), tmp], {});
    ok(JSON.stringify(JSON.parse(read14.out)) === JSON.stringify([['1.4', '1.4'], ['1.4.1', '1.4.1'], ['1.5', ''], ['', '1.4.2'], ...Array(12).fill(['', '']), /* a copy that holds both apps: */ ['', ''], ['1.5', ''], '']), 'a number is never for both apps, or something that is no release number counts as one: ' + read14.out.trim());

    // ---- neither can become the other ----
    const H = COPY.home, C = COPY.classroom, env = d => ({ MUSIC_TUTOR_DATA: d }), settings = read(C, 'settings.json');
    await Promise.all([
      refuses('the home copy asked for the classroom edition', H, ['server.py', '8874', '--classroom'], env(path.join(tmp, 'n1')), /this is the home edition/),
      refuses('the classroom copy asked for the home edition', C, ['server.py', '8875', '--home'], env(path.join(tmp, 'n2')), /this is the classroom edition/),
      refuses('the classroom control panel asked for the home edition', C, ['manager.py', '--home'], { ...env(path.join(tmp, 'n3')), PORT: '8876', MUSIC_TUTOR_PANEL_PORT: '8877' }, /this is the classroom edition/),
      refuses('the home copy on a school\'s data', H, ['server.py', '8878'], env(roomData), /belongs to the classroom edition/),
      refuses('the classroom copy on home data', C, ['server.py', '8879'], env(homeData), /belongs to the home edition/),
      refuses('the classroom control panel on home data', C, ['manager.py'], { ...env(homeData), PORT: '8880', MUSIC_TUTOR_PANEL_PORT: '8881' }, /belongs to the home edition/),
    ]);
    // a school's data from before folders were marked is recognized by the school's settings
    fs.rmSync(path.join(roomData, 'edition.txt'));
    await refuses('the home copy on a school\'s older data', H, ['server.py', '8878'], env(roomData), /belongs to the classroom edition/);
    // who owns older folders, which have no mark; and a folder that both have been started on
    const folders = { '{}': null, '{"profiles.json":"{}"}': 'home', '{"home-accounts.json":"{}"}': 'home', '{"classroom-settings.json":"{}"}': 'classroom', '{"classroom-settings.json":"{\\"setup_done\\": true}","profiles.json":"{}"}': 'classroom',
      '{"classroom-settings.json":"{\\"setup_done\\": true}","profiles.json":"{}","home-accounts.json":"{}"}': 'classroom', '{"classroom-settings.json":"{}","profiles.json":"{}"}': 'home', '{"classroom-settings.json":"{ damaged","profiles.json":"{}"}': 'classroom' };
    const own = await python(ROOT, ['-c', `import sys, os, json, tempfile\nsys.dont_write_bytecode = True\nsys.path.insert(0, ".")\nimport edition\nout = []\nfor f in json.loads(sys.argv[1]):\n    d = tempfile.mkdtemp(dir=sys.argv[2])\n    for k, v in json.loads(f).items(): open(os.path.join(d, k), "w").write(v)\n    out.append(edition.owner(d))\nprint(json.dumps(out))`, JSON.stringify(Object.keys(folders)), tmp]);
    ok(own.out.trim() === JSON.stringify(Object.values(folders)).replace(/,/g, ', '), 'an older data folder is recognized by what is in it: ' + own.out.trim());
    const bare = path.join(tmp, 'bare'); fs.mkdirSync(bare); fs.writeFileSync(path.join(bare, 'profiles.json'), '{"users": {}, "data": {}}');
    await refuses('the classroom copy on older home data', C, ['server.py', '8879'], env(bare), /belongs to the home edition/);
    ok(fs.readdirSync(bare).join() === 'profiles.json', 'and it changes nothing there');
    // a settings.json with a mistake in it stops the school's copy; without one it is still the classroom edition
    for (const bad of [settings.replace(',', ''), '', '[]']) {
      fs.writeFileSync(path.join(C, 'settings.json'), bad);
      await refuses(`a school's settings.json reading ${JSON.stringify(bad.slice(0, 20))}`, C, ['server.py', '8882'], env(roomData), /settings\.json could not be read/);
    }
    for (const s of [null, '{"classroom": false}', '{"port": 8882}']) {
      if (s) fs.writeFileSync(path.join(C, 'settings.json'), s); else fs.rmSync(path.join(C, 'settings.json'));
      const it = await serve(C, ['server.py', '8882'], env(roomData));
      ok(!it.over && JSON.parse((await get(8882, '/api/store')).body || '{}').mode === 'classroom', `a school's copy with settings.json ${s || 'missing'} is still the classroom edition: ` + it.log.slice(0, 200));
      await it.stop();
    }
    fs.writeFileSync(path.join(C, 'settings.json'), settings);

    // ---- backups go back only into the edition they came from ----
    const probe = (cwd, data, args, body) => python(cwd, ['-c', `import sys, io, json, zipfile\nsys.argv = ["manager.py"]\nsys.path.insert(0, ".")\nimport manager\ndef z(kind, **f):\n    b = io.BytesIO()\n    with zipfile.ZipFile(b, "w") as a:\n        a.writestr("profiles.json", '{"users": {}, "data": {}}')\n        for k in f: a.writestr("classroom-settings.json", "{}")\n        if kind: a.writestr("music-tutor-backup.json", json.dumps({"kind": kind}))\n    return b.getvalue()\ndef t(raw):\n    try: manager.check_backup(raw); return "taken"\n    except ValueError as e: return "refused" if "edition" in str(e) or "Classroom" in str(e) else str(e)\nprint(manager.EDITION, t(z("music-tutor-home")), t(z("music-tutor-classroom", s=1)), t(z("music-tutor-classroom")), t(z("")))`], env(data));
    const [bh, bc] = await Promise.all([probe(H, homeData), probe(C, roomData)]);
    ok(bh.out.trim() === 'home taken refused taken taken', 'the home panel takes home backups (older ones too) and refuses a school\'s: ' + bh.out.trim());
    ok(bc.out.trim() === 'classroom refused taken refused taken', 'the classroom panel takes a school\'s backups and refuses home ones: ' + bc.out.trim());

    // ---- one browser that has used both at the same address ----
    const S = (mode, me) => ({ users: { [me]: { first: me } }, data: { [me]: { progress: {} } }, rev: 'r1', mode, session: { me: { username: me, first: me }, ...(mode === 'home' ? { home: true } : {}) } }), ls = {};
    let b = browser('home', ls, S('home', 'sam'));
    b.DB.setItem('musicTutor:u:sam', '{"progress":{"home":1}}');                      // not sent yet
    const homeKeeps = JSON.stringify(ls), homeChannel = b.channel;
    b = browser('classroom', ls, S('classroom', 'sam'));
    ok(!/"home":1/.test(b.DB.getItem('musicTutor:u:sam')) && b.channel !== homeChannel, 'the classroom edition does not pick up progress the home edition kept in this browser');
    b.DB.setItem('musicTutor:u:sam', '{"progress":{"school":1}}');
    ok(Object.keys(JSON.parse(homeKeeps)).every(k => ls[k] === JSON.parse(homeKeeps)[k]), 'and leaves what the home edition kept as it was');
    b = browser('home', ls, S('home', 'sam'));
    ok(/"home":1/.test(b.DB.getItem('musicTutor:u:sam')) && !/school/.test(b.DB.getItem('musicTutor:u:sam')), 'the home edition finds its own unsent progress again, and none of the school\'s');
    // a school's browser from before they were kept apart: what it had not sent is still sent, to the school
    const old = { 'musicTutor:mode': 'classroom', 'musicTutor:pending': '["musicTutor:u:sam"]', 'musicTutor:mirror': JSON.stringify({ 'musicTutor:u:sam': '{"progress":{"old":1}}' }) };
    for (const first of ['classroom', 'home']) {
      const l = { ...old };
      if (first === 'home') ok(!/old/.test(browser('home', l, S('home', 'sam')).DB.getItem('musicTutor:u:sam')), 'the home edition does not take over a school\'s unsent progress');
      ok(/"old":1/.test(browser('classroom', l, S('classroom', 'sam')).DB.getItem('musicTutor:u:sam')), `a school's unsent progress survives the change (${first} edition opened first)`);
    }
    // ... also when an older tab writes under the old names after the change
    const both = { ...old, 'musicTutorClassroom:mirror': '{}', 'musicTutorClassroom:pending': '[]' };
    ok(/"old":1/.test(browser('classroom', both, S('classroom', 'sam')).DB.getItem('musicTutor:u:sam')) && !('musicTutor:mode' in both), 'what an older tab had not sent is added, not dropped');
    const busy = { ...old, 'musicTutorClassroom:mirror': '{}', 'musicTutorClassroom:carry': '{"musicTutor:u:sam":"{\\"progress\\":{\\"mid\\":1}}","~musicTutor:u:sam":{}}' };
    b = browser('classroom', busy, S('classroom', 'sam'));
    ok(/"mid":1/.test(b.DB.getItem('musicTutor:u:sam')) && 'musicTutor:mirror' in busy, 'if something is already waiting for the same person, the older tab\'s work stays until next time');
    ok(/"old":1/.test(browser('classroom', busy, S('classroom', 'sam')).DB.getItem('musicTutor:u:sam')) && !('musicTutor:mirror' in busy), 'and is added then');
    // a page of one edition whose server has become the other's
    b = browser('home', { ...ls }, S('classroom', 'sam'));
    ok(b.DB.mode() === 'home' && !/school/.test(b.DB.getItem('musicTutor:u:sam') || '') && b.DB.state().offline, 'a home page does not take what a classroom server answers');
    // no server, nothing kept: the classroom edition must not offer home-style profiles in the browser
    b = browser('classroom', {}, null);
    ok(b.DB.mode() === 'classroom' && b.DB.checked() && b.DB.state().unreached, 'the classroom edition stays the classroom edition when its server can\'t be reached');
    ok(browser('home', {}, null).DB.mode() === 'home' && !browser('home', {}, null).DB.isServer(), 'the home edition still works on its own, without a server');
    ok(/id: 'home'/.test(read(ROOT, 'editions/home/web/js/edition.js')) && read(ROOT, 'index.html').includes('src="editions/home/web/js/edition.js"') && !read(ROOT, 'index.html').includes('editions/classroom'), 'index.html opened as a file is the home edition');

    // ---- shared files and guides keep to their side ----
    const shared = [...fs.readdirSync(path.join(ROOT, 'js')).map(f => 'js/' + f), 'panel/index.html', 'panel/panel.js', 'sw.js'];
    for (const f of shared) ok(!/\b(home|student|teacher|admin)\.html|guides\//.test(read(ROOT, f)), `${f} is shared, so it must not name one edition's guide (put it in editions/*/web/js/edition.js)`);
    const notIn = { home: /roster|single sign-on|set-up code|school account|support address|factory reset|\b(teachers?|students?|classmates?|invite links?|my classes|join a class)\b/i, classroom: /create a new profile|forgot password\?|9-digit|localhost:8798|--home\b|my music.*home edition/i };
    for (const e of ['home', 'classroom']) for (const f of fs.readdirSync(path.join(ROOT, 'editions', e, 'web', 'guides')).filter(x => x.endsWith('.html'))) {
      const html = read(ROOT, 'editions', e, 'web', 'guides', f), said = f === 'about.html' ? html.replace(/<cite>[\s\S]*?<\/cite>/g, '') : html, hit = notIn[e].exec(said.replace(/<[^>]+>/g, ''));      // (only the About page has titles and names of others, which stay as they are)
      ok(!hit, `editions/${e}/web/guides/${f} describes something only the ${other(e)} edition has: "${hit && hit[0]}"`);
      for (const [, l] of html.matchAll(/href="([^"]+)"/g)) { if (/^(https?|mailto):/.test(l)) continue; const [g, id] = l.split('#'), at = /^\.\.\/css\//.test(g) ? path.join(ROOT, g.slice(3)) : path.join(ROOT, 'editions', e, 'web', 'guides', g || f);      // (the guides are served at guides/, next to css/)
        ok(fs.existsSync(at) && (!id || read(at).includes(`id="${id}"`)), `editions/${e}/web/guides/${f} links to ${l}, which isn't there`); }
    }
    const says = e => new Function(read(ROOT, `editions/${e}/web/js/edition.js`) + '\n;return EDITION.summary;')();
    ok(says('home') === 'Open your progress summary' && says('classroom') === 'Open the summary for a teacher or parent' && !/for a teacher or parent[^)]*→/.test(read(ROOT, 'js/extras.js')), 'the link to the summary has the wrong words for its edition');
    ok(/EDITION\.help\('teacher'\)\}#grades/.test(read(ROOT, 'js/classes.js')) && read(ROOT, 'editions/classroom/web/guides/teacher.html').includes('id="grades"'), 'the class page links to the part of the teacher guide about grade levels');
    ok(!/grade level|suggested for grade/i.test(read(ROOT, 'editions/home/web/guides/home.html')) && !/grade level|suggested for/i.test(read(ROOT, 'editions/classroom/web/guides/student.html')), 'grade levels are for teachers in schools: the home and student guides do not describe them');
    ok(!notIn.home.test(read(ROOT, 'tools/home/README.md').replace(/school sign-in and rosters/, '')), 'the home edition\'s README speaks of teachers or students');
    ok(/this is the home edition/i.test(read(ROOT, 'tools/home/README.md').replace(/\*\*/g, '')) && /separate from OpenEtude Home/.test(read(ROOT, 'tools/classroom/README.md')), 'each README says which edition it is');

    // ---- the page as a browser shows it ----
    const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].filter(Boolean).map(d => path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'))].find(p => fs.existsSync(p));
    if (NO_UI || !CHROME) console.log('  (the pages were not opened in a browser)');
    else await Promise.all(['home', 'classroom'].map(async e => {
      const it = await serve(COPY[e], ['server.py', String(PORTS[e])], { MUSIC_TUTOR_DATA: path.join(tmp, 'ui-' + e) });
      const dom = await new Promise(res => execFile(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'chrome-' + e), '--virtual-time-budget=5000', '--dump-dom', `http://localhost:${PORTS[e]}/`], { timeout: 45000, maxBuffer: 1e8 }, (err, out) => res(String(out))));
      // nothing in a guide may stick out at the side of a phone (looked at through a page of our own, which passes everything else on)
      const guides = fs.readdirSync(path.join(ROOT, 'editions', e, 'web', 'guides')).filter(f => f.endsWith('.html')), look = `(async () => { const out = []; for (const g of ${JSON.stringify(guides)}) for (const w of [320, 402]) { const f = document.createElement('iframe'); f.style.cssText = 'border: 0; height: 700px; width: ' + w + 'px'; f.src = '/guides/' + g; document.body.append(f); await new Promise(r => (f.onload = r)); const p = f.contentDocument.documentElement; out.push(g + ' ' + w + ' ' + (p.scrollWidth - p.clientWidth)); f.remove(); } document.body.innerHTML = '<pre id="said">' + out.join('; ') + '</pre>'; })()`;
      const desk = http.createServer(async (q, a) => { if (q.url === '/look') { a.setHeader('Content-Type', 'text/html'); return a.end(`<body><script>${look}</script>`); } const r = await fetch(`http://localhost:${PORTS[e]}${q.url}`).catch(() => null); a.writeHead(r ? r.status : 502, { 'Content-Type': (r && r.headers.get('content-type')) || 'text/plain' }); a.end(r ? Buffer.from(await r.arrayBuffer()) : ''); }).listen(0, '127.0.0.1');
      await new Promise(r => desk.once('listening', r)); const seen = await new Promise(res => execFile(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'chrome-guides-' + e), '--virtual-time-budget=20000', '--dump-dom', `http://127.0.0.1:${desk.address().port}/look`], { timeout: 60000, maxBuffer: 1e8 }, (err, out) => res((/<pre id="said">([^<]*)/.exec(String(out)) || ['', ''])[1])));
      desk.close(); ok(seen.split('; ').length === guides.length * 2 && seen.split('; ').every(x => / 0$/.test(x)), `a ${e} guide is wider than a phone (guide, width, how much too wide): ${seen || 'no answer'}`);
      await it.stop();
      const help = (/id="helplink" href="([^"]+)"/.exec(dom) || [])[1], sign = { home: /Check this box for a multi-person installation/, classroom: /has not been set up yet/ };
      ok(sign[e].test(dom) && !sign.classroom.test(e === 'home' ? dom : '') && help === { home: 'guides/home.html', classroom: 'guides/student.html' }[e] && !/finish loading/.test(dom), `the ${e} edition opens in Chrome with its own first page and guide (Help goes to ${help})`);
    }));
    code = failures ? 1 : 0;
  } catch (e) { ok(false, 'the checks crashed: ' + (e.stack || e)); }
  running.forEach(p => p.kill());
  await sleep(300);
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* Chrome may still be letting go of it */ }
  console.log(failures ? `${failures} failure(s) of ${checks} checks` : `all passed (${checks} checks)`);
  process.exit(code);
})();
