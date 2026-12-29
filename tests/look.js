// Checks the colour themes and the accessibility choices (css/themes.css, js/look.js). Run with:  node tests/look.js
// Every theme, with and without blue and orange marks, must be readable (contrast as WCAG 2 measures it), and right, wrong, the note to
// play now and a note played early or late must look different; with the blue marks also to people who don't see red and green apart.
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), bare = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
let failures = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { failures++; console.log('  FAIL ' + m); } return !!c; };

// ---- the rules that set colours, and the conditions they are for ----
const rules = [];
(function walk(s, media) {
  for (let i = 0; i < s.length;) {
    const open = s.indexOf('{', i); if (open < 0) return;
    let end = open + 1; for (let deep = 1; deep; end++) deep += s[end] === '{' ? 1 : s[end] === '}' ? -1 : 0;
    const head = s.slice(i, open).trim(), body = s.slice(open + 1, end - 1);
    if (head[0] === '@') walk(body, head); else rules.push({ media, head, vars: Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()])) });
    i = end;
  }
})(bare(read('css/themes.css')), '');
// What a page has with this theme and these marks, on a device set to light or dark: later rules win, more exact ones first.
const weight = sel => (sel.match(/:root|\[/g) || []).length - (/:is\(/.test(sel) ? sel.slice(sel.indexOf(':is(')).split('[').length - 2 : 0);
const applies = (sel, on) => {
  const not = /:not\(\[data-theme\]\)/.test(sel); if (not && on.theme) return false;
  const any = /:is\(([^)]*)\)/.exec(sel), rest = sel.replace(/:not\([^)]*\)|:is\([^)]*\)/g, ''), has = t => { const m = /\[data-(\w+)(?:=([\w-]+))?\]/.exec(t); return m[2] ? on[m[1]] === m[2] : !!on[m[1]]; };
  if (/\s/.test(rest.trim())) return false;                  // about something on the page, not the page
  return (rest.match(/\[[^\]]+\]/g) || []).every(has) && (!any || any[1].split(',').some(has));
};
function colours(on, night, paper) {
  const hits = [];
  rules.forEach((r, k) => { if ((/dark/.test(r.media) && !night) || (/screen/.test(r.media) && paper)) return;
    r.head.split(/,(?![^(]*\))/).map(s => s.trim()).filter(s => applies(s, on)).forEach(s => hits.push([weight(s), k, r.vars])); });
  const v = Object.assign({}, ...hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(h => h[2])), set = on.set || {};      // (on.set: what a script puts on the page itself)
  const full = x => { const m = /^var\(--([\w-]+)\)$/.exec(x); return m ? full(m[1] in v ? v[m[1]] : set['--' + m[1]]) : x; };
  Object.keys(v).forEach(k => { v[k] = full(v[k]); });
  return v;
}

// ---- measuring ----
const rgb = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); };
const light = h => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// How the colours look to somebody without green or red cones (Machado and others, 2009), and how far apart two are then (OKLab, 100 = black to white).
const EYES = { 'to most people': [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'without green cones': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]], 'without red cones': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]] };
const by = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const lab = (h, eye) => by([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]],
  by([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], by(EYES[eye], rgb(h)).map(c => Math.min(1, Math.max(0, c)))).map(Math.cbrt));
const apart = (a, b, eye) => { const y = lab(b, eye); return 100 * Math.hypot(...lab(a, eye).map((v, i) => v - y[i])); };
ok(Math.abs(contrast('#000', '#fff') - 21) < 0.01 && Math.abs(contrast('#777', '#fff') - 4.48) < 0.01, 'the contrast formula is wrong');

// ---- the module, with a stand-in page ----
function load(copy, blocked) {
  const kept = new Map(copy === undefined ? [] : [['openEtude:look', copy]]), no = () => { throw new Error('blocked'); }, data = {};
  const style = {}, box = { document: { documentElement: { dataset: {}, style: { setProperty: (k, v) => { style[k] = v; }, removeProperty: k => { delete style[k]; } } } }, ACCOUNT: { key: () => box.who, school: () => box.sch || {} }, DB: { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => (data[k] = v) }, who: null,
    localStorage: blocked ? { getItem: no, setItem: no, removeItem: no } : { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), removeItem: k => kept.delete(k) } };
  vm.createContext(box); vm.runInContext(read('js/look.js') + '\n;globalThis.LOOK = LOOK;', box);
  return { L: box.LOOK, page: box.document.documentElement.dataset, style, kept, data, box };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('Colour themes and accessibility');
const { L } = load(), ids = L.THEMES.map(t => t[0]);
{ // the list and the style sheet have the same themes
  const inCss = [...new Set([...bare(read('css/themes.css')).matchAll(/\[data-theme=([\w-]+)\]/g)].map(m => m[1]))].filter(t => t !== 'auto').sort();
  ok(same(inCss, ids.filter(Boolean).sort()), `themes.css has ${inCss}, the list ${ids}`);
  const NAMES = Object.keys(colours({}, false)).sort();
  ids.filter(Boolean).forEach(t => ok(same(Object.keys(colours({ theme: t }, false)).sort(), NAMES) && ['bg', 'panel', 'ink', 'accent', 'good', 'bad'].every(k => t === 'light' || colours({ theme: t }, false)[k] !== undefined), `${t} lacks a colour`));
  ids.filter(Boolean).forEach(t => ok(same(colours({ theme: t }, false), colours({ theme: t }, true)), `${t} changes with the device's own setting`));
  ok(same(colours({ theme: 'dark' }, false), colours({}, true)) && same(colours({ theme: 'light' }, true), colours({}, false)), 'Paper and Evening differ from what a light and a dark device show by themselves');
}
// readable, and told apart
for (const theme of ids) for (const marks of ['', 'blue']) for (const night of theme ? [false] : [false, true]) {
  const v = colours({ theme, marks }, night), name = `${theme || (night ? 'a dark device' : 'a light device')}${marks ? ' with blue marks' : ''}`, high = /^contrast/.test(theme);
  const at = (need, ...pairs) => pairs.forEach(p => { const [a, b] = p.split('/'), c = contrast(v[a], v[b]); ok(c >= need, `${name}: --${a} on --${b} has a contrast of ${c.toFixed(2)}, less than ${need}`); });
  at(high ? 15 : 7, 'ink/bg', 'ink/panel');
  at(high ? 7 : 4.5, 'muted/bg', 'muted/panel', 'accent/bg', 'accent/panel', 'accent-ink/accent');
  at(high ? 5 : 4.5, 'good/bg', 'good/panel', 'good/good-bg', 'bad/bg', 'bad/panel', 'bad/bad-bg', 'mark-ink/good', 'mark-ink/bad', 'now-ink/now');
  at(high ? 4.5 : 3, 'now/bg', 'now/panel');
  at(4.5, 'late/panel', 'late/bg');
  if (high) at(4.5, 'line/bg', 'line/panel');
  for (const eye of marks ? Object.keys(EYES) : ['to most people']) for (const [a, b] of marks ? [['good', 'bad'], ['good', 'now'], ['good', 'late'], ['bad', 'now'], ['bad', 'late'], ['now', 'late']] : [['good', 'bad'], ['good', 'now'], ['good', 'late']]) {
    const d = apart(v[a], v[b], eye); ok(d >= 10, `${name}, ${eye}: --${a} and --${b} look alike (${d.toFixed(1)}, less than 10)`);
  }
  ok(same(colours({ theme, marks }, night, true), colours({}, false, true)), `${name}: paper is not printed in the standard light colours`);
}
{ // every colour the pages use is one the themes set (--w and --top are sizes that app.js measures)
  const known = Object.keys(colours({}, false)).concat('w', 'top', 'big'), used = [...new Set([...bare(read('css/style.css')).matchAll(/var\(--([\w-]+)/g)].map(m => m[1]))];
  used.forEach(k => ok(known.includes(k), `style.css uses --${k}, which no theme sets`));
}
{ // what is applied, kept and forgotten
  let { L, page, kept, data, box } = load();
  ok(!Object.keys(page).length && !L.ownColour(), 'the standard look sets something');
  L.show({ theme: 'sky', size: 'large', read: 'easy', marks: 'blue' });
  ok(same({ ...page }, { theme: 'sky', size: 'large', read: 'easy', marks: 'blue' }) && L.ownColour(), 'a choice is not put on the page: ' + JSON.stringify(page));
  const again = load(kept.get('openEtude:look')); ok(again.page.theme === 'sky' && again.page.size === 'large', 'the next page doesn\'t start with the choice');
  L.show({}); ok(!Object.keys(page).length && !kept.size, 'signing out leaves somebody\'s choice behind');
  L.show({ theme: 'light' }); ok(!L.ownColour(), 'a school\'s colour gives way in the light look it was chosen for'); L.show({ theme: 'dark' }); ok(L.ownColour(), 'a school\'s colour, perhaps a dark one, is used on a dark theme');
  const odd = [null, 5, 'sky', [], { theme: 'nosuch' }, { theme: '"><script>' }, { theme: ['sky', 'x'] }, { size: 'huge', read: true, marks: 1, other: 'x' }, { theme: 'constructor' }];
  odd.forEach(x => { L.show(x); ok(!Object.keys(page).length && same(L.clean(x), {}), `${JSON.stringify(x)} is taken for a choice`); });
  ['{', '"x"', '[]', 'null', '7', '{"theme":"nosuch"}'].forEach(c => ok(!Object.keys(load(c).page).length, `a damaged copy (${c}) is used`));
  const shut = load(undefined, true); shut.L.show({ theme: 'sky' }); ok(shut.page.theme === 'sky', 'without browser storage a choice doesn\'t show');
  L.save({ theme: 'sky' }); ok(!Object.keys(data).length, 'something is saved although nobody is signed in');
  box.who = 'musicTutor:u:ann'; data[box.who] = '{"progress":{"piano-1":{"best":90}}}';
  L.save({ theme: 'sky', size: '' }); ok(data[box.who] === '{"progress":{"piano-1":{"best":90}},"look":{"theme":"sky"}}' && same(L.mine(), { theme: 'sky' }), 'saved as ' + data[box.who]);
  box.who = 'musicTutor:u:ben'; ok(same(L.mine(), {}), 'one person gets another\'s choice');
  box.who = 'musicTutor:u:ann'; L.save({}); ok(data[box.who] === '{"progress":{"piano-1":{"best":90}}}', 'going back to the standard look leaves ' + data[box.who]);
  data[box.who] = '{"progress":'; ok(L.save({ theme: 'sky' }) === false && data[box.who] === '{"progress":' && same(L.mine(), {}), 'progress that can\'t be read is replaced'); delete data[box.who];
  ok(!/school/i.test(L.box()), 'the box speaks of a school where there is none'); box.sch = { color: '#123456' }; ok(/school's colour/.test(L.box()), 'the box doesn\'t say what a school\'s colour does');
  ok((L.box().match(/name="looktheme"/g) || []).length === ids.length && (L.box().match(/checked/g) || []).length === 2, 'the box doesn\'t show the choice');
}
{ // a school's colour: itself where it can be read, else the nearest shade that can, on a light page, a dark one and paper
  const { L, page, style } = load(), hex = v => '#' + v.map(x => x.toString(16).padStart(2, '0')).join(''), steps = [0, 51, 102, 153, 204, 255];
  const all = ['#123456', '#0a1f44', '#7a0019', '#ffd200', '#2a6f97', '#B24A22', '#808080'].concat(steps.flatMap(r => steps.flatMap(g => steps.map(b => hex([r, g, b])))));
  let worst = 99, moved = 0;
  for (const color of all) {
    L.show({}); L.school(color);
    for (const [night, paper] of [[false, false], [true, false], [true, true]]) for (const marks of ['', 'blue']) {
      const plain = colours({}, night, paper), v = colours({ ...page, marks, set: style }, night, paper), name = `the school's colour ${color} on ${paper ? 'paper' : night ? 'a dark device' : 'a light device'}`;
      const c = Math.min(...[['accent', 'bg'], ['accent', 'panel'], ['accent-ink', 'accent']].map(([a, b]) => contrast(v[a], v[b]))); worst = Math.min(worst, c);
      ok(c >= 4.5, `${name}, shown as ${v.accent}, has a contrast of ${c.toFixed(2)}, less than 4.5`);
      ok(['bg', 'panel', 'ink', 'good', 'bad'].every(k => marks || v[k] === plain[k]), `${name} changes another colour`);
      const fits = ['bg', 'panel'].every(k => contrast(color, plain[k]) >= 4.5); if (!fits) moved++;
      ok((v.accent === color.toLowerCase()) === fits, `${name} is ${fits ? 'changed to ' + v.accent + ' although it can be read' : 'left as it is'}`);
      // still the same colour: what was the strongest of red, green and blue is not weaker than the others afterwards
      const was = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)), now = [1, 3, 5].map(i => parseInt(v.accent.slice(i, i + 2), 16));
      ok([0, 1, 2].every(i => [0, 1, 2].every(j => was[i] <= was[j] || now[i] >= now[j])), `${name} turns into another colour, ${v.accent}`);
    }
  }
  ok(moved > 100, 'hardly any colour was hard to read');
  L.show({ theme: 'light' }); L.school('#0a1f44'); ok(colours({ ...page, set: style }, true).accent === '#0a1f44', 'Paper on a dark device gets the shade for a dark page');
  L.show({ theme: 'dark' }); L.school('#0a1f44'); ok(same(colours({ ...page, set: style }, true), colours({ theme: 'dark' }, true)) && !Object.keys(style).length, 'a theme of its own gets the school\'s colour');
  for (const odd of [undefined, '', 'red', '#12345', '#1234567', 'red; background:url(x)']) { L.show({}); L.school('#0a1f44'); L.school(odd); ok(!Object.keys(style).length && !Object.keys(page).length, `“${odd}” is used as a school's colour`); }
}
{ // loaded before anything is drawn, by the app and by every guide
  const app = read('index.html'); ok(app.indexOf('js/look.js') > 0 && app.indexOf('js/look.js') < app.indexOf('css/themes.css') && app.indexOf('css/themes.css') < app.indexOf('css/style.css') && /js\/look\.js" data-boot/.test(app), 'index.html loads them in the wrong order');
  for (const ed of ['home', 'classroom']) fs.readdirSync(path.join(__dirname, '..', 'editions', ed, 'web', 'guides')).filter(f => f.endsWith('.html')).forEach(f => { const g = read(`editions/${ed}/web/guides/${f}`); ok(/<script src="\.\.\/js\/look\.js"><\/script>\n<link rel="stylesheet" href="guide\.css">\n<link rel="stylesheet" href="\.\.\/css\/themes\.css">/.test(g), `the ${ed} guide ${f} doesn't follow somebody's colours`); });
}
console.log(failures ? `FAILED: ${failures} of ${checks} look checks` : `all ${checks} look checks passed`);
process.exit(failures ? 1 : 0);
