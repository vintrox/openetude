// The home edition's own details. Everything else in js/ is shared with the classroom edition, so anything that
// differs between them in name, guide or wording goes here (and in editions/classroom/web/js/edition.js), not there.
const EDITION = (() => {
  // Served by OpenEtude, the guides are at guides/; opened as a file without its server, they are where they are kept.
  const at = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';
  const guides = at.includes('/editions/home/web/') ? 'editions/home/web/guides/' : 'guides/';
  return Object.freeze({
    id: 'home',
    name: 'OpenEtude Home',
    help: () => guides + 'home.html',
    about: part => guides + 'about.html' + (part ? '#' + part : ''),      // where everything comes from (made by tools/about.js)
    // Who a lesson sends you to when it takes somebody's eye: a bow hold, say. (There are no teachers or students at home.)
    expert: 'an experienced player',
    adminHelp: () => `<a href="${guides}home.html#admin" target="_blank" rel="noopener">📘 Home guide</a>: looking after OpenEtude at home, accounts, forgotten passwords and backups.`,
    summary: 'Open your progress summary',                 // the link on the Progress page
    unreachable: 'OpenEtude can\'t be reached just now. Please try again in a moment.',
  });
})();
