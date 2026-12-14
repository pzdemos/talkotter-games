import test from 'node:test';
import assert from 'node:assert/strict';
import echo from '../server/games/echo.mjs';

test('wrong tap loses instantly', () => {
  const s = echo.create();
  const wrong = (s.seq[0] + 1) % 4;
  const r = echo.move(s, 0, { type: 'tap', i: wrong });
  assert.ok(!r.error);
  assert.ok(s.over);
  assert.equal(s.over.winner, 1);
});

test('full recall moves to extend, add passes turn and grows sequence', () => {
  const s = echo.create();
  s.seq = [1, 2];
  s.progress = 0;
  echo.move(s, 0, { type: 'tap', i: 1 });
  echo.move(s, 0, { type: 'tap', i: 2 });
  assert.equal(s.phase, 'extend');
  assert.ok(echo.move(s, 0, { type: 'tap', i: 0 }).error, 'no tap during extend');
  echo.move(s, 0, { type: 'add', v: 3 });
  assert.equal(s.seq.length, 3);
  assert.equal(s.turn, 1);
  assert.equal(s.progress, 0);
  assert.equal(s.phase, 'recall');
});

test('out-of-turn moves rejected', () => {
  const s = echo.create();
  assert.ok(echo.move(s, 1, { type: 'tap', i: s.seq[0] }).error, 'not your turn');
});

test('sequence length 22 ends in a draw', () => {
  const s = echo.create();
  s.seq = Array.from({ length: 21 }, () => 0);
  s.progress = 21;
  s.phase = 'extend';
  echo.move(s, 0, { type: 'add', v: 0 });
  assert.ok(s.over);
  assert.equal(s.over.winner, null);
});

test('view carries sequence and limits', () => {
  const s = echo.create();
  const v = echo.view(s, 1);
  assert.ok(Array.isArray(v.seq));
  assert.equal(v.maxLen, 22);
  assert.equal(v.colors, 4);
});
