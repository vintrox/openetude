// Checks the offline copy of progress in js/db.js. Run with:  node tests/offline.js
// Simulates three page loads sharing one browser storage: online, then offline (server unreachable), then online again.
const fs = require('fs'), path = require('path'), vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'db.js'), 'utf8') + '\n;globalThis.DB = DB;';
const ls = {}, server = { users: { ann: { first: 'Ann' } }, data: { ann: { progress: { a: 1 } } } }, sent = [];
let failures = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) failures++; };
function load(online) {
  const box = { console, JSON, Promise, Set, Object, String, Error, encodeURIComponent, setTimeout, clearTimeout,
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => (ls[k] = String(v)), removeItem: k => delete ls[k] },
    XMLHttpRequest: function () { this.open = () => {}; this.send = () => { if (!online) throw new Error('offline'); this.status = 200; this.responseText = JSON.stringify(server); }; },
    fetch: (url, o) => { if (!online) return Promise.reject(new Error('offline')); sent.push(o.method + ' ' + url);
      const name = decodeURIComponent(url.split('/').pop()), kind = url.includes('/api/user/') ? 'users' : 'data';
      if (o.method === 'DELETE') delete server[kind][name]; else server[kind][name] = JSON.parse(o.body); return Promise.resolve({ ok: true }); },
    BroadcastChannel: function () { this.postMessage = () => {}; }, document: { addEventListener() {}, visibilityState: 'visible' } };
  box.window = box; box.addEventListener = () => {};
  vm.createContext(box); vm.runInContext(code, box);
  return box.DB;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  console.log('Offline storage checks');
  let db = load(true);
  ok(db.state().server && !db.state().offline, 'online: loads from the server');
  ok(JSON.parse(ls['musicTutor:mirror'])['musicTutor:u:ann'].includes('"a":1'), 'online: a copy is kept in the browser');
  db.setItem('musicTutor:u:ann', JSON.stringify({ progress: { a: 1, b: 2 } })); await wait(500);
  ok(server.data.ann.progress.b === 2 && ls['musicTutor:pending'] === '[]', 'online: a change reaches the server and nothing is left pending');

  db = load(false);
  ok(db.state().offline && db.state().server, 'offline: starts from the browser copy');
  ok(JSON.parse(db.getItem('musicTutor:u:ann')).progress.b === 2, 'offline: progress is available');
  ok(JSON.parse(db.getItem('musicTutor:users')).ann.first === 'Ann', 'offline: profiles are available');
  db.setItem('musicTutor:u:ann', JSON.stringify({ progress: { a: 1, b: 2, c: 3 } })); await wait(500);
  ok(JSON.parse(ls['musicTutor:pending']).includes('musicTutor:u:ann'), 'offline: the change is remembered as pending');
  ok(server.data.ann.progress.c === undefined, 'offline: nothing was sent');

  server.data.bob = { progress: { z: 9 } }; server.users.bob = { first: 'Bob' };      // meanwhile, someone else used the server
  db = load(true); await wait(900);
  ok(!db.state().offline, 'back online: loads from the server again');
  ok(server.data.ann.progress.c === 3, 'back online: the offline change was sent');
  ok(server.data.bob.progress.z === 9 && JSON.parse(db.getItem('musicTutor:u:bob')).progress.z === 9, 'back online: another profile changed on the server is kept');
  ok(ls['musicTutor:pending'] === '[]', 'back online: nothing is left pending');
  console.log(failures ? `${failures} failure(s)` : 'all passed');
  process.exit(failures ? 1 : 0);
})();
