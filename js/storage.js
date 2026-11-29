/* Storage: settings, statistics and saved game (localStorage, safe if unavailable) */
window.CK = window.CK || {};

CK.store = {
  get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};

CK.settings = Object.assign({
  mode: 'ai', level: 'medium', side: 1,
  theme: 'walnut', appearance: 'dark', sfx: true, music: true, sfxVol: 80, musicVol: 50, vibe: true, hints: true
}, CK.store.get('ck-settings', {}));
CK.applyAppearance = () => {
  const a = CK.settings.appearance;
  let light = a === 'light';
  if (a === 'auto') { try { light = matchMedia('(prefers-color-scheme: light)').matches; } catch (e) {} }
  document.documentElement.dataset.mode = light ? 'light' : 'dark';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = light ? '#fbf8f1' : '#14161d';
};
CK.applyAppearance();
try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (CK.settings.appearance === 'auto') CK.applyAppearance(); }); } catch (e) {}
CK.saveSettings = () => CK.store.set('ck-settings', CK.settings);

const emptyLvl = () => ({ w: 0, l: 0, d: 0 });
CK.stats = Object.assign({ w: 0, l: 0, d: 0, streak: 0, best: 0, by: {} }, CK.store.get('ck-stats', {}));
['easy', 'medium', 'hard'].forEach(k => { CK.stats.by[k] = Object.assign(emptyLvl(), CK.stats.by[k]); });
CK.saveStats = () => CK.store.set('ck-stats', CK.stats);
CK.resetStats = () => {
  CK.stats.w = CK.stats.l = CK.stats.d = CK.stats.streak = CK.stats.best = 0;
  ['easy', 'medium', 'hard'].forEach(k => { CK.stats.by[k] = emptyLvl(); });
  CK.saveStats();
};
CK.recordResult = (level, r) => { // r: 'w' | 'l' | 'd'
  const s = CK.stats;
  s[r]++; s.by[level][r]++;
  if (r === 'w') { s.streak++; s.best = Math.max(s.best, s.streak); } else if (r === 'l') s.streak = 0;
  CK.saveStats();
};

CK.saveGame = data => CK.store.set('ck-save', data);
CK.loadGame = () => { const g = CK.store.get('ck-save', null); return g && g.board && g.board.length === 64 ? g : null; };
CK.clearGame = () => CK.store.del('ck-save');
