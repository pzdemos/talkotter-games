// 点格棋 · 5×5 点阵 40 条边，补齐第 4 边得格并续走；格多者胜
const D = 4; // 4×4 = 16 个盒子
const H = (D + 1) * D; // 水平边 20：h[r*D+c] 连接 (r,c)-(r,c+1)，r∈0..4
const V = D * (D + 1); // 垂直边 20：v[r*(D+1)+c] 连接 (r,c)-(r+1,c)，r∈0..3

function boxFull(st, b) {
  const r = (b / D) | 0, c = b % D;
  return st.h[r * D + c] !== null
    && st.h[(r + 1) * D + c] !== null
    && st.v[r * (D + 1) + c] !== null
    && st.v[r * (D + 1) + c + 1] !== null;
}

export default {
  id: 'dots',
  create({ first = 0 } = {}) {
    return {
      h: new Array(H).fill(null), // null | seat
      v: new Array(V).fill(null),
      boxes: new Array(D * D).fill(null),
      scores: [0, 0],
      turn: first,
      over: null,
      fx: [],
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const t = p?.t, i = p?.i | 0;
    if ((t !== 'h' && t !== 'v') || i < 0) return { error: 'range' };
    const arr = t === 'h' ? st.h : st.v;
    if (i >= arr.length) return { error: 'range' };
    if (arr[i] !== null) return { error: 'taken' };
    arr[i] = seat;

    // 该边涉及的盒子（至多 2 个），检查是否补满
    let made = 0;
    let cand;
    if (t === 'h') {
      const r = (i / D) | 0, c = i % D;
      cand = [r * D + c, (r - 1) * D + c];
    } else {
      const r = (i / (D + 1)) | 0, c = i % (D + 1);
      cand = [r * D + c, r * D + c - 1];
    }
    for (const b of cand) {
      if (b < 0 || b >= D * D) continue;
      if (st.boxes[b] === null && boxFull(st, b)) {
        st.boxes[b] = seat;
        st.scores[seat]++;
        made++;
        st.fx.push({ type: 'box', b, by: seat });
      }
    }
    st.rev++;
    if (st.scores[0] + st.scores[1] === D * D) {
      const [a, b2] = st.scores;
      st.over = { winner: a === b2 ? null : (a > b2 ? 0 : 1) };
    } else if (!made) {
      st.turn = 1 - st.turn; // 得格续走，否则换人
    }
    return { ok: true };
  },
  view(st) {
    return { ...st, D };
  },
};
