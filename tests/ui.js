// Runs the click-through tests (tests/ui.html) from a terminal:   node tests/ui.js [--quick] [--parts=3] [--iphone]
// Starts an OpenEtude server of its own on another port with a throw-away profile folder, opens the test page
// in a hidden Chrome, prints what it reports and exits with 0 (all passed) or 1.
// The lessons can be shared out between several hidden Chromes side by side, each with its own server and folder. On a
// computer with eight or more processor cores that is four; otherwise one. --parts=1 is the gentlest.
// --iphone: in Safari on a simulated iPhone instead (a Mac with Xcode; four minutes with --quick). Every browser on an iPhone draws pages the way Safari
// does, and it finds what Chrome doesn't show, so it belongs to every change people can see. It uses the simulator that is on, or else turns on the one that was
// used last, and off again at the end. --iphone="iPhone 17e" chooses one.
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 8796, QUICK = process.argv.includes('--quick'), IPHONE = process.argv.find(a => /^--iphone(=|$)/.test(a));
const PARTS = IPHONE ? 1 : Math.min(6, Math.max(1, +(process.argv.find(a => a.startsWith('--parts=')) || '').slice(8) || (os.cpus().length >= 8 ? 4 : 1)));
// Python is "python3" on macOS and Linux, and "py -3" or "python" on Windows.
const [PYTHON, ...PYARGS] = process.platform === 'win32' ? (spawnSync('py', ['-3', '--version']).status === 0 ? ['py', '-3'] : ['python']) : ['python3'];
const WIN = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
const CHROME = [...WIN.flatMap(d => [path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
if (!CHROME && !IPHONE) { console.log(`No Chrome or Edge found. Start OpenEtude and open http://localhost:8790/tests/ui.html in a browser instead.`); process.exit(2); }

// The simulated iPhone: { name, open: shows an address in its Safari, which starts afresh if again is true }
const phone = !IPHONE ? null : (() => {
  const env = { ...process.env }, xcode = '/Applications/Xcode.app/Contents/Developer'; if (!env.DEVELOPER_DIR && fs.existsSync(xcode)) env.DEVELOPER_DIR = xcode;
  const ask = (...args) => spawnSync('xcrun', ['simctl', ...args], { env, encoding: 'utf8', timeout: 180000 }), list = ask('list', 'devices', 'available', '-j'), wanted = IPHONE.slice('--iphone='.length);
  const all = (list.status === 0 ? Object.values(JSON.parse(list.stdout).devices).flat() : []).filter(d => (wanted ? d.name === wanted : /^iPhone/.test(d.name))).sort((a, b) => (b.lastUsedAt || '').localeCompare(a.lastUsedAt || '')), d = all.find(x => x.state === 'Booted') || all[0];
  if (!d) { console.log(`${wanted ? `No simulated iPhone is called “${wanted}”.` : 'No simulated iPhone found.'} It takes a Mac with Xcode and an iPhone simulator.`); process.exit(2); }
  if (d.state !== 'Booted') { process.on('exit', () => ask('shutdown', d.udid)); console.log(`Turning on ${d.name}…`); ask('boot', d.udid); ask('bootstatus', d.udid); }
  return { name: d.name, open: (url, again) => { if (again) ask('terminate', d.udid, 'com.apple.mobilesafari'); ask('openurl', d.udid, url); } };
})();

console.log('Click-through tests' + (phone ? ` in Safari on the simulated ${phone.name}` : '') + (QUICK ? ' (quick: every tenth lesson)' : '') + (PARTS > 1 ? `, in ${PARTS} parts side by side` : '') + ' — this takes a few minutes…');
const running = [];                                          // how to stop each part
// One part: its own server, folder and hidden Chrome. Resolves with { ok, checks, failures, text }.
const part = k => new Promise(resolve => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'music-tutor-ui-')), port = PORT + k * 100;
  let server = null, again = '', chrome = null, finished = false, started = false, arrived = false, buf = '';
  const end = result => {
    if (finished) return;
    finished = true; clearTimeout(timer);
    if (chrome) chrome.kill();
    server.kill('SIGKILL');                                    // (its folder goes, too, so there is nothing to close properly)
    setTimeout(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* Chrome may still be letting go of it */ } resolve(result); }, 400);
  };
  running.push(() => end({ ok: false, text: 'stopped' }));
  const timer = setTimeout(() => end({ ok: false, text: 'no result after 50 minutes' }), 50 * 60 * 1000);
  const onLine = line => {
    if (!started && /is running at/.test(line)) {
      started = true;
      const ask = ['own', QUICK ? 'quick' : '', PARTS > 1 ? `part=${k + 1}&parts=${PARTS}` : ''].filter(Boolean).join('&');
      const page = `http://localhost:${port}/tests/ui.html${ask ? '?' + ask : ''}`;
      if (phone) {                                             // its Safari can lose the first address it is given, above all if it has never been used before
        let tries = 0; const show = () => { if (finished || arrived) return; if (tries === 5) return end({ ok: false, text: `Safari on the simulated ${phone.name} did not open the test page` }); phone.open(page, tries++ > 0); setTimeout(show, 40000); };
        return show();
      }
      chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--mute-audio', '--no-first-run', '--autoplay-policy=no-user-gesture-required',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1200,900', '--user-data-dir=' + path.join(tmp, 'chrome'),
        page], { stdio: 'ignore' });
    }
    if (/^UI-TEST START/.test(line)) arrived = true;
    if (/^UI-TEST INSTALLED AGAIN several/.test(line)) { again = 'several'; server.kill(); }      // on the same data; the page waits for it
    if (/^UI-TEST FAIL /.test(line)) console.log('  FAIL ' + line.slice(13));
    else if (/^! Browser error/.test(line)) console.log('  ' + line);
    const done = line.match(/^UI-TEST DONE checks=(\d+) failures=(\d+) (.*)$/);
    if (done) end({ ok: done[2] === '0', checks: +done[1], failures: +done[2], text: done[3] });
  };
  const feed = chunk => { buf += chunk; const lines = buf.split('\n'); buf = lines.pop(); lines.forEach(onLine); };
  const start = people => {                                    // people: what somebody chose while installing it ('' = nobody was asked)
    server = spawn(PYTHON, [...PYARGS, '-u', 'server.py', String(port)], { cwd: ROOT, env: { ...Object.fromEntries(Object.entries(process.env).filter(([n]) => !/^MUSIC_TUTOR_(MAIL_|PEOPLE|LINK)/.test(n))), MUSIC_TUTOR_DATA: path.join(tmp, 'data'), MUSIC_TUTOR_PEOPLE: people } });
    server.stdout.on('data', feed);
    server.stderr.on('data', feed);
    server.on('exit', () => { const people = again; again = ''; if (people && !finished) start(people); else end({ ok: false, text: 'the test server stopped' }); });
  };
  start('');
});
['SIGINT', 'SIGTERM', 'SIGHUP'].forEach(name => process.on(name, () => { running.forEach(stop => stop()); if (phone) setTimeout(() => process.exit(1), 600); }));
Promise.all(Array.from({ length: PARTS }, (_, k) => part(k))).then(all => {
  const ok = all.every(r => r.ok), sum = f => all.reduce((n, r) => n + (r[f] || 0), 0);
  if (PARTS > 1) all.forEach((r, k) => console.log(`  part ${k + 1}: ${r.text}`));
  console.log((ok ? 'all passed: ' : 'FAILED: ') + (PARTS > 1 ? `${sum('checks')} checks, ${sum('failures')} failures in ${PARTS} parts${all.some(r => !r.ok && !r.failures) ? ' (a part did not finish)' : ''}` : all[0].text));
  process.exit(ok ? 0 : 1);
});
