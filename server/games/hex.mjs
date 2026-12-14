// 六贯棋 Hex · 9×9 菱形格；座0 连上下、座1 连左右，先连通者胜（无平局）
const N = 9;
// 菱形六邻（正方格坐标下的 Axial 邻接）
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, -1]];

function connected(board, mark) {
  const startCells = [], target = (i) => (mark === 1 ? ((i / N) | 0) === N - 1 : i % N === N - 1);
  for (let i = 0; i < N * N; i++) {
    if (board[i] !== mark) continue;
    if (mark === 1 ? ((i / N) | 0) === 0 : i % N === 0) startCells.push(i);
  }
  const seen = new Set(startCells);
  const q = [...startCells];
  while (q.length) {
    const i = q.shift();
    if (target(i)) return true;
    const r = (i / N) | 0, c = i % N;
    for (const [dr, dc] of DIRS) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
      const j = rr * N + cc;
      if (board[j] === mark && !seen.has(j)) { seen.add(j); q.push(j); }
    }
  }
  return false;
}

export default {
  id: 'hex',
  create({ first = 0 } = {}) {
    return { board: new Array(N * N).fill(0), turn: first, over: null, fx: [], rev: 0 };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const i = p?.i | 0;
    if (i < 0 || i >= N * N) return { error: 'range' };
    if (st.board[i] !== 0) return { error: 'taken' };
    const mark = seat + 1;
    st.board[i] = mark;
    st.fx.push({ type: 'place', i, by: seat });
    st.turn = 1 - st.turn;
    st.rev++;
    if (connected(st.board, mark)) st.over = { winner: seat, line: winPath(st.board, mark) };
    return { ok: true };
  },
  view(st) {
    return { ...st };
  },
};

// 胜利连通路径（BFS 回溯，供客户端描金线）
function winPath(board, mark) {
  const parent = new Map();
  const startCells = [];
  for (let i = 0; i < N * N; i++) {
    if (board[i] === mark && (mark === 1 ? ((i / N) | 0) === 0 : i % N === 0)) startCells.push(i);
  }
  const q = [...startCells];
  const seen = new Set(startCells);
  let goal = -1;
  while (q.length && goal < 0) {
    const i = q.shift();
    const r = (i / N) | 0, c = i % N;
    if (mark === 1 ? r === N - 1 : c === N - 1) { goal = i; break; }
    for (const [dr, dc] of DIRS) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
      const j = rr * N + cc;
      if (board[j] === mark && !seen.has(j)) { seen.add(j); parent.set(j, i); q.push(j); }
    }
  }
  if (goal < 0) return [];
  const path = [];
  for (let i = goal; i !== undefined; i = parent.get(i)) path.push(i);
  return path;
}
