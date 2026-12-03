/* Used by 404.html. Remembers the requested path and sends the visitor to
   the single-page app, which restores the path and shows the right view
   (or its own "Page not found" view). */
(function () {
  'use strict';

  var theme = 'light';
  try {
    if (localStorage.getItem('ibrahim-gana:theme') === 'dark') theme = 'dark';
  } catch (error) { /* storage unavailable */ }
  document.documentElement.dataset.theme = theme;

  var path = window.location.pathname + window.location.search + window.location.hash;
  try {
    sessionStorage.setItem('spa:redirect', path);
  } catch (error) { /* storage unavailable */ }

  window.location.replace('/');
})();
