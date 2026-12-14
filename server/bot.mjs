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
