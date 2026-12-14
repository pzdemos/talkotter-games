import test from 'node:test';
import assert from 'node:assert/strict';
import gomoku from '../server/games/gomoku.mjs';

const st = () => gomoku.create();

test('horizontal five wins', () => {
  const s = st();
  let mv = 0;
  const play = (seat, r, c) => {
    const r2 = gomoku.move(s, seat, { r, c });
    assert.ok(!r2.error, `move ${r},${c}: ${r2.error}`);
    mv++;
  };
  // 座位0 横向五连，座位1 纵向干扰
  play(0, 7, 3); play(1, 0, 0);
  play(0, 7, 4); play(1, 0, 1);
  play(0, 7, 5); play(1, 0, 2);
  play(0, 7, 6); play(1, 0, 3);
  play(0, 7, 7);
  assert.deepEqual(s.over, { winner: 0 });
  assert.equal(s.winLine.length, 5);
});

test('alternating turns enforced', () => {
  const s = st();
  assert.equal(gomoku.move(s, 1, { r: 0, c: 0 }).error, 'turn');
  assert.ok(!gomoku.move(s, 0, { r: 0, c: 0 }).error);
  assert.equal(gomoku.move(s, 0, { r: 1, c: 0 }).error, 'turn');
});

test('occupied and range rejected', () => {
  const s = st();
  gomoku.move(s, 0, { r: 5, c: 5 });
  gomoku.move(s, 1, { r: 5, c: 6 });
  assert.equal(gomoku.move(s, 0, { r: 5, c: 5 }).error, 'occupied');
  assert.equal(gomoku.move(s, 0, { r: 15, c: 0 }).error, 'range');
});

test('diagonal five wins', () => {
  const s = st();
  const seq = [[0, 0, 0, 1], [1, 1, 0, 2], [2, 2, 0, 3], [3, 3, 0, 4], [4, 4, 14, 14]];
  for (const [r0, c0, r1, c1] of seq) {
    assert.ok(!gomoku.move(s, 0, { r: r0, c: c0 }).error);
    if (!s.over) assert.ok(!gomoku.move(s, 1, { r: r1, c: c1 }).error);
  }
  assert.deepEqual(s.over, { winner: 0 });
});

test('draw on full board impossible here but over blocks moves', () => {
  const s = st();
  gomoku.move(s, 0, { r: 0, c: 0 });
  s.over = { winner: 1 };
  assert.equal(gomoku.move(s, 1, { r: 7, c: 7 }).error, 'over');
});

test('rematch alternates first seat', () => {
  const a = st();
  assert.equal(a.turn, 0);
  const b = gomoku.create({ first: 1 });
  assert.equal(b.turn, 1);
});
