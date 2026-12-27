// Sets the colours before the first paint. A file of its own, because the site allows no inline scripts.
(function () {
  var dark = matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    var theme = 'system';
    try {
      theme = (JSON.parse(localStorage.getItem('trackforge.settings') || '{}') || {}).theme;
    } catch (e) {}
    var isDark = theme === 'dark' || (theme !== 'light' && dark.matches);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  }
  apply();
  dark.addEventListener('change', apply);
  addEventListener('trackforge:theme', apply);
})();
