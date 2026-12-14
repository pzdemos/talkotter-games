import test from 'node:test';
import assert from 'node:assert/strict';
import gomoku from '../server/games/gomoku.mjs';
import c4 from '../server/games/connect4.mjs';
import bs, { randomFleet } from '../server/games/battleship.mjs';
import mem from '../server/games/memory.mjs';
import puzzle from '../server/games/puzzle.mjs';
import reaction from '../server/games/reaction.mjs';
import * as bot from '../server/bot.mjs';

const BOT = 1, HUMAN = 0;

test('gomoku bot completes its own five', () => {
  const s = gomoku.create({ first: BOT });
  // 座位1（AI）横向四连 + 座位0 干扰子
  const stones = [[5, 2, 2], [5, 3, 2], [5, 4, 2], [5, 5, 2], [0, 0, 1]];
  s.turn = BOT;
  for (const [r, c, m] of stones) s.board[r][c] = m;
  const mv = bot.gomokuMove(gomoku.view(s, BOT), BOT);
  assert.ok((mv.r === 5 && (mv.c === 1 || mv.c === 6)), `bot must complete five, got ${JSON.stringify(mv)}`);
  assert.ok(!gomoku.move(s, BOT, mv).error);
  assert.deepEqual(s.over, { winner: BOT });
});

test('gomoku bot blocks an open four threat', () => {
  const s = gomoku.create({ first: BOT });
  // 座位0 横向四连（两端皆空），轮到 AI 防
  const stones = [[7, 4, 1], [7, 5, 1], [7, 6, 1], [7, 7, 1], [1, 0, 2]];
  s.turn = BOT;
  for (const [r, c, m] of stones) s.board[r][c] = m;
  const mv = bot.gomokuMove(gomoku.view(s, BOT), BOT);
  const ends = [[7, 3], [7, 8]];
  assert.ok(ends.some(([r, c]) => r === mv.r && c === mv.c), `bot must block, got ${JSON.stringify(mv)}`);
});

test('connect4 bot takes an immediate win', () => {
  const s = c4.create({ first: BOT });
  // 座位1 在第 0 列堆 3 子，顶部可胜（座位0 干扰子在列 1）
  const seq = [[1, 0], [0, 1], [1, 0], [0, 1], [1, 0], [0, 1]];
  s.turn = BOT;
  for (const [seat, col] of seq) {
    let r = -1;
    for (let rr = 5; rr >= 0; rr--) if (s.board[rr][col] === 0) { r = rr; break; }
    s.board[r][col] = seat + 1;
  }
  const mv = bot.connect4Move(c4.view(s, BOT), BOT);
  assert.equal(mv.c, 0);
});

test('connect4 bot blocks an immediate horizontal threat', () => {
  const s = c4.create({ first: BOT });
  // 座位0 在第 0-2 列各 1 子（同行 r=5），若拿到第 3 列即横四 → AI 必须抢
  for (let c = 0; c < 3; c++) s.board[5][c] = 1;
  s.turn = BOT;
  const mv = bot.connect4Move(c4.view(s, BOT), BOT);
  assert.equal(mv.c, 3, `bot must block col 3, got ${mv.c}`);
});

test('battleship bot sinks a full fleet fairly (only reads its own shots)', () => {
  const s = bs.create();
  const f = (rows) => rows.map(({ id, r, c, dir }) => ({ id, r, c, dir }));
  const basic = () => f([
    { id: 0, r: 0, c: 0, dir: 0 }, { id: 1, r: 1, c: 0, dir: 0 },
    { id: 2, r: 2, c: 0, dir: 0 }, { id: 3, r: 3, c: 0, dir: 0 }, { id: 4, r: 4, c: 0, dir: 0 },
  ]);
  bs.move(s, 0, { type: 'place', ships: basic() });
  bs.move(s, 1, { type: 'place', ships: basic() });
  s.turn = BOT;
  let guard = 0;
  while (!s.over && guard++ < 120) {
    const v = bs.view(s, BOT);
    const mv = bot.battleshipMove(v, BOT);
    assert.equal(v.shots[1][mv.r][mv.c], 0, 'bot must only fire unshot cells');
    const r = bs.move(s, BOT, mv);
    assert.ok(!r.error, `move rejected: ${r.error}`);
    if (r.result === 'miss') s.turn = BOT; // 测试里让 AI 连打，纯测击沉能力
  }
  assert.ok(s.over, `should sink fleet, guard=${guard}`);
  assert.equal(s.over.winner, BOT);
});

test('battleship placement: bot uses randomFleet that validates', () => {
  const s = bs.create();
  const f = randomFleet();
  const r = bs.move(s, BOT, { type: 'place', ships: f });
  assert.ok(!r.error, `randomFleet must be legal: ${r.error}`);
});

test('memory bot flips known pair when available', () => {
  const s = mem.create({ first: BOT });
  const memState = { known: new Map() };
  // 借真实对局把两张相同值的牌暴露给 AI 记忆
  const a = s.cards.findIndex(c => c.v === 0);
  const b = s.cards.findIndex((c, i) => i !== a && c.v === 0);
  s.flip = [a]; // 翻开第一张
  const view = mem.view(s, BOT);
  const i1 = bot.memoryFlip(view, BOT, memState);
  void i1;
  // 直接把两张都喂进记忆（模拟都翻开过），并收起第一张
  memState.known.set(0, new Set([a, b]));
  s.flip = [];
  const view2 = mem.view(s, BOT);
  const pick = bot.memoryFlip(view2, BOT, memState);
  assert.ok(pick === a || pick === b, `bot should flip a known pair card, got ${pick}`);
});

test('memory bot never claims a masked card value', () => {
  const s = mem.create({ first: BOT });
  const memState = { known: new Map() };
  const v = mem.view(s, BOT);
  for (let k = 0; k < 20; k++) {
    const i = bot.memoryFlip(v, BOT, memState);
    assert.ok(i >= 0 && i < 16);
    assert.equal(v.cards[i].claimed, null);
  }
});

test('puzzle bot plan solves the board', () => {
  const s = puzzle.create();
  const mem = {};
  assert.ok(bot.puzzlePlan(puzzle.view(s, BOT), mem) !== null, 'plan built');
  let last = null, steps = 0;
  while (steps++ < 40) {
    last = bot.puzzleStep(puzzle.view(s, BOT), mem);
    if (!last || last.type === 'solve') break;
  }
  assert.equal(last.type, 'solve');
  assert.deepEqual(last.tiles, [1, 2, 3, 4, 5, 6, 7, 8, 0]);
});

test('reaction bot plan: tap with human-like rt, guarded once', () => {
  const s = reaction.create();
  const mem = {};
  // 推进到 go
  let guard = 0;
  while (s.phase !== 'go' && guard++ < 50) {
    if (!reaction.tick(s, s.phase === 'idle' ? s.armedAt + 10 : s.goAt + 50)) break;
  }
  assert.equal(s.phase, 'go');
  const plan = bot.reactionPlan(reaction.view(s, BOT), mem);
  assert.ok(plan, 'plan exists');
  assert.equal(plan.payload.type, 'tap');
  if (s.kind === 'light') {
    assert.ok(plan.payload.t >= 160 && plan.payload.t <= 600, `rt plausible: ${plan.payload.t}`);
  }
  // 同一 phase 再问 → null（守卫）
  assert.equal(bot.reactionPlan(reaction.view(s, BOT), mem), null);
});

test('drawguess is excluded from bot support', () => {
  assert.equal(bot.supports('drawguess'), false);
  assert.equal(bot.supports('gomoku'), true);
});
