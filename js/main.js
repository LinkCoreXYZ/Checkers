/* Main: boot sequence (splash -> main menu) */
(() => {
  'use strict';
  const S = CK.settings, Snd = CK.sound;
  document.documentElement.dataset.theme = S.theme;

  CK.ui.syncSndIcons();

  // splash: wait for the loader, then "tap to start" (the tap also unlocks audio in the browser)
  const hint = document.getElementById('tapHint'), splash = document.getElementById('s-splash');
  let ready = false;
  setTimeout(() => { ready = true; hint.textContent = 'Tap to start'; hint.classList.add('ready'); }, 1200);
  function begin() {
    if (!ready) return;
    splash.removeEventListener('pointerdown', begin); document.removeEventListener('keydown', onKey);
    Snd.init(); Snd.apply(); Snd.play('start');
    CK.ui.show('menu');
  }
  const onKey = e => { if (e.key === 'Enter' || e.key === ' ') begin(); };
  splash.addEventListener('pointerdown', begin);
  document.addEventListener('keydown', onKey);

  // PWA: offline support + install button
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  const inst = document.getElementById('mInstall');
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; inst.hidden = false; });
  window.addEventListener('appinstalled', () => { deferred = null; inst.hidden = true; });
  inst.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch (e) {}
    deferred = null; inst.hidden = true;
  });

  // pause audio when the app is hidden
  document.addEventListener('visibilitychange', () => { document.hidden ? Snd.suspend() : Snd.resume(); });
})();
