// 24 点对决 · 4 张牌凑 24，先解者得分，先到 3 分胜；45 秒无人解出自动换题
// 表单：steps = [{a, op, b}×3]，a/b 为 '0'-'3'（原始牌索引）或 'r0'-'r2'（第 k 步结果引用）
import { shuffle } from '../util.mjs';

const WIN_SCORE = 3, ROUND_MS = 45_000;
const OPS = ['+', '-', '*', '/'];

// 递归求解：返回 steps（全局编号：第 d 深度的合并结果存 r{d}）或 null。纯函数，AI 复用。
export function solve24(nums) {
  const rec = (d, vals, refs) => {
    if (vals.length === 1) return Math.abs(vals[0] - 24) < 1e-6 ? [] : null;
    const slot = 'r' + d;
    for (let i = 0; i < vals.length; i++) {
      for (let j = 0; j < vals.length; j++) {
        if (i === j) continue;
        for (const op of OPS) {
          if (op === '-' && vals[j] > vals[i]) continue; // 归一化，减法只枚举一个方向
          if (op === '/' && vals[j] === 0) continue;
          const nv = op === '+' ? vals[i] + vals[j]
            : op === '-' ? vals[i] - vals[j]
            : op === '*' ? vals[i] * vals[j]
            : vals[i] / vals[j];
          const sub = rec(d + 1, [...vals.filter((_, k) => k !== i && k !== j), nv],
            [...refs.filter((_, k) => k !== i && k !== j), slot]);
          if (sub) return [{ a: refs[i], op, b: refs[j] }, ...sub];
        }
      }
    }
    return null;
  };
  return rec(0, nums.map(v => +v), nums.map((_, i) => String(i)));
}

// 服务端验证 + 求值（结构化求值，不碰 eval）
export function evalSteps(nums, steps) {
  if (!Array.isArray(steps) || steps.length !== 3) return { ok: false };
  const used = [false, false, false, false];
  const produced = [null, null, null];
  const consumed = new Set();
  const resolve = (x) => {
    const s = String(x);
    if (/^\d$/.test(s)) {
      const i = +s;
      if (i < 0 || i > 3 || used[i]) return null;
      used[i] = true;
      return +nums[i];
    }
    const m = s.match(/^r([0-2])$/);
    if (!m) return null;
    const k = +m[1];
    if (produced[k] === null || consumed.has(k)) return null;
    consumed.add(k);
    return produced[k];
  };
  let val = null;
  for (let s = 0; s < 3; s++) {
    const { a, op, b } = steps[s] || {};
    if (!OPS.includes(op)) return { ok: false };
    const va = resolve(a);
    if (va === null) return { ok: false };
    const vb = resolve(b);
    if (vb === null) return { ok: false };
    val = op === '+' ? va + vb : op === '-' ? va - vb : op === '*' ? va * vb : (vb === 0 ? NaN : va / vb);
    produced[s] = val;
  }
  if (!used.every(Boolean)) return { ok: false };
  return { ok: Math.abs(val - 24) < 1e-6, val };
}

export default {
  id: 'twentyfour',
  create() {
    return {
      ...deal(),
      scores: [0, 0],
      round: 1,
      deadline: Date.now() + ROUND_MS,
      solvedBy: null,
      over: null,
      fx: [],
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (st.solvedBy !== null) return { error: 'wait' };
    const r = evalSteps(st.nums, p?.steps);
    if (!r.ok) return { error: 'bad-expr' };
    st.solvedBy = seat;
    st.lastSolved = { by: seat, round: st.round }; // 供 UI 展示（发新牌后仍保留）
    st.scores[seat]++;
    st.fx.push({ type: 'solved', by: seat, steps: p.steps });
    if (st.scores[seat] >= WIN_SCORE) {
      st.over = { winner: seat };
    } else {
      Object.assign(st, deal());
      st.round++;
      st.solvedBy = null;
      st.deadline = Date.now() + ROUND_MS;
    }
    st.rev++;
    return { ok: true };
  },
  tick(st, now) {
    if (st.over || st.solvedBy !== null) return false;
    if (now < st.deadline) return false;
    Object.assign(st, deal());
    st.round++;
    st.deadline = now + ROUND_MS;
    st.fx.push({ type: 'stale', round: st.round });
    st.rev++;
    return true;
  },
  view(st) {
    return { ...st };
  },
};

function deal(rand = Math.random) {
  for (let tries = 0; tries < 200; tries++) {
    const nums = Array.from({ length: 4 }, () => 1 + Math.floor(rand() * 13));
    if (solve24(nums)) return { nums };
  }
  return { nums: [1, 2, 3, 4] };
}
