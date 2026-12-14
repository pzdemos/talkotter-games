// 扫雷对决 · 12×12 / 22 雷共享一张图竞速；踩雷即败，先安全翻满 40 格者胜
import { clamp } from '../util.mjs';

const N = 12, BOMBS = 22, TARGET = 40;
const NEI = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

// 生成雷图：safe 排除首翻格
function genBombs(safeIdx, rand = Math.random) {
  const bombs = new Set();
  while (bombs.size < BOMBS) {
    const i = Math.floor(rand() * N * N);
    if (i !== safeIdx) bombs.add(i);
  }
  return bombs;
}

function countAround(bombs, i) {
  const r = (i / N) | 0, c = i % N;
  let n = 0;
  for (const [dr, dc] of NEI) {
    const rr = r + dr, cc = c + dc;
    if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
    if (bombs.has(rr * N + cc)) n++;
  }
  return n;
}

export default {
  id: 'mines',
  create() {
    return {
      bombs: null, // 首翻后生成（首翻绝对安全）
      revealed: new Array(N * N).fill(null), // null | {n, by}（n=邻雷数，by=开格者）
      flags: new Array(N * N).fill(null), // null | seat（旗公开=情报）
      opened: [0, 0],
      over: null,
      fx: [],
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    const i = p?.i | 0;
    if (i < 0 || i >= N * N) return { error: 'range' };
    const act = p?.act || 'open';

    if (act === 'flag') {
      if (st.revealed[i]) return { error: 'revealed' };
      // 共享 toggle：任何人放旗/收旗（旗公开=情报）
      st.flags[i] = st.flags[i] !== null ? null : seat;
      st.rev++;
      return { ok: true };
    }

    if (st.revealed[i]) return { error: 'revealed' };
    if (!st.bombs) st.bombs = genBombs(i);
    if (st.bombs.has(i)) {
      st.over = { winner: 1 - seat, boom: i, answer: [...st.bombs] };
      st.fx.push({ type: 'boom', i, by: seat });
      st.rev++;
      return { ok: true };
    }
    // flood fill：0 格扩散，全部记在开格者名下（去重：同一格只开一次）
    const open = (idx) => {
      st.revealed[idx] = { n: countAround(st.bombs, idx), by: seat };
      st.opened[seat]++;
      return st.revealed[idx].n;
    };
    const q = [i];
    while (q.length) {
      const idx = q.shift();
      if (st.revealed[idx]) continue;
      const n = open(idx);
      if (n !== 0) continue;
      const r = (idx / N) | 0, c = idx % N;
      for (const [dr, dc] of NEI) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        const j = rr * N + cc;
        if (!st.revealed[j] && !st.bombs.has(j)) q.push(j);
      }
    }
    st.flags[i] = null;
    st.fx.push({ type: 'open', i, by: seat });
    st.rev++;
    if (st.opened[seat] >= TARGET) st.over = { winner: seat };
    return { ok: true };
  },
  view(st) {
    // bombs 绝不进视角（终局才揭示全图）；N/TARGET 供客户端渲染
    const { bombs, ...rest } = st;
    return { ...rest, N, TARGET, bombs: st.over ? [...bombs] : null };
  },
};

export { N, BOMBS, TARGET, NEI, countAround, clamp };
