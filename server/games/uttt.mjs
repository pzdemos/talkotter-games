// 终极井字棋 · 9 宫格套 9 宫格，落子决定对手下一个活动盘
export default {
  id: 'uttt',
  create({ first = 0 } = {}) {
    return {
      boards: Array.from({ length: 9 }, () => Array(9).fill(0)), // 0 空 / seat+1
      mini: Array(9).fill(0), // 0 未定 / seat+1 / 3 和局
      active: null, // null = 任选
      turn: first,
      last: null, // {b,c,seat}
      winLine: null, // mini 盘连线（3 个 board idx）
      over: null,
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const b = p?.b | 0, c = p?.c | 0;
    if (b < 0 || b > 8 || c < 0 || c > 8) return { error: 'range' };
    if (st.mini[b] !== 0) return { error: 'board-done' };
    if (st.active !== null && st.active !== b) return { error: 'board-locked' };
    if (st.boards[b][c] !== 0) return { error: 'occupied' };

    const mark = seat + 1;
    st.boards[b][c] = mark;
    st.last = { b, c, seat };

    // 该小盘是否成三
    const line = triad(st.boards[b], c, mark);
    if (line) {
      st.mini[b] = mark;
      const big = triad(st.mini.map(v => (v === mark ? mark : 0)), b, mark);
      if (big) {
        st.winLine = big;
        st.over = { winner: seat };
        st.rev++;
        return { ok: true };
      }
    } else if (st.boards[b].every(v => v !== 0)) {
      st.mini[b] = 3;
    }

    // 下一个活动盘；若已完结则任选
    st.active = st.mini[c] === 0 ? c : null;
    if (st.active === null && st.mini.every(v => v !== 0)) {
      st.over = { winner: null }; // 全盘完结且未分胜负 → 和
    } else {
      st.turn = 1 - seat;
    }
    st.rev++;
    return { ok: true };
  },
  view(st) { return st; },
};

const TRIADS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

function triad(cells, at, mark) {
  for (const t of TRIADS) {
    if (!t.includes(at)) continue;
    if (t.every(i => cells[i] === mark)) return t;
  }
  return null;
}
