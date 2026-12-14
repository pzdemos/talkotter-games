import test from 'node:test';
import assert from 'node:assert/strict';
import mines from '../server/games/mines.mjs';

const N = 12;
const open = (s, seat, i) => {
  const r = mines.move(s, seat, { i, act: 'open' });
  assert.ok(!r.error, `open ${i}: ${r.error}`);
  return r;
};

test('first open is always safe and builds the board', () => {
  const s = mines.create();
  open(s, 0, 70);
  assert.ok(s.bombs, 'bombs generated');
  assert.ok(!s.bombs.has(70), 'first cell safe');
  assert.equal(s.bombs.size, 22);
});

test('flag is shared intel: place, clear, reflag', () => {
  const s = mines.create();
  mines.move(s, 0, { i: 5, act: 'flag' });
  assert.equal(s.flags[5], 0);
  mines.move(s, 1, { i: 5, act: 'flag' }); // 对手点同格 → 收旗
  assert.equal(s.flags[5], null);
  mines.move(s, 1, { i: 5, act: 'flag' });
  assert.equal(s.flags[5], 1);
});

test('hitting a bomb loses instantly', () => {
  const s = mines.create();
  s.bombs = new Set([0]); // 手工雷图，避免随机 flood 干扰
  const r = mines.move(s, 1, { i: 0, act: 'open' });
  assert.ok(!r.error);
  assert.ok(s.over, 'boom ends game');
  assert.equal(s.over.winner, 0);
  assert.equal(s.over.boom, 0);
});

test('flood fill credits opener; reaching target wins', () => {
  const s = mines.create();
  s.bombs = new Set([0, 1, 2]);
  open(s, 0, 3); // 邻雷格 n>0，不触发 flood
  assert.ok(s.revealed[3].by === 0, 'credited to opener');
  s.opened[0] = 39;
  open(s, 0, 6); // 第 40 格 → 胜
  assert.ok(s.over, 'target reached');
  assert.equal(s.over.winner, 0);
});

test('view never leaks bombs before game over', () => {
  const s = mines.create();
  s.bombs = new Set([0, 1]);
  s.revealed[70] = { n: 1, by: 0 }; // 手工开格，不触发 flood/胜利
  const v = mines.view(s, 1);
  assert.equal(v.bombs, null, 'masked');
  assert.equal(v.N, 12);
  s.over = { winner: 0, answer: [...s.bombs] };
  assert.ok(Array.isArray(mines.view(s, 0).bombs), 'revealed after over');
});
