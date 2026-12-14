// 滑块竞速 · 3×3 同题竞速：同一乱序，先复原者胜
// 乱序由已解状态随机走合法步生成（必然可解）
import { clamp } from '../util.mjs';

const SCRAMBLE_MOVES = 60;

export default {
  id: 'puzzle',
  create() {
    const perm = scramble(SCRAMBLE_MOVES); // perm[i] = 位置 i 上的滑块编号（0 = 空位）
    return {
      perm, // 双方同题
      progress: [0, 0], // 已归位滑块数（8 = 完成）
      moves: [0, 0],
      solvedBy: null,
      solvedAt: 0,
      startAt: Date.now(),
      over: null,
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (p?.type === 'progress') {
      const n = clamp(p.placed | 0, 0, 8);
      if (n > st.progress[seat]) st.progress[seat] = n; // 只前进不回退
      st.moves[seat] = clamp(p.moves | 0, 0, 2000);
      st.rev++;
      return { ok: true };
    }
    if (p?.type === 'solve') {
      const tiles = Array.isArray(p.tiles) ? p.tiles : [];
      if (!isSolved(tiles)) return { error: 'not-solved' };
      st.solvedBy = seat;
      st.solvedAt = Date.now();
      st.progress[seat] = 8;
      st.over = { winner: seat };
      st.rev++;
      return { ok: true };
    }
    return { error: 'bad-move' };
  },
  view(st) { return st; },
};

function isSolved(tiles) {
  if (tiles.length !== 9) return false;
  for (let i = 0; i < 8; i++) if (tiles[i] !== i + 1) return false;
  return tiles[8] === 0;
}

function scramble(n) {
  let cur = [1, 2, 3, 4, 5, 6, 7, 8, 0];
  let prevBlank = -1;
  for (let i = 0; i < n; i++) {
    const blank = cur.indexOf(0);
    const nb = neighbors(blank).filter(x => x !== prevBlank);
    const pick = nb[Math.floor(Math.random() * nb.length)];
    [cur[blank], cur[pick]] = [cur[pick], cur[blank]];
    prevBlank = blank;
  }
  if (isSolved(cur)) return scramble(n); // 走回原点的极小概率
  return cur;
}

function neighbors(i) {
  const r = (i / 3) | 0, c = i % 3;
  const out = [];
  if (r > 0) out.push(i - 3);
  if (r < 2) out.push(i + 3);
  if (c > 0) out.push(i - 1);
  if (c < 2) out.push(i + 1);
  return out;
}
