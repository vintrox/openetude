// The classroom edition's own details. Everything else in js/ is shared with the home edition, so anything that
// differs between them in name, guide or wording goes here (and in editions/home/web/js/edition.js), not there.
const EDITION = Object.freeze({
  id: 'classroom',
  name: 'OpenEtude Classroom',
  // The guide for this person: a role ('teacher', 'student'), or nothing before they have signed in.
  help: role => 'guides/' + (role === 'teacher' ? 'teacher' : 'student') + '.html',
  about: part => 'guides/about.html' + (part ? '#' + part : ''),      // where everything comes from (made by tools/about.js)
  // Who a lesson sends you to when it takes somebody's eye: a bow hold, say.
  expert: 'your teacher',
  adminHelp: () => '<a href="guides/admin.html" target="_blank" rel="noopener">📘 Admin guide</a>: setting up, managing and troubleshooting OpenEtude. The guides for <a href="guides/teacher.html" target="_blank" rel="noopener">teachers</a> and <a href="guides/student.html" target="_blank" rel="noopener">students</a> are under Help in the app.',
  summary: 'Open the summary for a teacher or parent',     // the link on the Progress page
  unreachable: 'OpenEtude can\'t be reached just now. Please try again in a moment, and tell your teacher if it keeps happening.',
});
