// Loaded last. If any part of the app failed to download, say so instead of leaving a page that half-works.
window.mtCheck = function () {
  if (window.mtRetrying || (typeof App !== 'undefined' && !window.mtLoadFailed)) return;
  var app = document.getElementById('app');
  app.innerHTML = '<section class="stage"><h2>OpenEtude didn\'t finish loading</h2><p>' + (window.mtOld ? 'This browser is too old for OpenEtude. Update it, or use a current Chrome, Edge, Firefox or Safari.' : 'Part of the app failed to download, usually because of a weak connection.') + '</p><p><button class="btn" id="mtretry">Try again</button></p></section>';
  document.getElementById('mtretry').addEventListener('click', function () { location.reload(); });
};
window.mtCheck();
// For the click-through tests (tests/ui.html), which drive the app in a frame: the app's main objects, which are
// top-level consts and so not otherwise reachable from outside (the security policy rules out eval).
window.mtGlobals = function () { return { App: App, ACCOUNT: ACCOUNT, LESSONS: LESSONS, TUTOR: TUTOR, PRACTICE: PRACTICE, EXTRAS: EXTRAS, Sound: Sound, INSTRUMENTS: INSTRUMENTS, M: M, DB: DB, R: R, PAPERS: PAPERS, CLASSES: CLASSES, GRADES: GRADES, EAR: EAR, LOOK: LOOK, TUNER: TUNER, C: C, PLACEMENT: PLACEMENT, TOUR: TOUR }; };
