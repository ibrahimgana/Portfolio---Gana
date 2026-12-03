/* Applies the saved theme before first paint. Light is the default;
   a visitor's explicit choice from the theme toggle is remembered. */
(function () {
  'use strict';
  var theme = 'light';
  try {
    if (localStorage.getItem('ibrahim-gana:theme') === 'dark') theme = 'dark';
  } catch (error) { /* storage unavailable */ }
  document.documentElement.dataset.theme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta && theme === 'dark') meta.setAttribute('content', '#1A1714');
})();
