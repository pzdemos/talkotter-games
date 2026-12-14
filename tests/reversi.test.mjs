import test from 'node:test';
import assert from 'node:assert/strict';
import reversi from '../server/games/reversi.mjs';

const move = (s, seat, i) => {
  const r = reversi.move(s, seat, { i });
  assert.ok(!r.error, `move ${i}: ${r.error}`);
  return r;
};

const probe = (i) => {
  const fresh = reversi.create();
  return reversi.move(fresh, 0, { i });
};

test('initial position: the four center-adjacent cells are legal, others not', () => {
  for (const i of [19, 26, 37, 44]) {
    assert.ok(probe(i).ok, `i=${i} legal`);
  }
  for (const i of [0, 27, 35, 60]) {
    assert.ok(probe(i).error, `i=${i} illegal`);
  }
});

test('placement flips bounded line', () => {
  const s = reversi.create();
  move(s, 0, 37); // (4,5) 翻转 (4,4)
  assert.equal(s.board[4 * 8 + 4], 1);
  assert.equal(s.board[37], 1);
  assert.equal(s.turn, 1);
});

test('illegal moves rejected', () => {
  const s = reversi.create();
  assert.ok(reversi.move(s, 0, 27).error, 'occupied center');
  assert.ok(reversi.move(s, 0, 0).error, 'no flip corner');
  assert.ok(reversi.move(s, 1, 19).error, 'not your turn');
});

test('board full ends game with correct winner', () => {
  const s = reversi.create();
  s.board = new Array(64).fill(1);
  s.board[0] = 0;
  s.board[1] = 2;
  s.board[63] = 2;
  s.turn = 0;
  move(s, 0, 0); // 翻转 (0,1)，此后盘满 → 收官
  assert.ok(s.over, 'board full ends game');
  assert.equal(s.over.winner, 0);
});

test('pass fx emitted when opponent has no move', () => {
  const s = reversi.create();
  // 全黑 + 一枚白 (0,1)，空位 (0,0) 与 (7,7)
  s.board = new Array(64).fill(1);
  s.board[1] = 2;
  s.board[0] = 0;
  s.board[63] = 0;
  s.turn = 0;
  move(s, 0, 0); // 翻转 (0,1) → 白 0 子，pass；黑 (7,7) 无夹击也 pass → 收官
  assert.ok(s.board[1] === 1, 'flipped');
  assert.ok(s.fx.some(f => f.type === 'pass' && f.seat === 1), 'white passed');
  assert.ok(s.over, 'both stuck ends game');
  assert.equal(s.over.winner, 0);
});

test('view exposes counts', () => {
  const s = reversi.create();
  const v = reversi.view(s, 0);
  assert.deepEqual(v.counts, [2, 2]);
});
