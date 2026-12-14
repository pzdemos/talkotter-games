// AI 水獭大脑：每个游戏的纯函数策略。
// 公平性铁律：只读 engine.view(state, botSeat)（与人类客户端同视角），
// 翻牌不偷看牌堆、海战不偷看布阵、画猜不参与（无视觉不装猜）。

const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const pickOf = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clampN = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const BOT_NAME = 'AI Otter';

export function supports(gameId) {
  return gameId !== 'drawguess';
}

// ============================================================
// 五子棋 · 棋型启发式（进攻 1.05 : 防守 1.0，带小扰动）
// ============================================================
const G_SIZE = 15;
const G_DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];
const G_PATTERNS = [
  { len: 5, open: 0, score: 10_000_000 },
  { len: 4, open: 2, score: 1_000_000 },
  { len: 4, open: 1, score: 120_000 },
  { len: 3, open: 2, score: 50_000 },
  { len: 3, open: 1, score: 6_000 },
  { len: 2, open: 2, score: 3_000 },
  { len: 2, open: 1, score: 500 },
  { len: 1, open: 2, score: 120 },
];

function gomokuLineScore(b, r, c, mark) {
  let best = 0;
  for (const [dr, dc] of G_DIRS) {
    let len = 1, open = 0;
    // 正向
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < G_SIZE && cc >= 0 && cc < G_SIZE && b[rr][cc] === mark) { len++; rr += dr; cc += dc; }
    if (rr >= 0 && rr < G_SIZE && cc >= 0 && cc < G_SIZE && b[rr][cc] === 0) open++;
    // 反向
    rr = r - dr; cc = c - dc;
    while (rr >= 0 && rr < G_SIZE && cc >= 0 && cc < G_SIZE && b[rr][cc] === mark) { len++; rr -= dr; cc -= dc; }
    if (rr >= 0 && rr < G_SIZE && cc >= 0 && cc < G_SIZE && b[rr][cc] === 0) open++;
    for (const p of G_PATTERNS) {
      if (len >= p.len && open >= p.open) { best = Math.max(best, p.score); break; }
    }
  }
  return best;
}

export function gomokuMove(view, seat) {
  const b = view.board;
  const me = seat + 1, foe = 1 - seat + 1;
  const cands = new Set();
  let any = false;
  for (let r = 0; r < G_SIZE; r++) for (let c = 0; c < G_SIZE; c++) {
    if (b[r][c] === 0) continue;
    any = true;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < G_SIZE && cc >= 0 && cc < G_SIZE && b[rr][cc] === 0) cands.add(rr * G_SIZE + cc);
    }
  }
  if (!any) return { r: 7, c: 7 };
  let best = null, bestScore = -1;
  for (const key of cands) {
    const r = (key / G_SIZE) | 0, c = key % G_SIZE;
    const s = gomokuLineScore(b, r, c, me) * 1.05 + gomokuLineScore(b, r, c, foe) + rand(0, 300);
    if (s > bestScore) { bestScore = s; best = { r, c }; }
  }
  return best;
}

// ============================================================
// 四子连线 · α-β 极大极小（深度 5）
// ============================================================
const C_COLS = 7, C_ROWS = 6;
const C_DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

function cDrop(b, c, mark) {
  for (let r = C_ROWS - 1; r >= 0; r--) {
    if (b[r][c] === 0) { b[r][c] = mark; return r; }
  }
  return -1;
}
function cWinAt(b, r, c, mark) {
  for (const [dr, dc] of C_DIRS) {
    let len = 1;
    for (const s of [1, -1]) {
      let rr = r + dr * s, cc = c + dc * s;
      while (rr >= 0 && rr < C_ROWS && cc >= 0 && cc < C_COLS && b[rr][cc] === mark) { len++; rr += dr * s; cc += dc * s; }
    }
    if (len >= 4) return true;
  }
  return false;
}
function cEval(b, me) {
  let score = 0;
  for (let r = 0; r < C_ROWS; r++) for (let c = 0; c < C_COLS; c++) {
    for (const [dr, dc] of C_DIRS) {
      const er = r + 3 * dr, ec = c + 3 * dc;
      if (er < 0 || er >= C_ROWS || ec < 0 || ec >= C_COLS) continue;
      let meN = 0, foeN = 0;
      for (let i = 0; i < 4; i++) {
        const v = b[r + i * dr][c + i * dc];
        if (v === me) meN++; else if (v !== 0) foeN++;
      }
      if (meN && foeN) continue;
      if (meN === 4) score += 100000;
      else if (meN === 3) score += 100;
      else if (meN === 2) score += 10;
      if (foeN === 4) score -= 120000;
      else if (foeN === 3) score -= 120;
      else if (foeN === 2) score -= 12;
    }
  }
  for (let r = 0; r < C_ROWS; r++) if (b[r][3] === me) score += 6;
  return score;
}
function cMinimax(b, depth, alpha, beta, me, turn) {
  // 终局检测（上一层落子后这里粗查全盘是否有人成四）
  const full = b[0].every(v => v !== 0);
  if (depth === 0 || full) return cEval(b, me);
  const maximizing = turn === me;
  let best = maximizing ? -Infinity : Infinity;
  for (let c = 0; c < C_COLS; c++) {
    if (b[0][c] !== 0) continue;
    const r = cDrop(b, c, turn);
    let val;
    // 落子即胜的快判
    if (cWinAt(b, r, c, turn)) {
      val = turn === me ? 1000000 - (5 - depth) * 1000 : -1000000 + (5 - depth) * 1000;
    } else {
      val = cMinimax(b, depth - 1, alpha, beta, me, 3 - turn);
    }
    b[r][c] = 0;
    if (maximizing) {
      best = Math.max(best, val); alpha = Math.max(alpha, val);
    } else {
      best = Math.min(best, val); beta = Math.min(beta, val);
    }
    if (beta <= alpha) break;
  }
  return best;
}
export function connect4Move(view, seat) {
  const me = seat + 1, foe = 3 - me;
  const b = view.board.map(row => row.slice());
  let bestCol = 3, bestScore = -Infinity;
  for (let c = 0; c < C_COLS; c++) {
    if (b[0][c] !== 0) continue;
    const r = cDrop(b, c, me);
    let val;
    if (cWinAt(b, r, c, me)) val = 1000000;
    else val = cMinimax(b, 4, -Infinity, Infinity, me, foe);
    b[r][c] = 0;
    val += rand(0, 4); // 平局面随机化
    if (val > bestScore) { bestScore = val; bestCol = c; }
  }
  return { c: bestCol };
}

// ============================================================
// 终极井字棋 · 加权评估
// ============================================================
const TRIADS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const CELL_BIAS = [3, 2, 3, 2, 4, 2, 3, 2, 3]; // 中心 > 角 > 边

function triadWin(cells, at, mark) {
  for (const t of TRIADS) {
    if (!t.includes(at)) continue;
    if (t.every(i => cells[i] === mark)) return t;
  }
  return null;
}
export function utttMove(view, seat) {
  const me = seat + 1, foe = 3 - me;
  const { boards, mini, active } = view;
  const legal = [];
  for (let b = 0; b < 9; b++) {
    if (mini[b] !== 0) continue;
    if (active !== null && active !== b) continue;
    for (let c = 0; c < 9; c++) if (boards[b][c] === 0) legal.push([b, c]);
  }
  let best = null, bestScore = -Infinity;
  for (const [b, c] of legal) {
    let s = CELL_BIAS[c] + rand(0, 2);
    // 赢下小盘
    const t = triadWin(boards[b], c, me);
    if (t) {
      s += 4000;
      // 该小盘胜利是否直接成全局线
      const minis = mini.map(v => (v === me ? me : 0));
      if (triadWin(minis, b, me)) s += 1_000_000;
    }
    // 阻断对手在此盘成三（若对手下 c 也成三）
    if (triadWin(boards[b], c, foe)) s += 2500;
    // 把对手送去 c 盘：评估对手在 c 盘的即时收益
    if (mini[c] === 0) {
      const threat = triadWin(boards[c], b, foe); // 对手落在我给的 b 格
      if (threat) s -= 2200;
      if (mini[c] === 0 && boards[c].every((v, i) => v !== 0 || i === b)) s -= 500; // 送满盘送和局
    } else {
      s += 600; // 送去已完结盘 = 对手任选，通常不错但也失去针对性；略加一点自由度分
    }
    if (s > bestScore) { bestScore = s; best = { b, c }; }
  }
  return best;
}

// ============================================================
// 海战棋 · 猎杀 + 奇偶扫射（只读弹着点与击沉公开信息）
// ============================================================
const BS_N = 10;
export function battleshipMove(view, seat) {
  // 布阵阶段由 rooms 层处理（randomFleet）
  const shots = view.shots[1]; // 敌方盘上的弹着点（view 已按座位重排）
  const enemyShips = view.boards[1].ships;
  const sunk = view.sunk[1 - seat] ?? view.sunk[0];
  // 未沉舰上被命中的格子 → 猎杀集
  const huntHits = [];
  for (const ship of enemyShips) {
    if (!ship.cells) continue; // 未沉不露形
    void ship;
  }
  for (let r = 0; r < BS_N; r++) for (let c = 0; c < BS_N; c++) {
    if (shots[r][c] === 2) {
      // 该命中格是否属于已沉舰
      let sunkShip = false;
      for (const ship of enemyShips) {
        if (ship.cells && ship.cells.some(([rr, cc]) => rr === r && cc === c)) { sunkShip = true; break; }
      }
      if (!sunkShip) huntHits.push([r, c]);
    }
  }
  // 猎杀：优先打命中格的未射邻居
  const neighbors = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
    .filter(([rr, cc]) => rr >= 0 && rr < BS_N && cc >= 0 && cc < BS_N && shots[rr][cc] === 0);
  if (huntHits.length) {
    for (const [r, c] of huntHits) {
      const n = neighbors(r, c);
      if (n.length) return { r: n[0][0], c: n[0][1] };
    }
  }
  // 奇偶扫射（最小舰 2 格，棋盘同色格必含其一）
  for (let r = 0; r < BS_N; r++) for (let c = 0; c < BS_N; c++) {
    if (shots[r][c] === 0 && (r + c) % 2 === 0) return { r, c };
  }
  for (let r = 0; r < BS_N; r++) for (let c = 0; c < BS_N; c++) {
    if (shots[r][c] === 0) return { r, c };
  }
  return { r: 0, c: 0 };
}

// ============================================================
// 獭崽翻翻乐 · 有遗忘的记忆体（mem 挂在 botState 上）
// ============================================================
export function memoryFlip(view, seat, mem) {
  const cards = view.cards;
  const flip = view.flip ?? [];
  const pendingPair = view.pending?.pair ?? [];
  const faceUp = new Set([...flip, ...pendingPair]);
  const avail = (i) => cards[i].claimed === null && !faceUp.has(i);

  // 记录当前可见牌面（含 pending 回扣前的信息）
  for (const i of faceUp) {
    const v = cards[i].v;
    if (v === null || v === undefined) continue;
    if (!mem.known.has(v)) mem.known.set(v, new Set());
    mem.known.get(v).add(i);
  }

  // 已知配对 → 直接翻
  for (const [v, idxs] of mem.known) {
    const live = [...idxs].filter(avail);
    if (live.length >= 2) return live[0];
  }

  // 遗忘：30% 概率忘掉一条记录
  if (Math.random() < 0.3 && mem.known.size) {
    const key = pickOf([...mem.known.keys()]);
    mem.known.delete(key);
  }

  // 翻未知牌
  const knownPos = new Set();
  for (const idxs of mem.known.values()) for (const i of idxs) knownPos.add(i);
  const unknown = [], any = [];
  for (let i = 0; i < cards.length; i++) {
    if (!avail(i)) continue;
    any.push(i);
    if (!knownPos.has(i)) unknown.push(i);
  }
  return unknown.length ? pickOf(unknown) : pickOf(any);
}

export function memorySecond(view, seat, mem, firstIdx) {
  const v = view.cards[firstIdx].v;
  if (v !== null && v !== undefined) {
    if (!mem.known.has(v)) mem.known.set(v, new Set());
    mem.known.get(v).add(firstIdx);
  }
  // 记忆里有同伴 → 大概率翻它
  if (v !== null && mem.known.has(v)) {
    const mates = [...mem.known.get(v)].filter(i => i !== firstIdx && view.cards[i].claimed === null);
    if (mates.length && Math.random() < 0.85) return mates[0];
  }
  const cards = view.cards;
  const faceUp = new Set([...(view.flip ?? []), ...(view.pending?.pair ?? [])]);
  const cand = [];
  for (let i = 0; i < cards.length; i++) {
    if (cards[i].claimed !== null || faceUp.has(i) || i === firstIdx) continue;
    cand.push(i);
  }
  return cand.length ? pickOf(cand) : firstIdx;
}

// ============================================================
// 反应对决 · 人类反应时间采样 + 偶发失误
// ============================================================
export function reactionPlan(view, mem) {
  const key = `${view.roundNo}:${view.phase}:${view.kind}`;
  if (mem.rxKey === key) return null;
  mem.rxKey = key;
  if (view.phase === 'armed' && Math.random() < 0.05) {
    return { delay: rand(250, 900), payload: { type: 'tap', t: 0 } }; // 偶尔抢拍
  }
  if (view.phase !== 'go') return null;
  const rt = clampN(rand(240, 420), 160, 600);
  if (view.kind === 'match') {
    const matching = view.lamps && view.lamps.outer === view.lamps.inner;
    if (matching) return { delay: rt, payload: { type: 'tap', t: Math.round(rt) } };
    if (Math.random() < 0.12) return { delay: rand(250, 700), payload: { type: 'tap', t: Math.round(rt) } }; // 拍错色
    const waitToMatch = Math.max(0, (view.matchAt - view.goAt)) + rt;
    return { delay: waitToMatch, payload: { type: 'tap', t: Math.round(rt) } };
  }
  return { delay: rt, payload: { type: 'tap', t: Math.round(rt) } };
}

// ============================================================
// 滑块竞速 · BFS 求解 + 拟人节奏放招
// ============================================================
const GOAL = '1,2,3,4,5,6,7,8,0';
function bfsPath(perm) {
  const start = perm.join(',');
  if (start === GOAL) return [];
  const q = [[start, []]];
  const seen = new Set([start]);
  while (q.length) {
    const [cur, path] = q.shift();
    if (cur === GOAL) return path;
    const arr = cur.split(',').map(Number);
    const b = arr.indexOf(0);
    const br = (b / 3) | 0, bc = b % 3;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = br + dr, nc = bc + dc;
      if (nr < 0 || nr > 2 || nc < 0 || nc > 2) continue;
      const n = nr * 3 + nc;
      const lst = arr.slice();
      [lst[b], lst[n]] = [lst[n], lst[b]];
      const key = lst.join(',');
      if (!seen.has(key)) { seen.add(key); q.push([key, [...path, n]]); }
    }
  }
  return null;
}
export function puzzlePlan(view, mem) {
  if (mem.pz && mem.pz.startAt === view.startAt) return null; // 计划已在执行
  const path = bfsPath(view.perm ?? []);
  if (!path) return null;
  mem.pz = { startAt: view.startAt, path, i: 0, perm: (view.perm ?? []).slice(), moves: 0 };
  return true;
}
export function puzzleStep(view, mem) {
  const pz = mem.pz;
  if (!pz || pz.i >= pz.path.length) return null;
  const pos = pz.path[pz.i++];
  const blank = pz.perm.indexOf(0);
  [pz.perm[pos], pz.perm[blank]] = [pz.perm[blank], pz.perm[pos]];
  pz.moves++;
  const placed = pz.perm.reduce((n, v, i) => (v !== 0 && v === i + 1 ? n + 1 : n), 0);
  const solved = pz.perm.join(',') === GOAL;
  if (solved) return { type: 'solve', tiles: pz.perm.slice() };
  return { type: 'progress', placed, moves: pz.moves };
}

// ============================================================
// 黑白棋 · 位置权重 + 翻转数 + 一步送角惩罚
// ============================================================
import { flipsFor as rvFlips } from './games/reversi.mjs';
import { legalMoves as ckMoves, eatsFrom as ckEats } from './games/checkers.mjs';
import { solve24 } from './games/twentyfour.mjs';
import { WORDS5 } from './games/wordduel.mjs';

const RV_W = (() => {
  const corner = 120, edge = 12, near = 4, bad = -24, x = -48, inner = 2;
  const w = new Array(64).fill(inner);
  const put = (list, v) => list.forEach(i => { w[i] = v; });
  put([0, 7, 56, 63], corner);
  put([1, 6, 8, 15, 48, 55, 57, 62], bad);       // C 位
  put([9, 14, 49, 54], x);                        // X 位
  for (let k = 2; k < 6; k++) { w[k] = edge; w[8 * k] = edge; w[8 * k + 7] = edge; w[56 + k] = edge; }
  put([10, 13, 17, 22, 25, 30, 33, 38, 41, 46, 50, 53], near);
  return w;
})();

export function reversiMove(view, seat) {
  const me = seat + 1, foe = 3 - me;
  const legal = [];
  for (let i = 0; i < 64; i++) {
    if (view.board[i] !== 0) continue;
    const f = rvFlips(view.board, (i / 8) | 0, i % 8, me);
    if (f) legal.push({ i, f });
  }
  if (!legal.length) return null;
  let best = null, bestScore = -Infinity;
  for (const { i, f } of legal) {
    let s = RV_W[i] + f.length * 6 + rand(0, 8);
    // 试落后对手能否抢角
    const b2 = view.board.slice();
    b2[i] = me;
    for (const j of f) b2[j] = me;
    for (const c of [0, 7, 56, 63]) {
      if (b2[c] === 0 && rvFlips(b2, (c / 8) | 0, c % 8, foe)) { s -= 90; break; }
    }
    if (s > bestScore) { bestScore = s; best = { i }; }
  }
  return best;
}

// ============================================================
// 点格棋 · 避免制造第 3 边盒（送格）；链长不重要时才让步
// ============================================================
export function dotsMove(view, seat) {
  const cand = [];
  const h = view.h, v = view.v;
  for (let i = 0; i < h.length; i++) if (h[i] === null) cand.push({ t: 'h', i });
  for (let i = 0; i < v.length; i++) if (v[i] === null) cand.push({ t: 'v', i });
  if (!cand.length) return null;
  const D = 4;
  const sidesOf = (b) => {
    const r = (b / D) | 0, c = b % D;
    return [
      { arr: h, i: r * D + c }, { arr: h, i: (r + 1) * D + c },
      { arr: v, i: r * (D + 1) + c }, { arr: v, i: r * (D + 1) + c + 1 },
    ];
  };
  const isDrawing = (e) => (e.arr === h ? h : v)[e.i] !== null;
  // 画完后每个「恰好 3 边」的盒 = 送给对手 1 格
  const boxCount3 = () => {
    let n = 0;
    for (let b = 0; b < D * D; b++) {
      const sides = sidesOf(b).filter(isDrawing).length;
      if (sides === 3) n++;
    }
    return n;
  };
  let best = null, bestScore = -Infinity;
  for (const e of cand) {
    // 模拟画这条边
    (e.arr === h ? view.h : view.v)[e.i] = seat;
    const gift = boxCount3();
    (e.arr === h ? view.h : view.v)[e.i] = null;
    let s = -gift * 500 + rand(0, 10);
    if (gift === 0) s += 30; // 安全边优先
    if (s > bestScore) { bestScore = s; best = e; }
  }
  return best;
}

// ============================================================
// 跳棋 · minimax 深度 4（吃子延伸不计深）
// ============================================================
const CK_ME_VAL = (v) => (v >= 3 ? 160 : 100);
const ckForward = (seat) => (seat === 0 ? -1 : 1);

function ckApply(board, from, to) {
  const v = board[from];
  board[to] = v; board[from] = 0;
  const dr = Math.abs(((to / 8) | 0) - ((from / 8) | 0));
  if (dr === 2) {
    const mid = ((((from / 8) | 0) + ((to / 8) | 0)) / 2) * 8 + (((from % 8) + (to % 8)) / 2);
    board[mid] = 0;
  }
  const landR = (to / 8) | 0;
  if (v === 1 && landR === 0) board[to] = 3;
  if (v === 2 && landR === 7) board[to] = 4;
  return dr === 2;
}

function ckEval(board, me) {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const v = board[i];
    if (!v) continue;
    const seat = v === 1 || v === 3 ? 0 : 1;
    let val = CK_ME_VAL(v);
    if (v < 3) val += (7 - Math.abs(((i / 8) | 0) - (seat === 0 ? 0 : 7))) * 2; // 前进小奖励
    s += seat === me ? val : -val;
  }
  return s;
}

function ckSearch(board, depth, alpha, beta, me, turn, mustFrom) {
  const mv = ckMoves(board, turn, mustFrom);
  const all = [...mv.eats, ...mv.slides];
  if (!all.length) return turn === me ? -50000 - depth : 50000 + depth;
  if (depth <= 0 && !mv.eats.length) return ckEval(board, me);
  let best = turn === me ? -Infinity : Infinity;
  for (const m of all) {
    const b2 = board.slice();
    const wasEat = ckApply(b2, m.from, m.to);
    const keep = wasEat && ckEats(b2, m.to).length > 0 && b2[m.to] < 3;
    const val = ckSearch(b2, keep ? depth : depth - 1, alpha, beta, me, keep ? turn : 3 - turn, keep ? m.to : null);
    if (turn === me) { best = Math.max(best, val); alpha = Math.max(alpha, val); }
    else { best = Math.min(best, val); beta = Math.min(beta, val); }
    if (beta <= alpha) break;
  }
  return best;
}

export function checkersMove(view, seat) {
  const me = seat + 1;
  const mv = ckMoves(view.board, seat, view.mustCont ?? null);
  const all = [...mv.eats, ...mv.slides];
  if (!all.length) return null;
  let best = null, bestScore = -Infinity;
  for (const m of all) {
    const b2 = view.board.slice();
    const wasEat = ckApply(b2, m.from, m.to);
    const keep = wasEat && ckEats(b2, m.to).length > 0 && b2[m.to] < 3;
    const val = ckSearch(b2, keep ? 4 : 3, -Infinity, Infinity, me, keep ? seat : 3 - seat, keep ? m.to : null) + rand(0, 3);
    if (val > bestScore) { bestScore = val; best = m; }
  }
  return best;
}

// ============================================================
// 六贯棋 · 双向 Dijkstra 最短路评估（落此格我的连通成本 / 对手成本）
// ============================================================
const HX_N = 9;
const HX_DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, 1], [1, -1]];

function hxDist(board, mark, extra) {
  // cost: 己方格 0、空格 1、敌方格 Infinity；extra 为临时视作 mark 的格
  const dist = new Array(HX_N * HX_N).fill(Infinity);
  const pq = [];
  for (let i = 0; i < HX_N * HX_N; i++) {
    if (mark === 1 ? ((i / HX_N) | 0) === 0 : i % HX_N === 0) {
      const v = board[i] === mark || i === extra ? 0 : board[i] === 0 ? 1 : Infinity;
      if (v < Infinity) { dist[i] = v; pq.push([v, i]); }
    }
  }
  const targetRow = (i) => (mark === 1 ? ((i / HX_N) | 0) === HX_N - 1 : i % HX_N === HX_N - 1);
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, i] = pq.shift();
    if (d > dist[i]) continue;
    if (targetRow(i)) return d;
    const r = (i / HX_N) | 0, c = i % HX_N;
    for (const [dr, dc] of HX_DIRS) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= HX_N || cc < 0 || cc >= HX_N) continue;
      const j = rr * HX_N + cc;
      const step = board[j] === mark || j === extra ? 0 : board[j] === 0 ? 1 : Infinity;
      if (step === Infinity) continue;
      if (d + step < dist[j]) { dist[j] = d + step; pq.push([d + step, j]); }
    }
  }
  return Infinity;
}

export function hexMove(view, seat) {
  const me = seat + 1, foe = 3 - me;
  const cands = [];
  for (let i = 0; i < HX_N * HX_N; i++) if (view.board[i] === 0) cands.push(i);
  if (!cands.length) return null;
  let best = null, bestScore = -Infinity;
  const center = (i) => 8 - (Math.abs(((i / HX_N) | 0) - 4) + Math.abs((i % HX_N) - 4));
  for (const i of cands) {
    const mine = hxDist(view.board, me, i);
    const theirs = hxDist(view.board, foe, i);
    const s = -mine * 10 - theirs * 9 + center(i) + rand(0, 6);
    if (s > bestScore) { bestScore = s; best = { i }; }
  }
  return best;
}

// ============================================================
// 扫雷对决 · 确定性推理（数字格约束）+ 边界猜测，只读 revealed/flags
// ============================================================
export function minesPlan(view, mem) {
  const N = view.N;
  const NEI = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  // 每次广播重建队列（确定性推理，已执行的动作带来的状态变化自然反映在新队列里）
  mem.q = [];
  const safes = [], bombs = [];
  for (let i = 0; i < N * N; i++) {
    const cell = view.revealed[i];
    if (!cell) continue;
    let unknown = [], flagged = 0;
    const r = (i / N) | 0, c = i % N;
    for (const [dr, dc] of NEI) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
      const j = rr * N + cc;
      if (view.flags[j] !== null) flagged++;
      else if (!view.revealed[j]) unknown.push(j);
    }
    if (flagged === cell.n && unknown.length) safes.push(...unknown);
    if (flagged + unknown.length === cell.n && unknown.length) bombs.push(...unknown);
  }
  for (const i of [...new Set(bombs)]) if (view.flags[i] === null) mem.q.push({ i, act: 'flag' });
  for (const i of [...new Set(safes)]) if (view.flags[i] === null) mem.q.push({ i, act: 'open' });
  if (!mem.q.length) {
    // 猜：优先边界未知格（邻数字，信息量高），否则任意
    const edge = [], any = [];
    for (let i = 0; i < N * N; i++) {
      if (view.revealed[i] || view.flags[i] !== null) continue;
      any.push(i);
      const r = (i / N) | 0, c = i % N;
      for (const [dr, dc] of NEI) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        if (view.revealed[rr * N + cc]) { edge.push(i); break; }
      }
    }
    const pool = edge.length ? edge : any;
    if (pool.length) mem.q.push({ i: pool[Math.floor(Math.random() * pool.length)], act: 'open' });
  }
  const next = mem.q.shift();
  if (!next) return null;
  return { delay: rand(380, 850), payload: next };
}

// ============================================================
// 24 点对决 · 求解器 + 人类解题延迟（解不出就装思考到换题）
// ============================================================
export function twentyfourPlan(view, mem) {
  const key = `${view.round}:${view.nums.join(',')}`;
  if (mem.tfKey === key) return null; // 本轮已提交或无解已决定放弃
  mem.tfKey = key;
  const steps = solve24(view.nums);
  if (!steps) return null;
  return { delay: rand(4000, 9000), payload: { steps } };
}

// ============================================================
// 记忆回响 · 服务端真值复述 + 3% 手滑（perfect 跳过手滑，供测试/困难模式）
// ============================================================
export function echoPlan(view, mem, perfect = false) {
  if (view.phase === 'recall') {
    if (mem.tapAt === view.progress && mem.seqLen === view.seq.length) return null;
    mem.tapAt = view.progress;
    mem.seqLen = view.seq.length;
    const correct = view.seq[view.progress];
    const wrong = !perfect && Math.random() < 0.03 ? (correct + 1 + Math.floor(Math.random() * 3)) % 4 : correct;
    return { delay: rand(500, 850), payload: { type: 'tap', i: wrong } };
  }
  if (view.phase === 'extend') {
    if (mem.extLen === view.seq.length) return null;
    mem.extLen = view.seq.length;
    return { delay: rand(700, 1200), payload: { type: 'add', v: Math.floor(Math.random() * 4) } };
  }
  return null;
}

// ============================================================
// 打地鼠对决 · 拟人反应 220-420ms，8% 挥空
// ============================================================
export function whackPlan(view, mem) {
  const now = Date.now();
  const alive = (view.moles || []).filter(m => m.hitBy === null && now < m.until);
  if (!alive.length) return null;
  if (mem.lastHit === alive[0].id) return null;
  mem.lastHit = alive[0].id;
  const target = Math.random() < 0.08 ? { id: 99999 } : alive[0]; // 偶发挥空
  return { delay: rand(220, 420), payload: { id: target.id } };
}

// ============================================================
// 猜词决斗 · 黑板约束过滤 + 字频打分（answer 不在视角，公平）
// ============================================================
export function wordduelPlan(view, seat, mem) {
  if (view.over) return null;
  if (view.tries[seat] >= view.maxTries) return null;
  const key = `${view.guesses.length}`;
  if (mem.wdKey === key) return null; // 本黑板已提交
  mem.wdKey = key;
  // 用全部黑板猜测过滤候选
  let cands = WORDS5;
  for (const g of view.guesses) {
    cands = cands.filter(w => consistentWith(w, g.word, g.hints));
  }
  const pool = cands.length ? cands : WORDS5;
  const best = rankByFreq(pool)[0] ?? pool[0];
  if (!best) return null;
  return { delay: rand(3000, 8000), payload: { word: best } };
}

function consistentWith(w, guess, hints) {
  // 绿位必须相等；黄位字母必须在词中且不能在该位；灰位字母计数不超
  const rest = {};
  for (let i = 0; i < 5; i++) {
    if (hints[i] === 2) { if (w[i] !== guess[i]) return false; }
    else rest[guess[i]] = (rest[guess[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (hints[i] === 2) continue;
    if (hints[i] === 1) {
      if (w[i] === guess[i]) return false;
      if (!rest[guess[i]]) return false;
      rest[guess[i]]--;
    }
  }
  return Object.values(rest).every(v => v === 0);
}

const LETTER_FREQ = [ [ 'a', 9 ], [ 'e', 10 ], [ 's', 8 ], [ 'r', 7 ], [ 'o', 7 ], [ 't', 6 ], [ 'i', 6 ], [ 'l', 6 ], [ 'n', 6 ], [ 'c', 5 ], [ 'u', 4 ], [ 'd', 4 ], [ 'y', 4 ], [ 'p', 4 ], [ 'm', 4 ], [ 'h', 4 ], [ 'g', 3 ], [ 'b', 3 ], [ 'f', 3 ], [ 'k', 2 ], [ 'w', 2 ], [ 'v', 2 ] ];
const FREQ = Object.fromEntries(LETTER_FREQ);

function rankByFreq(pool) {
  const score = (w) => [...new Set(w)].reduce((n, ch) => n + (FREQ[ch] ?? 1), 0);
  return [...pool].sort((a, b) => score(b) - score(a));
}

// ============================================================
// 猜拳天梯 · 一阶马尔可夫预测 + 克制；早期/40% 纯随机
// ============================================================
export function rpsHand(view, seat, mem) {
  const opp = 1 - seat;
  if (view.hands[seat] !== null) return null; // 已出拳
  const hist = view.history;
  if (hist.length < 3 || Math.random() < 0.4) return { delay: rand(800, 2200), payload: { hand: Math.floor(Math.random() * 3) } };
  // 统计对手上一手 → 本手的转移
  const trans = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let k = 1; k < hist.length; k++) {
    const prev = hist[k - 1].hands[opp], next = hist[k].hands[opp];
    if (prev !== null && next !== null) trans[prev][next]++;
  }
  const prev = hist[hist.length - 1].hands[opp];
  if (prev === null) return { delay: rand(800, 2200), payload: { hand: Math.floor(Math.random() * 3) } };
  const row = trans[prev];
  const total = row[0] + row[1] + row[2];
  if (!total) return { delay: rand(800, 2200), payload: { hand: Math.floor(Math.random() * 3) } };
  let pred = 0;
  for (let h = 1; h < 3; h++) if (row[h] > row[pred]) pred = h;
  // 克制 pred：pred 出什么我出 (pred+1)%3
  return { delay: rand(800, 2200), payload: { hand: (pred + 1) % 3 } };
}
