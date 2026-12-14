// 黑白棋 · 8×8 夹击翻转；无合法着自动停步（fx 通知），双方皆停或盘满收官
const N = 8;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function flipsFor(board, r, c, mark) {
  if (board[r * N + c] !== 0) return null;
  const foe = 3 - mark;
  const out = [];
  for (const [dr, dc] of DIRS) {
    const line = [];
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < N && cc >= 0 && cc < N && board[rr * N + cc] === foe) {
      line.push(rr * N + cc);
      rr += dr; cc += dc;
    }
    if (line.length && rr >= 0 && rr < N && cc >= 0 && cc < N && board[rr * N + cc] === mark) out.push(...line);
  }
  return out.length ? out : null;
}

function hasMove(board, mark) {
  for (let i = 0; i < N * N; i++) {
    if (board[i] !== 0) continue;
    if (flipsFor(board, (i / N) | 0, i % N, mark)) return true;
  }
  return false;
}

function finish(st) {
  let a = 0, b = 0;
  for (const v of st.board) { if (v === 1) a++; else if (v === 2) b++; }
  st.over = { winner: a === b ? null : (a > b ? 0 : 1) };
}

export default {
  id: 'reversi',
  create({ first = 0 } = {}) {
    const board = new Array(N * N).fill(0);
    board[3 * N + 3] = 2; board[3 * N + 4] = 1;
    board[4 * N + 3] = 1; board[4 * N + 4] = 2;
    return { board, turn: first, over: null, fx: [], rev: 0 };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const mark = seat + 1;
    const i = p?.i | 0;
    if (i < 0 || i >= N * N) return { error: 'range' };
    const flips = flipsFor(st.board, (i / N) | 0, i % N, mark);
    if (!flips) return { error: 'illegal' };
    st.board[i] = mark;
    for (const f of flips) st.board[f] = mark;
    st.fx.push({ type: 'place', i, flips, by: seat });
    st.turn = 1 - st.turn;
    st.rev++;
    this.autoAdvance(st);
    return { ok: true };
  },
  // 新玩家无合法着则自动停步并通知；两人都停 / 盘满 → 收官
  autoAdvance(st) {
    let guard = 0;
    while (!st.over && guard++ < 3) {
      if (st.board.every(v => v !== 0)) { finish(st); return; }
      if (hasMove(st.board, st.turn + 1)) return;
      st.fx.push({ type: 'pass', seat: st.turn });
      st.turn = 1 - st.turn;
      st.rev++;
      if (!hasMove(st.board, st.turn + 1)) { finish(st); return; }
    }
  },
  view(st) {
    let a = 0, b = 0;
    for (const v of st.board) { if (v === 1) a++; else if (v === 2) b++; }
    return { ...st, counts: [a, b] };
  },
};
