// The profile page, the admin page, and a school's teachers and classes. At home there are only the first two: nothing a home user
// can see may speak of teachers, students or classes (tests/ui-tests.js looks for them on every page).
//   profile(el, ctx)  #/profile   who you are; in a school also a teacher's invite link and the way to their students
//   teacher(el, ctx)  #/teacher   (school) a teacher's students: weekly summaries, which courses each may use, deleting them
//   admin(el, ctx)    #/admin     the admin account's only page: every account, roles, classes, passwords, deleting
//   join(el, ctx, code)           (school) an invite link opened by someone already signed in
// ctx: { tracks, lessons, grade, mastered, esc, rerender, say } - say(text) goes home and shows text there. The rules themselves (who may see or change what) are in auth.js.
const CLASSES = (() => {
  const $ = (s, el = document) => el.querySelector(s);
  const local = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const inviteUrl = code => `${location.origin}${location.pathname.replace(/index\.html$/, '')}#/join/${code}`;
  // "1, 2, 5" for chosen lessons, by their number in the course.
  const lessonNums = (ctx, course, ids) => { const all = ctx.lessons.filter(l => l.track === course), n = ids.map(id => all.findIndex(l => l.id === id) + 1).filter(x => x > 0).sort((x, y) => x - y); return n.length > 8 ? `${n.length} chosen lessons` : `lessons ${n.join(', ')}`; };
  const courseNames = (ctx, ids, picks) => { const one = id => `${ctx.tracks[id].icon} ${ctx.tracks[id].name}${picks && picks[id] ? ` (${lessonNums(ctx, id, picks[id])})` : ''}`;
    return ids ? (ids.length ? ids.filter(id => ctx.tracks[id]).map(one).join(', ') : 'none yet') : picks && Object.keys(picks).length ? 'every course; ' + Object.keys(picks).filter(id => ctx.tracks[id]).map(one).join(', ') : 'every course'; };

  const plainNames = (...a) => courseNames(...a).replace(/<svg.*?<\/svg> /g, '');      // where only text can be shown: one course's icon is a drawing

  // In a school, lessons carry the grades they are suggested for (js/grades.js), and a class has a grade level: ctx.classGrade, null if
  // the teacher hasn't set one. Lessons for that grade come first.
  const gradeTag = l => ` <span class="gtag">${GRADES.label(l)}</span>`;
  const suggested = (ctx, course) => (GRADES.valid(ctx.classGrade) ? ctx.lessons.filter(l => l.track === course && GRADES.fits(l, ctx.classGrade)) : []);
  const gradeSelect = (id, now) => `<select id="${id}"><option value="">Not set</option>${GRADES.all.map(g => `<option value="${g}" ${g === now ? 'selected' : ''}>${GRADES.name(g)}</option>`).join('')}</select>`;

  // What the school's server noted when a student's saves didn't add up (note_save in classroom.py): { at, why, min, passed, changed, gap,
  // lessons, gone }. The numbers are the server's own. The lesson ids come from the student's save, so they are only looked up here.
  const notesOf = s => (Array.isArray(s.notes) ? s.notes.filter(n => n && Array.isArray(n.why)).slice(-3).reverse() : []), serious = n => n.why.some(w => w !== 'late');
  const whole = x => Math.max(0, Math.round(+x || 0)), some = (n, one, many) => `${whole(n)} ${whole(n) === 1 ? one : many}`;
  const ago = s => (s < 90 ? 'about a minute' : s < 5400 ? some(s / 60, 'minute', 'minutes') : s < 129600 ? some(s / 3600, 'hour', 'hours') : some(s / 86400, 'day', 'days'));
  function noteText(ctx, n) {
    const what = [whole(n.min) ? `${some(n.min, 'minute', 'minutes')} of practice` : '', whole(n.passed) ? some(n.passed, 'passed lesson', 'passed lessons') : ''].filter(Boolean).join(' and ') || 'Progress', out = [];
    if (n.why.includes('fast')) out.push(`<b>${what}</b> arrived, although only ${ago(whole(n.gap))} had gone by. <span class="muted">That is more than anybody can do in that time.</span>`);
    if (n.why.includes('edit')) {
      const names = (Array.isArray(n.lessons) ? n.lessons : []).map(id => ctx.lessons.find(l => l.id === id)).filter(Boolean).slice(0, 3).map(l => `“${ctx.esc(l.title)}”`), more = whole(n.changed) - names.length;
      if (whole(n.changed)) out.push(`<b>${some(n.changed, 'result has', 'results have')}</b> no test to show for ${whole(n.changed) === 1 ? 'it' : 'them'}${names.length ? `: ${names.join(', ')}${more > 0 ? ` and ${more} more` : ''}` : ''}. <span class="muted">OpenEtude keeps every test that it grades.</span>`);
      if (n.gone) out.push('<b>Earlier test results</b> were changed or removed. <span class="muted">OpenEtude never does that by itself.</span>');
    }
    if (n.why.includes('late')) out.push(`${what} arrived in one go. <span class="muted">That is normal after practicing without a connection.</span>`);
    return out.join('<br>');
  }
  const notesBox = (ctx, s) => { const list = notesOf(s);
    return list.length ? `<div class="notes noprint${list.some(serious) ? ' odd' : ''}"><b>${list.some(serious) ? '⚠ Worth a look' : 'Practiced without a connection?'}</b> <a class="small" href="${EDITION.help('teacher')}#notes" target="_blank" rel="noopener">What is this?</a>
      <ul>${list.map(n => `<li><span class="muted">${new Date(whole(n.at) * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}:</span> ${noteText(ctx, n)}</li>`).join('')}</ul><button class="btn ghost small" data-seen>Seen: remove</button></div>` : ''; };

  const wholeCourse = id => `all lessons, in ${C.gen.OPEN.includes(id) ? 'any ' : ''}order`;
  // Choosing courses, and optionally particular lessons within a course. value null = every course; picks =
  // {course: [lesson ids]}: a course listed shows only those lessons, all open right away.
  function coursePicker(ctx, name, value, picks) {
    const all = !value, has = id => all || value.includes(id), ids = Object.keys(ctx.tracks), pk = picks || {};
    const n = id => { const s = suggested(ctx, id).length; return s ? ` <span class="gtag">${s} for ${GRADES.name(ctx.classGrade)}</span>` : ''; };
    const box = id => `<div class="crow"><label class="chk"><input type="checkbox" data-c="${id}" ${has(id) ? 'checked' : ''}> ${ctx.tracks[id].icon} ${ctx.esc(ctx.tracks[id].name)}</label>
      <details class="lpick" data-lc="${id}"><summary class="muted small"><span class="lsum">${pk[id] ? lessonNums(ctx, id, pk[id]) : wholeCourse(id)}</span>${n(id)}</summary><div class="lbox"></div></details></div>`;
    return `<div class="courses" data-picker="${name}" data-picks="${ctx.esc(JSON.stringify(pk))}">
      <label class="chk allc"><input type="checkbox" data-all ${all ? 'checked' : ''}> <span><b>Every course</b>, including any added later</span></label>
      <div class="cgrid">${['reading', 'ear', 'theory', 'perform'].filter(id => ctx.tracks[id]).map(box).join('')}${ids.filter(id => !['reading', 'ear', 'theory', 'perform'].includes(id)).map(box).join('')}</div>
      <p class="muted small">Open “all lessons, in order” under a course to choose particular lessons instead: only those appear for the student, and all of them are open right away. Otherwise each lesson opens when the one before it is passed; in Preparing for an Audition/Performance they are all open from the start.${!GRADES.valid(ctx.classGrade) ? ' Set the class\'s grade level to see the lessons suggested for it first.' : ''}</p></div>`;
  }
  // Read a picker back; calls onChange({ allowed, picks }) whenever something is checked or cleared.
  function wirePicker(root, onChange, ctx) {
    ctx = ctx || wirePicker.ctx;
    const all = $('[data-all]', root), boxes = [...root.querySelectorAll('[data-c]')];
    let picks = {};
    try { picks = JSON.parse(root.dataset.picks || '{}'); } catch (e) { picks = {}; }
    const value = () => ({ allowed: all.checked ? null : boxes.filter(b => b.checked).map(b => b.dataset.c), picks: Object.keys(picks).length ? JSON.parse(JSON.stringify(picks)) : null });
    const changed = () => onChange(value());
    all.onchange = () => { boxes.forEach(b => (b.checked = all.checked)); changed(); };
    boxes.forEach(b => (b.onchange = () => { all.checked = boxes.every(x => x.checked); changed(); }));
    root.querySelectorAll('details.lpick').forEach(d => (d.ontoggle = () => {
      const course = d.dataset.lc, lbox = $('.lbox', d);
      if (!d.open || lbox.dataset.ok) return;
      lbox.dataset.ok = '1';
      const list = ctx.lessons.filter(l => l.track === course), mine = picks[course] || [], first = suggested(ctx, course), G = first.length ? GRADES.name(ctx.classGrade) : '';
      const line = l => `<label class="chk"><input type="checkbox" data-l="${l.id}" ${mine.includes(l.id) ? 'checked' : ''} ${picks[course] ? '' : 'disabled'}> <span>${list.indexOf(l) + 1}. ${ctx.esc(l.title)}${first.includes(l) ? '' : gradeTag(l)}</span></label>`;
      lbox.innerHTML = `<label class="chk"><input type="checkbox" data-only ${picks[course] ? 'checked' : ''}> <span><b>Only the lessons checked below</b>, all open right away</span></label>
        <div class="llist" ${picks[course] ? '' : 'data-off'}>${first.length ? `<div class="gfirst"><p class="lvl">Suggested for ${G}</p> <button type="button" class="btn ghost small" data-gall>Check all ${first.length}</button><div class="gl">${first.map(line).join('')}</div></div>` : GRADES.valid(ctx.classGrade) ? `<p class="muted small">No lesson in this course is suggested for ${GRADES.name(ctx.classGrade)}.</p>` : ''}${
          C.byLevel(list.filter(l => !first.includes(l))).map(([lv, ls]) => { const name = first.length ? 'Other lessons' + (lv ? ': ' + lv.toLowerCase() : '') : lv; return (name ? `<p class="lvl">${name}</p>` : '') + ls.map(line).join(''); }).join('')}</div><span class="fb"></span>`;
      const only = $('[data-only]', lbox), ls = [...lbox.querySelectorAll('[data-l]')], msg = $('.fb', lbox), sum = $('.lsum', d);
      const save = () => {
        const got = ls.filter(x => x.checked).map(x => x.dataset.l);
        if (only.checked && !got.length) { msg.className = 'fb bad'; msg.textContent = 'Check at least one lesson.'; return; }
        msg.className = 'fb'; msg.textContent = '';
        if (only.checked) picks[course] = got; else delete picks[course];
        sum.textContent = picks[course] ? lessonNums(ctx, course, picks[course]) : wholeCourse(course);
        const cb = boxes.find(x => x.dataset.c === course); if (cb && !cb.checked && !all.checked) cb.checked = true;
        changed();
      };
      only.onchange = () => { ls.forEach(x => (x.disabled = !only.checked)); $('.llist', lbox).toggleAttribute('data-off', !only.checked); if (only.checked && !ls.some(x => x.checked)) ls[0].checked = true; save(); };
      ls.forEach(x => (x.onchange = save));
      const every = $('[data-gall]', lbox);                  // all the lessons suggested for the class's grade, added to what is checked
      if (every) every.onclick = () => { only.checked = true; ls.forEach(x => { x.disabled = false; if (first.some(l => l.id === x.dataset.l)) x.checked = true; }); $('.llist', lbox).removeAttribute('data-off'); save(); };
    }));
    return value;
  }
  const flash = (el, text, good = true) => { if (!el) return; /* they have left that page */ el.className = 'fb ' + (good ? 'good' : 'bad'); el.textContent = text; clearTimeout(el._t); el._t = setTimeout(() => { el.className = 'fb'; el.textContent = ''; }, 2600); };

  // For whoever asks for help: which release this is. In a school the server tells only teachers and the admin. Nothing if it isn't
  // known (the project's own folder).
  const releaseLine = () => (ACCOUNT.releaseNumber() ? `<p class="muted small" id="release">${EDITION.name} ${ACCOUNT.releaseNumber()}</p>` : '');

  // ---------- profile ----------
  let note = '';                                             // what the last change did, for the page that is drawn after it
  // One person has no account (classroom.py, one_person): only a name, if they like, and how to set OpenEtude up for several people.
  const aloneForms = (ctx, me) => `<details class="stage"><summary><b>My name</b></summary>
        <form class="loginform" id="fnf" autocomplete="off" style="margin-top:12px"><label>First name (optional)<input id="fnfirst" autocomplete="given-name" maxlength="40" value="${ctx.esc(me.first)}"></label>
          <div class="fb" id="fnmsg"></div><button class="btn" type="submit">Save</button></form></details>
      <details class="stage" id="phone"><summary><b>Use OpenEtude on a phone or tablet</b></summary>
        <p class="muted">There is a private link for that. Open it on your phone, or point the phone's camera at the code beside it, and OpenEtude opens there without a login. You'll find it on the computer OpenEtude is installed on, in <b>Phones, backups and settings</b>, under <b>Phones and tablets</b>.</p></details>
      <details class="stage" id="more"><summary><b>Use OpenEtude with several people</b></summary>
        <p class="muted">This OpenEtude is set up for one person, so there are no accounts. If several people are going to use it, such as your family, set it up again:</p>
        <ol class="muted"><li>Save a backup file on the <a href="#/progress">Progress page</a>, to be safe.</li><li>Remove OpenEtude from its computer, but keep the profiles when it asks about them.</li><li>Install it again, and check the box for a multi-person installation.</li><li>Create your account. What you have practiced so far goes into it.</li></ol>
        <p class="muted small">The <a href="${EDITION.help()}#signin" target="_blank" rel="noopener">guide</a> describes each step.</p></details>`;
  function profile(el, ctx) {
    const me = ACCOUNT.current(), r = ACCOUNT.record(me.username), teacher = me.teacher && ACCOUNT.record(me.teacher);
    const room = ACCOUNT.classroom(), kind = me.role === 'teacher' ? 'Teacher' : teacher ? 'Student' : 'Learner';
    const own = !room && me.role !== 'admin' && me.login !== 'sso';          // may edit and delete their own profile here
    const alone = ACCOUNT.alone();                                            // an installation for one person: there is no account, and nobody signs in
    const mailed = ACCOUNT.mailOn() && own, email = ACCOUNT.myEmail() || r.email || '', coded = mailed && ACCOUNT.emailConfirmed();     // codes are emailed (home copy)
    const said = note; note = '';
    el.innerHTML = `${said ? `<div class="fb good" role="status">${ctx.esc(said)}</div>` : ''}<h1>${me.role === 'teacher' ? '👩‍🏫' : '🙂'} ${ctx.esc(me.first || 'Your profile')}</h1>
      <div class="stage"><table class="plain">
        ${!alone ? `<tr><th>Username</th><td>@${ctx.esc(me.username)}</td></tr>` : ''}
        ${room ? `<tr><th>Account</th><td>${kind}</td></tr>` : ''}
        ${r.created ? `<tr><th>Created</th><td>${TUTOR.longDay(r.created.slice(0, 10))}</td></tr>` : ''}
        ${own && email ? `<tr><th>Email</th><td>${ctx.esc(email)}${mailed ? (coded ? ' <span class="muted">(confirmed)</span>' : ' <span class="muted">(not confirmed yet)</span>') : ''}</td></tr>` : ''}
        ${teacher ? `${ACCOUNT.myClass() ? `<tr><th>Class</th><td>${ctx.esc(ACCOUNT.myClass().name)}</td></tr>` : ''}<tr><th>Teacher</th><td>${ctx.esc(teacher.first)}</td></tr><tr><th>Your lessons</th><td>${courseNames(ctx, me.allowed, me.picks)}</td></tr>` : ''}
      </table>
      ${teacher ? `<p class="muted">Your teacher sees your weekly practice summary and the answers you gave in recent tests, and chooses your lessons and weekly goal.</p>` : ''}</div>
      ${me.role === 'teacher' ? teacherBox(ctx, r) : room && !teacher ? '<div class="stage"><h2>Your class</h2><p class="muted">You aren\'t in a class yet. Your teacher or the admin can add you to one.</p></div>' : ''}
      <p><a class="btn ghost" href="#/summary">📄 My practice summary</a> <a class="btn ghost" href="#/progress">📈 Progress</a> <button type="button" class="btn ghost" id="tourbtn">👋 Take the tour</button></p>
      ${ctx.more()}
      ${LOOK.box()}
      ${alone ? aloneForms(ctx, me) : me.login === 'sso' ? '<p class="muted">You sign in with your school account; its password is changed there.</p>' : `<details class="stage"><summary><b>Change my password</b></summary>
        <form class="loginform" id="cpf" autocomplete="off" style="margin-top:12px">
          <label>Current password<input id="cpold" type="password" autocomplete="current-password" required></label>
          <label>New password <small class="muted">(${ACCOUNT.passwordRule()})</small><input id="cpnew" type="password" autocomplete="new-password" required></label>
          <label>New password again<input id="cpnew2" type="password" autocomplete="new-password" required></label>
          ${coded ? `<label id="cpcodebox" hidden>Code from the email<input id="cpcode" inputmode="numeric" autocomplete="one-time-code" maxlength="15" placeholder="123 456 789"></label><p class="muted small" id="cpredo" hidden><a href="#/profile" id="cpagain">No code? Send a new one</a></p>` : ''}
          <div class="fb" id="cpmsg"></div><button class="btn" type="submit">${coded ? 'Email me a code' : 'Change password'}</button></form>
          ${coded ? `<p class="muted small">A code is sent to ${ctx.esc(email)} to make sure it's you.</p>` : ''}</details>`}
      ${own && !alone ? `<details class="stage"><summary><b>Change my name or email</b></summary>
        <form class="loginform" id="npf" autocomplete="off" style="margin-top:12px">
          <label>First name<input id="npfirst" maxlength="40" value="${ctx.esc(me.first)}" required></label>
          <label>Email address${mailed ? '' : ' (optional)'}<input id="npemail" type="email" autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" value="${ctx.esc(email)}" ${mailed ? 'required' : ''}></label>
          <label>Your password<input id="nppw" type="password" autocomplete="current-password" required></label>
          ${mailed ? `<label id="npcodebox" hidden><span id="npcodelabel">Code from the email</span><input id="npcode" inputmode="numeric" autocomplete="one-time-code" maxlength="15" placeholder="123 456 789"></label><label id="npoldbox" hidden>Code sent to ${ctx.esc(email)}<input id="npold" inputmode="numeric" autocomplete="off" maxlength="15" placeholder="123 456 789"></label><p class="muted small" id="npredo" hidden><a href="#/profile" id="npagain">No code, or a different address? Start again</a></p>` : ''}
          <div class="fb" id="npmsg"></div><button class="btn" type="submit">Save</button></form>
          ${mailed ? '<p class="muted small">A new email address gets a code to confirm it, and a confirmed old one gets a code too.</p>' : ''}</details>` : ''}
      ${own && (!alone || ACCOUNT.onThisComputer()) ? `<details class="stage"><summary><b>${alone ? 'Start again from the beginning' : 'Delete my profile'}</b></summary>
        <p class="muted">This removes ${alone ? 'everything you have done here' : 'your profile and everything saved for it'}: grades, the answers given in recent tests, weak spots, practice log and imported tunes.${DB.isServer() ? ' The server keeps dated backups in the data/backups folder for 14 days, should a deletion need undoing by hand.' : ''}</p>
        <form class="loginform" id="dpf" autocomplete="off">${alone ? '' : '<label>Your password<input id="dppw" type="password" autocomplete="current-password" required></label>'}
          <label class="chk"><input type="checkbox" id="dpsure" required> I understand this cannot be undone from the app</label>
          <div class="fb" id="dpmsg"></div><button class="btn danger" type="submit">${alone ? 'Delete my progress' : 'Delete my profile'}</button></form></details>` : ''}
      ${releaseLine()}`;
    LOOK.wire(el, ctx.look); $('#tourbtn', el).onclick = ctx.tour;
    if ($('#fnf', el)) $('#fnf', el).onsubmit = async e => {
      e.preventDefault();
      const btn = $('#fnf button[type=submit]', el);
      if (btn.disabled) return;
      btn.disabled = true;
      try { await ACCOUNT.setName($('#fnfirst', el).value); note = 'Saved.'; ctx.look(); ctx.rerender(); } catch (err) { flash($('#fnmsg', el), err.message, false); btn.disabled = false; }
    };
    if ($('#npf', el)) $('#npf', el).onsubmit = async e => {
      e.preventDefault();
      const btn = $('#npf button[type=submit]', el);
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const want = $('#npemail', el).value.trim().toLowerCase();
        if (mailed && (want !== email || !coded) && $('#npcodebox', el).hidden) {          // a new address: email it a code first
          const sent = await ACCOUNT.sendCode('email', { email: want, password: $('#nppw', el).value });
          if (sent && sent.both) { $('#npoldbox', el).hidden = false; $('#npold', el).required = true; $('#npcodelabel', el).textContent = `Code sent to ${want}`; }
          $('#npcodebox', el).hidden = false; $('#npredo', el).hidden = false; $('#npcode', el).required = true; $('#npemail', el).readOnly = true;
          flash($('#npmsg', el), sent && sent.both ? `We sent a 9-digit code to ${want} and another to ${email}. Enter both, then Save again.` : `We sent a 9-digit code to ${want}. Enter it, then Save again.`);
          btn.disabled = false; return $('#npcode', el).focus();
        }
        await ACCOUNT.updateProfile($('#npfirst', el).value, want, $('#nppw', el).value, $('#npcode', el) ? $('#npcode', el).value : null, $('#npold', el) ? $('#npold', el).value : null); ctx.rerender();
      } catch (err) { flash($('#npmsg', el), err.message, false); btn.disabled = false; }
    };
    // Back to the first step of a code form: another code, or (name and email) another address.
    if ($('#npagain', el)) $('#npagain', el).onclick = e => { e.preventDefault(); $('#npcodebox', el).hidden = true; $('#npredo', el).hidden = true; $('#npcode', el).required = false; $('#npcode', el).value = ''; $('#npoldbox', el).hidden = true; $('#npold', el).required = false; $('#npold', el).value = ''; $('#npemail', el).readOnly = false; flash($('#npmsg', el), ''); };
    if ($('#cpagain', el)) $('#cpagain', el).onclick = e => { e.preventDefault(); $('#cpcodebox', el).hidden = true; $('#cpredo', el).hidden = true; $('#cpcode', el).required = false; $('#cpcode', el).value = ''; $('#cpf button[type=submit]', el).textContent = 'Email me a code'; flash($('#cpmsg', el), ''); };
    if ($('#dpf', el)) $('#dpf', el).onsubmit = async e => {
      e.preventDefault();
      const btn = $('#dpf button[type=submit]', el);
      if (btn.disabled || !$('#dpsure', el).checked) return;
      btn.disabled = true;
      try { await ACCOUNT.remove(me.username, alone ? '' : $('#dppw', el).value); location.hash = '#/'; ctx.rerender(); }
      catch (err) { flash($('#dpmsg', el), err.message, false); btn.disabled = false; }
    };
    if ($('#cpf', el)) $('#cpf', el).onsubmit = async e => {
      e.preventDefault();
      const btn = $('#cpf button[type=submit]', el);
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        if ($('#cpnew', el).value !== $('#cpnew2', el).value) throw new Error('The two new passwords are not the same.');
        ACCOUNT.goodPassword($('#cpnew', el).value);
        if (coded && $('#cpcodebox', el).hidden) {                // email the code first, then ask for it
          await ACCOUNT.sendCode('password');
          $('#cpcodebox', el).hidden = false; $('#cpredo', el).hidden = false; $('#cpcode', el).required = true; btn.textContent = 'Change password';
          flash($('#cpmsg', el), `We sent a 9-digit code to ${email}. Enter it, then Change password.`);
          return $('#cpcode', el).focus();
        }
        await ACCOUNT.changePassword($('#cpold', el).value, $('#cpnew', el).value, coded ? $('#cpcode', el).value : null);
        $('#cpf', el).reset();
        if (coded) { $('#cpcodebox', el).hidden = true; $('#cpredo', el).hidden = true; $('#cpcode', el).required = false; btn.textContent = 'Email me a code'; }
        flash($('#cpmsg', el), 'Password changed.');
      } catch (err) { flash($('#cpmsg', el), err.message, false); }
      finally { btn.disabled = false; }
    };
  }
  function teacherBox(ctx, r) {
    const ks = ACCOUNT.classes(), n = ACCOUNT.studentsOf(ACCOUNT.current().username).length;
    return `<div class="stage"><h2>Your classes</h2><p class="muted">${ks.length ? `${ks.length} class${ks.length === 1 ? '' : 'es'} (${ks.map(k => ctx.esc(k.name)).join(', ')}), ${n} student${n === 1 ? '' : 's'}.` : 'No classes yet.'} Each class has its own invite link, weekly goal and lessons.</p>
      <p><a class="btn" href="#/teacher">👩‍🏫 My classes</a></p></div>`;
  }
  // The invite link, for the class page.
  function inviteBox(ctx, k) {
    const r = k;                                               // a class: { id, name, invite, ... }
    if (!ACCOUNT.invitesOn()) return '<div class="stage"><h2>Invite link</h2><p class="muted">Invite links are turned off for this school: students are added from the school roster by the admin.</p></div>';
    return `<div class="stage noprint"><h2>Invite link</h2>
      <p class="muted">Send this link to the students of ${ctx.esc(k.name)}. Anyone who signs in with it joins this class.</p>
      <div class="row"><input id="ilink" class="wide" readonly value="${ctx.esc(inviteUrl(r.invite))}"><button class="btn" id="icopy">Copy</button><button class="btn ghost" id="inew">Make a new link</button></div>
      <div class="fb" id="imsg"></div>
      ${local() ? `<p class="muted small">⚠️ This link starts with <b>${ctx.esc(location.host)}</b>, which only works on this computer. To send it to students, open OpenEtude from the address they will use; the link here then uses that address. The code at the end (<b>${ctx.esc(r.invite)}</b>) stays the same.</p>`
        : /trycloudflare\.com$/.test(location.hostname) ? '<p class="muted small">This temporary address changes each time OpenEtude starts: send the link again after a restart. The code at the end stays the same.</p>' : ''}</div>`;
  }
  function wireTeacherBox(el, ctx, cls) {
    if (!$('#icopy', el)) return;
    $('#icopy', el).onclick = async () => { const i = $('#ilink', el); try { await navigator.clipboard.writeText(i.value); } catch (e) { i.select(); document.execCommand('copy'); } flash($('#imsg', el), 'Copied.'); };
    $('#inew', el).onclick = () => { if (!confirm('Make a new invite link? The old one stops working; students already in your class stay in it.')) return; Promise.resolve(ACCOUNT.newInvite(cls)).then(() => teacher(el, ctx, cls), e => flash($('#imsg', el), e.message, false)); };
  }

  // ---------- teacher: their classes (#/teacher) and one class (#/teacher/<id>) ----------
  // ---------- how a class is doing (schools) ----------
  // A class page has a line for each student, and it and their cards keep up to date while the page is open: every few seconds the server
  // is asked who is practicing, and for the progress that has arrived since. (Practice arrives every 15 seconds, a test's answers one by one.)
  const EVERY = 10000, NOW = 45;                             // milliseconds from one question to the next; practice this many seconds ago is going on now
  let heard = { ago: {}, at: 0 }, turn = 0;                          // the last answer { now: the server's time, ago: { student: seconds }, all: [student, …] }, when it came (at), and whether the last question failed (lost)
  const isNow = u => heard.ago[u] + (performance.now() - heard.at) / 1000 <= NOW;
  const nowIn = list => list.filter(s => isNow(s.username)).length;
  // Asks once. The reply's `students` holds what is new since the last answer (since: null for nothing but who is practicing). An answer
  // that comes after 20 seconds, or after another question was asked (for another class), is not used.
  async function ask(cls, since) {
    const mine = ++turn, late = new Promise((_, no) => setTimeout(no, 20000));
    try { const r = await Promise.race([ACCOUNT.live(cls, since), late]); if (mine !== turn) return {}; heard = { now: r.now, ago: r.ago || {}, all: r.all || [], again: !!r.again, at: performance.now() }; return r.students || {}; } catch (e) { if (mine === turn) heard.lost = true; return {}; }
  }
  // Goes on asking for as long as `mark`, a part of the page, is there, and only while the page can be seen. `show` gets what is new, and
  // whether to draw everything again: when the page was opened without the server, or the server has been restarted since.
  let poke = null;
  document.addEventListener('visibilitychange', () => { if (poke && document.visibilityState === 'visible') poke(); });
  function follow(cls, mark, show) {
    let timer = 0, busy = false;
    const next = () => { clearTimeout(timer); timer = setTimeout(go, EVERY); };
    const go = async () => {
      if (!mark.isConnected) { if (poke === go) poke = null; return; }
      if (busy) return;
      busy = true;
      if (document.visibilityState === 'visible') {
        const first = heard.now == null, news = await ask(cls, first ? null : heard.now), all = (first || heard.again) && !heard.lost;
        if (all) await DB.refresh();
        if (mark.isConnected) show(news, all);
      }
      busy = false; next();
    };
    poke = go; next();
  }
  const weekOf = s => { const w = readFrom(s.username, () => EXTRAS.weekStats(), noWeek); return { ...w, met: w.min >= w.goal.min && w.days >= w.goal.days }; };
  // One student's cells in the table: when they last practiced and this week's total, what they missed most, and their last test.
  function cells(ctx, s) {
    const g = s.trouble ? null : readFrom(s.username, () => EXTRAS.glance({ ...ctx, tracks: only(ctx.tracks, s.allowed) }), null), w = weekOf(s), now = isNow(s.username);
    if (!g) return '<td colspan="3" class="muted">This student\'s saved progress is damaged, so it can\'t be shown.</td>';
    const when = now ? `<b class="live">Practicing now</b>${g.here ? `<br>${g.here}` : ''}` : g.last == null ? '<span class="muted">Not started yet</span>' : g.last === 0 ? 'Today' : g.last === 1 ? 'Yesterday' : `${g.last} days ago`;
    const o = g.open, going = o && now && g.at === o.id, count = o ? `${o.answered} of ${o.of} answered, ${o.right} right` : '', small = t => `<br><span class="muted small">${t}</span>`;
    const test = going ? `<b class="live">In a test</b><br>${o.title}${small(count)}` : [g.test ? `<span class="badge g${ctx.grade(g.test.pct)}">${g.test.pct}%</span> ${g.test.title}` : o ? '' : '<span class="muted">None yet</span>', o ? `<span class="muted small">Unfinished: ${o.title}, ${count}</span>` : ''].filter(Boolean).join('<br>');
    return `<td data-label="Practice">${when}${small(`${w.min} of ${w.goal.min} min this week, ${w.days} of ${w.goal.days} days${w.met ? '&nbsp;✓' : ''}`)}</td><td data-label="Needs work">${g.weak.join('<br>') || '<span class="muted">Nothing so far</span>'}</td><td data-label="Latest test">${test}</td>`;
  }
  const liveLine = list => (heard.lost ? '<b>The server can\'t be reached just now</b>, so this may be out of date.' : `${nowIn(list) ? `<b class="live">${nowIn(list)} practicing now</b>. ` : 'Nobody is practicing just now. '}This page keeps itself up to date.`)
    + (heard.all && heard.all.join() !== list.map(s => s.username).sort().join() ? ' <b>The class list has changed:</b> press ↻ Refresh.' : '');

  async function teacher(el, ctx, cls) {
    const me = ACCOUNT.current();
    if (me.role !== 'teacher') { el.innerHTML = '<h1>My classes</h1><p>This page is for teacher accounts.</p>'; return; }
    el.innerHTML = '<h1>👩‍🏫 My classes</h1><p class="muted">Fetching the latest progress…</p>';
    const here = el.firstElementChild;
    const one = cls && ACCOUNT.classes().some(c => c.id === cls);
    heard = { ago: {}, at: 0 }; await ask(one ? cls : null, null);                          // (first, so that nothing is missed between the two)
    await DB.refresh();
    if (!here.isConnected) return;                           // another page was opened meanwhile
    if ((ACCOUNT.current() || {}).role !== 'teacher') return ctx.rerender();      // or the session has ended
    if (one) draw(el, ctx, cls); else classList(el, ctx);
  }
  function classList(el, ctx) {
    const me = ACCOUNT.current(), list = ACCOUNT.classes();
    el.innerHTML = `<h1>👩‍🏫 My classes</h1>
      <p class="muted">Each class has its own name, invite link, weekly practice goal and lessons. Open a class to manage it and see its students' summaries.</p>
      ${list.map(k => { const kids = ACCOUNT.studentsOf(me.username, k.id), wk = kids.map(s => readFrom(s.username, () => EXTRAS.weekStats(), noWeek)), met = wk.filter(w => w.min >= w.goal.min && w.days >= w.goal.days).length;
        return `<a class="stage classcard" href="#/teacher/${ctx.esc(k.id)}"><h2>${ctx.esc(k.name)}</h2>
          <p>${kids.length} student${kids.length === 1 ? '' : 's'}${kids.length ? ` · <b>${met}</b> met this week's goal` : ''}<span data-now="${ctx.esc(k.id)}"></span>${(n => (n ? ` · <b class="oddcount">⚠ ${n} to look at</b>` : ''))(kids.filter(s => notesOf(s).some(serious)).length)}</p>
          <p class="muted small">${GRADES.valid(k.grade) ? GRADES.name(k.grade) + ' · ' : ''}Goal: ${k.classGoal ? `${k.classGoal.min} min on ${k.classGoal.days} days a week` : 'not set'} · Lessons: ${courseNames(ctx, Array.isArray(k.classDefault) ? k.classDefault : null, k.classPicks)}</p></a>`; }).join('') || '<div class="stage"><p>No classes yet. Create your first one below.</p></div>'}
      <form class="stage noprint" id="ncf"><h2>New class</h2><div class="row"><input id="ncname" class="wide" maxlength="60" placeholder="Class name, such as Grade 5 Violin"><label class="chk">Grade level ${gradeSelect('ncgrade')}</label><button class="btn" type="submit">Create class</button></div><div class="fb" id="ncmsg"></div></form>`;
    const show = () => el.querySelectorAll('[data-now]').forEach(x => { const n = nowIn(ACCOUNT.studentsOf(me.username, x.dataset.now)); x.innerHTML = n ? ` · <b class="live">${n} practicing now</b>` : ''; });
    show(); follow(null, $('#ncf', el), show);
    $('#ncf', el).onsubmit = async e => { e.preventDefault(); try { const g = ($('#ncgrade', el) || {}).value, id = await ACCOUNT.createClass($('#ncname', el).value, g ? +g : null); location.hash = '#/teacher/' + id; } catch (err) { flash($('#ncmsg', el), err.message, false); } };
  }
  function draw(el, ctx, cls) {
    const me = ACCOUNT.current(), all = ACCOUNT.classes(), k = all.find(c => c.id === cls), list = ACCOUNT.studentsOf(me.username, cls);
    if (!k) return classList(el, ctx);
    ctx = { ...ctx, classGrade: GRADES.valid(k.grade) ? k.grade : null };
    const sctx = { ...ctx, compact: true }, others = all.filter(c => c.id !== cls);
    const headOf = s => { const w = weekOf(s); return `<span class="${w.met ? 'met' : ''}">${isNow(s.username) ? '<b class="live">Practicing now</b> · ' : ''}This week: <b>${w.min} min</b> on <b>${w.days}</b> day${w.days === 1 ? '' : 's'} <span class="muted">(goal ${w.goal.min} min, ${w.goal.days} days)</span>${w.met ? ' ✓' : ''}</span>`; };
    const summaryOf = s => (s.trouble ? unreadable : readFrom(s.username, () => EXTRAS.summaryHtml({ ...sctx, tracks: only(ctx.tracks, s.allowed) }), unreadable));
    const card = s => {
      return `<div class="stage student" data-u="${ctx.esc(s.username)}">
        <div class="shead"><h2>${ctx.esc(s.first)} <small class="muted">@${ctx.esc(s.username)}</small></h2><span data-head>${headOf(s)}</span></div>
        <div data-notes>${notesBox(ctx, s)}</div>
        <details><summary>Weekly summary</summary><div class="summary">${summaryOf(s)}</div></details>
        <details class="tests"><summary>Recent tests: questions and answers</summary><div></div></details>
        <details class="lessonsbox"><summary>Lessons available to ${ctx.esc(s.first)}: ${courseNames(ctx, s.allowed || null, s.picks)}</summary><p class="muted small">Set here for ${ctx.esc(s.first)} alone; students cannot change their own lessons.</p>${coursePicker(ctx, s.username, s.allowed || null, s.picks)}<div class="fb"></div></details>
        <div class="row"><span class="muted small">Joined ${/^\d{4}-\d\d-\d\d$/.test(s.created || '') ? new Date(s.created + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'before this was recorded'}</span><span class="grow"></span>
          ${others.length ? `<label class="chk small">Move to <select data-move><option value="">…</option>${others.map(o => `<option value="${ctx.esc(o.id)}">${ctx.esc(o.name)}</option>`).join('')}</select></label>` : ''}
          ${ACCOUNT.classroom() && (s.login === 'sso' || ACCOUNT.providers().length) ? '<span class="muted small">Signs in with their school account</span>' : '<button class="btn ghost small" data-pw>Reset password</button>'}<button class="btn ghost danger small" data-del>Delete profile</button></div><div class="fb"></div></div>`;
    };
    el.innerHTML = `<div class="row noprint"><a class="btn ghost" href="#/teacher">← My classes</a><button class="btn ghost" id="trefresh">↻ Refresh</button>${list.length ? '<button class="btn ghost" id="tprint">🖨 Print all summaries</button>' : ''}</div>
      <h1>👩‍🏫 ${ctx.esc(k.name)}</h1>
      ${list.length ? `<div class="stage noprint glance"><h2>How the class is doing</h2><p id="liveline">${liveLine(list)}</p>
        <table class="plain"><thead><tr><th scope="col">Student</th><th scope="col">Practice</th><th scope="col">Needs work</th><th scope="col">Latest test</th></tr></thead>
        <tbody>${list.map(s => `<tr data-s="${ctx.esc(s.username)}"><th scope="row"><button type="button" class="link" data-go>${ctx.esc(s.first)}</button></th>${cells(ctx, s)}</tr>`).join('')}</tbody></table></div>` : ''}
      <div class="stage noprint"><h2>Class name</h2><div class="row"><input id="cname" class="wide" maxlength="60" value="${ctx.esc(k.name)}"><button class="btn ghost" id="cnsave">Rename</button></div><div class="fb" id="cnmsg"></div></div>
      ${inviteBox(ctx, k)}
      <div class="stage noprint"><h2>Weekly practice goal</h2>
        <p class="muted">Every student in this class works to this goal; it shows on their progress page and in their summary. A day counts once it has three minutes of practice.</p>
        <div class="row"><label class="chk">Minutes a week <input type="number" id="cgmin" min="10" max="2000" step="5" value="${(k.classGoal || {}).min || 90}"></label><label class="chk">Days a week <input type="number" id="cgdays" min="1" max="7" value="${(k.classGoal || {}).days || 4}"></label><button class="btn ghost" id="cgsave">Save goal</button><span class="fb" id="cgmsg"></span></div>
        ${k.classGoal ? '' : '<p class="muted small">Not set yet: students choose their own until you save one.</p>'}</div>
      <div class="stage noprint"><h2>Grade level</h2>
        <p class="muted">The school grade this class is in. When you choose lessons, below or on a student's card, the ones suggested for that grade come first. Students don't see it. <a href="${EDITION.help('teacher')}#grades" target="_blank" rel="noopener">Where the suggestions come from</a></p>
        <div class="row"><label class="chk">Grade level ${gradeSelect('cgrade', k.grade)}</label><span class="fb" id="cgrmsg"></span></div></div>
      <div class="stage noprint"><h2>Lessons available</h2>
        <p class="muted">Students see only the courses you check; everything else is hidden and cannot be opened. This sets what new students in this class start with; <b>Apply to everyone</b> also sets it for every student in the class now. You can also give one student different lessons on their card below.</p>
        ${coursePicker(ctx, '__default', Array.isArray(k.classDefault) ? k.classDefault : null, k.classPicks)}
        <div class="row"><button class="btn ghost" id="applyall" ${list.length ? '' : 'disabled'}>Apply to everyone</button><span class="fb" id="dmsg"></span></div></div>
      <h2 class="rosterhead">Students${list.length ? ` (${list.length})` : ''}</h2>
      <p class="muted">Practice time counts the last 7 days.</p>
      ${list.length ? list.map(card).join('') : `<div class="stage"><p>No students in this class yet. ${ACCOUNT.invitesOn() ? 'Send the invite link (above) to your students; each one who signs in with it appears here.' : 'The admin adds students to your classes from the school roster.'}</p></div>`}
      <div class="stage noprint"><h2>End of term</h2>${list.length ? `<p class="muted">Delete every student's profile in this class, with all their progress. The server keeps dated backups for 14 days in data/backups.</p><button class="btn danger" id="delall">Delete all ${list.length} student profiles</button>` : `<p class="muted">This class has no students. You can delete the class itself.</p><button class="btn ghost danger" id="delclass">Delete this class</button>`}</div>`;
    wireTeacherBox(el, ctx, cls);
    const redraw = () => draw(el, ctx, cls);
    const drawTests = (box, s) => { const b = box.lastElementChild, o = isNow(s.username) ? readFrom(s.username, () => EXTRAS.glance(ctx), null) : null;
      if (s.trouble || !readFrom(s.username, () => { PAPERS.draw(b, { ...sctx, tracks: only(ctx.tracks, s.allowed), now: o ? o.at : '' }); return true; })) b.innerHTML = unreadable; };
    const table = $('.glance', el);
    if (table) {
      table.onclick = e => { const r = e.target.closest('[data-go]') && e.target.closest('tr'), c = r && [...el.querySelectorAll('.student')].find(x => x.dataset.u === r.dataset.s); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); $('summary', c).focus({ preventScroll: true }); } };
      const were = {}; list.forEach(s => (were[s.username] = isNow(s.username)));
      follow(cls, table, (news, every) => {                           // only what has changed is drawn again, so nothing that is open or being typed is lost
        const fresh = ACCOUNT.studentsOf(me.username, cls), rows = [...table.querySelectorAll('tr[data-s]')], cards = [...el.querySelectorAll('.student')];
        Object.entries(news).forEach(([u, x]) => DB.received(u, x.data, x.notes));
        ACCOUNT.studentsOf(me.username, cls).forEach(s => { const u = s.username, r = rows.find(x => x.dataset.s === u), c = cards.find(x => x.dataset.u === u);
          if (!r || !c || (!every && !(u in news) && were[u] === isNow(u))) return;
          were[u] = isNow(u);
          [...r.children].slice(1).forEach(x => x.remove()); r.insertAdjacentHTML('beforeend', cells(ctx, s));
          $('[data-head]', c).innerHTML = headOf(s); $('[data-notes]', c).innerHTML = notesBox(ctx, s); $('.summary', c).innerHTML = summaryOf(s);
          const box = $('.tests', c); if (box.lastElementChild.firstChild) drawTests(box, s); });
        $('#liveline', table).innerHTML = liveLine(fresh);
      });
    }
    $('#cnsave', el).onclick = async () => { try { await ACCOUNT.renameClass(cls, $('#cname', el).value); redraw(); setTimeout(() => flash(document.getElementById('cnmsg'), 'Renamed.'), 30); } catch (e) { flash($('#cnmsg', el), e.message, false); } };
    $('#cgsave', el).onclick = async () => { const g = { min: Math.round(+$('#cgmin', el).value), days: Math.round(+$('#cgdays', el).value) };
      if (!(g.min >= 10 && g.min <= 2000 && g.days >= 1 && g.days <= 7)) return flash($('#cgmsg', el), 'Use 10–2000 minutes on 1–7 days.', false);
      try { await ACCOUNT.setClassGoal(cls, g); redraw(); setTimeout(() => flash(document.getElementById('cgmsg'), 'Saved for the whole class.'), 30); } catch (e) { flash($('#cgmsg', el), e.message, false); } };
    if ($('#cgrade', el)) $('#cgrade', el).onchange = async e => { const v = e.target.value; try { await ACCOUNT.setClassGrade(cls, v === '' ? null : +v); redraw(); setTimeout(() => flash(document.getElementById('cgrmsg'), 'Saved.'), 30); } catch (err) { e.target.value = GRADES.valid(k.grade) ? k.grade : ''; flash($('#cgrmsg', el), err.message, false); } };
    const def = $('[data-picker="__default"]', el);
    const getDef = wirePicker(def, async v => { try { await ACCOUNT.setClassDefault(cls, v.allowed, v.picks); flash($('#dmsg', el), 'Saved for new students.'); } catch (e) { flash($('#dmsg', el), e.message, false); } }, ctx);
    $('#applyall', el).onclick = async () => { const v = getDef(); if (!confirm(`Give all ${list.length} students in ${k.name} ${plainNames(ctx, v.allowed, v.picks)}?`)) return;
      try { for (const s of list) await ACCOUNT.setAllowed(s.username, v.allowed, v.picks); redraw(); } catch (e) { flash($('#dmsg', el), e.message, false); } };
    el.querySelectorAll('.student').forEach(c => {
      const u = c.dataset.u, s = list.find(x => x.username === u);
      const lessonsBox = $('.lessonsbox', c), tests = $('.tests', c);
      tests.ontoggle = () => { if (tests.open && !tests.lastElementChild.firstChild) drawTests(tests, s); };      // drawn when first opened
      wirePicker($('[data-picker]', c), async v => { const m = lessonsBox.querySelector(':scope > .fb'); try { await ACCOUNT.setAllowed(u, v.allowed, v.picks); } catch (e) { return flash(m, e.message, false); } lessonsBox.querySelector(':scope > summary').textContent = `Lessons available to ${s.first}: ` + plainNames(ctx, v.allowed, v.picks); flash(m, 'Saved.'); }, ctx);
      $('[data-notes]', c).onclick = async e => { if (!e.target.closest('[data-seen]')) return; try { await ACCOUNT.clearNotes(u); redraw(); } catch (err) { flash(c.lastElementChild, err.message, false); } };
      if ($('[data-move]', c)) $('[data-move]', c).onchange = async e => { const to = e.target.value, name = (others.find(o => o.id === to) || {}).name; if (!to || !confirm(`Move ${s.first} to ${name}? Their lessons stay as they are.`)) { e.target.value = ''; return; }
        try { await ACCOUNT.moveStudent(u, to); redraw(); } catch (err) { flash(c.lastElementChild, err.message, false); } };
      if ($('[data-pw]', c)) $('[data-pw]', c).onclick = async () => {
        const m = c.lastElementChild, p1 = prompt(`New password for ${s.first} (@${u}), ${ACCOUNT.passwordRule()}. Tell them what it is; they can change it on their profile page.`); if (p1 == null) return;
        const p2 = prompt('The same password again:'); if (p2 == null) return;
        if (p1 !== p2) return flash(m, 'The two passwords were not the same; nothing was changed.', false);
        try { await ACCOUNT.resetPassword(u, p1); flash(m, `Password changed for ${s.first}.`); } catch (e) { flash(m, e.message, false); }
      };
      $('[data-del]', c).onclick = () => { if (!confirm(`Delete ${s.first}'s profile (@${u}) and all of their progress? This cannot be undone from the app.`)) return; Promise.resolve(ACCOUNT.removeManaged(u)).then(redraw, e => flash(c.lastElementChild, e.message, false)); };
    });
    $('#trefresh', el).onclick = () => teacher(el, ctx, cls);
    if ($('#tprint', el)) $('#tprint', el).onclick = () => { el.querySelectorAll('.student > details').forEach(d => (d.open = d.matches(':first-of-type'))); window.print(); };      // the summaries, and nothing else
    if ($('#delall', el)) $('#delall', el).onclick = () => {
      if (!confirm(`Delete all ${list.length} student profiles in ${k.name}, with all of their progress?`)) return;
      if (prompt(`To confirm, type the number of students: ${list.length}`) !== String(list.length)) return alert('Nothing was deleted.');
      (async () => { try { for (const s of list) await ACCOUNT.removeManaged(s.username); } catch (e) { alert(e.message); } redraw(); })();
    };
    if ($('#delclass', el)) $('#delclass', el).onclick = async () => { if (!confirm(`Delete the class ${k.name}? Its invite link stops working.`)) return; try { await ACCOUNT.deleteClass(cls); location.hash = '#/teacher'; } catch (e) { alert(e.message); } };
  }
  // What a page makes of one student's saved progress, or `other` if that can't be read: the student could have edited it, and
  // it must not be able to keep a teacher from seeing the rest of the class.
  const readFrom = (u, fn, other) => { try { return ACCOUNT.viewAs(u, fn); } catch (e) { return other; } };
  const noWeek = { min: 0, days: 0, goal: { min: 90, days: 4 } }, unreadable = '<p>This student\'s saved progress is damaged, so it can\'t be shown.</p>';
  const only = (tracks, ids) => (ids ? Object.fromEntries(Object.entries(tracks).filter(([k]) => ids.includes(k))) : tracks);

  // ---------- an invite link, opened while signed in ----------
  function join(el, ctx, code) {
    const me = ACCOUNT.current(), t = ACCOUNT.teacherByInvite(code);
    if (!t) { el.innerHTML = `<section class="hero"><h1>Invite link</h1><p>This invite link is not valid anymore. Ask your teacher for a new one.</p><p><a class="btn" href="#/">Home</a></p></section>`; return; }
    const already = !!me.teacher && (ACCOUNT.myClass() || {}).name === t.className && (ACCOUNT.record(me.teacher) || {}).first === t.first;
    el.innerHTML = `<section class="hero"><h1>${ctx.esc(t.className || t.first + "'s class")}</h1><p class="muted">${ctx.esc(t.first)}'s class</p>
      <p>You are signed in as <b>${ctx.esc(me.first)}</b> (@${ctx.esc(me.username)}).</p>
      ${already ? '<p>You are already in this class.</p><p><a class="btn" href="#/">Home</a></p>'
        : `<p>${me.role !== 'student' ? 'This profile cannot join a class. Sign out and create a student profile for it.' : me.teacher ? 'This profile is already in another class. Ask your teacher or the admin to move it, or sign out and create a new profile for this class.' : 'Your teacher or the admin can add this profile to the class. Or sign out and create a new profile for it.'}</p>
        <div class="row" style="justify-content:center"><button class="btn" id="jout">Sign out and create a new profile</button></div>`}</section>`;
    if ($('#jout', el)) $('#jout', el).onclick = async () => { await ACCOUNT.signOut(); ctx.rerender(); };
  }

  // ---------- classroom copy: sign-in settings (set-up page and admin page) ----------
  const KIND = { google: 'Google', microsoft: 'Microsoft', oidc: 'Another OpenID Connect service' };
  function settingsForm(ctx, st) {
    const has = k => (st.providers || []).find(p => p.kind === k) || null, e = ctx.esc;
    const prov = (k, extra) => { const p = has(k); return `<fieldset class="prov" data-kind="${k}"><legend><label class="chk"><input type="checkbox" data-on ${p ? 'checked' : ''}> <b>${KIND[k]}</b></label></legend>
      <div class="pfields" ${p ? '' : 'hidden'}>${extra(p || {})}
        <label>Client ID<input data-f="client_id" value="${e((p || {}).client_id || '')}" spellcheck="false"></label>
        <label>Client secret<input data-f="client_secret" type="password" placeholder="${p && p.has_secret ? 'saved — leave blank to keep it' : ''}" autocomplete="off"></label>
        <p class="muted small">Redirect address to register: <code data-redirect></code></p></div></fieldset>`; };
    return `<div class="signin-settings">
      <label>Web address students use<input id="sbase" value="${e(st.base_url || location.origin)}" spellcheck="false"></label>
      <p class="muted small">The address of this OpenEtude as students will reach it, for example https://music.your-school.org. Single sign-on sends people back to it, so it must not change.</p>
      ${prov('google', () => '<p class="muted small">Google Cloud Console → APIs &amp; Services → Credentials → Create OAuth client ID (Web application).</p>')}
      ${prov('microsoft', p => `<p class="muted small">Microsoft Entra admin center → App registrations → New registration (Web).</p><label>Tenant (directory) ID, or "organizations"<input data-f="tenant" value="${e(p.tenant || 'organizations')}" spellcheck="false"></label>`)}
      ${prov('oidc', p => `<label>Name shown on the button<input data-f="name" value="${e(p.name || '')}"></label><label>Issuer address<input data-f="issuer" value="${e(p.issuer || '')}" placeholder="https://…" spellcheck="false"></label>`)}
      <label>Allowed email domains <small class="muted">(optional, comma-separated; e.g. your-school.org)</small><input id="sdomains" value="${e((st.domains || []).join(', '))}" spellcheck="false"></label>
      <label class="chk"><input type="checkbox" id="spass" ${st.passwords !== false ? 'checked' : ''}> Students and teachers may also sign in with an OpenEtude password (for schools without single sign-on). The admin can always use a password.</label>
      <label class="chk"><input type="checkbox" id="sinv" ${st.invites !== false ? 'checked' : ''}> Teachers may send invite links: a student who opens one and signs in joins that class, even if not on the roster.</label></div>`;
  }
  function wireSettings(root) {
    const base = () => ($('#sbase', root).value.trim() || location.origin).replace(/\/$/, '');
    const pid = fs => (fs.dataset.kind === 'oidc' ? (($('[data-f="name"]', fs).value || 'sso').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'sso') : fs.dataset.kind);
    const redraw = () => root.querySelectorAll('.prov').forEach(fs => { $('.pfields', fs).hidden = !$('[data-on]', fs).checked; $('[data-redirect]', fs).textContent = `${base()}/auth/${pid(fs)}/callback`; });
    root.querySelectorAll('input').forEach(i => (i.oninput = i.onchange = redraw));
    redraw();
    return () => ({ base_url: base(), passwords: $('#spass', root).checked, invites: $('#sinv', root).checked, domains: $('#sdomains', root).value,
      providers: [...root.querySelectorAll('.prov')].filter(fs => $('[data-on]', fs).checked).map(fs => { const p = { kind: fs.dataset.kind }; fs.querySelectorAll('[data-f]').forEach(i => (p[i.dataset.f] = i.value.trim())); return p; }) });
  }
  const ROSTER_HELP = `<p class="muted small">A CSV file (spreadsheet "Save as CSV") with a first row naming the columns: <code>name, email, role, teacher</code>, and optionally <code>username, password, courses</code>. <b>role</b> is student or teacher; <b>teacher</b> is the teacher's email or username; <b>courses</b> lists course ids separated by ; (reading;theory;piano). People with a school email sign in with single sign-on; give a password to those who will sign in with one. Running it again updates people already listed.</p>`;
  const rosterExample = 'name,email,role,teacher,courses\nTess Moreau,tess@your-school.org,teacher,,\nSam Okafor,sam@your-school.org,student,tess@your-school.org,reading\n';
  function rosterBox(id) {
    return `<label>Roster<textarea id="${id}" rows="6" spellcheck="false" placeholder="${rosterExample.replace(/\n/g, '&#10;')}"></textarea></label>
      <div class="row"><label class="btn ghost small">Choose a CSV file<input type="file" accept=".csv,text/csv" hidden data-for="${id}"></label><a class="btn ghost small" download="roster-template.csv" href="data:text/csv;charset=utf-8,${encodeURIComponent(rosterExample)}">Download a template</a></div>${ROSTER_HELP}`;
  }
  function wireRoster(root) { root.querySelectorAll('input[type=file][data-for]').forEach(i => (i.onchange = () => { const f = i.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => ($('#' + i.dataset.for, root).value = r.result); r.readAsText(f); })); }
  const rosterResult = r => r ? `${r.created.length} added, ${r.updated.length} updated${r.errors.length ? `, ${r.errors.length} not imported: ${r.errors.slice(0, 8).join('; ')}${r.errors.length > 8 ? '…' : ''}` : ''}.` : '';

  // ---------- classroom copy: the school's name, logo, color and options ----------
  // part 'look' (name, logo, color), 'options' (sign-in note, support email) or both. Courses and the weekly goal
  // are each teacher's to choose for their class (the class page).
  function schoolFields(ctx, sc, part) {
    const e = ctx.esc, look = part !== 'options', opts = part !== 'look';
    return `<div class="schoolform">${look ? `
      <label>School name<input id="scname" maxlength="80" value="${e(sc.name || '')}" placeholder="Riverside Primary School" ${part === 'look' ? 'required' : ''}></label>
      <div class="logorow"><div class="logoprev" id="sclogoprev">${sc.logo ? `<img src="${e(sc.logo)}" alt="">` : '<span class="muted small">No logo</span>'}</div>
        <div><label class="btn ghost small">Choose a logo<input type="file" id="sclogo" accept="image/png,image/jpeg,image/webp" hidden></label>
        <button type="button" class="btn ghost small" id="sclogorm" ${sc.logo ? '' : 'hidden'}>Remove</button>
        <p class="muted small">PNG, JPEG or WebP, under 600 KB. Shown on the sign-in page and at the top of every page.</p></div></div>
      <label>School color <input type="color" id="sccolor" value="${e(sc.color || '#b24a22')}"> <span class="muted small">used for buttons and links, a little lighter or darker where it would be hard to read</span></label>` : ''}${opts ? `
      <label>Note on the sign-in page <small class="muted">(optional)</small><textarea id="scwelcome" rows="2" maxlength="300" placeholder="Welcome to music practice at Riverside! Sign in with your school account.">${e(sc.welcome || '')}</textarea></label>
      <label>Support email <small class="muted">(offered to anyone who cannot sign in)</small><input id="scsupport" type="email" maxlength="120" value="${e(sc.support || '')}" placeholder="helpdesk@your-school.org" spellcheck="false" autocapitalize="none"></label>` : ''}</div>`;
  }
  // Wire the fields; returns a function giving the values to send (the logo only when it was changed).
  function wireSchool(root, ctx) {
    let logo;
    const prev = $('#sclogoprev', root);
    if ($('#sclogo', root)) {
      $('#sclogo', root).onchange = e => { const f = e.target.files[0]; if (!f) return;
        if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return alert('Please choose a PNG, JPEG or WebP picture.');
        if (f.size > 600 * 1024) return alert('That picture is too big; please use one under 600 KB.');
        const r = new FileReader(); r.onload = () => { logo = r.result; prev.innerHTML = `<img src="${logo}" alt="">`; $('#sclogorm', root).hidden = false; }; r.readAsDataURL(f); };
      $('#sclogorm', root).onclick = () => { logo = 'remove'; prev.innerHTML = '<span class="muted small">No logo</span>'; $('#sclogorm', root).hidden = true; };
    }
    return () => {
      const out = {};
      if ($('#scname', root)) { out.name = $('#scname', root).value.trim(); out.color = $('#sccolor', root).value; if (logo) out.logo = logo; }
      if ($('#scsupport', root)) { out.welcome = $('#scwelcome', root).value.trim(); out.support = $('#scsupport', root).value.trim(); }
      return out;
    };
  }

  // ---------- classroom copy: the one-time set-up, step by step ----------
  function setup(el, ctx) {
    if (ACCOUNT.hasAdmin()) { el.innerHTML = '<section class="hero"><h1>Set-up</h1><p>OpenEtude is already set up. <a href="#/">Sign in</a>.</p></section>'; return; }
    const e = ctx.esc;
    const STEPS = ['Start', 'Your school', 'Admin account', 'Sign-in', 'Options', 'Roster', 'Finish'];
    const svc = (k, label, help, extra) => `<label class="chk svc"><input type="radio" name="svc" value="${k}" ${k === 'google' ? 'checked' : ''}> <b>${label}</b></label>
      <div class="pfields" data-svc="${k}" hidden><p class="muted small">${help}</p>${extra}
        ${k === 'none' ? '' : `<label>Client ID<input data-f="client_id" spellcheck="false"></label><label>Client secret<input data-f="client_secret" type="password" autocomplete="off"></label>
        <p class="muted small">Redirect address to register with it: <code data-redirect></code></p>
        <div class="row"><button type="button" class="btn ghost small" data-check>Check the connection</button><span class="fb" data-checkmsg></span></div>`}</div>`;
    el.innerHTML = `<h1>Set up OpenEtude for your school</h1>
      <ol class="wizsteps">${STEPS.map((t, k) => `<li data-k="${k}">${t}</li>`).join('')}</ol>
      <form class="stage loginform wideform" id="suf" autocomplete="off" novalidate>
        <section data-step="0"><h2>Welcome</h2>
          <p>A few questions set this copy up for your school: its name and logo, the admin account, how people sign in, and where students get help. Teachers then choose the courses and weekly goal for their own classes. Everything here can be changed later on the admin page.</p>
          <label>Set-up code <small class="muted">(shown in the window where OpenEtude is running, or in its log on a server; on Windows: Start menu, “Show the set-up code”)</small><input id="scode" spellcheck="false" autocapitalize="characters" placeholder="ABCD-1234"></label></section>
        <section data-step="1" hidden><h2>Your school</h2>${schoolFields(ctx, {}, 'look')}</section>
        <section data-step="2" hidden><h2>The admin account</h2>
          <p class="muted">Manages accounts and settings and nothing else: it cannot open lessons or see anyone's progress. It always signs in with this password, even if single sign-on stops working.</p>
          <label>Username<input id="sauser" value="admin" spellcheck="false" autocapitalize="none"></label>
          <label>Password <small class="muted">(at least 8 characters)</small><input id="sapass" type="password" autocomplete="new-password"></label>
          <label>Password again<input id="sapass2" type="password" autocomplete="new-password"></label></section>
        <section data-step="3" hidden><h2>How people sign in</h2>
          <p class="muted">Choose the school's account service. Your IT administrator registers OpenEtude with it once (as a web application) and gives you a client ID and secret.</p>
          <label>Web address students will use<input id="sbase" value="${e(location.origin)}" spellcheck="false"></label>
          <p class="muted small">For example https://music.your-school.org. Sign-in services send people back here, so it must stay the same.</p>
          ${svc('google', 'Google Workspace', 'Google Cloud Console → APIs &amp; Services → Credentials → Create OAuth client ID (Web application); OAuth consent screen: Internal.', '')}
          ${svc('microsoft', 'Microsoft 365', 'Microsoft Entra admin center → App registrations → New registration (Web); add a client secret.', '<label>Directory (tenant) ID <small class="muted">(paste yours so that only your school\'s accounts can sign in; “organizations” accepts any organization)</small><input data-f="tenant" value="organizations" spellcheck="false"></label>')}
          ${svc('oidc', 'Another OpenID Connect service', 'Its issuer address, client ID and client secret.', '<label>Name shown on the button<input data-f="name" placeholder="School login"></label><label>Issuer address<input data-f="issuer" placeholder="https://…" spellcheck="false"></label>')}
          ${svc('none', 'No single sign-on: OpenEtude passwords only', 'Teachers and students sign in with a username and password from the roster or an invite link. Single sign-on can be added later.', '')}
          <label>School email domains <small class="muted">(optional, comma-separated; only these accounts are accepted)</small><input id="sdomains" placeholder="your-school.org" spellcheck="false"></label>
          <label class="chk" id="spassrow"><input type="checkbox" id="spass"> Also allow OpenEtude passwords for teachers and students (the admin can always use one)</label></section>
        <section data-step="4" hidden><h2>Options</h2>${schoolFields(ctx, {}, 'options')}
          <label class="chk"><input type="checkbox" id="sinv" checked> Teachers may send invite links: a student who opens one and signs in joins that class, even if not on the roster.</label></section>
        <section data-step="5" hidden><h2>Roster <small class="muted">(optional — can be done later)</small></h2>${rosterBox('sroster')}</section>
        <section data-step="6" hidden><h2>Check and finish</h2><div id="sreview"></div></section>
        <div class="fb" id="sumsg"></div>
        <div class="row wiznav"><button type="button" class="btn ghost" id="sback">← Back</button><span class="grow"></span><button type="button" class="btn" id="snext">Next →</button></div>
      </form>`;
    const school = wireSchool(el, ctx);
    wireRoster(el);
    let step = 0;
    const kind = () => $('input[name=svc]:checked', el).value, box = () => $(`.pfields[data-svc="${kind()}"]`, el);
    const pid = () => (kind() === 'oidc' ? (($('[data-f="name"]', box()).value || 'sso').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) || 'sso') : kind());
    const provider = () => { if (kind() === 'none') return null; const p = { kind: kind() }; box().querySelectorAll('[data-f]').forEach(i => (p[i.dataset.f] = i.value.trim())); return p; };
    const syncSvc = () => {
      el.querySelectorAll('.pfields[data-svc]').forEach(f => (f.hidden = f.dataset.svc !== kind()));
      if (box().querySelector('[data-redirect]')) box().querySelector('[data-redirect]').textContent = `${($('#sbase', el).value.trim() || location.origin).replace(/\/$/, '')}/auth/${pid()}/callback`;
      $('#spass', el).checked = kind() === 'none' ? true : $('#spass', el).checked; $('#spass', el).disabled = kind() === 'none';
    };
    el.querySelectorAll('input[name=svc], #sbase, [data-svc] input').forEach(i => (i.oninput = i.onchange = syncSvc));
    el.querySelectorAll('[data-check]').forEach(b => (b.onclick = async () => { const m = $('[data-checkmsg]', box()); m.className = 'fb'; m.textContent = 'Checking…';
      try { const r = await ACCOUNT.checkProvider($('#scode', el).value, provider()); flash(m, `Reached ${r.issuer}.`); } catch (err) { flash(m, err.message, false); } }));
    syncSvc();
    const settings = () => ({ base_url: ($('#sbase', el).value.trim() || location.origin).replace(/\/$/, ''), passwords: $('#spass', el).checked, invites: $('#sinv', el).checked, domains: $('#sdomains', el).value, providers: provider() ? [provider()] : [], school: school() });
    // what each step must have before moving on
    const need = [
      () => (/^[0-9a-f]{4}-?[0-9a-f]{4}$/i.test($('#scode', el).value.trim()) ? '' : 'Enter the set-up code shown where OpenEtude is running.'),
      () => ($('#scname', el).value.trim() ? '' : 'Enter the school\'s name.'),
      () => (!/^[a-z0-9_.-]{3,20}$/.test($('#sauser', el).value.trim().toLowerCase()) ? 'The username is 3–20 letters, numbers, dots, dashes or underscores.' : $('#sapass', el).value.length < 8 ? 'Choose an admin password of at least 8 characters.' : $('#sapass', el).value !== $('#sapass2', el).value ? 'The two admin passwords are not the same.' : ''),
      () => { const p = provider(); if (!p) return ''; if (!p.client_id || !p.client_secret) return 'Enter the client ID and client secret.'; if (p.kind === 'oidc' && !/^https?:\/\//.test(p.issuer || '')) return 'Enter the issuer address (https://…).'; return ''; },
      () => { const v = $('#scsupport', el).value.trim(); return v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? 'The support address must be an email address, like helpdesk@your-school.org.' : ''; },
      () => '', () => '',
    ];
    const review = () => { const st = settings(), sc = st.school, p = st.providers[0];
      $('#sreview', el).innerHTML = `<table class="plain">
        <tr><th>School</th><td>${e(sc.name)}</td></tr>
        <tr><th>Admin</th><td>@${e($('#sauser', el).value.trim().toLowerCase())}</td></tr>
        <tr><th>Sign-in</th><td>${p ? `${e(p.name || { google: 'Google', microsoft: 'Microsoft', oidc: 'OpenID Connect' }[p.kind])} single sign-on${st.passwords ? ', and OpenEtude passwords' : ''}` : 'OpenEtude passwords'}${st.domains.trim() ? ` · only ${e(st.domains)}` : ''}</td></tr>
        <tr><th>Address</th><td>${e(st.base_url)}</td></tr>
        <tr><th>Support email</th><td>${sc.support ? e(sc.support) : '<span class="muted">none — students are told to ask their teacher</span>'}</td></tr>
        <tr><th>Invite links</th><td>${st.invites ? 'on' : 'off'}</td></tr>
        <tr><th>Roster</th><td>${$('#sroster', el).value.trim() ? `${$('#sroster', el).value.trim().split('\n').length - 1} people to import` : 'none yet'}</td></tr></table>`; };
    const show = () => {
      el.querySelectorAll('[data-step]').forEach(sec => (sec.hidden = +sec.dataset.step !== step));
      el.querySelectorAll('.wizsteps li').forEach(li => li.className = +li.dataset.k < step ? 'done' : +li.dataset.k === step ? 'cur' : '');
      $('#sback', el).style.visibility = step ? 'visible' : 'hidden';
      $('#snext', el).textContent = step === STEPS.length - 1 ? 'Finish set-up' : 'Next →';
      $('#sumsg', el).className = 'fb'; $('#sumsg', el).textContent = '';
      if (step === STEPS.length - 1) review();
      const first = $(`[data-step="${step}"] input:not([type=hidden]):not([type=file])`, el); if (first && step) first.focus();
    };
    $('#sback', el).onclick = () => { step = Math.max(0, step - 1); show(); };
    $('#snext', el).onclick = async () => {
      const problem = need[step]();
      if (problem) return flash($('#sumsg', el), problem, false);
      if (step < STEPS.length - 1) { step++; return show(); }
      const btn = $('#snext', el);
      btn.disabled = true;
      try {
        const r = await ACCOUNT.setup({ code: $('#scode', el).value.trim(), admin: { username: $('#sauser', el).value.trim(), password: $('#sapass', el).value }, settings: settings(), roster: $('#sroster', el).value });
        location.hash = '#/admin';
        ctx.rerender();
        setTimeout(() => { const m = document.getElementById('amsg'); if (m) flash(m, 'Set-up finished.' + (r.roster ? ' Roster: ' + rosterResult(r.roster) : ''), !(r.roster && r.roster.errors.length)); }, 50);
      } catch (err) { flash($('#sumsg', el), err.message, false); btn.disabled = false; }
    };
    $('#suf', el).onsubmit = ev => { ev.preventDefault(); $('#snext', el).click(); };
    show();
  }

  // ---------- admin ----------
  // Without an admin account yet, this page offers to create one - but only on the OpenEtude computer itself.
  function adminSetup(el, ctx) {
    if (ACCOUNT.classroom()) return setup(el, ctx);
    if (ACCOUNT.alone() || ACCOUNT.one() === 'away') { el.innerHTML = '<section class="hero login"><h1>Account admin</h1><p>This OpenEtude is set up for one person, so there are no accounts, and no admin account either. How to use it with several people is on <a href="#/profile">your profile page</a>.</p></section>'; return; }
    if (!local()) { el.innerHTML = '<section class="hero login"><h1>Account admin</h1><p>The admin account has not been set up. It can only be created on the computer that runs OpenEtude, at http://localhost:8790/#/admin.</p></section>'; return; }
    el.innerHTML = `<section class="hero login"><h1>Set up the admin account</h1>
      <p>The admin account manages accounts and nothing else: it can send somebody a password reset, and delete a profile. It cannot use lessons or see anyone's progress. There is only one.</p>
      <form class="stage loginform" id="adf" autocomplete="off">
        <label>Username<input id="auser" autocapitalize="none" spellcheck="false" maxlength="20" value="admin" required></label>
        <label>Password <small class="muted">(${ACCOUNT.passwordRule()})</small><input id="apass" type="password" autocomplete="new-password" required></label>
        <label>Password again<input id="apass2" type="password" autocomplete="new-password" required></label>
        <div class="fb" id="amsg"></div><button class="btn" type="submit">Create the admin account</button>
        <p class="muted"><a href="#/">← Back</a></p></form>
      <p class="muted small">Keep this password safe: unlike other profiles, the admin password cannot be reset from the sign-in screen.</p></section>`;
    $('#adf', el).onsubmit = async e => {
      e.preventDefault();
      try { if ($('#apass', el).value !== $('#apass2', el).value) throw new Error('The two passwords are not the same.'); await ACCOUNT.signUp('Admin', $('#auser', el).value, $('#apass', el).value, { admin: true }); location.hash = '#/admin'; ctx.rerender(); }
      catch (err) { flash($('#amsg', el), err.message, false); }
    };
  }
  // The home admin's page: everybody's username, and for each a password reset and a way to delete the profile. Nothing else about anyone.
  // The admin's password settings, the same in both apps. They count on the server (set_password_settings in classroom.py), which checks them too.
  const passwordBox = () => `<details class="stage" id="pwbox"><summary><b>Password settings</b> <span class="muted">— attempts, complexity and minimum length</span></summary>
      <form class="loginform" id="pwf" style="margin-top:12px">
        <fieldset class="pwset"><legend>Password attempts</legend>
          <label>Wrong passwords allowed in five minutes<input id="pwguesses" type="number" inputmode="numeric" required></label>
          <label>New accounts allowed in five minutes<input id="pwjoins" type="number" inputmode="numeric" required></label>
          <p class="muted small">Both count for one internet address, which then has to wait five minutes. Everybody in the same building often shares one address. If many people there sign in or join at the same time, higher numbers keep them from being locked out, but they also make guessing easier. Each single account stops after 10 wrong passwords, whatever you choose here.</p></fieldset>
        <fieldset class="pwset"><legend>Password complexity</legend><p class="muted small">A new password needs:</p>
          <label class="chk"><input type="checkbox" id="pwcases"> Uppercase and lowercase letters</label>
          <label class="chk"><input type="checkbox" id="pwnumber"> A number</label>
          <label class="chk"><input type="checkbox" id="pwsymbol"> A symbol, such as # or +</label></fieldset>
        <fieldset class="pwset"><legend>Minimum password length</legend>
          <label>Characters in a new password, at least<input id="pwlength" type="number" inputmode="numeric" required></label>
          <p class="muted small">Complexity and length count for new passwords. Passwords that people already have keep working until they're changed.</p></fieldset>
        <div class="fb" id="pwmsg" role="status"></div><button class="btn" type="submit">Save</button> <button class="btn ghost" type="button" id="pwusual">Back to the defaults</button></form></details>`;
  async function passwordSettings(el) {
    const f = $('#pwf', el), msg = $('#pwmsg', f), N = ['guesses', 'joins', 'length'], Y = ['cases', 'number', 'symbol'], at = k => $('#pw' + k, f), all = (ks, get) => Object.fromEntries(ks.map(k => [k, get(k)]));
    const show = s => { N.forEach(k => { const i = at(k); i.min = s[k].low; i.max = s[k].high; i.value = s[k].now; i.dataset.usual = s[k].usual; }); Y.forEach(k => { at(k).checked = s[k]; }); };
    const save = async done => { try { show(await ACCOUNT.setPasswords({ ...all(N, k => +at(k).value), ...all(Y, k => at(k).checked) })); flash(msg, done); } catch (e) { flash(msg, e.message, false); } };
    f.onsubmit = e => { e.preventDefault(); save('Saved. The attempts count from now on, complexity and length for every new password.'); };
    $('#pwusual', f).onclick = () => { N.forEach(k => { at(k).value = at(k).dataset.usual; }); Y.forEach(k => { at(k).checked = false; }); save('The defaults are back.'); };
    try { show((await ACCOUNT.settings()).password_settings); } catch (e) { flash(msg, e.message, false); }
  }
  function homeAdmin(el, ctx) {
    const me = ACCOUNT.current(), twice = who => { const p1 = prompt(`New password for ${who}, ${ACCOUNT.passwordRule()}:`); if (p1 == null) return null; const p2 = prompt('The same password again:'); if (p2 == null) return null; if (p1 !== p2) throw new Error('The two passwords were not the same; nothing was changed.'); return p1; };
    el.innerHTML = `<h1>🛠 Account admin</h1><p class="muted" id="acount"></p><div class="fb" id="amsg" role="status"></div>
      <table class="plain admin people"><tbody id="arows"></tbody></table>
      <div class="adminhelp"><p class="muted">${ACCOUNT.mailOn() ? '<b>Send password reset</b> emails the person a code and a link, and they choose a new password themselves. Their old one works until then.' : 'This copy sends no emails. <b>Set a new password</b> asks you for one: tell the person what it is, and they can change it on their profile page.'}</p>
      <p><button class="btn ghost small" id="amine">Change the admin password</button></p>
      <p class="muted small">${EDITION.adminHelp()}</p>
      <p class="muted small">This account can't open lessons or see anyone's progress. The server keeps dated backups of all profiles for 14 days in data/backups.</p>
      ${releaseLine()}</div>
      ${passwordBox()}`;
    const msg = $('#amsg', el); passwordSettings(el);
    const paint = () => {
      const all = ACCOUNT.accounts().filter(a => a.role !== 'admin').sort((a, b) => a.username.localeCompare(b.username));
      $('#acount', el).textContent = `${all.length} profile${all.length === 1 ? '' : 's'}`;
      $('#arows', el).innerHTML = all.map(a => `<tr data-u="${ctx.esc(a.username)}"><th scope="row">@${ctx.esc(a.username)}${!a.mailable && ACCOUNT.mailOn() ? '<br><small class="muted">no confirmed email address yet</small>' : ''}</th>
        <td class="acts"><button class="btn ghost small" data-pw>${a.mailable ? 'Send password reset' : 'Set a new password'}</button><button class="btn ghost danger small" data-del>Delete</button></td></tr>`).join('') || '<tr><td class="muted">No profiles yet. Everybody creates their own on the sign-in page.</td></tr>';
      all.forEach((a, i) => {
        const tr = $('#arows', el).children[i], who = '@' + a.username, act = (b, fn, done) => async () => { try { const go = await fn(() => { b.disabled = true; }); if (go !== false) { paint(); flash(msg, done); } } catch (e) { b.disabled = false; flash(msg, e.message, false); } };
        const pw = $('[data-pw]', tr), del = $('[data-del]', tr);
        pw.onclick = act(pw, async busy => {
          if (a.mailable) { if (!confirm(`Email ${who} a password reset? They choose the new password themselves, and their old one works until then.`)) return false; busy(); return ACCOUNT.sendReset(a.username); }
          const p = twice(who); if (p == null) return false; busy(); await ACCOUNT.resetPassword(a.username, p);
        }, a.mailable ? `An email is on its way to ${who}. The code in it works for 24 hours.` : `${who} has a new password. Tell them what it is.`);
        del.onclick = act(del, async busy => { if (!confirm(`Delete ${who} and everything saved for them? This can't be undone from the app.`)) return false; busy(); await ACCOUNT.removeManaged(a.username); }, `${who} was deleted.`);
      });
    };
    $('#amine', el).onclick = async () => { try { const p = twice('the admin account'); if (p == null) return; await ACCOUNT.resetPassword(me.username, p); await ACCOUNT.signIn(me.username, p); paint(); flash(msg, 'The admin password was changed.'); } catch (e) { flash(msg, e.message, false); } };
    paint();
  }
  function admin(el, ctx) {
    const me = ACCOUNT.current();
    if (!me || ACCOUNT.alone()) return adminSetup(el, ctx);
    if (me.role !== 'admin') { el.innerHTML = '<section class="hero"><h1>Account admin</h1><p>This page is for the admin account. Sign out and sign in as the admin to use it.</p></section>'; return; }
    if (!ACCOUNT.classroom()) return homeAdmin(el, ctx);
    let filter = '';
    const paint = () => {
      const all = ACCOUNT.accounts(), teachers = all.filter(a => a.role === 'teacher'), f = filter.toLowerCase();
      const rows = all.filter(a => !f || (a.first + ' ' + a.username).toLowerCase().includes(f));
      const name = u => { const a = all.find(x => x.username === u); return a ? ctx.esc(a.first) : '?'; };
      $('#arows', el).innerHTML = rows.map(a => `<tr data-u="${ctx.esc(a.username)}">
        <td><b>${ctx.esc(a.first)}</b><br><small class="muted">@${ctx.esc(a.username)}${a.email ? ' · ' + ctx.esc(a.email) : ''}</small></td>
        <td>${a.role === 'admin' ? 'Admin' : `<select data-role><option value="student" ${a.role === 'student' ? 'selected' : ''}>Learner</option><option value="teacher" ${a.role === 'teacher' ? 'selected' : ''}>Teacher</option></select>`}</td>
        <td>${a.role === 'student' ? `<select data-class><option value="">No class</option>${teachers.map(t => t.classes.length ? `<optgroup label="${ctx.esc(t.first)}">${t.classes.map(k => `<option value="${ctx.esc(t.username + '|' + k.id)}" ${a.teacher === t.username && a.cls === k.id ? 'selected' : ''}>${ctx.esc(k.name)} — ${ctx.esc(t.first)}</option>`).join('')}</optgroup>` : '').join('')}</select>` : a.role === 'teacher' ? `${a.classes.length} class${a.classes.length === 1 ? '' : 'es'}, ${a.students} student${a.students === 1 ? '' : 's'}` : ''}</td>
        <td class="small">${TUTOR.longDay((a.created || '').slice(0, 10))}</td>
        <td class="acts">${(a.login === 'sso' || ACCOUNT.providers().length) && a.username !== me.username ? '<span class="muted small">school account</span> ' : `<button class="btn ghost small" data-pw>${a.username === me.username ? 'Change my password' : a.login === 'sso' ? 'Add a password' : 'Reset password'}</button>`}${a.username === me.username ? '' : '<button class="btn ghost danger small" data-del>Delete</button>'}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No accounts match.</td></tr>';
      $('#acount', el).textContent = `${all.length} account${all.length === 1 ? '' : 's'}: ${teachers.length} teacher${teachers.length === 1 ? '' : 's'}, ${all.filter(a => a.role === 'student').length} learner${all.filter(a => a.role === 'student').length === 1 ? '' : 's'} (${all.filter(a => a.teacher).length} in a class), 1 admin.`;
      el.querySelectorAll('#arows tr[data-u]').forEach(tr => {
        const u = tr.dataset.u, a = all.find(x => x.username === u), msg = $('#amsg', el);
        const act = async (fn, done) => { try { await fn(); paint(); flash(msg, done); } catch (e) { paint(); flash(msg, e.message, false); } };
        if ($('[data-role]', tr)) $('[data-role]', tr).onchange = e => {
          const to = e.target.value;
          if (to === 'student' && a.students && !confirm(`${a.first} has ${a.students} student${a.students === 1 ? '' : 's'}. Making ${a.first} a learner takes them out of the class, and they get every course again. Continue?`)) return paint();
          act(() => ACCOUNT.setRole(u, to), `${a.first} is now ${to === 'teacher' ? 'a teacher' : 'a learner'}.`);
        };
        if ($('[data-class]', tr)) $('[data-class]', tr).onchange = e => { const [t, k] = e.target.value.split('|'), opt = e.target.selectedOptions[0];
          act(() => ACCOUNT.setTeacher(u, t || null, k || null), t ? `${a.first} moved to ${opt.textContent}; they now have that class's lessons.` : `${a.first} is no longer in a class and gets every course.`); };
        if ($('[data-pw]', tr)) $('[data-pw]', tr).onclick = async () => {
          const p1 = prompt(`New password for ${a.first} (@${u}), ${ACCOUNT.passwordRule()}:`); if (p1 == null) return;
          const p2 = prompt('The same password again:'); if (p2 == null) return;
          if (p1 !== p2) return flash(msg, 'The two passwords were not the same; nothing was changed.', false);
          try { await ACCOUNT.resetPassword(u, p1); if (u === me.username) { await ACCOUNT.signIn(u, p1); } paint(); flash(msg, `Password changed for ${a.first}.`); } catch (e) { flash(msg, e.message, false); }
        };
        if ($('[data-del]', tr)) $('[data-del]', tr).onclick = () => {
          if (!confirm(`Delete ${a.first} (@${u}) and everything saved for them?${a.role === 'teacher' && a.students ? ` Their ${a.students} student${a.students === 1 ? '' : 's'} stay, leave the class and get every course again.` : ''} This cannot be undone from the app.`)) return;
          act(() => ACCOUNT.removeManaged(u), `${a.first}'s profile was deleted.`);
        };
      });
    };
    const sso = ACCOUNT.providers().length > 0;
    el.innerHTML = `<h1>🛠 Account admin</h1>
      <p class="muted" id="acount"></p>
      <details class="stage"><summary><b>Import a roster</b></summary><form id="rosf" class="loginform wideform" style="margin-top:12px">${rosterBox('aroster')}<div class="fb" id="rmsg"></div><button class="btn" type="submit">Import</button></form></details>
      <details class="stage" id="schoolbox"><summary><b>School settings</b> <span class="muted">— name, logo, color, sign-in note, support email</span></summary><div class="loginform wideform" style="margin-top:12px">${schoolFields(ctx, ACCOUNT.school(), 'all')}<div class="fb" id="scmsg"></div><button class="btn" id="scsave">Save school settings</button></div></details>
      ${passwordBox()}
      <details class="stage" id="setbox"><summary><b>Sign-in settings</b></summary><div id="setform" class="loginform wideform" style="margin-top:12px"><p class="muted">Loading…</p></div></details>
      <details class="stage" ${ACCOUNT.accounts().length <= 1 ? 'open' : ''}><summary><b>Add a teacher</b></summary>
        <form class="loginform" id="newf" autocomplete="off" style="margin-top:12px">
          <label>First name<input id="nfirst" maxlength="40" required></label>
          <label>Username<input id="nuser" autocapitalize="none" spellcheck="false" maxlength="20" required></label>
          <label>School email <small class="muted">(to sign in with single sign-on)</small><input id="nemail" type="email" spellcheck="false" autocapitalize="none"></label>
          <label>Password <small class="muted">(${sso ? 'optional with an email; ' : ''}tell them; they can change it on their profile page)</small><input id="npass" type="text" autocomplete="off" ${sso ? '' : 'required'}></label>
          <div class="fb" id="nmsg"></div><button class="btn" type="submit">Create profile</button></form></details>
      <div class="row"><input id="afind" class="wide" placeholder="Find by name or username"><button class="btn ghost" id="arefresh">↻ Refresh</button></div>
      <div class="fb" id="amsg"></div>
      <div class="scroll"><table class="plain admin"><thead><tr><th>Name</th><th>Type</th><th>Class</th><th>Created</th><th></th></tr></thead><tbody id="arows"></tbody></table></div>
      <p class="muted small">${EDITION.adminHelp()}</p>
      <p class="muted small">This account manages accounts only: it cannot open lessons or see anyone's progress. A teacher's students can also be deleted by the teacher. The server keeps dated backups of all profiles for 14 days in data/backups.</p>
      ${releaseLine()}`;
    $('#afind', el).oninput = e => { filter = e.target.value; paint(); };
    wireRoster(el);
    const readSchool = wireSchool($('#schoolbox', el), ctx);
    passwordSettings(el);
    $('#scsave', el).onclick = async () => { const sc = readSchool(); if (!sc.name) return flash($('#scmsg', el), 'Enter the school\'s name.', false);
      try { await ACCOUNT.saveSettings({ school: sc }); ctx.rerender(); setTimeout(() => { const m = document.getElementById('amsg'); if (m) flash(m, 'School settings saved.'); }, 50); } catch (err) { flash($('#scmsg', el), err.message, false); } };
    $('#rosf', el).onsubmit = async e => { e.preventDefault(); try { const r = await ACCOUNT.importRoster($('#aroster', el).value); paint(); flash($('#rmsg', el), rosterResult(r), !r.errors.length); if (!r.errors.length) $('#aroster', el).value = ''; } catch (err) { flash($('#rmsg', el), err.message, false); } };
    $('#setbox', el).ontoggle = async () => {
      if (!$('#setbox', el).open || $('#setform', el).dataset.ok) return;
      try {
        const st = await ACCOUNT.settings(), box = $('#setform', el);
        box.dataset.ok = '1';
        box.innerHTML = settingsForm(ctx, st) + '<div class="fb" id="smsg"></div><button class="btn" id="ssave">Save sign-in settings</button>';
        const read = wireSettings(box);
        $('#ssave', box).onclick = async () => { try { await ACCOUNT.saveSettings(read()); flash($('#smsg', box), 'Saved. The sign-in screen now offers these.'); } catch (err) { flash($('#smsg', box), err.message, false); } };
      } catch (err) { $('#setform', el).innerHTML = `<p class="fb bad">${ctx.esc(err.message)}</p>`; }
    };
    $('#newf', el).onsubmit = async e => {
      e.preventDefault();
      try { const r = await ACCOUNT.signUp($('#nfirst', el).value, $('#nuser', el).value, $('#npass', el).value, { teacher: true, byAdmin: true, email: $('#nemail', el).value.trim() }); $('#newf', el).reset(); paint(); flash($('#nmsg', el), `${r.first} (@${r.username}) can now sign in as a teacher.`); }
      catch (err) { flash($('#nmsg', el), err.message, false); }
    };
    $('#arefresh', el).onclick = async () => { await DB.refresh(); paint(); flash($('#amsg', el), 'Up to date.'); };
    paint();
  }

  return { profile, teacher, join, admin, setup };
})();
