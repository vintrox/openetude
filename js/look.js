// How the app looks for each person: a colour theme, larger text and music, easier reading, and right and wrong in blue and orange.
// It is chosen on the profile page and kept with the person's progress (as `look`), so it follows them to another device. css/themes.css has
// the colours. This file is loaded first, on the guides too: a copy of the choice in this browser is used until the profile has
// loaded, so that a dark page doesn't start with a white flash. The copy goes when they sign out.
const LOOK = (() => {
  const COPY = 'openEtude:look', root = document.documentElement;
  const THEMES = [
    ['', 'Match my device', 'Light, or dark when your device is'], ['light', 'Paper', 'Warm and light'], ['dark', 'Evening', 'Warm and dark'],
    ['sky', 'Sky', 'Light blue'], ['meadow', 'Meadow', 'Light green'], ['blossom', 'Blossom', 'Light pink'],
    ['midnight', 'Midnight', 'Dark blue'], ['forest', 'Forest', 'Dark green'],
    ['contrast-light', 'High contrast, light', 'Black on white'], ['contrast-dark', 'High contrast, dark', 'White on black'],
  ];
  const SIZES = [['', 'Standard'], ['large', 'Large'], ['larger', 'Extra large']];
  const MAY = { theme: THEMES.map(t => t[0]), size: SIZES.map(s => s[0]), read: ['easy'], marks: ['blue'] };
  // Only choices this version knows; what is left out is the standard look.
  const clean = l => Object.fromEntries(Object.keys(MAY).filter(k => l && typeof l === 'object' && l[k] && MAY[k].includes(l[k])).map(k => [k, l[k]]));
  let on = {};
  const ownColour = () => !!on.theme && on.theme !== 'light';      // a theme with colours of its own, in which a school's colour isn't used
  function put(l) {
    on = clean(l);
    Object.keys(MAY).forEach(k => { if (on[k]) root.dataset[k] = on[k]; else delete root.dataset[k]; });
  }
  function show(l) {
    put(l);
    try { if (Object.keys(on).length) localStorage.setItem(COPY, JSON.stringify(on)); else localStorage.removeItem(COPY); } catch (e) { /* storage blocked: the profile still has it */ }
  }
  try { put(JSON.parse(localStorage.getItem(COPY) || 'null')); } catch (e) { /* no usable copy */ }

  const data = () => { const k = ACCOUNT.key(); return (k && JSON.parse(DB.getItem(k) || '{}')) || {}; };
  const mine = () => { try { return clean(data().look); } catch (e) { return {}; } };
  // True if it was saved. Progress that can't be read is left alone, not replaced by a colour.
  function save(l) {
    try {
      const k = ACCOUNT.key(), d = data();
      if (!k) return false;
      d.look = clean(l);
      if (!Object.keys(d.look).length) delete d.look;
      DB.setItem(k, JSON.stringify(d));
      return true;
    } catch (e) { return false; }
  }

  // A school's colour (classroom copy) for buttons and links, in the themes without colours of their own. Many a school's colour is too dark to
  // read on a dark page, or too pale on a light one, so each kind of page gets the nearest shade that can be read there: the colour itself, or
  // mixed with as little white or black as it takes. css/themes.css picks one of the two. SCHOOL_ON: --bg and --panel of a light and a dark page.
  const SCHOOL_ON = { light: ['#f7f3ec', '#fffdf9'], dark: ['#17140f', '#211d17'] }, INKS = ['#ffffff', '#1b120c'];
  const parts = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const light = h => { const [r, g, b] = parts(h).map(v => v / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function readable(color, page) {
    const to = page === 'dark' ? 255 : 0;
    for (let k = 0; ; k++) {
      const c = '#' + parts(color).map(v => Math.round(v + (to - v) * k / 100).toString(16).padStart(2, '0')).join('');
      if (k === 100 || SCHOOL_ON[page].every(p => contrast(c, p) >= 4.5)) return [c, INKS.reduce((a, b) => (contrast(b, c) > contrast(a, c) ? b : a))];
    }
  }
  function school(color) {
    const use = /^#[0-9a-f]{6}$/i.test(color || '') && !ownColour(), [day, dayInk] = use ? readable(color, 'light') : [], [night, nightInk] = use ? readable(color, 'dark') : [];
    Object.entries({ '--school': day, '--school-ink': dayInk, '--school-dark': night, '--school-dark-ink': nightInk }).forEach(([k, v]) => { if (use) root.style.setProperty(k, v); else root.style.removeProperty(k); });
    if (use) root.dataset.school = 'colour'; else delete root.dataset.school;
  }

  // The box on the profile page. Each theme is shown in its own colours (data-theme on its label).
  function box() {
    const l = mine(), is = (k, v) => ((l[k] || '') === v ? 'checked' : '');
    return `<details class="stage" id="lookbox"><summary><b>Colours and accessibility</b></summary>
      <p class="muted">A change shows at once. It is saved with your profile, so it is there on every device you sign in on.</p>
      <fieldset class="looks"><legend>Colour theme</legend><div class="themes">${THEMES.map(([id, name, what]) => `<label class="theme" data-theme="${id || 'auto'}"><input type="radio" name="looktheme" value="${id}" ${is('theme', id)}><b>${name}</b><small>${what}</small><span class="sw" aria-hidden="true"><i></i><i></i><i></i><i></i></span></label>`).join('')}</div>
        ${ACCOUNT.school().color ? '<p class="muted small">Your school\'s colour is used for buttons and links in the first two, a little lighter or darker if it would be hard to read.</p>' : ''}</fieldset>
      <fieldset class="looks"><legend>Size of text and music</legend><div class="sizes">${SIZES.map(([id, name]) => `<label class="chk"><input type="radio" name="looksize" value="${id}" ${is('size', id)}> ${name}</label>`).join('')}</div></fieldset>
      <fieldset class="looks"><legend>Easier to read and to tell apart</legend>
        <label class="chk"><input type="checkbox" id="lookread" ${is('read', 'easy')}><span>Plain letters with more space between letters, words and lines</span></label>
        <label class="chk"><input type="checkbox" id="lookmarks" ${is('marks', 'blue')}><span>Blue for right and orange for wrong, with ✓ and ✗ on your answers. Choose this if red and green look alike to you</span></label></fieldset>
      <p><button class="btn ghost small" type="button" id="lookreset">Back to the standard look</button> <span class="muted" id="lookmsg" role="status"></span></p></details>`;
  }
  // `after` puts a new choice on the page (App does more than show: a school's colour gives way to a theme's own).
  function wire(el, after) {
    const box = el.querySelector('#lookbox'), $ = s => box.querySelector(s);
    if (!box) return;
    const keep = msg => { const kept = save({ theme: $('[name=looktheme]:checked').value, size: $('[name=looksize]:checked').value, read: $('#lookread').checked && 'easy', marks: $('#lookmarks').checked && 'blue' }); after(); $('#lookmsg').textContent = kept ? msg : 'This could not be saved.'; };
    box.addEventListener('change', () => keep('Saved.'));
    $('#lookreset').onclick = () => { $('[name=looktheme][value=""]').checked = $('[name=looksize][value=""]').checked = true; $('#lookread').checked = $('#lookmarks').checked = false; keep('Back to the standard look.'); };
  }
  return { THEMES, SIZES, clean, show, mine, save, box, wire, school, now: () => ({ ...on }), ownColour };
})();
