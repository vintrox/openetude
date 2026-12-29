// Installs OpenEtude Home for Mac from its disk image, as a person would, and checks that it runs, stops, and leaves nothing behind.
// Run with:  node tests/mac-app.js dist/OpenEtude-Home-Mac.dmg      (on a Mac; its window shows for a few seconds. Spare ports, throw-away profiles)
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const image = process.argv[2], PORT = 8850, PANEL = 8858; if (process.platform !== 'darwin' || !image) { console.log('usage, on a Mac: node tests/mac-app.js <disk image>'); process.exit(2); }
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return c; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const sh = (...a) => { const r = spawnSync(a[0], a.slice(1), { encoding: 'utf8' }); return { code: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const get = (port, p) => new Promise(done => { const r = http.get({ host: '127.0.0.1', port, path: p, agent: false, headers: { Host: 'localhost:' + port } }, res => { let t = ''; res.on('data', d => (t += d)); res.on('end', () => { let json = null; try { json = JSON.parse(t); } catch (e) { /* a page */ } done({ status: res.statusCode, text: t, json }); }); }); r.on('error', () => done({ status: 0 })); r.setTimeout(5000, () => r.destroy()); });
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return false; } }, until = async (f, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) { const v = await f(); if (v) return v; } return null; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'openetude-mac-')), app = path.join(tmp, 'OpenEtude Home.app'), data = path.join(tmp, 'profiles'), disk = path.join(tmp, 'disk'), program = path.join(app, 'Contents/MacOS/OpenEtude Home');
const status = async () => (await get(PANEL, '/api/status')).json, started = () => until(async () => { const s = await status(); return s && s.server.answering && s; }, 60000);
const start = () => spawn(program, [], { env: { HOME: os.homedir(), PATH: '/usr/bin:/bin', MUSIC_TUTOR_DATA: data, OPENETUDE_NO_BROWSER: '1' }, stdio: 'ignore' });
const quit = p => sh('/usr/bin/osascript', '-l', 'JavaScript', '-e', `ObjC.import("AppKit"); $.NSRunningApplication.runningApplicationWithProcessIdentifier(${p.pid}).terminate`);      // what Quit does

(async () => {
  console.log('Mac app checks'); let p = null;
  try {
    ok(sh('/usr/bin/hdiutil', 'attach', image, '-nobrowse', '-readonly', '-quiet', '-mountpoint', disk).code === 0, 'the disk image opens');
    ok(fs.readdirSync(disk).filter(f => !f.startsWith('.')).sort().join() === "Applications,If your Mac won't open it.txt,OpenEtude Home.app" && fs.readlinkSync(path.join(disk, 'Applications')) === '/Applications', 'it holds the app, a way to Applications and the note: ' + fs.readdirSync(disk));
    ok(sh('/usr/bin/ditto', path.join(disk, 'OpenEtude Home.app'), app).code === 0, 'the app can be copied off it'); sh('/usr/bin/hdiutil', 'detach', disk, '-quiet');
    ok(sh('/usr/bin/codesign', '--verify', '--strict', '--deep', app).code === 0, 'the app is whole: ' + sh('/usr/bin/codesign', '--verify', '--strict', '--deep', app).out);
    const programs = sh('/usr/bin/find', app, '-type', 'f', '(', '-name', '*.so', '-o', '-name', 'python3*', '-path', '*/bin/*', '-o', '-path', '*/MacOS/*', ')').out.trim().split('\n'), both = programs.filter(f => /x86_64/.test(sh('/usr/bin/lipo', '-archs', f).out) && /arm64/.test(sh('/usr/bin/lipo', '-archs', f).out));
    ok(programs.length > 15 && both.length === programs.length, `every program in it runs on both kinds of Mac: ${both.length} of ${programs.length}`);
    fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'server-config.json'), JSON.stringify({ port: PORT, panel_port: PANEL }));

    const t0 = Date.now(); p = start(); let s = await started(); ok(s, 'opening the app starts OpenEtude'); if (!s) throw new Error('it didn\'t start: ' + (fs.existsSync(path.join(data, 'start.log')) ? fs.readFileSync(path.join(data, 'start.log'), 'utf8').slice(-600) : 'no log'));
    console.log(`  (it answered after ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    ok(/^3\.\d+\.\d+$/.test(s.host.python) && s.mode === 'home' && s.release && fs.realpathSync(s.data.folder) === fs.realpathSync(data), `with its own Python ${s.host.python}, as the home edition ${s.release}, on its own profiles`);
    ok(/<title>OpenEtude/.test((await get(PORT, '/')).text) && (await get(PORT, '/guides/home.html')).status === 200, 'the app and its guide open'); const pids = () => [s.panel_pid, s.server.pid];
    ok(sh('/bin/ps', '-o', 'command=', '-p', String(s.server.pid)).out.includes(path.join(path.basename(tmp), 'OpenEtude Home.app')), 'the server is the one inside the app: ' + sh('/bin/ps', '-o', 'command=', '-p', String(s.server.pid)).out.slice(0, 200));
    quit(p); ok(await until(() => p.exitCode !== null, 20000) && p.exitCode === 0, 'quitting ends the app'); ok(!pids().some(alive) && (await get(PORT, '/')).status === 0, 'and OpenEtude with it');

    p = start(); s = await started(); ok(s, 'it starts again'); process.kill(p.pid, 'SIGKILL'); ok(s && await until(() => !pids().some(alive), 12000), 'forced to quit, it leaves nothing running');
    p = start(); s = await started(); ok(s, 'and it starts after that too'); quit(p); await until(() => p.exitCode !== null, 20000); ok(s && !pids().some(alive), 'and stops');
    ok(sh('/usr/bin/codesign', '--verify', '--strict', '--deep', app).code === 0, 'nothing was written into the app by running it');
  } catch (e) { ok(false, 'the checks crashed: ' + (e.stack || e)); }
  try { if (p && p.exitCode === null && p.signalCode === null) { quit(p); await until(() => p.exitCode !== null, 15000); p.kill('SIGKILL'); } } catch (e) { /* gone */ }
  sh('/usr/bin/hdiutil', 'detach', disk, '-force', '-quiet'); await sleep(1500); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  console.log(failures ? `${failures} failure(s) in ${checks} checks` : `${checks} checks, 0 failures`); process.exit(failures ? 1 : 0);
})();
