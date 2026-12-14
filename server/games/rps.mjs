// 猜拳天梯 · 同步出拳，收齐两手才揭晓（服务端天然防偷看）；先 3 分胜；手势历史全公开
const WIN_SCORE = 3;

export default {
  id: 'rps',
  create({ first = 0 } = {}) {
    void first;
    return {
      scores: [0, 0],
      round: 1,
      hands: [null, null], // 本轮两手；null=未出
      history: [], // {hands:[a,b], winner: seat|null}
      over: null,
      fx: [],
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    const hand = p?.hand | 0;
    if (hand < 0 || hand > 2) return { error: 'range' };
    if (st.hands[seat] !== null) return { error: 'already' };
    st.hands[seat] = hand;
    st.rev++;
    if (st.hands[0] === null || st.hands[1] === null) return { ok: true };

    // 收齐 → 揭晓
    const [a, b] = st.hands;
    const winner = a === b ? null : ((a - b + 3) % 3 === 1 ? 0 : 1);
    st.history.push({ hands: [a, b], winner });
    st.fx.push({ type: 'reveal', hands: [a, b], winner });
    if (winner !== null) st.scores[winner]++;
    st.hands = [null, null];
    st.round++;
    if (st.scores[0] >= WIN_SCORE || st.scores[1] >= WIN_SCORE) {
      st.over = { winner: st.scores[0] >= WIN_SCORE ? 0 : 1 };
    }
    return { ok: true };
  },
  view(st, seat) {
    // 未收齐前只露自己那手（对手手绝不出现在任何座位视角）
    const hands = st.hands[0] !== null && st.hands[1] !== null
      ? st.hands
      : st.hands.map((h, s) => (s === seat ? h : null));
    return { ...st, hands };
  },
};
