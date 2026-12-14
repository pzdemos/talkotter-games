import test from 'node:test';
import assert from 'node:assert/strict';
import hex from '../server/games/hex.mjs';

const move = (s, seat, i) => {
  const r = hex.move(s, seat, { i });
  assert.ok(!r.error, `move ${i}: ${r.error}`);
  return r;
};

test('occupied cell rejected', () => {
  const s = hex.create();
  move(s, 0, 40);
  assert.ok(hex.move(s, 1, { i: 40 }).error, 'taken');
  const fresh = hex.create();
  assert.ok(hex.move(fresh, 0, { i: 999 }).error, 'range');
});

test('seat 0 wins by connecting top to bottom', () => {
  const s = hex.create({ first: 0 });
  const N = 9;
  // 座0 铺直列 c=4，座1 每轮垫一个无关空格
  for (let r = 0; r < 9 && !s.over; r++) {
    move(s, 0, r * N + 4);
    if (!s.over) {
      const junk = s.board.findIndex((v, j) => v === 0 && j % N !== 4);
      if (junk >= 0) move(s, 1, junk);
    }
  }
  assert.ok(s.over, 'game over');
  assert.equal(s.over.winner, 0, 'seat 0 (vertical) wins');
  assert.ok(s.over.line.length >= 9, 'win path provided');
});

test('seat 1 wins by connecting left to right', () => {
  const s = hex.create({ first: 1 });
  const N = 9;
  // 座1 先手铺 row 4 整行，座0 每轮垫一个无关空格
  for (let c = 0; c < 9 && !s.over; c++) {
    move(s, 1, 4 * N + c);
    if (!s.over) {
      const junk = s.board.findIndex((v, j) => v === 0 && ((j / N) | 0) !== 4);
      if (junk >= 0) move(s, 0, junk);
    }
  }
  assert.ok(s.over, 'game over');
  assert.equal(s.over.winner, 1, 'seat 1 (horizontal) wins');
});
