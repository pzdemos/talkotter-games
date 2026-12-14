// 反应对决 · 抢五：亮灯抢拍 + 对色速判交替
// light：暗板等待，亮灯（go）后抢拍，抢拍判负
// match：外环色固定，内环色在 matchAt 时刻翻转为同色，亮灯后见同色即拍；拍错色判负
import { clamp } from '../util.mjs';

const TARGET = 5; // 先赢 5 回合
const MAX_ROUNDS = 9;
const ARM_MIN = 1200, ARM_MAX = 3600; // 等待亮灯随机时长
const GO_WINDOW = 1400; // 亮灯后响应窗
const T_MIN = 80, T_MAX = 1000; // 上报反应时可信区间
const ROUND_GAP = 1800; // 回合间隔（展示上回合结果）

export default {
  id: 'reaction',
  create() {
    const st = {
      kind: null,
      phase: 'idle', // idle → armed → go → done
      armedAt: 0,
      goAt: 0,
      lamps: null, // match 回合 {outer, inner}
      matchAt: 0, // inner 翻转为同色的时刻
      scores: [0, 0],
      round: 0,
      roundNo: 1,
      lastRound: null, // {winner|null, foul?, void?, times?, kind}
      reports: [null, null],
      over: null,
      rev: 0,
    };
    st.armedAt = Date.now() + 800;
    return st;
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (p?.type !== 'tap') return { error: 'bad-move' };
    const now = Date.now();
    if (st.phase === 'armed') {
      return finishRound(st, 1 - seat, { foul: seat }); // 抢拍
    }
    if (st.phase === 'go') {
      if (now - st.goAt > GO_WINDOW) return { error: 'late' };
      const t = clamp(Math.round(p.t | 0), T_MIN, T_MAX);
      if (st.kind === 'match' && !colorMatches(st)) {
        return finishRound(st, 1 - seat, { foul: seat, times: [t] }); // 拍错色
      }
      st.reports[seat] = t;
      if (st.reports[0] !== null && st.reports[1] !== null) {
        return finishRound(st, st.reports[0] <= st.reports[1] ? 0 : 1, { times: [st.reports[0], st.reports[1]] });
      }
      st.rev++;
      return { ok: true };
    }
    return { error: 'bad-phase' };
  },
  tick(st, now) {
    if (st.over) return false;
    if (st.phase === 'idle' && now >= st.armedAt) {
      armNext(st, now);
      return true;
    }
    if (st.phase === 'armed' && now >= st.goAt) {
      st.phase = 'go';
      st.reports = [null, null];
      st.rev++;
      return true;
    }
    if (st.phase === 'go' && st.kind === 'match' && !colorMatches(st) && now >= st.matchAt) {
      st.lamps.inner = st.lamps.outer; // 同色瞬间
      st.rev++;
      return true;
    }
    if (st.phase === 'go' && now >= st.goAt + GO_WINDOW) {
      st.lastRound = { winner: null, void: true, kind: st.kind };
      return advance(st, now); // 无人响应：作废
    }
    return false;
  },
  view(st) { return st; },
};

function colorMatches(st) {
  return st.lamps && st.lamps.outer === st.lamps.inner;
}

function armNext(st, now) {
  st.roundNo = st.round + 1;
  st.kind = st.round % 2 === 0 ? 'light' : 'match';
  st.lamps = null;
  st.phase = 'armed';
  st.armedAt = now;
  st.goAt = now + ARM_MIN + Math.floor(Math.random() * (ARM_MAX - ARM_MIN));
  st.reports = [null, null];
  st.lastRound = null;
  if (st.kind === 'match') {
    const outer = Math.floor(Math.random() * 4);
    const inner = (outer + 1 + Math.floor(Math.random() * 3)) % 4; // 起始必异色
    st.lamps = { outer, inner };
    st.matchAt = st.goAt + 200 + Math.floor(Math.random() * (GO_WINDOW - 600));
  }
  st.rev++;
}

function finishRound(st, winner, extra = {}) {
  if (winner !== null && winner !== undefined) st.scores[winner]++;
  st.lastRound = { winner: winner ?? null, kind: st.kind, ...extra };
  return advance(st, Date.now());
}

function advance(st, now) {
  st.round++;
  if (st.scores[0] >= TARGET || st.scores[1] >= TARGET || st.round >= MAX_ROUNDS) {
    st.over = { winner: st.scores[0] === st.scores[1] ? null : (st.scores[0] > st.scores[1] ? 0 : 1) };
    st.phase = 'done';
    st.rev++;
    return { ok: true };
  }
  st.phase = 'idle';
  st.armedAt = now + ROUND_GAP;
  st.rev++;
  return { ok: true };
}
