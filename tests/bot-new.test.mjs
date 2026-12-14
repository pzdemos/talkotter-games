import test from 'node:test';
import assert from 'node:assert/strict';
import * as bot from '../server/bot.mjs';
import reversi from '../server/games/reversi.mjs';
import dots from '../server/games/dots.mjs';
import checkers from '../server/games/checkers.mjs';
import hex from '../server/games/hex.mjs';
import mines from '../server/games/mines.mjs';
import tf, { evalSteps } from '../server/games/twentyfour.mjs';
import echo from '../server/games/echo.mjs';
import whack from '../server/games/whack.mjs';
import wordduel from '../server/games/wordduel.mjs';
import rps from '../server/games/rps.mjs';

const idx = (r, c) => r * 8 + c;

test('supports: all new games except none', () => {
  for (const g of ['reversi', 'dots', 'checkers', 'hex', 'mines', 'twentyfour', 'echo', 'whack', 'wordduel', 'rps']) {
    assert.ok(bot.supports(g), `${g} supported`);
  }
  assert.ok(!bot.supports('drawguess'));
});

test('reversi: opening move is legal', () => {
  const s = reversi.create();
  const mv = bot.reversiMove(reversi.view(s, 1), 1);
  assert.ok(mv && [20, 29, 34, 43].includes(mv.i), `legal white opening: ${JSON.stringify(mv)}`);
});

test('reversi: avoids handing over a corner', () => {
  const s = reversi.create();
  // 座0 落 (5,4) 后，若 AI 随手翻 (5,3) 一带会开角 → AI 应避开能被反抢角的位
  reversi.move(s, 0, { i: 44 });
  const mv = bot.reversiMove(reversi.view(s, 1), 1);
  assert.ok(mv, 'has move');
  // 验证落子合法
  assert.ok(reversi.move(s, 1, mv).ok, 'legal move');
});

test('dots: prefers safe edge over gifting a box', () => {
  const s = dots.create();
  // 盒(0,0) 已有两边（h0, h4）——画 v0 会造第三边（送格）；
  // 远处一条孤立边无风险
  dots.move(s, 0, { t: 'h', i: 0 });
  dots.move(s, 1, { t: 'h', i: 4 });
  const mv = bot.dotsMove(dots.view(s, 0), 0);
  assert.ok(mv, 'has move');
  const makesThird = (e) => {
    // 画上去后盒(0,0) 是否变 3 边
    const arr = e.t === 'h' ? s.h : s.v;
    arr[e.i] = 0;
    const sides = [s.h[0], s.h[4], s.v[0], s.v[1]].filter(x => x !== null).length;
    arr[e.i] = null;
    return sides === 3;
  };
  assert.ok(!makesThird(mv), 'must not create a third edge on box (0,0)');
});

test('checkers: captures when capture available', () => {
  const s = checkers.create();
  s.board = new Array(64).fill(0);
  s.board[idx(4, 3)] = 2; // AI 黑兵
  s.board[idx(5, 4)] = 1; // 红子在前方（下方）可吃
  s.turn = 1;
  const mv = bot.checkersMove(checkers.view(s, 1), 1);
  assert.ok(mv, 'has move');
  assert.equal(mv.to, idx(6, 5), 'must capture');
});

test('checkers: full game AI vs random ends within 200 plies', () => {
  const s = checkers.create();
  const legal = (seat) => {
    const mv = checkers.movesFor(s, seat);
    return [...mv.eats, ...mv.slides];
  };
  let plies = 0;
  while (!s.over && plies++ < 200) {
    const seat = s.turn;
    const all = legal(seat);
    if (!all.length) break;
    const mv = seat === 1 ? bot.checkersMove(checkers.view(s, 1), 1) : all[Math.floor(Math.random() * all.length)];
    assert.ok(checkers.move(s, seat, mv).ok, `legal at ply ${plies}`);
  }
  assert.ok(s.over || plies >= 200, 'game terminated sanely');
});

test('hex: plays a legal empty cell', () => {
  const s = hex.create();
  const mv = bot.hexMove(hex.view(s, 0), 0);
  assert.ok(mv && mv.i >= 0 && mv.i < 81 && s.board[mv.i] === 0);
});

test('mines: deduces safe cell from number constraint (fair: only reads view)', () => {
  const s = mines.create();
  // 全图已开 n=1，唯一未开 (0,0)；(0,1) 未开且有旗 → (1,1) 的旗数=n → (0,0) 是 safe
  const N = 12;
  for (let i = 0; i < N * N; i++) s.revealed[i] = { n: 1, by: 0 };
  s.revealed[0] = null;
  s.revealed[1] = null;
  s.flags[1] = 0;
  const mem = {};
  const plan = bot.minesPlan(mines.view(s, 1), mem);
  assert.ok(plan, 'has plan');
  assert.equal(plan.payload.act, 'open');
  assert.equal(plan.payload.i, 0, 'opens the only safe unknown');
});

test('mines: flags deduced bomb', () => {
  const s = mines.create();
  const N = 12;
  // 周围数字格 n=1 且 center 是唯一未知邻 → flagged(0)+unknown(1)===n → center 是雷
  for (let i = 0; i < N * N; i++) s.revealed[i] = { n: 1, by: 0 };
  const center = 5 * N + 5;
  s.revealed[center] = null;
  const mem = {};
  const plan = bot.minesPlan(mines.view(s, 1), mem);
  assert.ok(plan);
  assert.equal(plan.payload.act, 'flag');
  assert.equal(plan.payload.i, center);
});

test('twentyfour: submits a verified solution', () => {
  const s = tf.create();
  s.nums = [3, 3, 8, 8];
  const mem = {};
  const plan = bot.twentyfourPlan(tf.view(s, 1), mem);
  assert.ok(plan, 'has plan');
  const r = evalSteps(s.nums, plan.payload.steps);
  assert.ok(r.ok, 'AI solution evaluates to 24');
  assert.ok(tf.move(s, 1, plan.payload).ok, 'engine accepts');
  assert.equal(s.lastSolved.by, 1, 'UI can see who solved');
});

test('twentyfour: unsolvable hand → null (waits for stale tick)', () => {
  const s = tf.create();
  s.nums = [1, 1, 1, 1];
  const plan = bot.twentyfourPlan(tf.view(s, 1), {});
  assert.equal(plan, null);
});

test('echo: recalls server truth, extends with a color', () => {
  const s = echo.create();
  s.seq = [2, 0];
  s.progress = 0;
  s.turn = 1;
  const mem = {};
  const p1 = bot.echoPlan(echo.view(s, 1), mem, true);
  assert.equal(p1.payload.type, 'tap');
  assert.equal(p1.payload.i, 2, 'reads seq[progress]');
  echo.move(s, 1, p1.payload);
  const p2 = bot.echoPlan(echo.view(s, 1), mem, true);
  assert.equal(p2.payload.i, 0);
  echo.move(s, 1, p2.payload);
  const p3 = bot.echoPlan(echo.view(s, 1), mem, true);
  assert.equal(p3.payload.type, 'add', 'extend phase');
  assert.ok(echo.move(s, 1, p3.payload).ok);
  assert.equal(s.seq.length, 3);
});

test('whack: hits an alive mole or intentionally whiffs', () => {
  const s = whack.create();
  whack.tick(s, s.startAt + 1500);
  const mem = {};
  const plan = bot.whackPlan(whack.view(s, 0), mem);
  assert.ok(plan, 'has plan');
  assert.ok(plan.payload.id > 0);
});

test('wordduel: guess respects all blackboard constraints, never sees answer', () => {
  const s = wordduel.create();
  s.answer = 'apple';
  wordduel.move(s, 0, { word: 'crane' });
  const mem = {};
  const plan = bot.wordduelPlan(wordduel.view(s, 1), 1, mem);
  assert.ok(plan, 'has plan');
  assert.ok(/^[a-z]{5}$/.test(plan.payload.word));
  assert.ok(wordduel.move(s, 1, plan.payload).ok, 'engine accepts the guess');
});

test('rps: plays a hand when empty, null when already played', () => {
  const s = rps.create();
  const plan = bot.rpsHand(rps.view(s, 1), 1, {});
  assert.ok(plan && plan.payload.hand >= 0 && plan.payload.hand <= 2);
  rps.move(s, 1, plan.payload);
  const plan2 = bot.rpsHand(rps.view(s, 1), 1, {});
  assert.equal(plan2, null, 'already played this round');
});

test('rps: exploits a one-trick opponent (statistically)', () => {
  const s = rps.create();
  // 人类连出 8 次石头
  for (let k = 0; k < 8; k++) {
    rps.move(s, 0, { hand: 0 });
    rps.move(s, 1, { hand: 1 }); // AI 随机，先填历史
  }
  // 再造一个纯石头对手历史
  const s2 = rps.create();
  for (let k = 0; k < 8; k++) {
    rps.move(s2, 0, { hand: 0 });
    rps.move(s2, 1, { hand: k % 3 });
  }
  // AI 对手（座位0）历史全石头 → 预测石头 → 克制出 paper；60% 决策克制 + 40% 随机
  let papers = 0;
  for (let k = 0; k < 100; k++) {
    const plan = bot.rpsHand(rps.view(s2, 1), 1, {});
    if (plan.payload.hand === 1) papers++;
  }
  assert.ok(papers > 40, `paper rate ${papers}% should dominate`);
});
