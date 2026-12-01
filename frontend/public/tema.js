// Tema sayfa çizilmeden seçilir: kayıtlı seçim, yoksa bilgisayarın açık/koyu ayarı
(function () {
  var theme = null;
  try { theme = localStorage.getItem('watchit_theme'); } catch { /* depolama kapalı: cihazın ayarı kullanılır */ }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f6f4ee' : '#121212');
})();
