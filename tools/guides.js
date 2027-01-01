// Writes the guides as Markdown, for the public page: GitHub shows .html files as program code, and .md files as pages.
//   node tools/guides.js             writes guides/home.md, admin.md, teacher.md, student.md and about.md; run it after changing a guide
//   node tools/guides.js --check     only says whether they are up to date (tests/about.js does the same)
// The apps have the originals, in editions/*/web/guides. The copies keep their HTML, which GitHub understands, without its classes.
const fs = require('fs'), { pathToFileURL } = require('url');
const ROOT = new URL('../', pathToFileURL(__filename)), at = f => { const u = new URL(f, ROOT); if (!u.href.startsWith(ROOT.href)) throw new Error(`${f} is outside the project`); return u; };
const GUIDES = { home: 'home', about: 'home', admin: 'classroom', teacher: 'classroom', student: 'classroom' }, FILE = g => `guides/${g}.md`, FROM = g => `editions/${GUIDES[g]}/web/guides/${g}.html`;
function copy(g) {
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(fs.readFileSync(at(FROM(g)), 'utf8'))[1], pres = [];
  const plain = main.replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<button[\s\S]*?<\/button>/g, '')
    .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/g, (_, t) => `\n@${pres.push(t.replace(/^\n+|\s+$/g, '').replace(/\n\s*\n/g, '\n')) - 1}@\n`)      // (kept as it is: its line ends count. An empty line would end the page's HTML)
    .replace(/<span class="ui">([\s\S]*?)<\/span>/g, '<b>$1</b>').replace(/<div class="tip">([\s\S]*?)<\/div>/g, '<blockquote>$1</blockquote>').replace(/<\/?(span|nav|div|section|cite)\b[^>]*>/g, '')
    .replace(/<([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>/g, (_, tag, all) => `<${tag}${(all.match(/\s(href|id|colspan)="[^"]*"/g) || []).join('')}>`)
    .replace(/href="(\w+)\.html(#[^"]*)?"/g, (_, f, h) => { if (!GUIDES[f]) throw new Error(`${g}: a link to ${f}.html`); return `href="${f}.md${h || ''}"`; });
  const lines = plain.split('\n').map(l => l.trim()).filter(Boolean).join('\n').replace(/@(\d+)@/g, (_, n) => `<pre>${pres[n]}</pre>`);
  return `<!-- Made from ${FROM(g)} by tools/guides.js: change that one. -->\n${lines}\n`;
}
module.exports = { GUIDES: Object.keys(GUIDES), FILE, copy };
if (require.main === module) {
  let old = 0; const check = process.argv.includes('--check'); if (!check) fs.mkdirSync(at('guides'), { recursive: true });
  for (const g of Object.keys(GUIDES)) {
    const now = copy(g), was = fs.existsSync(at(FILE(g))) ? fs.readFileSync(at(FILE(g)), 'utf8') : '';
    if (check) { if (now !== was) { old++; console.log(`${FILE(g)} is not up to date: run  node tools/guides.js`); } } else { fs.writeFileSync(at(FILE(g)), now); console.log(`${FILE(g)}: ${now === was ? 'as before' : 'written'} (${Math.round(now.length / 1024)} KB)`); }
  }
  process.exit(old ? 1 : 0);
}
