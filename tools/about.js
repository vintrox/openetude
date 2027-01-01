// Makes the About page of both apps (guides/about.html): the references for the course material, and where the music, the videos, the sounds
// and the pictures come from. It is made from tools/sources.json and from the app's own lessons, pieces and videos.
//   node tools/about.js             writes the pages; run it after changing any of those
//   node tools/about.js --check     only says whether the pages are up to date (tests/about.js does the same)
// Names of schools, examination boards and their like belong on this page and nowhere else in the app: tests/about.js looks for them.
const fs = require('fs'), vm = require('vm'), { pathToFileURL } = require('url');
// A file of this project, by its name inside music-tutor/. Nothing outside that folder is read or written.
const ROOT = new URL('../', pathToFileURL(__filename)), at = f => { const u = new URL(f, ROOT); if (!u.href.startsWith(ROOT.href)) throw new Error(`${f} is outside the project`); return u; };
const read = f => fs.readFileSync(at(f), 'utf8'), FILE = e => `editions/${e}/web/guides/about.html`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), num = n => n.toLocaleString('en-US');

// The app's lessons, pieces and instruments, loaded without a browser. (The pages of the app itself aren't needed.)
function load() {
  const box = { console, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, performance: { now: () => 0 }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: {}, crypto: {},
    fetch: () => Promise.reject(new Error('offline')), XMLHttpRequest: function () { this.open = () => {}; this.send = () => { throw new Error('offline'); }; }, BroadcastChannel: function () { this.postMessage = () => {}; },
    document: { addEventListener() {}, getElementById: () => null, querySelector: () => null, visibilityState: 'visible' }, addEventListener() {} };
  box.window = box; vm.createContext(box);
  const listed = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), scripts = listed.slice(0, listed.indexOf('js/grades.js') + 1).filter(f => !/boot/.test(f));      // (what comes after is the app around them)
  vm.runInContext(scripts.map(read).join('\n;\n') + '\n;globalThis.__out = { LESSONS, PIECES, INSTRUMENTS };', box);
  return { ...box.__out, COURSES: vm.runInNewContext('(' + /const TR = (\{.*\});/.exec(read('js/app.js'))[1] + ')'), S: JSON.parse(read('tools/sources.json')) };
}

function page(edition, { LESSONS, PIECES, INSTRUMENTS, COURSES, S }) {
  const home = edition === 'home', tracks = [...new Set(LESSONS.map(l => l.track))], nameOf = t => (COURSES[t] ? COURSES[t].name : INSTRUMENTS.of(t).name);
  const list = rows => `<ul class="src">\n${rows.map(r => '  ' + r).join('\n')}\n</ul>`, more = (title, count, rows) => `<details><summary>${title} <span>${count}</span></summary>\n${list(rows)}\n</details>`;
  const by = (a, b) => a.localeCompare(b, 'en');

  // ---- outlines ----
  const outlines = S.outlines.filter(o => o.for || !home).map(o => `<li><b><a href="${esc(o.link)}">${esc(o.name)}</a></b><br>Read: ${esc(o.read)}<br>Used for: ${esc([o.for, !home && o.classroom].filter(Boolean).join(' '))}</li>`);

  // ---- music ----
  const cc = licence => (/^CC (BY[A-Z-]*) ([\d.]+)$/.exec(licence) || []).slice(1), lic = licence => { const [kind, v] = cc(licence); return kind ? `<a href="https://creativecommons.org/licenses/${kind.toLowerCase()}/${v}/">${licence}</a>` : esc(licence); };
  const wiki = v => { const [lang, title] = [v.slice(0, 2), v.slice(3)]; return `the notation on ${lang === 'fr' ? 'French ' : ''}Wikipedia: <a href="https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}">${esc(title)}</a>`; };
  const edited = n => { const [title, who, licence] = S.editions[n]; return `the edition in the Mutopia Project, <a href="https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=${n}">no. ${n}</a>: <cite>${esc(title)}, typeset by ${esc(who)}</cite> (${lic(licence)})`; };
  const source = k => {
    const v = S.pieces[k], how = PIECES[k].lvl === 4 ? 'Notes taken from' : 'Compared with'; if (v === undefined) return esc(PIECES[k].checked);      // (the upper units: js/repertoire.js)
    if (Array.isArray(v)) return `${how} ${edited(v[0])}; ${esc(v[1])}`;
    return typeof v === 'number' ? `${how} ${edited(v)}` : /^(en|fr):/.test(v) ? `${how} ${wiki(v)} (${lic("CC BY-SA 4.0")})` : esc(v[0].toUpperCase() + v.slice(1));
  };
  const keys = Object.keys(PIECES).sort((a, b) => by(PIECES[a].name, PIECES[b].name)), own = keys.filter(k => /this course/.test(PIECES[k].by)), others = keys.filter(k => !own.includes(k));
  const unsourced = others.filter(k => S.pieces[k] === undefined && !PIECES[k].checked); if (unsourced.length) throw new Error('no source for ' + unsourced.join(', ') + ' (tools/sources.json, pieces)');
  const piece = k => `<li><b>${esc(PIECES[k].name)}</b>, ${esc(PIECES[k].by)}. <span>${source(k).replace(/\.$/, '')}.</span></li>`, upper = k => PIECES[k].lvl === 4;

  // ---- videos: each one once in a course, with the lessons that show it ----
  const video = v => { const [title, who] = S.videos[v.id] || [v.title, v.channel]; if (!who || (v.about && !S.videos[v.id])) throw new Error(`no creator for the video ${v.id} (tools/sources.json, videos)`); return `<cite><a href="https://www.youtube.com/watch?v=${esc(v.id)}">${esc(title)}</a>, by ${esc(who.trim())}</cite>`; };
  const shown = t => { const all = {}; LESSONS.filter(l => l.track === t && l.vid).forEach(l => (all[l.vid.id] = all[l.vid.id] || { vid: l.vid, at: [] }).at.push(l)); return Object.values(all); };
  const where = at => (at.length > 3 && at.every(l => l.part === 1) ? 'the “In Time” lessons' : 'unit ' + [...new Set(at.map(l => l.unit))].join(', '));
  const named = tracks.flatMap(t => shown(t).filter(x => x.vid.about).map(x => ({ ...x, t }))), count = new Set(LESSONS.filter(l => l.vid).map(l => l.vid.id)).size;
  const once = named.filter((x, i) => named.findIndex(y => y.vid.id === x.vid.id) === i);

  const toc = [['outlines', 'Course material references'], ['steps', 'The ten steps'], ['music', 'The music'], ['videos', 'The videos'], ['media', 'Sounds and pictures'], ['licence', 'Software and licenses'], ['pieces', 'Every piece and its source'], ['creators', 'Every video and its creator']];
  const h2 = id => `<h2 id="${id}">${toc.findIndex(t => t[0] === id) + 1}. ${toc.find(t => t[0] === id)[1]}</h2>`;
  return `<!doctype html>
<html lang="en-US">
<!-- made by tools/about.js: change tools/sources.json or tools/about.js, not this file -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${home ? 'OpenEtude Home' : 'OpenEtude Classroom'} — About and sources</title>
<script src="../js/look.js"></script>
<link rel="stylesheet" href="guide.css">
<link rel="stylesheet" href="../css/themes.css">
</head>
<body>
<main>
<span class="audience">About ${home ? 'OpenEtude Home' : 'OpenEtude Classroom'}</span>
<h1>About OpenEtude, and where its material comes from</h1>
<p class="lede">The references for the course material, and who made the music, videos, sounds and pictures.</p>

<nav class="toc"><b>Contents</b>
<ol>
${toc.map(([id, t]) => `  <li><a href="#${id}">${t}</a></li>`).join('\n')}
</ol></nav>

${h2('outlines')}
<p>To decide what belongs in a course, and in what order, the topics were compared with these published outlines, and gaps were filled. No text, exercise or examination paper was taken from them.</p>
${list(outlines)}
<div class="warn"><b>No connection:</b> OpenEtude isn't connected with any organization or person named on this page. None of them has reviewed, approved or sponsored it. For an examination or an audition, go by the requirements of those who hold it.</div>

${h2('steps')}
<p>In the upper units of the instrument courses, a line says roughly where you stand, for example “about step 8 of 10.” The Beginner and Intermediate units lead to about step 2, the Advanced units to step 7, and the Conservatory units to step 10 and a performance diploma.</p>
<p>The steps follow the ten levels of The Royal Conservatory of Music, which has a diploma after the tenth. The scales, studies and pieces of each unit were compared with its syllabuses. The result is our own estimate, and no substitute for an examination. For the electric guitar, reading, reach and speed are compared with those asked for on the classical guitar.</p>

${h2('music')}
<p>The app prints ${num(others.length)} pieces and excerpts by others, and ${num(own.length)} studies and arrangements written for OpenEtude. As far as we know, the music by others is in the public domain in the United States, and nearly all of it elsewhere, too.</p>
<p>The notes of the upper units' pieces were taken from open editions: from the <a href="https://www.mutopiaproject.org/">Mutopia Project</a>, whose volunteers typeset music that is free to use, or from an example in a Wikipedia article. The pieces of the first units were compared with such sources, and a few folk tunes come from published transcriptions. The full list names the source of each one, who made it, and its license.</p>
<p>OpenEtude draws the music itself. Many pieces are shortened, made easier or moved to another key, and the fingerings are our own. Where a source is under a Creative Commons license, that license stays with the notes taken from it. If it says “BY-SA,” whoever passes them on does so under the same license.</p>

${h2('videos')}
<p>Lessons show ${num(count)} videos, in YouTube's own player. None is copied into OpenEtude. When you play one, <a href="https://www.youtube.com/t/terms">YouTube's terms</a> and <a href="https://policies.google.com/privacy">Google's privacy policy</a> apply. Each belongs to its creator, who is named under it or here. The videos were chosen by title, creator and length; they have not been watched for OpenEtude. If one doesn't suit you, leave it out: the lesson explains everything itself.</p>
<h3 id="schools">Videos that name a school or an examination board</h3>
<p>Lessons name no schools, so that nobody takes OpenEtude for a part of one. Here is the full credit for the ${once.length} videos that would:</p>
<ul class="src">
${once.map(x => `  <li id="v-${esc(x.vid.id)}">${video(x.vid)} <span>· ${named.filter(y => y.vid.id === x.vid.id).map(y => `${nameOf(y.t)}, ${where(y.at)}`).join('; ')}</span></li>`).join('\n')}
</ul>

${h2('media')}
<ul>
  <li><b>Instrument sounds:</b> recordings of real instruments, given away for free by the people who made them. Piano: <cite><a href="https://freepats.zenvoid.org/Piano/acoustic-grand-piano.html">Salamander Grand Piano by Alexander Holm</a></cite>, a Yamaha C5, under <a href="https://creativecommons.org/licenses/by/3.0/">Creative Commons BY 3.0</a>. Viola and cello: <cite><a href="https://theremin.music.uiowa.edu/MIS.html">Musical Instrument Samples, University of Iowa Electronic Music Studios</a></cite>, free for any project. Guitars: <cite><a href="https://freepats.zenvoid.org/">the FreePats project</a></cite>, under <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>. All the others: <cite><a href="https://github.com/sgossner/VSCO-2-CE">VSCO 2 Community Edition by Versilian Studios</a></cite>, recorded by Sam Gossner and Simon Dalzell, under CC0. Every third note is a recording, cut, tuned and evened out for OpenEtude; the app shifts it for the notes between. The metronome's click is made by the app.</li>
  <li><b>Pictures:</b> all made for OpenEtude, most with a 3D figure of our own in <a href="https://www.blender.org/">Blender</a>, two with ChatGPT. License: Creative Commons BY-NC-SA 4.0. Notes, fingerings, keyboards and fretboards are drawn by the app.</li>
</ul>
${more('Where the measurements of the 3D figure come from', S.figure.length + ' sources', S.figure.map(([what, who, link]) => `<li>${esc(what)}: <cite><a href="${esc(link)}">${esc(who)}</a></cite></li>`))}

${h2('licence')}
<p>OpenEtude is free to use, share and change for noncommercial purposes. The software, with the lessons, is under the <a href="https://polyformproject.org/licenses/noncommercial/1.0.0">PolyForm Noncommercial License 1.0.0</a>. The guides, the pictures and the icon are under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">Creative Commons BY-NC-SA 4.0</a>.</p>
<p>The app uses no program parts by others in the browser. Its server runs on <a href="https://docs.python.org/3/license.html">Python</a>, which ${home ? 'the Windows installer and the Mac app bring along. The installer' : 'the Windows installer brings along. That installer'} is made with <a href="https://nsis.sourceforge.io/License">NSIS</a>.</p>
<p>The AI tools Claude, Codex and Antigravity were used to help build the app.</p>

${h2('pieces')}
${more('Tunes and pieces of the first units', others.filter(k => !upper(k)).length, others.filter(k => !upper(k)).map(piece))}
${more('Pieces and excerpts of the upper units', others.filter(upper).length, others.filter(upper).map(piece))}
${more('Studies and arrangements written for OpenEtude', own.length, own.map(k => `<li><b>${esc(PIECES[k].name)}</b>${/^written/.test(PIECES[k].by) ? '' : ', ' + esc(PIECES[k].by)}</li>`))}

${h2('creators')}
${tracks.filter(t => shown(t).length).map(t => more(nameOf(t), shown(t).length, shown(t).map(x => `<li>${video(x.vid)} <span>· ${where(x.at)}</span></li>`))).join('\n')}

<p class="foot">OpenEtude · About and sources. See also the ${home ? '<a href="home.html">Home guide</a>' : '<a href="student.html">student guide</a>, the <a href="teacher.html">teacher guide</a> and the <a href="admin.html">admin guide</a>'}.</p>
</main>
</body>
</html>
`;
}

module.exports = { load, page, read, FILE, EDITIONS: ['home', 'classroom'] };
if (require.main === module) {
  const data = load(), check = process.argv.includes('--check'); let old = 0;
  for (const e of module.exports.EDITIONS) {
    const now = page(e, data), was = fs.existsSync(at(FILE(e))) ? read(FILE(e)) : '';
    if (now !== was) { old++; if (!check) fs.writeFileSync(at(FILE(e)), now); }
    console.log(`${FILE(e)}: ${now === was ? 'up to date' : check ? 'OUT OF DATE (run: node tools/about.js)' : 'written'} (${Math.round(now.length / 1024)} KB)`);
  }
  process.exit(check && old ? 1 : 0);
}
