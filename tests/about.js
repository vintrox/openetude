// Checks the About page (guides/about.html, made by tools/about.js) and that nothing else in the app names a school. Run with:  node tests/about.js
const fs = require('fs'), path = require('path'), ABOUT = require('../tools/about.js');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), ls = (d, re) => fs.readdirSync(path.join(ROOT, d)).filter(f => re.test(f)).map(f => `${d}/${f}`);
let checks = 0, failures = 0; const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return !!c; };
const data = ABOUT.load(), { LESSONS, PIECES, S } = data, pages = ABOUT.EDITIONS.map(e => [e, fs.existsSync(path.join(ROOT, ABOUT.FILE(e))) ? read(ABOUT.FILE(e)) : '']), text = h => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '');

// ---- the pages are the ones that belong to these lessons, pieces and videos ----
for (const [e, html] of pages) { let now = ''; try { now = ABOUT.page(e, data); } catch (err) { ok(false, `tools/about.js can't make the page: ${err.message}`); } ok(html === now, `${ABOUT.FILE(e)} is out of date: run  node tools/about.js`); }

// the program that makes them stays inside the project
for (const f of ['../README.md', '../../etc/hosts', '/etc/hosts', 'file:///etc/hosts', 'js/../../x.js']) { let said = ''; try { ABOUT.read(f); } catch (e) { said = e.message; } ok(/outside the project/.test(said), `tools/about.js would open ${f}`); }

// ---- names of schools, examination boards and their like are on the About page only ----
// Short names, whole names, and anything that is written as a name: “… School of Music”, “Somerset Academy”, “University of …”. Common words
// stay allowed: a music college, conservatories, the level called Conservatory, a school's own copy of the app. So do books that are called
// “School of …”, because that is their title, and the made-up school in the box for a school's name.
const BOOKS = /Modern School for|School of (Velocity|Octave Playing)|High School of Cello Playing|Riverside Primary School/g;
const NAMES = new RegExp([
  String.raw`\b(RCM|ARCT|ABRSM|AMEB|NYSSMA|NAMM|TMEA|KMEA|SFASU|LAUSD|OGUSD|WIU|UNT|USC|UCLA|MTNA)\b`,
  String.raw`Juilliard|\bCurtis\b|Eastman|Berklee|Peabody|Oberlin|Interlochen|MacPhail|Blue Lake|Reiffton|Westfield|Rockschool|Trinity (College|Guildhall)|Guildhall|Mozarteum|Gnessin|Conservatoire|Conservatorium|Royal (Conservator|College|Academy|Northern|Schools)|SciTech`,
  String.raw`\b(School|University|College|Academy|Institute|Conservatory|Department) (of|for) (?!OpenEtude)[A-Z]\w+`,
  String.raw`\b(?!(?:The|A|An|Your|Our|My|Any|Each|No|This|High|Middle|Elementary|Old|New|Music|Home|At|In|For|From|Of|Is|If|When|Beyond|Marked|OpenEtude|Advanced|Intermediate)\b)[A-Z][a-z]+ (Music )?(School|Academy|University|College|Conservatory)\b(?! level)`,
  String.raw`\b[Vv]iolin School|\b(Drum|Guitar|Theory|Orchestra) ?Academy|Unified (School|Bands)|\b[A-Z]+ ACADEMY\b|\w+Academy\b|New York (State|City)|Blueprint for|Sequential Guide`].join('|'), 'g');
const app = ['index.html', 'sw.js', ...ls('js', /\.js$/), ...ls('css', /\.css$/), ...ls('panel', /\.(html|js|css)$/), 'photos/CREDITS.txt', 'samples/CREDITS.txt',
  ...ABOUT.EDITIONS.flatMap(e => [...ls(`editions/${e}/web/guides`, /\.(html|css)$/).filter(f => f !== ABOUT.FILE(e)), ...ls(`editions/${e}/web/js`, /\.js$/)]), 'tools/home/README.md', 'tools/classroom/README.md', 'CHANGELOG.md', 'ROADMAP.md'].filter(f => f !== 'ROADMAP.md' || fs.existsSync(path.join(ROOT, f)));      // (the published source has no roadmap)
for (const f of app) { const hits = [...read(f).replace(BOOKS, '').matchAll(NAMES)].map(m => m[0]); ok(!hits.length, `${f} names ${[...new Set(hits)].slice(0, 5).map(h => `“${h}”`).join(', ')}: names of schools and examination boards belong on the About page (tools/sources.json)`); }
// (the search does find them where they are, each of the outlines and each of the videos)
for (const o of S.outlines) ok(o.name.search(NAMES) >= 0, `the search for names would not notice “${o.name}”`);
for (const [id, v] of Object.entries(S.videos)) ok(v.join(' | ').search(NAMES) >= 0, `the search for names would not notice the video ${id}: ${v.join(', by ')}`);

// ---- everything is on it ----
for (const [e, html] of pages) {
  const home = e === 'home', ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1])), plain = text(html), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  ok(ids.size === [...html.matchAll(/ id="/g)].length, `${e}: two parts of the page have the same id`);
  for (const [, l] of html.matchAll(/href="([^"]+)"/g)) ok(/^https:\/\/[\w.-]+\//.test(l) || /^#/.test(l) && ids.has(l.slice(1)) || /^(guide|\.\.\/css\/themes)\.css$/.test(l) || fs.existsSync(path.join(ROOT, 'editions', e, 'web/guides', l)), `${e}: a link goes to ${l}`);
  LESSONS.filter(l => l.vid).forEach(l => ok(html.includes(`https://www.youtube.com/watch?v=${l.vid.id}"`), `${e}: the video of ${l.id} is missing`));
  Object.values(PIECES).forEach(p => ok(html.includes(`<b>${esc(p.name)}</b>`), `${e}: the piece “${p.name}” is missing`));
  for (const n of new Set(Object.values(S.pieces).flat().filter(v => typeof v === 'number'))) ok(html.includes(`piece-info.cgi?id=${n}"`) && html.includes(esc(`typeset by ${S.editions[n][1]}`)), `${e}: the open edition no. ${n} is not credited`);
  ok(/isn't connected with any organization or person named on this page/.test(plain) && /None of them has reviewed, approved or sponsored it/.test(plain), `${e}: the page does not say that nobody named on it is connected with OpenEtude`);
  ok(['Salamander Grand Piano by Alexander Holm', 'University of Iowa Electronic Music Studios', 'the FreePats project', 'VSCO 2 Community Edition by Versilian Studios'].every(w => plain.includes(w)) && /BY 3\.0/.test(plain) && /BY-NC-SA 4\.0/.test(plain) && /PolyForm Noncommercial/.test(plain) && /two with ChatGPT/.test(plain), `${e}: a credit or a license is missing`);
  ok(/<h2 id="outlines">1\. Course material references<\/h2>/.test(html), `${e}: the page doesn't begin with the course material references`);
  ok((plain.match(/The AI tools Claude, Codex and Antigravity were used to help build the app\./g) || []).length === 1, `${e}: the line about the AI tools is missing, or there twice`);
  ok(home === !/NAMM/.test(plain) && home === /the Mac app/.test(plain) && /Windows installer/.test(plain), `${e}: the page speaks of something only the other app has`);
  // from the guides, and from a lesson to the very line
  const guides = ls(`editions/${e}/web/guides`, /\.html$/).filter(f => f !== ABOUT.FILE(e)); guides.forEach(f => ok(/<li><a href="#about">/.test(read(f)) && /<h2 id="about">[\s\S]*?href="about\.html"/.test(read(f)), `${f} has no link to the About page`));
  const E = new Function(read(`editions/${e}/web/js/edition.js`) + '\n;return EDITION;')(); ok(/guides\/about\.html$/.test(E.about()) && /guides\/about\.html#steps$/.test(E.about('steps')) && ids.has('steps'), `${e}: the app's link to the page goes to ${E.about('steps')}`);
  LESSONS.filter(l => l.vid && l.vid.about).forEach(l => ok(ids.has('v-' + l.vid.id) && S.videos[l.vid.id], `${e}: the full credit for the video of ${l.id} is missing`));
}
// a video without its creator's name in the lesson has it here; the list holds no video that no lesson shows
LESSONS.filter(l => l.vid).forEach(l => ok(l.vid.channel || l.vid.about, `${l.id}: nobody is named as the creator of the video`));
const shown = new Set(LESSONS.filter(l => l.vid && l.vid.about).map(l => l.vid.id)); Object.keys(S.videos).forEach(id => ok(shown.has(id), `tools/sources.json has the video ${id}, which no lesson shows (or which isn't marked ABOUT in js/videos.js)`));
Object.keys(S.pieces).forEach(k => ok(PIECES[k], `tools/sources.json has the piece ${k}, which isn't in the app`));
// the line that says where a unit puts you
const lines = LESSONS.flatMap(l => l.learn ? [].concat(l.learn).map(x => (typeof x === 'string' ? x : typeof x.body === 'function' ? x.body() : x.body || '')) : []).filter(x => /Where this puts you/.test(x));
ok(lines.length > 150 && lines.every(x => /about steps? [\d to]+ of 10|the level of a performance diploma/.test(x) && x.includes('about.html#steps"')), `the line that says where a unit puts you is wrong in ${lines.filter(x => !/about steps? [\d to]+ of 10|the level of a performance diploma/.test(x)).length} of ${lines.length} lessons`);
// the guides for people who read them at GitHub are made from the ones in the app
{ const G = require('../tools/guides.js'); G.GUIDES.forEach(g => ok(fs.readFileSync(require('path').join(__dirname, '..', G.FILE(g)), 'utf8') === G.copy(g), `${G.FILE(g)} is not up to date: run  node tools/guides.js`)); }
console.log(failures ? `FAILED: ${failures} of ${checks} about checks` : `all ${checks} about checks passed`);
process.exit(failures ? 1 : 0);
