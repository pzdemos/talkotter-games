import test from 'node:test';
import assert from 'node:assert/strict';
import c4 from '../server/games/connect4.mjs';

const drop = (s, seat, col) => {
  const r = c4.move(s, seat, { c: col });
  assert.ok(!r.error, `drop ${col}: ${r.error}`);
  return r;
};

test('gravity stacks and vertical four wins', () => {
  const s = c4.create();
  // 座位0 在第 0 列堆 4 子
  for (let i = 0; i < 4; i++) {
    drop(s, 0, 0);
    if (!s.over) drop(s, 1, 1);
  }
  assert.deepEqual(s.over, { winner: 0 });
  assert.equal(s.board[5][0], 1);
  assert.equal(s.board[2][0], 1);
});

test('full column rejected', () => {
  const s = c4.create();
  for (let i = 0; i < 6; i++) drop(s, i % 2, 3);
  assert.equal(c4.move(s, 0, { c: 3 }).error, 'full');
});

test('horizontal four wins', () => {
  const s = c4.create();
  drop(s, 0, 0); drop(s, 1, 0);
  drop(s, 0, 1); drop(s, 1, 0);
  drop(s, 0, 2); drop(s, 1, 0);
  drop(s, 0, 3);
  assert.deepEqual(s.over, { winner: 0 });
  assert.equal(s.winLine.length, 4);
});

test('turn enforcement', () => {
  const s = c4.create();
  assert.equal(c4.move(s, 1, { c: 0 }).error, 'turn');
});
