/* Language switch: English pages are in /, Hindi pages are in /hi/.
   The switch is a normal link. This script remembers the choice and opens the same section. */
(function () {
  var KEY = 'kanch-lang', path = location.pathname, isHindi = /^\/hi(\/|$)/.test(path);
  function read() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  /* A visitor who selected Hindi before gets the Hindi page. A click on a link of this site is not changed. */
  var fromHere = document.referrer.indexOf(location.origin + '/') === 0;
  if (!isHindi && read() === 'hi' && !fromHere) {
    location.replace('/hi' + path.replace(/index\.html$/, '') + location.search + location.hash);
    return;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var bar = document.querySelector('.nav');
    document.querySelectorAll('.lang a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        save(a.hreflang.slice(0, 2));
        if (a.getAttribute('aria-current')) { e.preventDefault(); return; }
        /* Keep the place on the page: use the last section that starts above the middle of the screen. */
        var line = (bar ? bar.offsetHeight : 0) + innerHeight * 0.4, id = '';
        if (scrollY > 200) document.querySelectorAll('section[id]').forEach(function (s) { if (s.getBoundingClientRect().top < line) id = s.id; });
        a.hash = id;
      });
    });
  });
})();
