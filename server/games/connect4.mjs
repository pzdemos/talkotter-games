// 四子连线 · 7×6，重力落子，四连即胜
const COLS = 7, ROWS = 6;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

export default {
  id: 'connect4',
  create({ first = 0 } = {}) {
    return {
      board: Array.from({ length: ROWS }, () => Array(COLS).fill(0)), // board[r][c]，r=0 顶层
      turn: first,
      last: null, // {r,c,seat}
      winLine: null,
      moves: 0,
      over: null,
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const c = p?.c | 0;
    if (c < 0 || c >= COLS) return { error: 'range' };
    let r = -1;
    for (let rr = ROWS - 1; rr >= 0; rr--) {
      if (st.board[rr][c] === 0) { r = rr; break; }
    }
    if (r < 0) return { error: 'full' };
    const mark = seat + 1;
    st.board[r][c] = mark;
    st.last = { r, c, seat };
    st.moves++;
    const line = winLineAt(st.board, r, c, mark);
    if (line) {
      st.winLine = line;
      st.over = { winner: seat };
    } else if (st.moves === ROWS * COLS) {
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
      while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && b[rr][cc] === mark) {
        cells.push([rr, cc]);
        rr += dr * s; cc += dc * s;
      }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}
