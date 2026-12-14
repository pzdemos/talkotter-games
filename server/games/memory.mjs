// 温泉翻牌 · 4×4 = 8 对獭崽表情；配对成功继续翻，失手换人
import { shuffle } from '../util.mjs';

const PAIRS = 8;
const MISMATCH_MS = 1600;

export default {
  id: 'memory',
  create({ first = 0 } = {}) {
    const values = shuffle([...Array(PAIRS).keys(), ...Array(PAIRS).keys()]);
    return {
      cards: values.map(v => ({ v, claimed: null })), // claimed: seat | null
      flip: [], // 当前翻开的未判定牌 idx（至多 2）
      pending: null, // {pair:[a,b], until} 失手回扣
      claimed: [[], []], // 各座位收集的牌 idx
      turn: first,
      over: null,
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (st.pending) return { error: 'wait' };
    if (seat !== st.turn) return { error: 'turn' };
    const i = p?.i | 0;
    if (i < 0 || i >= st.cards.length) return { error: 'range' };
    if (st.cards[i].claimed !== null || st.flip.includes(i)) return { error: 'already' };

    st.flip.push(i);
    if (st.flip.length === 2) {
      const [a, b] = st.flip;
      if (st.cards[a].v === st.cards[b].v) {
        st.cards[a].claimed = seat;
        st.cards[b].claimed = seat;
        st.claimed[seat].push(a, b);
        st.flip = [];
        if (st.claimed[0].length + st.claimed[1].length === PAIRS * 2) {
          const p0 = st.claimed[0].length, p1 = st.claimed[1].length;
          st.over = { winner: p0 === p1 ? null : (p0 > p1 ? 0 : 1) };
        } else {
          st.turn = seat; // 配对成功，继续
        }
      } else {
        st.pending = { pair: [a, b], until: Date.now() + MISMATCH_MS };
      }
    }
    st.rev++;
    return { ok: true };
  },
  tick(st, now) {
    if (st.over || !st.pending) return false;
    if (now >= st.pending.until) {
      st.flip = [];
      st.pending = null;
      st.turn = 1 - st.turn;
      st.rev++;
      return true;
    }
    return false;
  },
  view(st, seat) {
    // 未翻开的牌值隐藏（服务端权威，防偷看 devtools）
    const open = new Set([...st.flip, ...(st.pending?.pair ?? []), ...st.claimed[0], ...st.claimed[1]]);
    return {
      ...st,
      cards: st.cards.map((c, i) => (open.has(i) ? c : { v: null, claimed: c.claimed })),
    };
  },
};
