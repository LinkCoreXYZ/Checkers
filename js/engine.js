/* Engine: rules, move generation and computer player (no DOM access) */
window.CK = window.CK || {};

CK.engine = (() => {
  'use strict';
  // board: Int8Array(64). 1 red man, 2 red king, -1 black man, -2 black king. Red moves up (toward row 0).
  const WIN = 100000, INF = 1e9, KD = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const sgn = v => v > 0 ? 1 : -1;
  const dirsFor = (p, k) => k ? KD : (p === 1 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]);

  function newBoard() {
    const b = new Int8Array(64);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++)
      if ((r + c) % 2 === 1) { if (r < 3) b[r * 8 + c] = -1; else if (r > 4) b[r * 8 + c] = 1; }
    return b;
  }

  function dfs(b, p, from, k, r, c, path, taken, out) {
    let found = false;
    for (const [dr, dc] of dirsFor(p, k)) {
      const lr = r + 2 * dr, lc = c + 2 * dc;
      if (lr < 0 || lr > 7 || lc < 0 || lc > 7) continue;
      const mi = (r + dr) * 8 + c + dc, li = lr * 8 + lc, mv = b[mi];
      if (!mv || sgn(mv) === p || taken.includes(mi) || b[li] !== 0) continue;
      found = true;
      const np = path.concat(li), nt = taken.concat(mi);
      if (!k && (p === 1 ? lr === 0 : lr === 7)) out.push({ from, path: np, taken: nt }); // crowning ends the turn
      else dfs(b, p, from, k, lr, lc, np, nt, out);
    }
    if (!found && path.length) out.push({ from, path, taken });
  }

  function genMoves(b, p) {
    const out = [];
    for (let i = 0; i < 64; i++) {
      const v = b[i]; if (!v || sgn(v) !== p) continue;
      b[i] = 0; dfs(b, p, i, Math.abs(v) === 2, i >> 3, i & 7, [], [], out); b[i] = v;
    }
    if (out.length) return out; // captures are mandatory
    for (let i = 0; i < 64; i++) {
      const v = b[i]; if (!v || sgn(v) !== p) continue;
      const r = i >> 3, c = i & 7;
      for (const [dr, dc] of dirsFor(p, Math.abs(v) === 2)) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
        const ni = nr * 8 + nc;
        if (b[ni] === 0) out.push({ from: i, path: [ni], taken: [] });
      }
    }
    return out;
  }

  function apply(b, m) {
    const nb = b.slice(), v = nb[m.from]; nb[m.from] = 0;
    for (const t of m.taken) nb[t] = 0;
    const to = m.path[m.path.length - 1], r = to >> 3;
    nb[to] = (v === 1 && r === 0) ? 2 : (v === -1 && r === 7) ? -2 : v;
    return nb;
  }

  function evaluate(b) {
    let s = 0;
    for (let i = 0; i < 64; i++) {
      const v = b[i]; if (!v) continue;
      const r = i >> 3, c = i & 7, a = Math.abs(v), p = v > 0 ? 1 : -1;
      let x = a === 2 ? 170 : 100;
      x += (7 - Math.abs(c - 3.5) - Math.abs(r - 3.5)) * (a === 2 ? 3 : 2);
      if (a === 1) { x += (p === 1 ? 7 - r : r) * 5; if (p === 1 ? r === 7 : r === 0) x += 8; }
      s += p * x;
    }
    return s;
  }

  let deadline = 0, nodes = 0;
  const TIMEOUT = {};
  function nega(b, p, d, alpha, beta, ply) {
    if ((++nodes & 511) === 0 && Date.now() > deadline) throw TIMEOUT;
    const mv = genMoves(b, p);
    if (!mv.length) return -(WIN - ply);
    if (d <= 0 && !(mv[0].taken.length && ply < 26)) return p * evaluate(b);
    let best = -INF;
    for (const m of mv) {
      const s = -nega(apply(b, m), -p, d - 1, -beta, -alpha, ply + 1);
      if (s > best) { best = s; if (s > alpha) { alpha = s; if (alpha >= beta) break; } }
    }
    return best;
  }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function search(b, p, o) {
    const moves = shuffle(genMoves(b, p));
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];
    deadline = Date.now() + o.time; nodes = 0;
    let best = moves[0], scored = null;
    for (let d = 1; d <= o.depth; d++) {
      try {
        let alpha = -INF, cur = [], cb = null;
        for (const m of moves) {
          const s = -nega(apply(b, m), -p, d - 1, -INF, o.exact ? INF : -alpha, 1);
          cur.push({ m, s });
          if (s > alpha) { alpha = s; cb = m; }
        }
        best = cb; scored = cur;
        moves.splice(moves.indexOf(cb), 1); moves.unshift(cb);
        if (alpha > WIN - 200 || alpha < -WIN + 200) break;
      } catch (e) { if (e !== TIMEOUT) throw e; break; }
    }
    if (o.noise && scored) {
      if (Math.random() < .12) return moves[Math.random() * moves.length | 0];
      const top = Math.max(...scored.map(x => x.s)), ok = scored.filter(x => x.s >= top - o.noise);
      return ok[Math.random() * ok.length | 0].m;
    }
    return best;
  }

  const LEVELS = {
    easy: { depth: 2, time: 300, exact: true, noise: 70 },
    medium: { depth: 5, time: 600 },
    hard: { depth: 14, time: 1300 }
  };
  return { newBoard, genMoves, apply, search, evaluate, LEVELS, sgn };
})();
