// 五子棋 · 15×15，自由规则（五连即胜），座位 0 先手
const N = 15;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

export default {
  id: 'gomoku',
  create({ first = 0 } = {}) {
    return {
      board: Array.from({ length: N }, () => Array(N).fill(0)),
      turn: first,
      last: null, // {r,c,seat}
      winLine: null, // [[r,c]x5] 胜利连线高亮
      moves: 0,
      over: null,
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const r = p?.r | 0, c = p?.c | 0;
    if (r < 0 || r >= N || c < 0 || c >= N) return { error: 'range' };
    if (st.board[r][c] !== 0) return { error: 'occupied' };
    const mark = seat + 1;
    st.board[r][c] = mark;
    st.last = { r, c, seat };
    st.moves++;
    const line = winLineAt(st.board, r, c, mark);
    if (line) {
      st.winLine = line;
      st.over = { winner: seat };
    } else if (st.moves === N * N) {
      st.over = { winner: null };
    } else {
      st.turn = 1 - seat;
    }
    st.rev++;
    return { ok: true };
  },
  view(st) { return st; },
};

function winLineAt(b, r, c, mark) {
  for (const [dr, dc] of DIRS) {
    const cells = [[r, c]];
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = c + dc * s;
      while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr][cc] === mark) {
        cells.push([rr, cc]);
        rr += dr * s; cc += dc * s;
      }
    }
    if (cells.length >= 5) return cells;
  }
  return null;
}
