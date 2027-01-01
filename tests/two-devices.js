// Checks that progress made on two devices (or in two tabs) is combined, never replaced by an older copy (js/db.js).
// Run with:  node tests/two-devices.js      (browsers and server are simulated; tests/storage.js checks the real server's side)
const fs = require('fs'), path = require('path'), vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'db.js'), 'utf8') + '\n;globalThis.DB = DB;';
const K = 'musicTutor:u:ann', copy = x => JSON.parse(JSON.stringify(x)), wait = ms => new Promise(r => setTimeout(r, ms));
let checks = 0, failures = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } };
const is = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);

function makeServer(data) {
  let n = 1;
  const s = { data: data ? { ann: copy(data) } : {}, rev: () => (s.data.ann ? 'r' + n : '0'), puts: 0, saves: [], deletes: 0,
    store: me => ({ users: me ? { [me]: { first: me } } : {}, data: me && s.data[me] ? { [me]: copy(s.data[me]) } : {}, ...(me ? { rev: me === 'ann' ? s.rev() : '0', saves: me === 'ann' ? s.saves : [] } : {}), mode: 'home', session: { home: true, me: me ? { username: me } : null } }),
    put(body, rev, id) { if (rev != null && rev !== s.rev()) return [409, { error: 'x', rev: s.rev(), data: s.data.ann || null, saves: s.saves }]; s.data.ann = JSON.parse(body); n++; s.puts++; s.saves = [...s.saves, [s.rev(), id || '']]; return [200, { ok: true, rev: s.rev() }]; } };
  return s;
}
// One browser: its storage, whether it is online, who is signed in, and the tabs open in it.
function browser(server) {
  const b = { ls: {}, online: true, me: 'ann', loseReply: false, slow: 0, ack: 0, tabs: [], refuse: 0, room: Infinity, again: 0 };      // refuse: how the server answers a save; room: letters that fit into the browser; again: pages started again
  b.open = () => {
    const ch = { postMessage: m => b.tabs.filter(t => t !== ch).forEach(t => setTimeout(() => t.onmessage && t.onmessage({ data: copy(m) }), 0)) };
    b.tabs.push(ch);
    const s_deletes = () => server.deletes++;
    const box = { console, JSON, Promise, Set, Object, Array, String, Number, Math, Error, RegExp, encodeURIComponent, setTimeout, clearTimeout,
      localStorage: { getItem: k => (k in b.ls ? b.ls[k] : null), setItem: (k, v) => { if (Object.entries(b.ls).reduce((n, [x, y]) => n + (x === k ? 0 : y.length), String(v).length) > b.room) throw new Error('full'); b.ls[k] = String(v); }, removeItem: k => delete b.ls[k] },
      sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, location: { reload: () => b.again++ },
      XMLHttpRequest: function () { this.open = () => {}; this.send = () => { if (!b.online) throw new Error('offline'); this.status = 200; this.responseText = JSON.stringify(server.store(b.me)); }; },
      fetch: async (url, o = {}) => {
        if (!b.online) throw new Error('offline');
        const reply = (code, j) => ({ ok: code < 400, status: code, json: async () => copy(j) });
        if (url === '/api/store') { const now = server.store(b.me); await wait(b.slow); return reply(200, now); }
        if (url !== '/api/data/' + b.me) return reply(403, { error: 'no' }); if (b.refuse) return reply(b.refuse, { error: 'no' });
        if (o.method === 'DELETE') { s_deletes(); delete server.data.ann; return reply(200, { ok: true, rev: '0' }); }
        const [c, j] = server.put(o.body, o.headers['X-Music-Tutor-Rev'], o.headers['X-Music-Tutor-Save']); if (c === 200) (server.joined = server.joined || []).push(!!o.headers['X-Music-Tutor-Joined']); await wait(b.ack);
        if (b.loseReply && c === 200) { b.loseReply = false; throw new Error('connection lost'); }
        return reply(c, j);
      },
      BroadcastChannel: function () { return ch; }, document: { addEventListener() {}, visibilityState: 'visible' }, addEventListener() {} };
    box.window = box; vm.createContext(box); vm.runInContext(code, box);
    const DB = box.DB;
    return { DB, close: () => { b.tabs = b.tabs.filter(t => t !== ch); }, get: () => JSON.parse(DB.getItem(K) || '{}'), edit: fn => { const d = JSON.parse(DB.getItem(K) || '{}'); fn(d); DB.setItem(K, JSON.stringify(d)); } };
  };
  return b;
}
const DAY = '2026-12-21', start = { log: { [DAY]: 60 }, progress: { a: { best: 70, attempts: 2, date: DAY } }, history: [{ d: DAY, id: 'a', pct: 70 }], goal: { min: 10 } };
const tests = {
  async 'two devices open at once'() {
    const s = makeServer(start), A = browser(s).open(), B = browser(s).open();
    A.edit(d => { d.log[DAY] += 30; d.progress.a = { best: 90, attempts: 3, date: DAY }; d.history.push({ d: DAY, id: 'a', pct: 90 }); }); await wait(420);
    B.edit(d => { d.log[DAY] += 100; d.progress.a.attempts = 3; d.progress.b = { best: 50, attempts: 1 }; d.history.push({ d: DAY, id: 'b', pct: 50 }); }); await wait(450);
    is(s.data.ann.log[DAY], 190, 'practice time from both devices should add up');
    is(s.data.ann.progress.a, { best: 90, attempts: 4, date: DAY }, 'the best score is kept and attempts add up');
    is(s.data.ann.progress.b.best, 50, 'a lesson done on the second device is kept');
    is(s.data.ann.history.map(h => h.id + h.pct), ['a70', 'a90', 'b50'], 'both devices\' results are in the history');
    is(B.get(), s.data.ann, 'the second device shows the combined progress');
  },
  async 'made offline, while another device went on'() {
    const s = makeServer(start), phone = browser(s); phone.open().close(); phone.online = false;
    const P = phone.open(); P.edit(d => { d.log[DAY] += 40; d.goal.min = 20; }); await wait(400); P.close();
    const L = browser(s).open(); L.edit(d => { d.log[DAY] += 5; d.progress.c = { best: 1 }; }); await wait(400);
    phone.online = true; phone.open(); await wait(950);
    is([s.data.ann.log[DAY], s.data.ann.goal.min, s.data.ann.progress.c.best], [105, 20, 1], 'offline progress and the other device\'s are both kept');
    is(phone.ls['musicTutor:pending'], '[]', 'nothing is left waiting');
  },
  async 'a save that arrived, though its reply was lost'() {
    const s = makeServer(start), b = browser(s), A = b.open(); b.loseReply = true;
    A.edit(d => { d.log[DAY] += 10; }); await wait(400);
    A.edit(d => { d.log[DAY] += 5; }); await wait(5400);
    is(s.data.ann.log[DAY], 75, 'the time is not counted twice');
  },
  async 'a lost reply, and then another device saved too'() {
    const s = makeServer(start), a = browser(s), A = a.open(); a.loseReply = true;
    A.edit(d => { d.log[DAY] += 10; d.progress.a.attempts++; }); await wait(400);
    const B = browser(s).open(); B.edit(d => { d.log[DAY] += 7; d.progress.a.attempts++; }); await wait(400);
    A.edit(d => { d.log[DAY] += 1; }); await wait(5400);
    is([s.data.ann.log[DAY], s.data.ann.progress.a.attempts], [78, 4], 'each minute and attempt counts once');
    const c = browser(s), C = c.open(); c.loseReply = true; C.edit(d => { d.log[DAY] += 10; }); await wait(400); C.close();
    B.edit(d => { d.log[DAY] += 2; }); await wait(400); c.open(); await wait(950);
    is(s.data.ann.log[DAY], 90, '... also when the page was closed and opened again');
  },
  async 'one tab saving while the other goes on'() {
    const s = makeServer(start), b = browser(s), A = b.open(), B = b.open(); b.ack = 150;
    A.edit(d => { d.log[DAY] += 10; }); await wait(380);
    B.edit(d => { d.log[DAY] += 5; d.progress.n = { best: 9 }; }); await wait(900);
    is([s.data.ann.log[DAY], (s.data.ann.progress.n || {}).best, B.get().log[DAY]], [75, 9, 75], 'an answer to one tab does not undo the other\'s newer change');
    A.edit(d => { d.log[DAY] += 1; }); B.edit(d => { d.log[DAY] += 2; }); await wait(1200);
    is([s.data.ann.log[DAY], A.get().log[DAY], B.get().log[DAY]], [78, 78, 78], 'both tabs changing at the same moment');
  },
  async 'someone else signs in, in another tab'() {
    const s = makeServer(start), b = browser(s), A = b.open(), B = b.open();
    A.edit(d => { d.log[DAY] += 10; }); b.me = 'bob'; await B.DB.reload(); await wait(500);
    is(s.data.ann.log[DAY], 60, 'nothing is saved under the wrong sign-in');
    b.me = 'ann'; await B.DB.reload(); await wait(500);
    is(s.data.ann.log[DAY], 70, 'it is sent when its owner is back');
  },
  async 'signing out while a save is on its way'() {
    const s = makeServer(start), b = browser(s), A = b.open(); b.ack = 200;
    A.edit(d => { d.log[DAY] += 1; }); await wait(350); A.edit(d => { d.log[DAY] += 1; }); await wait(310); A.DB.forget(); await wait(700);
    ok(s.deletes === 0 && s.data.ann, 'signing out must never delete progress on the server');
  },
  async 'a deleted profile'() {
    const s = makeServer(start), b = browser(s), A = b.open(), B = b.open();
    A.edit(d => { d.log[DAY] += 1; }); await wait(5); await B.DB.reload({ drop: true }); await wait(20);
    ok(!A.DB.getItem(K), 'other tabs should forget a deleted profile\'s progress'); ok(!(b.ls['musicTutor:carry'] || '').includes(K), 'and none is put aside');
  },
  async 'the page closed before the reply'() {
    const s = makeServer(start), b = browser(s), A = b.open(); b.loseReply = true;
    A.edit(d => { d.log[DAY] += 10; }); await wait(400); A.close();
    ok(JSON.parse(b.ls['musicTutor:pending']).length === 1, 'an unconfirmed save should still count as waiting');
    b.open(); await wait(950);
    is(s.data.ann.log[DAY], 70, 'the time is not counted twice after reopening');
  },
  async 'two tabs of one browser'() {
    const s = makeServer(start), b = browser(s), A = b.open(), B = b.open();
    for (let i = 0; i < 6; i++) { (i % 2 ? A : B).edit(d => { d.log[DAY] += 10; }); await wait(170); }
    await wait(700);
    is([s.data.ann.log[DAY], A.get().log[DAY], B.get().log[DAY]], [120, 120, 120], 'two tabs taking turns should not count time twice');
  },
  async 'many quick changes in a row'() {
    const s = makeServer(start), A = browser(s).open();
    for (let i = 0; i < 12; i++) { A.edit(d => { d.log[DAY] += 1; }); await wait(60); } await wait(700);
    is(s.data.ann.log[DAY], 72, 'quick changes all arrive, once');
  },
  async 'reset on one device'() {
    const s = makeServer(start), A = browser(s).open(), B = browser(s).open();
    A.DB.removeItem(K); await wait(400); ok(!s.data.ann, 'a reset removes the progress');
    B.edit(d => { d.progress.z = { best: 5 }; }); await wait(450);
    is(s.data.ann, { progress: { z: { best: 5 } } }, 'old progress does not come back from a device that had not seen the reset');
  },
  async 'signing out with unsent progress, and back in later'() {
    const s = makeServer(start), b = browser(s), A = b.open(); b.online = false;
    A.edit(d => { d.log[DAY] += 10; }); await A.DB.flushNow(); b.online = true; b.me = null; await A.DB.reload();
    ok(A.DB.getItem(K) == null, 'nothing of the last person shows after signing out');
    const L = browser(s).open(); L.edit(d => { d.log[DAY] += 100; }); await wait(400);
    b.me = 'ann'; await A.DB.reload(); await wait(450);
    is(s.data.ann.log[DAY], 170, 'progress set aside at sign-out is combined at the next sign-in');
  },
  async 'a refresh that is overtaken by a save'() {
    const s = makeServer(start), b = browser(s), A = b.open(); b.slow = 600;
    const r = A.DB.refresh(); A.edit(d => { d.log[DAY] += 10; }); await r; await wait(100);
    is([A.get().log[DAY], s.data.ann.log[DAY]], [70, 70], 'an older answer does not replace newer progress');
    b.slow = 0; browser(s).open().edit(d => { d.log[DAY] += 1; }); await wait(400); await A.DB.refresh();
    is(A.get().log[DAY], 71, 'a refresh shows what another device saved');
    A.edit(d => { d.log[DAY] += 1; }); await wait(400); is(s.data.ann.log[DAY], 72, 'and saving goes on from there');
  },
  async 'a waiting change from before this update'() {
    const s = makeServer(start), b = browser(s);
    b.ls['musicTutor:mirror'] = JSON.stringify({ [K]: JSON.stringify({ log: { [DAY]: 50, '2026-12-20': 9 }, progress: { a: { best: 80, attempts: 1 } } }) }); b.ls['musicTutor:pending'] = JSON.stringify([K]);
    b.open(); await wait(950);
    is([s.data.ann.log[DAY], s.data.ann.log['2026-12-20'], s.data.ann.progress.a.best, s.data.ann.goal.min], [60, 9, 80, 10], 'without knowing where it started from, nothing is lost or added up twice');
  },
  async 'a school\'s server is told when older work is combined with newer'() {
    const s = makeServer(start), laptop = browser(s), tablet = browser(s), A = laptop.open(); let B = tablet.open(); await wait(20);
    A.edit(d => { d.log[DAY] += 15; }); await wait(400); is(s.joined, [false], 'an ordinary save says nothing');
    tablet.online = false; B.edit(d => { d.log[DAY] += 1200; }); await wait(400); A.edit(d => { d.log[DAY] += 15; }); await wait(400); tablet.online = true; B.close(); B = tablet.open(); await wait(900);
    is([s.data.ann.log[DAY], s.joined.slice(-1)[0]], [60 + 30 + 1200, true], 'practice from a device that was offline is said to be combined');
    B.edit(d => { d.log[DAY] += 15; }); await wait(400); is(s.joined.slice(-1)[0], false, 'and the next save is an ordinary one again');
    A.edit(d => { d.log[DAY] += 15; }); await wait(900); is([s.data.ann.log[DAY], s.joined.slice(-1)[0]], [60 + 30 + 1200 + 30, true], 'also when the server has to send it back to be combined');
  },
  async 'and is told by whichever tab sends it'() {
    const s = makeServer(start), laptop = browser(s), tablet = browser(s), A = laptop.open(), B1 = tablet.open(), B2 = tablet.open(); await wait(20); const steps = [], put = s.put.bind(s);
    s.put = (body, rev, id) => { const was = s.data.ann.log[DAY], r = put(body, rev, id); if (r[0] === 200) steps.push(s.data.ann.log[DAY] - was); return r; };
    tablet.online = false; B1.edit(d => { d.log[DAY] += 1200; }); await wait(30); B2.edit(d => { d.log[DAY] += 15; }); await wait(400); A.edit(d => { d.log[DAY] += 15; }); await wait(400); tablet.online = true;
    B2.edit(d => { d.log[DAY] += 15; }); B1.edit(d => { d.log[DAY] += 15; }); await wait(6500);
    is([s.data.ann.log[DAY], steps.length === s.joined.length, steps.map((x, i) => x < 1000 || s.joined[i]).every(Boolean)], [60 + 1200 + 15 * 4, true, true], `with two tabs open, the older work arrives without being named as such (${steps}, ${s.joined})`);
    B1.edit(d => { d.log[DAY] += 15; }); await wait(400); B2.edit(d => { d.log[DAY] += 15; }); await wait(400); is(s.joined.slice(-2), [false, false], 'afterwards both tabs save as usual');
  },
  async 'nothing new is not sent'() {
    const s = makeServer(start), A = browser(s).open(); A.edit(d => { d.log[DAY] += 15; }); await wait(400); const n = s.puts;
    A.edit(() => {}); await wait(400); is([n, s.puts], [1, 1], 'saving the same again sends nothing');
    A.DB.removeItem(K); A.DB.setItem(K, '{"log":{}}'); await wait(400); is(s.data.ann, { log: {} }, 'starting again after a deletion does');
  },
  async 'news of a student for their teacher'() {
    const s = makeServer(start), store = s.store; s.store = me => { const r = store(me); r.users = { ann: { first: 'Ann', role: 'teacher' }, sam: { first: 'Sam', trouble: true, notes: [1] } }; r.data = { ...r.data, sam: { log: {} } }; return r; };
    const A = browser(s).open(), sam = () => JSON.parse(A.DB.getItem('musicTutor:u:sam')), who = u => JSON.parse(A.DB.getItem('musicTutor:users'))[u];
    A.DB.received('sam', { log: { [DAY]: 5 } }, [{ why: ['late'] }]); is([sam(), who('sam')], [{ log: { [DAY]: 5 } }, { first: 'Sam', notes: [{ why: ['late'] }] }], 'a student\'s progress and notes are taken in');
    A.DB.received('sam', null, []); is([sam(), who('sam').notes], [{}, []], 'also when there is no progress any more');
    A.DB.received('ann', { log: {} }, []); A.DB.received('eve', { log: {} }, []); is([A.get(), A.DB.getItem('musicTutor:u:eve'), who('eve')], [start, null, undefined], 'the teacher\'s own progress, and somebody who isn\'t in the list, are left alone');
    await wait(400); is([s.puts, s.deletes], [0, 0], 'and none of it is sent back');
  },
  async 'somebody signs out, and somebody else in, while a second tab is open'() {
    const s = makeServer(start), A = browser(s), one = A.open(), two = A.open(); await one.DB.reload(); await wait(20); is(A.again, 0, 'the same person again: the other tab goes on');
    two.edit(d => { d.log[DAY] += 30; }); A.me = null; await one.DB.reload(); await wait(20);      // (not sent yet)
    is([A.again, JSON.parse(A.ls['musicTutor:carry'])[K] && JSON.parse(JSON.parse(A.ls['musicTutor:carry'])[K]).log[DAY]], [1, 90], 'the other tab starts again, and what it had not sent waits for its owner');
    one.close(); two.close(); A.me = 'ann'; A.open(); await wait(420); is([s.data.ann.log[DAY], A.ls['musicTutor:carry']], [90, '{}'], 'it is saved when they sign in again');
    const B = browser(makeServer(start)), three = B.open(); B.me = 'ben'; three.edit(d => { d.log[DAY] += 5; }); await wait(420); is(B.again, 1, 'a page that learns it from the server starts again, too');
  },
  async 'a save that the server refuses'() {
    const s = makeServer(start), A = browser(s), one = A.open(), said = []; one.DB.onStatus = st => said.push(st.failing ? st.why : 'fine');
    A.refuse = 401; one.edit(d => { d.log[DAY] += 1; }); await wait(400); A.refuse = 413; one.DB.flush(); await wait(60); A.refuse = 0; one.DB.flush(); await wait(60);
    is([said, s.data.ann.log[DAY]], [['signin', 'big', 'fine'], 61], 'it is not said why, or not taken back when it works');
  },
  async 'a browser with little room'() {
    const large = { ...start, papers: [{ d: DAY, id: 'x', q: 'x'.repeat(550000) }] }, s = makeServer(large), A = browser(s), one = A.open(); A.room = 5e6;
    for (let k = 0; k < 5; k++) { one.edit(d => { d.log[DAY] += 1; }); await wait(330); }
    A.refuse = 401; one.edit(d => { d.log[DAY] += 900; }); let refused = null; await one.DB.flushNow().catch(e => { refused = e; });
    is([refused, JSON.parse(JSON.parse(A.ls['musicTutor:carry'] || '{}')[K] || '{"log":{}}').log[DAY]], [null, 965], 'a quarter of an hour that could not be sent is not kept for the next sign-in');
    const B = browser(makeServer(large)), two = B.open(); B.room = 600000; B.refuse = 413; two.edit(d => { d.log[DAY] += 900; }); Object.keys(B.ls).forEach(k => delete B.ls[k]); B.room = 1000; refused = null; await two.DB.flushNow().catch(e => { refused = e; });
    ok(refused && refused.unsaved === true && two.get().log[DAY] === 960, 'nobody is told that practice would be lost by signing out');
  },
  async 'the rules for combining'() {
    const { DB } = browser(makeServer(start)).open(), m = (b, x, y) => DB.merge(b, x, y);
    is(m({ plan: { date: '2026-12-20', done: { x: 1 } } }, { plan: { date: '2026-12-20', done: { x: 1, y: 1 } } }, { plan: { date: DAY, done: {} } }).plan, { date: DAY, done: {} }, 'today\'s plan wins over yesterday\'s');
    is(m({ music: [{ id: 1, t: 'a' }, { id: 2, t: 'b' }] }, { music: [{ id: 1, t: 'A' }, { id: 2, t: 'b' }, { id: 3, t: 'c' }] }, { music: [{ id: 1, t: 'a' }, { id: 4, t: 'd' }] }).music, [{ id: 1, t: 'A' }, { id: 4, t: 'd' }, { id: 3, t: 'c' }], 'your own pieces: edits, additions and deletions from both sides');
    is(m({ a: 1, b: 2 }, { a: 1 }, { a: 5, b: 2 }), { a: 5 }, 'something deleted here stays deleted');
    const at = (...ids) => ({ placed: { violin: Object.fromEntries(ids.map(id => [id, DAY])) } }), units = x => Object.keys(x.placed.violin).sort();
    is(units(m({}, at('violin-15'), at('violin-9'))), ['violin-15', 'violin-9'], 'placement tests taken on two devices are both kept (the further one counts, see js/placement.js)');
    is(units(m(at('violin-4'), at('violin-15'), at('violin-9'))), ['violin-15', 'violin-9'], 'also when there was one before');
    is(m(at('violin-9'), { placed: {} }, { ...at('violin-9'), n: 1 }), { placed: {}, n: 1 }, 'a placement that was taken back here stays taken back');
    is(m({ p: { days: ['1'] } }, { p: { days: ['1', '2'] } }, { p: { days: ['1', '3'] } }).p.days, ['1', '3', '2'], 'lists get both sides\' additions');
    is(m({ progress: {} }, { progress: { n: { best: 5, attempts: 1 } } }, { progress: { n: { best: 5, attempts: 1 } } }).progress.n.attempts, 2, 'a first try on each device is two tries');
    const P = (...ks) => ({ papers: ks.map(k => ({ d: DAY, id: 'q' + k, pct: 80, q: [{ q: 'Which note?', a: 'E', s: 1 }] })) }), ids = x => x.papers.map(p => p.id);
    is(ids(m(P(1, 2, 3), P(2, 3, 4), P(2, 3, 5))), ['q2', 'q3', 'q5', 'q4'], 'tests taken on two devices are both kept, and the oldest one that made room stays away');
    is(ids(m(undefined, P(1, 2), P(2, 3))), ['q2', 'q3', 'q1'], 'and none is listed twice');
    const O = (id, ...q) => ({ open: { id, k: id, n: 9, q: q.map(a => ({ q: a, s: 1 })) } });
    is(m(O('a', 1), O('a', 1, 2), O('b', 3)), O('a', 1, 2), 'a test that is going on is not mixed with one on another device'); is(m({}, {}, O('b', 3)), O('b', 3), 'one that is only there is kept'); is(m(O('a', 1), {}, O('a', 1)), {}, 'one that was finished here is gone');
    is(m({ history: [] }, { history: [{ d: DAY, id: 'q', pct: 5 }] }, { history: [{ d: DAY, id: 'q', pct: 5 }] }).history.length, 2, 'and two results');
  },
};
Promise.all(Object.entries(tests).map(([name, fn]) => fn().catch(e => { failures++; console.log(`  FAIL ${name}: ${e.stack}`); }))).then(() => {
  console.log(failures ? `FAILED: ${failures} of ${checks} two-device checks` : `all ${checks} two-device checks passed`); process.exit(failures ? 1 : 0);
});
