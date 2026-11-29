/* Game: board view, turn flow, AI turns, hints, undo, autosave */
window.CK = window.CK || {};

CK.game = (() => {
  'use strict';
  const E = CK.engine, Snd = CK.sound, S = CK.settings, sgn = E.sgn;
  const $ = s => document.querySelector(s);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const CROWN = '<svg viewBox="0 0 24 24"><use href="#crown"/></svg>';

  const G = {
    cfg: { mode: 'ai', level: 'medium', side: 1 },
    board: null, turn: 1, clock: 0, history: [], over: false, overMsg: '',
    legal: [], busy: false, paused: false, active: false,
    sel: null, steps: [], last: null, hint: null, gen: 0
  };
  const pieceAt = new Map();

  const flip = () => G.cfg.mode === 'ai' && G.cfg.side === -1;
  const humanTurn = () => G.cfg.mode === '2p' || G.turn === G.cfg.side;
  const cnt = (b, p) => { let n = 0; for (let i = 0; i < 64; i++) if (b[i] && sgn(b[i]) === p) n++; return n; };
  const dispRC = sq => { const r = sq >> 3, c = sq & 7; return flip() ? [7 - r, 7 - c] : [r, c]; };
  const buzz = p => { if (S.vibe && S.sfx && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };

  /* ---------- rendering ---------- */
  function buildBoard() {
    const el = $('#sqs'); el.innerHTML = '';
    for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 8; dc++) {
      const r = flip() ? 7 - dr : dr, c = flip() ? 7 - dc : dc, sq = r * 8 + c, d = document.createElement('div');
      d.className = 'sq' + ((r + c) % 2 === 1 ? ' d' : ''); d.dataset.sq = sq;
      if (dc === 0) d.insertAdjacentHTML('beforeend', '<span class="lb rk">' + (8 - r) + '</span>');
      if (dr === 7) d.insertAdjacentHTML('beforeend', '<span class="lb fl">' + 'abcdefgh'[c] + '</span>');
      el.appendChild(d);
    }
  }
  function setPos(el, sq) { const [r, c] = dispRC(sq); el.style.setProperty('--x', c); el.style.setProperty('--y', r); }
  function makePiece(sq, v, intro) {
    const el = document.createElement('div'); el.className = 'pc';
    el.innerHTML = '<div class="disc ' + (v > 0 ? 'r' : 'b') + (Math.abs(v) === 2 ? ' king' : '') + '">' + CROWN + '</div>';
    if (intro) {
      const d = el.firstChild, [r, c] = dispRC(sq);
      d.classList.add('drop'); d.style.setProperty('--d', ((7 - r) * 0.06 + c * 0.025 + Math.random() * .05).toFixed(2) + 's');
      d.addEventListener('animationend', () => d.classList.remove('drop'), { once: true });
    }
    setPos(el, sq); $('#pieces').appendChild(el); pieceAt.set(sq, el); return el;
  }
  function buildPieces(intro) {
    $('#pieces').innerHTML = ''; pieceAt.clear();
    for (let i = 0; i < 64; i++) if (G.board[i]) makePiece(i, G.board[i], intro);
  }
  const curPos = () => G.sel === null ? null : (G.steps.length ? G.steps[G.steps.length - 1] : G.sel);
  const candidates = () => G.legal.filter(m => m.from === G.sel && G.steps.every((s, i) => m.path[i] === s));
  function targets() {
    if (G.sel === null) return new Set();
    return new Set(candidates().filter(m => m.path.length > G.steps.length).map(m => m.path[G.steps.length]));
  }
  function highlights() {
    document.querySelectorAll('#sqs .sq').forEach(s => s.classList.remove('last', 'sel', 'tgt', 'hint'));
    document.querySelectorAll('#pieces .disc').forEach(d => d.classList.remove('sel', 'must'));
    const q = sq => document.querySelector('#sqs .sq[data-sq="' + sq + '"]');
    if (G.last) { q(G.last.from)?.classList.add('last'); q(G.last.to)?.classList.add('last'); }
    const cp = curPos();
    if (cp !== null) {
      q(cp).classList.add('sel'); pieceAt.get(cp)?.firstChild.classList.add('sel');
      if (S.hints) targets().forEach(t => q(t).classList.add('tgt'));
    } else if (S.hints && !G.over && !G.busy && humanTurn() && G.legal.length && G.legal[0].taken.length) {
      new Set(G.legal.map(m => m.from)).forEach(f => pieceAt.get(f)?.firstChild.classList.add('must'));
    }
    if (G.hint) { q(G.hint.from)?.classList.add('hint'); q(G.hint.to)?.classList.add('hint'); }
  }
  function names() {
    const c = G.cfg;
    if (c.mode === 'ai') return { [c.side]: ['You', 'Playing ' + (c.side === 1 ? 'Red' : 'Black')], [-c.side]: ['Computer', c.level[0].toUpperCase() + c.level.slice(1) + ' level'] };
    return { 1: ['Red', 'Player 1'], '-1': ['Black', 'Player 2'] };
  }
  function updateUI() {
    if (!G.board) return;
    const n = names(), bottom = flip() ? -1 : 1, top = -bottom, c = G.cfg;
    [['#cardTop', top], ['#cardBot', bottom]].forEach(([id, p]) => {
      const card = $(id), nm = n[p];
      card.querySelector('.av').className = 'av ' + (p === 1 ? 'r' : 'b');
      card.querySelector('.nm').innerHTML = nm[0] + '<small>' + nm[1] + '</small>';
      card.querySelector('.cnt').innerHTML = cnt(G.board, p) + '<small>left</small>';
      card.classList.toggle('active', !G.over && G.turn === p);
      card.classList.toggle('thinking', !G.over && G.turn === p && c.mode === 'ai' && p !== c.side);
    });
    const st = $('#status'); st.classList.remove('warn');
    if (G.over) st.textContent = G.overMsg || '';
    else if (c.mode === 'ai' && G.turn !== c.side) st.textContent = 'Computer is thinking…';
    else {
      const who = c.mode === 'ai' ? 'Your move' : (G.turn === 1 ? 'Red' : 'Black') + "'s move";
      const must = G.legal.length && G.legal[0].taken.length;
      st.textContent = who + (must ? ' — you must capture!' : ''); if (must) st.classList.add('warn');
    }
    $('#gTitle').textContent = c.mode === 'ai' ? 'vs Computer · ' + c.level[0].toUpperCase() + c.level.slice(1) : 'Two Players';
    $('#bUndo').disabled = G.busy || !canUndo();
    $('#bHint').disabled = G.busy || G.over || !humanTurn();
    highlights();
  }

  /* ---------- flow ---------- */
  function canUndo() {
    if (!G.history.length) return false;
    return G.cfg.mode === '2p' || G.history.some(h => h.turn === G.cfg.side);
  }
  function persist() {
    if (G.over || !G.active) return;
    CK.saveGame({
      cfg: G.cfg, board: Array.from(G.board), turn: G.turn, clock: G.clock, last: G.last,
      history: G.history.slice(-120).map(h => ({ b: Array.from(h.b), turn: h.turn, clock: h.clock, last: h.last }))
    });
  }
  function start(cfg, saved) {
    G.gen++;
    G.cfg = Object.assign({}, cfg);
    G.over = false; G.overMsg = ''; G.busy = false; G.paused = false; G.active = true; G.sel = null; G.steps = []; G.hint = null;
    if (saved) {
      G.board = Int8Array.from(saved.board); G.turn = saved.turn; G.clock = saved.clock; G.last = saved.last || null;
      G.history = (saved.history || []).map(h => ({ b: Int8Array.from(h.b), turn: h.turn, clock: h.clock, last: h.last }));
    } else {
      G.board = E.newBoard(); G.turn = 1; G.clock = 0; G.history = []; G.last = null; CK.clearGame();
    }
    buildBoard(); buildPieces(!saved);
    if (!saved) Snd.play('start');
    advance();
  }
  function stop() { G.gen++; G.active = false; G.busy = false; G.paused = false; }
  function advance() {
    G.legal = E.genMoves(G.board, G.turn); G.hint = null;
    if (!G.legal.length) { endGame(-G.turn); return; }
    if (G.clock >= 80) { endGame(0); return; }
    updateUI(); persist();
    if (G.cfg.mode === 'ai' && G.turn !== G.cfg.side) aiTurn();
  }
  function commit(m) {
    G.history.push({ b: G.board.slice(), turn: G.turn, clock: G.clock, last: G.last });
    const v = G.board[m.from], nb = E.apply(G.board, m), to = m.path[m.path.length - 1];
    const crowned = Math.abs(v) === 1 && Math.abs(nb[to]) === 2;
    G.clock = (m.taken.length || Math.abs(v) === 1) ? 0 : G.clock + 1;
    G.board = nb; G.last = { from: m.from, to }; G.turn = -G.turn; G.sel = null; G.steps = [];
    if (crowned) { const el = pieceAt.get(to); if (el) el.firstChild.classList.add('king'); Snd.play('king'); buzz([20, 40, 20]); }
    advance();
  }
  function hop(from, to) {
    const el = pieceAt.get(from); if (!el) return wait(0);
    const fr = from >> 3, fc = from & 7, tr = to >> 3, tc = to & 7, cap = Math.abs(tr - fr) === 2;
    if (cap) {
      const mid = ((fr + tr) / 2) * 8 + (fc + tc) / 2, ce = pieceAt.get(mid);
      if (ce) { pieceAt.delete(mid); setTimeout(() => { ce.classList.add('gone'); setTimeout(() => ce.remove(), 320); }, 110); }
    }
    pieceAt.delete(from); pieceAt.set(to, el); setPos(el, to);
    Snd.play(cap ? 'capture' : 'move'); buzz(cap ? [15, 30, 15] : 10);
    return wait(cap ? 330 : 280);
  }
  async function aiTurn() {
    G.busy = true; const gen = G.gen; updateUI();
    await wait(450); if (gen !== G.gen) return;
    const m = E.search(G.board, G.turn, E.LEVELS[G.cfg.level]);
    while (G.paused && gen === G.gen) await wait(120);
    if (gen !== G.gen) return;
    let pos = m.from;
    for (const sq of m.path) { await hop(pos, sq); if (gen !== G.gen) return; pos = sq; }
    G.busy = false; commit(m);
  }
  function select(sq) {
    if (G.legal.some(m => m.from === sq)) { G.sel = sq; G.steps = []; G.hint = null; Snd.play('select'); buzz(5); updateUI(); }
    else {
      const el = pieceAt.get(sq);
      if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
      Snd.play('illegal'); buzz(40);
      const st = $('#status'); st.textContent = G.legal[0].taken.length ? 'You must capture when you can!' : 'That piece has no moves.'; st.classList.add('warn');
    }
  }
  async function step(sq) {
    const prev = curPos(); G.steps.push(sq); G.busy = true; G.hint = null; updateUI();
    const gen = G.gen;
    await hop(prev, sq); if (gen !== G.gen) return;
    G.busy = false;
    const done = candidates().find(m => m.path.length === G.steps.length);
    if (done) commit(done); else updateUI();
  }
  function onBoard(e) {
    if (!G.active || G.over || G.busy || G.paused || !humanTurn()) return;
    Snd.init();
    const rc = $('#board').getBoundingClientRect();
    const dc = Math.min(7, Math.max(0, Math.floor((e.clientX - rc.left) / rc.width * 8)));
    const dr = Math.min(7, Math.max(0, Math.floor((e.clientY - rc.top) / rc.height * 8)));
    const r = flip() ? 7 - dr : dr, c = flip() ? 7 - dc : dc, sq = r * 8 + c;
    if (G.sel !== null && targets().has(sq)) { step(sq); return; }
    const v = G.board[sq];
    if (v && sgn(v) === G.turn) {
      if (G.steps.length) return; // mid-jump: finish the capture
      if (sq === G.sel) { G.sel = null; updateUI(); return; }
      select(sq); return;
    }
    if (G.steps.length) { buildPieces(); G.sel = null; G.steps = []; updateUI(); return; }
    if (G.sel !== null) { G.sel = null; updateUI(); }
  }
  function undo() {
    if (G.busy || !canUndo()) return;
    G.gen++; let s;
    if (G.cfg.mode === '2p') s = G.history.pop();
    else { do { s = G.history.pop(); } while (s.turn !== G.cfg.side); }
    G.board = s.b; G.turn = s.turn; G.clock = s.clock; G.last = s.last; G.over = false; G.overMsg = ''; G.sel = null; G.steps = []; G.busy = false;
    buildPieces(); Snd.play('select'); advance();
  }
  function hint() {
    if (G.busy || G.over || !humanTurn()) return;
    if (G.sel !== null) { if (G.steps.length) buildPieces(); G.sel = null; G.steps = []; }
    const m = E.search(G.board, G.turn, { depth: 10, time: 700 });
    if (m) { G.hint = { from: m.from, to: m.path[0] }; Snd.play('select'); updateUI(); }
  }
  function endGame(winner) {
    G.over = true; G.busy = false; G.sel = null; G.steps = []; CK.clearGame();
    const c = G.cfg; let title, sub, snd;
    if (winner === 0) { title = 'Draw'; sub = '40 moves without a capture or a man moving.'; snd = 'draw'; G.overMsg = 'Draw game'; }
    else if (c.mode === 'ai') {
      if (winner === c.side) { title = 'You win! 🎉'; sub = 'Well played — the computer has no moves left.'; snd = 'win'; }
      else { title = 'Computer wins'; sub = 'You have no moves left. Try again, or pick an easier level.'; snd = 'lose'; }
      G.overMsg = title.replace(' 🎉', '');
    } else {
      title = (winner === 1 ? 'Red' : 'Black') + ' wins! 🎉'; sub = (winner === 1 ? 'Black' : 'Red') + ' has no moves left.'; snd = 'win'; G.overMsg = title.replace(' 🎉', '');
    }
    if (c.mode === 'ai') CK.recordResult(c.level, winner === 0 ? 'd' : winner === c.side ? 'w' : 'l');
    updateUI();
    const gen = G.gen;
    setTimeout(() => { if (gen === G.gen && G.over) CK.ui.showResult({ title, sub, snd }); }, 750);
  }

  /* ---------- wiring ---------- */
  $('#board').addEventListener('click', onBoard);
  $('#bUndo').onclick = undo;
  $('#bHint').onclick = hint;
  document.addEventListener('keydown', e => {
    if (!G.active || G.paused) return;
    if (e.key === 'Escape' && G.steps.length) { buildPieces(); G.sel = null; G.steps = []; updateUI(); }
  });

  return {
    start, stop, undo, hint, updateUI,
    restart: () => start(G.cfg),
    pause: v => { G.paused = v; },
    isPaused: () => G.paused,
    isActive: () => G.active && !G.over,
    hasMoves: () => G.history.length > 0
  };
})();
