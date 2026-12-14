// 英式跳棋 · 8×8 暗格；强制吃子、连吃须续跳、到底线升王（升王即停）；无着可走判负
const N = 8;
// piece: 0空 1红兵(座0) 2黑兵(座1) 3红王 4黑王
const owner = (v) => (v === 1 || v === 3 ? 0 : v === 2 || v === 4 ? 1 : -1);
const isKing = (v) => v >= 3;

export function eatsFrom(board, i) {
  const v = board[i];
  const seat = owner(v), fwd = seat === 0 ? -1 : 1;
  const r = (i / N) | 0, c = i % N;
  const out = [];
  const dirs = isKing(v) ? [[fwd, -1], [fwd, 1], [-fwd, -1], [-fwd, 1]] : [[fwd, -1], [fwd, 1]];
  for (const [dr, dc] of dirs) {
    const mr = r + dr, mc = c + dc, tr = r + 2 * dr, tc = c + 2 * dc;
    if (tr < 0 || tr >= N || tc < 0 || tc >= N) continue;
    const mid = board[mr * N + mc], to = board[tr * N + tc];
    if (mid !== 0 && owner(mid) === 1 - seat && to === 0) out.push(tr * N + tc);
  }
  return out;
}

function slidesFrom(board, i) {
  const v = board[i];
  const seat = owner(v), fwd = seat === 0 ? -1 : 1;
  const r = (i / N) | 0, c = i % N;
  const out = [];
  const dirs = isKing(v) ? [[fwd, -1], [fwd, 1], [-fwd, -1], [-fwd, 1]] : [[fwd, -1], [fwd, 1]];
  for (const [dr, dc] of dirs) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
    if (board[rr * N + cc] === 0) out.push(rr * N + cc);
  }
  return out;
}

// 当前座位全部合法落点：有吃必吃（mustFrom 限连吃续跳的那颗子）
export function legalMoves(board, seat, mustFrom) {
  const eats = [], slides = [];
  for (let i = 0; i < N * N; i++) {
    if (owner(board[i]) !== seat) continue;
    if (mustFrom !== null && i !== mustFrom) continue;
    eats.push(...eatsFrom(board, i).map(to => ({ from: i, to })));
    if (!mustFrom) slides.push(...slidesFrom(board, i).map(to => ({ from: i, to })));
  }
  return eats.length ? { eats, slides: [] } : { eats: [], slides };
}

export default {
  id: 'checkers',
  create({ first = 0 } = {}) {
    const board = new Array(N * N).fill(0);
    for (let r = 0; r < 3; r++) for (let c = 0; c < N; c++) {
      if ((r + c) % 2 === 1) board[r * N + c] = 2; // 座1 黑在上
    }
    for (let r = 5; r < 8; r++) for (let c = 0; c < N; c++) {
      if ((r + c) % 2 === 1) board[r * N + c] = 1; // 座0 红在下
    }
    return { board, turn: first, mustCont: null, idle: 0, over: null, fx: [], rev: 0 };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const from = p?.from | 0, to = p?.to | 0;
    if (from < 0 || from >= N * N || to < 0 || to >= N * N) return { error: 'range' };
    if (owner(st.board[from]) !== seat) return { error: 'not-yours' };
    const legal = legalMoves(st.board, seat, st.mustCont);
    const all = [...legal.eats, ...legal.slides];
    if (!all.some(m => m.from === from && m.to === to)) return { error: 'illegal' };

    const dr = Math.abs(((to / N) | 0) - ((from / N) | 0));
    const isEat = dr === 2;
    st.board[to] = st.board[from];
    st.board[from] = 0;
    let captured = -1;
    if (isEat) {
      captured = (((from + to) / 2 / N) | 0) * N + (((from % N) + (to % N)) / 2);
      st.board[captured] = 0;
    }
    // 升王（升王即停，不再续跳）
    const landR = (to / N) | 0;
    let crowned = false;
    if (st.board[to] === 1 && landR === 0) { st.board[to] = 3; crowned = true; }
    if (st.board[to] === 2 && landR === N - 1) { st.board[to] = 4; crowned = true; }
    st.fx.push({ type: 'move', from, to, captured, crowned, by: seat });

    const keepEating = isEat && !crowned && eatsFrom(st.board, to).length > 0;
    // 防拖局：连续 80 半步无吃子且无升王 → 和局（对齐英式跳棋 40 回合规则）
    if (isEat || crowned) st.idle = 0;
    else if (!keepEating) st.idle++;
    if (st.idle >= 80) {
      st.over = { winner: null };
      return { ok: true };
    }
    if (keepEating) {
      st.mustCont = to; // 连吃：同一颗子必须继续跳
    } else {
      st.mustCont = null;
      st.turn = 1 - st.turn;
      st.rev++;
      // 新玩家无着可走（含被吃光）→ 判负
      const next = legalMoves(st.board, st.turn, null);
      if (!next.eats.length && !next.slides.length) st.over = { winner: 1 - st.turn };
    }
    return { ok: true };
  },
  movesFor(st, seat) {
    if (st.over || seat !== st.turn) return { eats: [], slides: [] };
    return legalMoves(st.board, seat, st.mustCont);
  },
  view(st) {
    return { ...st };
  },
};
