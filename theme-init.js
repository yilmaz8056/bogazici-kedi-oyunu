'use strict';

(function () {
  try {
    var saved = localStorage.getItem('kampus-theme');
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');

    var accent = localStorage.getItem('kampus_accent');
    if (accent && ['orange', 'navy', 'forest', 'lavender'].indexOf(accent) !== -1) {
      document.documentElement.setAttribute('data-accent', accent);
    }

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#090e1a' : '#faf7f2');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
