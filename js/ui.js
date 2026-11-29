/* UI: screens, navigation, menus, dialogs, settings, how-to-play, statistics */
window.CK = window.CK || {};

CK.ui = (() => {
  'use strict';
  const S = CK.settings, Snd = CK.sound;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

  const ICONS = {
    play: '<polygon points="5 3 19 12 5 21 5 3"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    gear: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>',
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    back: '<polyline points="15 18 9 12 15 6"/>',
    undo: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    sndOn: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/>',
    sndOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>'
  };
  const ic = n => '<svg viewBox="0 0 24 24" class="ic">' + ICONS[n] + '</svg>';
  $$('[data-ic]').forEach(el => el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)));

  /* ---------- toast & dialog ---------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  let dialogOpen = false;
  function closeDialog() { $('#dlg').classList.remove('show'); dialogOpen = false; }
  function dialog(o) {
    $('#dTitle').textContent = o.title; $('#dText').textContent = o.text || '';
    const b = $('#dBtns'); b.innerHTML = '';
    o.buttons.forEach(x => {
      const bt = document.createElement('button');
      bt.className = 'dbtn ' + (x.cls || ''); bt.innerHTML = (x.icon ? ic(x.icon) : '') + x.label;
      bt.onclick = () => { closeDialog(); if (x.fn) x.fn(); };
      b.appendChild(bt);
    });
    $('#dlg').classList.add('show'); dialogOpen = true;
  }
  function confetti() {
    const cols = ['#f5b83d', '#ff6b5b', '#5bd6ff', '#8dff9b', '#ffffff', '#c58bff'];
    for (let i = 0; i < 50; i++) {
      const d = document.createElement('div'); d.className = 'conf';
      d.style.left = Math.random() * 100 + 'vw'; d.style.background = cols[i % cols.length];
      d.style.animationDuration = (1.8 + Math.random() * 1.8) + 's'; d.style.animationDelay = Math.random() * .6 + 's';
      d.style.borderRadius = Math.random() < .4 ? '50%' : '2px';
      document.body.appendChild(d); setTimeout(() => d.remove(), 4500);
    }
  }

  /* ---------- navigation (works with the phone's back button) ---------- */
  let nav = ['menu'], flags = [], skipPop = 0;
  function show(name) {
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === 's-' + name));
    if (name === 'menu') refreshMenu();
    if (name === 'setup') syncSetup();
    if (name === 'settings') syncSettings();
    if (name === 'stats') renderStats();
    if (name === 'howto') renderHow(0);
    if (name === 'game' && CK.game.isActive()) { CK.game.updateUI(); if (CK.game.isPaused()) openPause(); }
    syncSndIcons();
  }
  function go(name) {
    nav.push(name); let f = false;
    try { history.pushState({ s: name }, ''); f = true; } catch (e) {}
    flags.push(f); show(name);
  }
  function undoHistory(n) {
    if (!n) return;
    skipPop++; try { n === 1 ? history.back() : history.go(-n); } catch (e) { skipPop--; }
    setTimeout(() => { skipPop = 0; }, 600);
  }
  function back() {
    if (nav.length < 2) return;
    nav.pop(); const f = flags.pop(); show(nav[nav.length - 1]);
    if (f) undoHistory(1);
  }
  function toMenu() {
    const n = flags.filter(Boolean).length; nav = ['menu']; flags = []; show('menu'); undoHistory(n);
  }
  window.addEventListener('popstate', () => {
    if (skipPop > 0) { skipPop--; return; }
    const top = nav[nav.length - 1];
    if (top === 'game') {
      try { history.pushState({ s: 'game' }, ''); } catch (e) {}
      if (!CK.game.isPaused() && !dialogOpen) openPause();
      return;
    }
    if (nav.length > 1) { nav.pop(); flags.pop(); show(nav[nav.length - 1]); }
  });

  /* ---------- sound icon / mute ---------- */
  const anySound = () => S.sfx || S.music;
  function syncSndIcons() {
    ['#mSnd', '#gSnd'].forEach(id => { $(id).innerHTML = ic(anySound() ? 'sndOn' : 'sndOff'); });
  }
  function toggleMute() {
    const on = !anySound(); S.sfx = on; S.music = on; CK.saveSettings(); Snd.init(); Snd.apply(); syncSndIcons();
    if (on) Snd.play('click');
  }

  /* ---------- main menu ---------- */
  function refreshMenu() {
    const sv = CK.loadGame(), b = $('#mCont');
    b.hidden = !sv;
    if (sv) {
      const bd = sv.board; let r = 0, k = 0;
      for (let i = 0; i < 64; i++) if (bd[i] > 0) r++; else if (bd[i] < 0) k++;
      $('#mContSub').textContent = (sv.cfg.mode === 'ai' ? 'vs Computer · ' + sv.cfg.level[0].toUpperCase() + sv.cfg.level.slice(1) : 'Two Players') + ' · Red ' + r + ' – Black ' + k;
    }
    $('#mFs').hidden = !document.fullscreenEnabled;
  }
  $$('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  $$('.back').forEach(b => b.addEventListener('click', back));
  $('#mCont').addEventListener('click', () => { const sv = CK.loadGame(); if (!sv) return; go('game'); CK.game.start(sv.cfg, sv); });
  $('#mSnd').addEventListener('click', toggleMute);
  $('#gSnd').addEventListener('click', toggleMute);
  function fullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => toast('Fullscreen is not available here'));
    } catch (e) { toast('Fullscreen is not available here'); }
  }
  $('#mFs').addEventListener('click', fullscreen);
  $('#stFs').addEventListener('click', fullscreen);

  /* ---------- new game setup ---------- */
  function syncSetup() {
    $$('#s-setup .opts').forEach(g => g.querySelectorAll('.opt').forEach(o => o.classList.toggle('on', String(S[g.dataset.k]) === o.dataset.v)));
    document.body.classList.toggle('mode-2p', S.mode === '2p');
  }
  $$('#s-setup .opts').forEach(g => g.addEventListener('click', e => {
    const o = e.target.closest('.opt'); if (!o) return;
    const k = g.dataset.k; S[k] = k === 'side' ? +o.dataset.v : o.dataset.v;
    CK.saveSettings(); syncSetup();
  }));
  function beginGame() {
    const cfg = { mode: S.mode, level: S.level, side: S.side };
    if (nav[nav.length - 1] === 'game') { CK.game.start(cfg); return; }
    go('game'); CK.game.start(cfg);
  }
  $('#startBtn').addEventListener('click', () => {
    if (CK.loadGame()) dialog({ title: 'Start a new game?', text: 'Your saved game will be replaced.', buttons: [{ label: 'Cancel' }, { label: 'New game', cls: 'pri', fn: beginGame }] });
    else beginGame();
  });

  /* ---------- in-game: pause / restart / result ---------- */
  function openPause() {
    CK.game.pause(true);
    dialog({
      title: 'Paused', buttons: [
        { label: 'Resume', icon: 'play', cls: 'pri', fn: () => CK.game.pause(false) },
        { label: 'Restart', icon: 'refresh', fn: () => confirmRestart(true) },
        { label: 'Settings', icon: 'gear', fn: () => go('settings') },
        { label: 'Quit to menu', icon: 'home', cls: 'danger', fn: quitToMenu }
      ]
    });
  }
  function confirmRestart(fromPause) {
    CK.game.pause(true);
    dialog({
      title: 'Restart game?', text: 'The current game will be lost.', buttons: [
        { label: 'Restart', cls: 'pri', fn: () => { CK.game.pause(false); CK.game.restart(); } },
        { label: 'Cancel', fn: () => fromPause ? openPause() : CK.game.pause(false) }
      ]
    });
  }
  function quitToMenu() { CK.game.stop(); toMenu(); }
  function showResult(r) {
    Snd.play(r.snd); if (r.snd === 'win') confetti();
    dialog({
      title: r.title, text: r.sub, buttons: [
        { label: 'Play again', icon: 'refresh', cls: 'pri', fn: () => CK.game.restart() },
        { label: 'Main menu', icon: 'home', fn: quitToMenu }
      ]
    });
  }
  $('#gPause').addEventListener('click', openPause);
  $('#bRestart').addEventListener('click', () => { if (CK.game.hasMoves()) confirmRestart(false); else CK.game.restart(); });

  /* ---------- settings ---------- */
  function syncSettings() {
    $$('#s-settings .sw').forEach(b => { const on = !!S[b.dataset.k]; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    $$('#s-settings input[type=range]').forEach(r => { r.value = S[r.dataset.k]; });
    $$('#appearance button').forEach(b => b.classList.toggle('on', b.dataset.v === S.appearance));
    $$('#s-settings .theme').forEach(t => t.classList.toggle('on', t.dataset.v === S.theme));
    $('#stFs').hidden = !document.fullscreenEnabled;
  }
  $$('#s-settings .sw').forEach(b => b.addEventListener('click', () => {
    S[b.dataset.k] = !S[b.dataset.k]; CK.saveSettings(); Snd.init(); Snd.apply(); syncSettings(); syncSndIcons();
    if (b.dataset.k === 'sfx' && S.sfx) Snd.play('select');
  }));
  $$('#s-settings input[type=range]').forEach(r => {
    r.addEventListener('input', () => { S[r.dataset.k] = +r.value; CK.saveSettings(); Snd.init(); Snd.apply(); });
    r.addEventListener('change', () => { if (r.dataset.k === 'sfxVol') Snd.play('move'); });
  });
  $$('#appearance button').forEach(b => b.addEventListener('click', () => {
    S.appearance = b.dataset.v; CK.saveSettings(); CK.applyAppearance(); syncSettings();
  }));
  $$('#s-settings .theme').forEach(t => t.addEventListener('click', () => {
    S.theme = t.dataset.v; document.documentElement.dataset.theme = S.theme; CK.saveSettings(); syncSettings();
  }));
  $('#stReset').addEventListener('click', () => dialog({
    title: 'Reset statistics?', text: 'All wins, losses and draws will be cleared.',
    buttons: [{ label: 'Reset', cls: 'danger', fn: () => { CK.resetStats(); toast('Statistics reset'); } }, { label: 'Cancel' }]
  }));

  /* ---------- statistics ---------- */
  function renderStats() {
    const s = CK.stats, tot = s.w + s.l + s.d, rate = tot ? Math.round(s.w / tot * 100) : 0;
    const lv = ['easy', 'medium', 'hard'].map(k => {
      const x = s.by[k]; return '<div class="lvl"><b>' + k[0].toUpperCase() + k.slice(1) + '</b><span>' + x.w + ' W · ' + x.l + ' L · ' + x.d + ' D</span></div>';
    }).join('');
    $('#statsBody').innerHTML =
      '<div class="stat-grid"><div class="stat hero"><b>' + rate + '%</b><span>Win rate vs Computer</span></div>' +
      '<div class="stat"><b>' + tot + '</b><span>Played</span></div><div class="stat"><b>' + s.w + '</b><span>Won</span></div><div class="stat"><b>' + s.l + '</b><span>Lost</span></div>' +
      '<div class="stat"><b>' + s.d + '</b><span>Drawn</span></div><div class="stat"><b>' + s.streak + '</b><span>Win streak</span></div><div class="stat"><b>' + s.best + '</b><span>Best streak</span></div></div>' +
      '<div class="grp"><h3>By difficulty</h3>' + lv + '</div>';
  }

  /* ---------- how to play ---------- */
  function mini(n, pieces, dots) {
    let h = '<div class="mini" style="grid-template:repeat(' + n + ',1fr)/repeat(' + n + ',1fr)">';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      let inner = '';
      const p = pieces.find(x => x[0] === r && x[1] === c);
      if (p) inner += '<i class="mp ' + p[2] + '">' + (p[3] ? '<svg viewBox="0 0 24 24"><use href="#crown"/></svg>' : '') + '</i>';
      if (dots.some(x => x[0] === r && x[1] === c)) inner += '<i class="md"></i>';
      h += '<div class="mc' + ((r + c) % 2 === 1 ? ' d' : '') + '">' + inner + '</div>';
    }
    return h + '</div>';
  }
  const HOW = [
    { t: 'The goal', p: 'Capture all of your opponent\'s pieces, or block them so they have no legal move. Red always moves first.', d: mini(6, [[4, 1, 'r'], [4, 3, 'r'], [4, 5, 'r'], [1, 2, 'b'], [1, 4, 'b'], [1, 0, 'b']], []) },
    { t: 'Moving', p: 'Tap one of your pieces, then tap a glowing dot. Men move one square diagonally forward.', d: mini(6, [[4, 3, 'r']], [[3, 2], [3, 4]]) },
    { t: 'Capturing', p: 'Jump over an enemy piece into the empty square behind it. Captures are mandatory — if you can capture, you must.', d: mini(6, [[4, 3, 'r'], [3, 4, 'b']], [[2, 5]]) },
    { t: 'Multi-jumps', p: 'If you can keep jumping after a capture, you must continue. Tap each landing square in turn.', d: mini(6, [[5, 0, 'r'], [4, 1, 'b'], [2, 3, 'b']], [[3, 2], [1, 4]]) },
    { t: 'Kings', p: 'Reach the far row and your man becomes a king. Kings move and capture both forward and backward.', d: mini(6, [[3, 2, 'r', 1]], [[2, 1], [2, 3], [4, 1], [4, 3]]) },
    { t: 'Tips', p: 'Use Hint if you are stuck and Undo to take a move back. A game with no capture or man move for 40 moves is a draw. Your game is saved automatically — use Continue on the main menu.', d: '' }
  ];
  let hi = 0;
  function renderHow(i) {
    hi = Math.max(0, Math.min(HOW.length - 1, i)); const s = HOW[hi];
    const el = $('#slide'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    el.innerHTML = '<h3>' + s.t + '</h3>' + s.d + '<p>' + s.p + '</p>';
    $('#dots').innerHTML = HOW.map((_, k) => '<i class="' + (k === hi ? 'on' : '') + '"></i>').join('');
    $('#hPrev').style.visibility = hi ? 'visible' : 'hidden';
    $('#hNext').textContent = hi === HOW.length - 1 ? 'Done' : 'Next';
  }
  $('#hPrev').addEventListener('click', () => renderHow(hi - 1));
  $('#hNext').addEventListener('click', () => { if (hi === HOW.length - 1) back(); else renderHow(hi + 1); });
  let tx = null;
  $('#slide').addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
  $('#slide').addEventListener('touchend', e => {
    if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 50) renderHow(hi + (dx < 0 ? 1 : -1));
  }, { passive: true });

  /* ---------- global ---------- */
  document.addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('#bUndo,#bHint')) Snd.play('click'); }, true);
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (dialogOpen) return;
    const top = nav[nav.length - 1];
    if (top === 'game') openPause(); else back();
  });

  return { go, back, toMenu, show, dialog, toast, showResult, syncSndIcons, closeDialog };
})();
