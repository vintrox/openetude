// Loaded first, before the app's scripts (index.html keeps it out of the bundle with its data-boot attribute).
// Report script errors to the server window, so a problem on another device (a phone) can be seen and fixed.
addEventListener('error', function (e) { if (/SyntaxError/.test(e.message)) window.mtOld = true; });      // a browser that doesn't know a part of the language: see boot-end.js
addEventListener('error', function (e) { try { fetch('api/log', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Music-Tutor': '1' },
  body: JSON.stringify({ msg: e.message, src: String(e.filename || '').split('#')[0].replace(/^.*\/(js\/)/, '$1'), line: e.lineno, col: e.colno, ua: navigator.userAgent }) }); } catch (x) {} });
// A script file that fails to download is noted here; js/boot-end.js then says so. The one-file bundle that phones
// get (see server.py) is tried a second time first, since a weak connection often fails only once.
addEventListener('error', function (e) {
  var t = e.target;
  if (!t || t.tagName !== 'SCRIPT') return;
  if (/\/js\/bundle\.js\?/.test(t.src) && !/retry=1/.test(t.src)) {
    window.mtRetrying = true;
    var s = document.createElement('script');
    s.src = t.src + '&retry=1';
    s.onload = s.onerror = function () { window.mtRetrying = false; if (window.mtCheck) window.mtCheck(); };
    document.body.appendChild(s);
    return;
  }
  window.mtLoadFailed = true;
}, true);
// Lesson photos that can't be loaded are replaced with a note (instead of an inline onerror, which the page's
// security policy doesn't allow).
addEventListener('error', function (e) {
  var t = e.target;
  if (t && t.tagName === 'IMG' && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('photo')) {
    var d = document.createElement('div'); d.className = 'nophoto'; d.textContent = 'Photo unavailable.'; t.replaceWith(d);
  }
}, true);
