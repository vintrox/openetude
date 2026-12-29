// OpenEtude server control panel (served by manager.py). Plain JavaScript, no build step.
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const say = (el, text, good) => { el.className = 'fb ' + (good ? 'good' : 'bad'); el.textContent = text || ''; };
  const quiet = el => { el.className = 'fb'; el.textContent = ''; };
  const bytes = n => n == null ? '—' : n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? Math.round(n / 1e6) + ' MB' : Math.round(n / 1e3) + ' KB';
  const pct = n => n == null ? '—' : (n < 10 ? n.toFixed(1) : Math.round(n)) + '%';
  const ago = secs => { if (secs == null) return ''; const m = Math.floor(secs / 60), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d} day${d > 1 ? 's' : ''} ${h % 24} h` : h ? `${h} h ${m % 60} min` : m ? `${m} min` : `${Math.floor(secs)} s`; };

  async function api(path, opts = {}) {
    const r = await fetch(path, { ...opts, headers: { 'X-Music-Tutor': '1', ...(opts.json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
      body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body });
    let j = {};
    try { j = await r.json(); } catch (e) { /* no body */ }
    if (r.status === 401) { clearInterval(timer); boot(); throw new Error(j.error || 'Please sign in again.'); }
    if (!r.ok) throw new Error(j.error || `The control panel answered ${r.status}.`);
    return j;
  }
  const post = (path, json) => api(path, { method: 'POST', json });

  // ---------- signing in ----------
  let session = null, timer = null;
  async function boot() {
    session = await api('/api/session');
    const home = session.mode === 'home';
    $('#app-name').textContent = home ? 'OpenEtude Home' : 'OpenEtude Classroom'; document.title = $('#app-name').textContent + ' control panel';
    $('#school').textContent = session.school || '';
    if (!session.signed_in) return showSignin();
    document.querySelectorAll('[data-home]').forEach(el => (el.hidden = !home));
    document.querySelectorAll('[data-school]').forEach(el => (el.hidden = home));
    $('#school').textContent = home ? 'on ' + session.who : session.school || '';
    $('#signin').hidden = true; $('#app').hidden = false; $('#signout').hidden = home;
    show(location.hash.slice(1) || 'overview');
  }
  function showSignin() {
    clearInterval(timer);
    $('#app').hidden = true; $('#signout').hidden = true; $('#signin').hidden = false;
    const code = session && !session.admin;
    $('#signin-admin').hidden = code; $('#signin-code').hidden = !code;
    $('#si-user').required = !code; $('#si-pass').required = !code; $('#si-code').required = code;
    $('#signin-why').textContent = code ? 'OpenEtude hasn\'t been set up yet. Sign in with the set-up code shown where it was started (or in its log).' : 'Use the OpenEtude admin account.';
    (code ? $('#si-code') : $('#si-user')).focus();
  }
  $('#signin-form').onsubmit = async e => {
    e.preventDefault();
    try { await post('/api/login', session && !session.admin ? { code: $('#si-code').value } : { username: $('#si-user').value, password: $('#si-pass').value }); $('#si-pass').value = ''; quiet($('#signin-msg')); boot(); }
    catch (err) { say($('#signin-msg'), err.message); }
  };
  $('#signout').onclick = async () => { await post('/api/logout').catch(() => {}); session.signed_in = false; showSignin(); };

  // ---------- tabs ----------
  const panes = { overview, access, accounts, address, backups, advanced };
  function show(tab) {
    const btn = document.querySelector(`[role=tab][data-tab="${tab}"]`);
    if (!panes[tab] || !btn || btn.hidden) tab = 'overview';
    document.querySelectorAll('[role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    document.querySelectorAll('[data-pane]').forEach(s => (s.hidden = s.dataset.pane !== tab));
    history.replaceState(null, '', '#' + tab);
    clearInterval(timer);
    panes[tab]();
  }
  document.querySelectorAll('[role=tab]').forEach(b => (b.onclick = () => show(b.dataset.tab)));
  addEventListener('hashchange', () => { if (session && session.signed_in && location.hash.slice(1) !== (document.querySelector('[aria-selected=true]') || {}).dataset?.tab) show(location.hash.slice(1)); });

  // ---------- small charts: one line each, with a hover read-out ----------
  function spark(values, fmt) {
    const pts = values.map((v, i) => [i, v]).filter(p => p[1] != null);
    if (pts.length < 2) return '<svg class="spark" aria-hidden="true"></svg>';
    const W = 200, H = 34, n = values.length - 1, max = Math.max(...pts.map(p => p[1]), 1e-9) * 1.1;
    const x = i => (i / Math.max(1, n)) * W, y = v => H - 2 - (v / max) * (H - 4);
    const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-vals="${esc(JSON.stringify(values))}" data-fmt="${fmt}" role="img" aria-label="Last few minutes">
      <line class="base" x1="0" y1="${H - 1}" x2="${W}" y2="${H - 1}"/><path class="line" d="${d}" vector-effect="non-scaling-stroke"/>
      <line class="cross" y1="0" y2="${H}" x1="-9" x2="-9" vector-effect="non-scaling-stroke" hidden/><circle class="dot" r="4" cx="-9" cy="-9" hidden/></svg>`;
  }
  const FMT = { pct, bytes };
  let times = [];
  document.addEventListener('pointermove', e => {
    const svg = e.target.closest && e.target.closest('svg.spark[data-vals]'), tip = $('#tip');
    document.querySelectorAll('svg.spark .cross, svg.spark .dot').forEach(el => { if (!svg || !svg.contains(el)) el.setAttribute('hidden', ''); });
    if (!svg) { tip.hidden = true; return; }
    const vals = JSON.parse(svg.dataset.vals), r = svg.getBoundingClientRect(), n = vals.length - 1;
    const i = Math.max(0, Math.min(n, Math.round(((e.clientX - r.left) / r.width) * n)));
    if (vals[i] == null) { tip.hidden = true; return; }
    const W = 200, H = 34, max = Math.max(...vals.filter(v => v != null), 1e-9) * 1.1, x = (i / Math.max(1, n)) * W, y = H - 2 - (vals[i] / max) * (H - 4);
    const cross = $('.cross', svg), dot = $('.dot', svg);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.removeAttribute('hidden');
    dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.removeAttribute('hidden');
    const t = times[i] ? new Date(times[i] * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
    tip.textContent = `${FMT[svg.dataset.fmt](vals[i])} · ${t}`; tip.hidden = false;
    tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12) + 'px'; tip.style.top = (e.clientY - 34) + 'px';
  });

  // ---------- Overview ----------
  let last = null;
  async function overview() {
    await refresh();
    timer = setInterval(refresh, 5000);
  }
  async function refresh() {
    let s;
    try { s = await api('/api/status'); } catch (e) { return say($('#server-msg'), e.message); }
    last = s;
    const st = s.server, state = $('#state');
    state.className = 'pill ' + st.state;
    state.textContent = { running: '● Running', stopped: '■ Stopped', restarting: '↻ Restarting' }[st.state];
    $('#state-detail').textContent = st.state === 'running' ? `${st.answering ? 'answering' : 'starting up…'} · up ${ago(Date.now() / 1000 - st.since)}${st.restarts ? ` · restarted itself ${st.restarts}×` : ''}` : st.state === 'stopped' ? 'Teachers and students can\'t use OpenEtude until it is started.' : 'It stopped unexpectedly and is being started again; see the log below.';
    document.querySelector('[data-act=start]').disabled = st.state === 'running';
    document.querySelector('[data-act=stop]').disabled = st.state === 'stopped';
    $('#urls').innerHTML = 'Open OpenEtude: ' + st.urls.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`).join(' · ') + (s.mode === 'home' ? addressLinks(s) : '');
    const r = $('#release');
    r.hidden = !s.release; r.textContent = `OpenEtude ${s.mode === 'home' ? 'Home' : 'Classroom'} ${s.release}`;
    const b = $('#setup-banner');
    b.hidden = !s.setup || s.setup.done;
    if (s.setup && !s.setup.done) b.innerHTML = `<b>OpenEtude isn't set up yet.</b> Open <a href="${esc(st.urls[0])}" target="_blank" rel="noopener">OpenEtude</a>, choose <b>Set up</b> and enter the set-up code <code>${esc(s.setup.code || '…')}</code>.`;
    const h = s.metrics.history || [], now = s.metrics.now || {};
    times = h.map(p => p.t);
    const mem = now.mem_total && now.mem_avail != null ? now.mem_total - now.mem_avail : null, c = s.counts, disk = s.data.disk || {};
    const meter = (used, total) => total ? `<div class="meter" role="img" aria-label="${pct(used / total * 100)} used"><i style="width:${Math.min(100, used / total * 100).toFixed(1)}%"></i></div>` : '';
    $('#tiles').innerHTML = [
      `<div class="tile"><div class="label">OpenEtude CPU</div><div class="value">${pct(now.proc_cpu)}</div>${spark(h.map(p => p.proc_cpu), 'pct')}</div>`,
      `<div class="tile"><div class="label">OpenEtude memory</div><div class="value">${bytes(now.proc_rss)}</div>${spark(h.map(p => p.proc_rss), 'bytes')}</div>`,
      `<div class="tile"><div class="label">Computer CPU</div><div class="value">${pct(now.sys_cpu)}</div>${spark(h.map(p => p.sys_cpu), 'pct')}</div>`,
      `<div class="tile"><div class="label">Computer memory</div><div class="value">${bytes(mem)}</div>${meter(mem, now.mem_total)}<div class="sub">used of ${bytes(now.mem_total)}</div></div>`,
      `<div class="tile"><div class="label">Disk free</div><div class="value">${bytes(disk.free)}</div>${meter(disk.total - disk.free, disk.total)}<div class="sub">of ${bytes(disk.total)} · data ${bytes(s.data.size)}</div></div>`,
      s.mode === 'home' ? `<div class="tile"><div class="label">Profiles</div><div class="value">${c.profiles}</div><div class="sub">${c.active_week} practised in the last 7 days</div></div>`
        : `<div class="tile"><div class="label">People</div><div class="value">${c.students} <small class="muted">students</small></div><div class="sub">${c.teachers} teacher${c.teachers === 1 ? '' : 's'} · ${c.classes} class${c.classes === 1 ? '' : 'es'} · ${c.signed_in} signed in</div></div>`,
    ].join('');
    if ($('#log-follow').checked) loadLog();
  }
  async function loadLog() {
    try {
      const j = await api('/api/log?lines=400'), el = $('#log'), atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
      const lines = $('#log-errors').checked ? j.lines.filter(l => /\s[!]\s|error|failed|refused|traceback/i.test(l)) : j.lines;
      el.innerHTML = lines.map(l => /\s[!]\s|error|failed|traceback/i.test(l) ? `<span class="err">${esc(l)}</span>` : esc(l)).join('\n') || '<span class="muted">Nothing yet.</span>';
      if (atEnd) el.scrollTop = el.scrollHeight;
    } catch (e) { /* shown elsewhere */ }
  }
  $('#log-errors').onchange = loadLog;
  document.querySelectorAll('[data-act]').forEach(btn => (btn.onclick = async () => {
    const act = btn.dataset.act;
    if (act === 'stop' && !confirm(session.mode === 'home' ? 'Stop OpenEtude? Nobody can use it until it is started again.' : 'Stop OpenEtude? Teachers and students can\'t use it until it is started again.')) return;
    document.querySelectorAll('[data-act]').forEach(b => (b.disabled = true));
    say($('#server-msg'), { start: 'Starting…', stop: 'Stopping…', restart: 'Restarting…' }[act], true);
    try { await post('/api/server', { action: act }); say($('#server-msg'), { start: 'Started.', stop: 'Stopped.', restart: 'Restarted.' }[act], true); }
    catch (e) { say($('#server-msg'), e.message); }
    refresh();
  }));

  // ---------- Access (home copy): the phone tunnel and the home network ----------
  function addressLinks(s) {
    const a = s.access, c = s.config, bits = [];
    if (c.remote) bits.push(a.remote ? `<br>📱 From anywhere: <a href="${esc(a.remote)}" target="_blank" rel="noopener"><b>${esc(a.remote)}</b></a> <button type="button" class="btn ghost small" data-copy="${esc(a.remote)}">Copy</button>` : '<br>📱 From anywhere: <span class="muted">waiting for the tunnel address…</span>');
    if (c.lan) bits.push(a.lan ? `<br>🏠 Home network: <a href="${esc(a.lan)}" target="_blank" rel="noopener">${esc(a.lan)}</a> <button type="button" class="btn ghost small" data-copy="${esc(a.lan)}">Copy</button>` : '<br>🏠 Home network: <span class="muted">not available (no network address or certificate yet)</span>');
    return bits.join('');
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch (err) { prompt('Copy this address:', b.dataset.copy); }
    setTimeout(() => (b.textContent = 'Copy'), 1500);
  });
  async function access() {
    const s = last = await api('/api/status');
    $('#access-remote').checked = s.config.remote; $('#access-lan').checked = s.config.lan; $('#access-port').value = s.config.port;
    $('#access-urls').innerHTML = `<p>On ${esc(session.who)}: <a href="${esc(s.server.urls[0])}" target="_blank" rel="noopener">${esc(s.server.urls[0])}</a>${addressLinks(s)}</p>` + (s.config.remote || s.config.lan ? '' : `<p class="muted">Only ${esc(session.who)} can use OpenEtude. Turn on an option below to use it from your phone or other devices.</p>`);
    timer = setInterval(async () => { if (!$('#access-urls').closest('[hidden]')) { const t = await api('/api/status').catch(() => null); if (t) $('#access-urls').innerHTML = `<p>On ${esc(session.who)}: <a href="${esc(t.server.urls[0])}" target="_blank" rel="noopener">${esc(t.server.urls[0])}</a>${addressLinks(t)}</p>`; } }, 5000);
  }
  $('#access-form').onsubmit = async e => {
    e.preventDefault();
    say($('#access-msg'), 'Saving and restarting OpenEtude…', true);
    try { await post('/api/config', { remote: $('#access-remote').checked, lan: $('#access-lan').checked, port: +$('#access-port').value }); say($('#access-msg'), 'Saved.', true); clearInterval(timer); access(); }
    catch (err) { say($('#access-msg'), err.message); }
  };

  // ---------- Accounts ----------
  let people = {}, sso = false;
  async function accounts() {
    quiet($('#acc-msg'));
    try { const j = await api('/api/accounts'); people = j.users; sso = !!j.sso; } catch (e) { $('#acc-table').innerHTML = ''; return say($('#acc-msg'), e.message); }
    drawAccounts();
  }
  const teachers = () => Object.entries(people).filter(([, r]) => r.role === 'teacher').sort((a, b) => a[1].first.localeCompare(b[1].first));
  const classOptions = (sel) => `<option value="">No class</option>` + teachers().map(([t, r]) => Object.keys(r.classes || {}).length ? `<optgroup label="${esc(r.first)}">${Object.entries(r.classes).map(([id, k]) => `<option value="${esc(t + '|' + id)}" ${sel === t + '|' + id ? 'selected' : ''}>${esc(k.name)} (${esc(r.first)})</option>`).join('')}</optgroup>` : '').join('');
  function drawAccounts() {
    const f = $('#acc-find').value.trim().toLowerCase(), role = $('#acc-role').value;
    const rows = Object.entries(people).map(([u, r]) => ({ u, ...r, role: r.role || 'student' }))
      .filter(a => (!role || a.role === role) && (!f || `${a.first} ${a.u} ${a.email || ''}`.toLowerCase().includes(f)))
      .sort((a, b) => (a.role === b.role ? a.first.localeCompare(b.first) : ['admin', 'teacher', 'student'].indexOf(a.role) - ['admin', 'teacher', 'student'].indexOf(b.role)));
    $('#acc-table').innerHTML = `<tr><th>Name</th><th>Username</th><th>Role</th><th>Class</th><th>Signs in with</th><th></th></tr>` + (rows.length ? rows.map(a => `<tr data-u="${esc(a.u)}">
      <td><b>${esc(a.first)}</b>${a.email ? `<br><span class="muted small">${esc(a.email)}</span>` : ''}</td><td>${esc(a.u)}</td>
      <td>${a.role === 'admin' ? '<span class="tag">admin</span>' : `<select data-role aria-label="Role of ${esc(a.first)}"><option value="student" ${a.role === 'student' ? 'selected' : ''}>Student</option><option value="teacher" ${a.role === 'teacher' ? 'selected' : ''}>Teacher</option></select>`}</td>
      <td>${a.role === 'student' ? `<select data-class aria-label="Class of ${esc(a.first)}">${classOptions(a.teacher ? a.teacher + '|' + a.cls : '')}</select>` : a.role === 'teacher' ? `${Object.keys(a.classes || {}).length} class${Object.keys(a.classes || {}).length === 1 ? '' : 'es'}` : ''}</td>
      <td>${a.login === 'sso' ? 'school account' : 'password'}</td>
      <td class="acts">${sso && a.role !== 'admin' ? '' : `<button class="btn ghost small" data-pw>${a.role === 'admin' ? 'Change password' : a.login === 'sso' ? 'Add password' : 'Reset password'}</button>`}${a.role === 'admin' ? '' : ' <button class="btn ghost danger small" data-del>Delete</button>'}</td></tr>`).join('') : '<tr><td colspan="6" class="muted">Nobody matches.</td></tr>');
    $('#add-class').innerHTML = classOptions('');
    $('#acc-sso').hidden = !sso;
  }
  $('#acc-find').oninput = drawAccounts; $('#acc-role').onchange = drawAccounts;
  const act = async (fn, done) => {
    let msg = done, good = true;
    try { await fn(); } catch (e) { msg = e.message; good = false; }
    await accounts();
    say($('#acc-msg'), msg, good);
  };
  $('#acc-table').addEventListener('change', e => {
    const tr = e.target.closest('tr[data-u]'); if (!tr) return;
    const u = tr.dataset.u, a = people[u];
    if (e.target.matches('[data-role]')) {
      const to = e.target.value;
      if (!confirm(to === 'teacher' ? `Make ${a.first} a teacher? They leave their class and get a class list of their own.` : `Make ${a.first} a student? Their classes' students leave those classes.`)) return drawAccounts();
      act(() => post('/api/accounts/update', { username: u, role: to }), `${a.first} is now a ${to}.`);
    }
    if (e.target.matches('[data-class]')) {
      const [t, k] = e.target.value.split('|');
      act(() => post('/api/accounts/update', { username: u, teacher: t || '', cls: k || null }), t ? `${a.first} moved to ${e.target.selectedOptions[0].textContent}.` : `${a.first} is no longer in a class.`);
    }
  });
  $('#acc-table').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-u]'); if (!tr) return;
    const u = tr.dataset.u, a = people[u];
    if (e.target.matches('[data-pw]')) {
      const p = prompt(`New OpenEtude password for ${a.first} (${u}), at least ${a.role === 'admin' ? 8 : 6} characters:`); if (p == null) return;
      act(() => post('/api/accounts/password', { username: u, password: p }), `Password changed for ${a.first}. ` + (a.role === 'admin' ? 'Anyone else signed in as the admin is now signed out.' : 'Tell them what it is.'));
    }
    if (e.target.matches('[data-del]')) {
      if (!confirm(`Delete ${a.first} (${u}) and all of their progress? A daily copy keeps it for 14 days.`)) return;
      act(() => post('/api/accounts/delete', { username: u }), `${a.first} was deleted.`);
    }
  });
  $('#add-form').elements.role.onchange = e => ($('[data-for-student]').hidden = e.target.value !== 'student');
  $('#add-form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, [t, k] = (f.klass.value || '|').split('|');
    try {
      const r = await post('/api/accounts/create', { first: f.first.value.trim(), email: f.email.value.trim() || null, username: f.username.value.trim() || null, password: f.password.value || null, role: f.elements.role.value, teacher: f.elements.role.value === 'student' ? t || null : null, cls: f.elements.role.value === 'student' ? k || null : null });
      say($('#add-msg'), `${f.first.value.trim()} was added as ${r.username}.`, true); f.reset(); $('[data-for-student]').hidden = false; accounts();
    } catch (err) { say($('#add-msg'), err.message); }
  };
  $('#import-file').onchange = async e => { const file = e.target.files[0]; if (file) $('#import-text').value = await file.text(); };
  $('#import-form').onsubmit = async e => {
    e.preventDefault();
    const csv = $('#import-text').value.trim(); if (!csv) return say($('#import-msg'), 'Choose or paste a CSV file first.');
    try {
      const r = (await post('/api/accounts/import', { csv })).result;
      say($('#import-msg'), `${r.created.length} added, ${r.updated.length} updated${r.errors.length ? `, ${r.errors.length} skipped: ${r.errors.slice(0, 4).join('; ')}${r.errors.length > 4 ? '…' : ''}` : '.'}`, !r.errors.length);
      accounts();
    } catch (err) { say($('#import-msg'), err.message); }
  };

  // ---------- Web address & HTTPS ----------
  async function address() {
    const s = last = await api('/api/status'), c = s.config;
    $('#addr-base').value = c.base_url || ''; $('#addr-hosts').value = c.hosts.join(', '); $('#addr-port').value = c.port;
    document.querySelectorAll('[name=access]').forEach(r => (r.checked = r.value === (c.listen === '127.0.0.1' ? 'local' : 'network')));
    $('#panel-remote').checked = !!c.panel_remote;
    const t = s.tls;
    $('#tls-remove').hidden = !c.tls;
    $('#tls-now').innerHTML = c.tls && t ? `<p><b class="${t.days_left < 0 ? 'cert-bad' : t.days_left < 30 ? 'cert-warn' : 'cert-ok'}">${t.days_left < 0 ? '✗ Expired' : t.days_left < 30 ? '⚠ Runs out soon' : '✓ In use'}</b> — for ${esc(t.names.join(', '))}, from ${esc(t.issuer || 'unknown')}${t.self_signed ? ' (self-signed: browsers will warn)' : ''}. Valid until ${esc(t.expires)} (${t.days_left} days).</p>` : '<p class="muted">No certificate: OpenEtude serves plain HTTP. Use your reverse proxy for HTTPS, or add the school\'s certificate here.</p>';
  }
  $('#addr-form').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await post('/api/config', { base_url: $('#addr-base').value.trim(), hosts: $('#addr-hosts').value, port: +$('#addr-port').value, access: (document.querySelector('[name=access]:checked') || {}).value });
      say($('#addr-msg'), 'Saved.' + (r.notes && r.notes.length ? ' ' + r.notes.join(' ') : ''), true); address();
    } catch (err) { say($('#addr-msg'), err.message); }
  };
  const readInto = (input, area) => (input.onchange = async () => { const f = input.files[0]; if (f) area.value = await f.text(); });
  readInto($('#tls-cert-file'), $('#tls-cert')); readInto($('#tls-key-file'), $('#tls-key'));
  $('#tls-form').onsubmit = async e => {
    e.preventDefault();
    say($('#tls-msg'), 'Checking the certificate…', true);
    try {
      const r = await post('/api/tls', { cert: $('#tls-cert').value, key: $('#tls-key').value });
      $('#tls-key').value = ''; $('#tls-cert').value = '';
      say($('#tls-msg'), 'OpenEtude now uses HTTPS (it has restarted).' + (r.notes && r.notes.length ? ' ' + r.notes.join(' ') : '') + ' If you opened this panel at http://, reopen it at https:// after restarting it.', !(r.notes && r.notes.length)); address();
    } catch (err) { say($('#tls-msg'), err.message); }
  };
  $('#tls-remove').onclick = async () => {
    if (!confirm('Stop using HTTPS? OpenEtude goes back to plain HTTP (your reverse proxy can still provide HTTPS).')) return;
    try { await api('/api/tls', { method: 'DELETE' }); say($('#tls-msg'), 'The certificate was removed.', true); address(); } catch (err) { say($('#tls-msg'), err.message); }
  };
  $('#panel-form').onsubmit = async e => {
    e.preventDefault();
    try { const r = await post('/api/config', { panel_remote: $('#panel-remote').checked }); say($('#panel-msg'), 'Saved. ' + (r.notes || []).join(' '), true); } catch (err) { say($('#panel-msg'), err.message); $('#panel-remote').checked = !$('#panel-remote').checked; }
  };

  // ---------- Backups ----------
  async function backups() {
    let j;
    try { j = await api('/api/backups'); } catch (e) { return say($('#backups-msg'), e.message); }
    $('#daily').innerHTML = j.daily.length ? `<tr><th>Day</th><th>Size</th><th></th></tr>` + j.daily.map(b => `<tr><td>${esc(b.name.slice(9, 19))}</td><td>${bytes(b.size)}</td><td class="acts"><button class="btn ghost small" data-roll="${esc(b.name)}" data-kind="daily">Roll back to this day</button></td></tr>`).join('') : '<tr><td class="muted">No daily copies yet: the first is made the day after the first change.</td></tr>';
    $('#points').innerHTML = j.points.length ? `<tr><th>Made</th><th>Why</th><th>Size</th><th></th></tr>` + j.points.map(b => `<tr><td>${esc(b.when)}</td><td>${esc(b.name.replace(/^[\d-]+-|\.zip$/g, '').replace(/-/g, ' '))}</td><td>${bytes(b.size)}</td><td class="acts"><button class="btn ghost small" data-roll="${esc(b.name)}" data-kind="point">Restore</button></td></tr>`).join('') : '<tr><td class="muted">None yet.</td></tr>';
  }
  $('[data-pane=backups]').addEventListener('click', async e => {
    const b = e.target.closest('[data-roll]'); if (!b) return;
    const kind = b.dataset.kind, name = b.dataset.roll;
    if (!confirm(kind === 'daily' ? `Roll every profile and all progress back to ${name.slice(9, 19)}? Changes since then are lost (a restore point is made first). OpenEtude restarts.` : 'Restore everything from this restore point? OpenEtude restarts.')) return;
    say($('#backups-msg'), 'Restoring…', true);
    try { const r = await post('/api/backups/restore', { name, kind }); say($('#backups-msg'), `Done. Your previous state was kept as restore point ${r.restore_point}.`, true); backups(); } catch (err) { say($('#backups-msg'), err.message); }
  });
  $('#restore-form').onsubmit = async e => {
    e.preventDefault();
    const file = $('#restore-file').files[0]; if (!file) return;
    if (!confirm(`Replace everything in OpenEtude with the backup ${file.name}? A restore point of the current state is made first. OpenEtude restarts.`)) return;
    say($('#restore-msg'), 'Restoring…', true);
    try { const r = await api('/api/restore', { method: 'POST', body: file, headers: { 'Content-Type': 'application/zip' } }); say($('#restore-msg'), `Restored. Your previous state was kept as restore point ${r.restore_point}.`, true); e.target.reset(); boot(); }
    catch (err) { say($('#restore-msg'), err.message); }
  };

  // ---------- Advanced ----------
  async function advanced() {
    const s = last = await api('/api/status');
    $('#about').innerHTML = [['Copy', s.mode === 'home' ? 'Home' : 'Classroom'], ['Data folder', s.data.folder], ['Data size', bytes(s.data.size)], ['Python', s.host.python], ['System', s.host.os], ['Processors', s.host.cpus], ['OpenEtude port', s.config.port], ['Control panel port', s.config.panel_port]].map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
  }
  $('#reset-form').onsubmit = async e => {
    e.preventDefault();
    if ($('#reset-confirm').value !== 'RESET') return say($('#reset-msg'), 'Type RESET (in capitals) to confirm.');
    if (!confirm('Last check: delete every account and all progress, and start again from set-up?')) return;
    try { const r = await post('/api/factory-reset', { confirm: 'RESET' }); alert(`OpenEtude was reset. A restore point (${r.restore_point}) keeps the old state. Sign in with the new set-up code to continue.`); boot(); }
    catch (err) { say($('#reset-msg'), err.message); }
  };

  boot().catch(e => { document.body.insertAdjacentHTML('beforeend', `<p class="fb bad" style="padding:20px">${esc(e.message)}</p>`); });
})();
