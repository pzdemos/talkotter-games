import test from 'node:test';
import assert from 'node:assert/strict';
import puzzle from '../server/games/puzzle.mjs';

test('scramble is never solved and always valid permutation', () => {
  for (let k = 0; k < 100; k++) {
    const s = puzzle.create();
    const sorted = [...s.perm].sort((a, b) => a - b).join(',');
    assert.equal(sorted, '0,1,2,3,4,5,6,7,8');
    assert.notDeepEqual(s.perm, [1, 2, 3, 4, 5, 6, 7, 8, 0], 'scrambled start');
  }
});

test('progress only moves forward', () => {
  const s = puzzle.create();
  assert.ok(!puzzle.move(s, 0, { type: 'progress', placed: 3, moves: 12 }).error);
  assert.equal(s.progress[0], 3);
  puzzle.move(s, 0, { type: 'progress', placed: 1, moves: 13 });
  assert.equal(s.progress[0], 3);
});

test('fake solve rejected, real solve wins', () => {
  const s = puzzle.create();
  assert.equal(puzzle.move(s, 0, { type: 'solve', tiles: [1, 2, 3] }).error, 'not-solved');
  const r = puzzle.move(s, 0, { type: 'solve', tiles: [1, 2, 3, 4, 5, 6, 7, 8, 0] });
  assert.ok(!r.error);
  assert.deepEqual(s.over, { winner: 0 });
  assert.equal(s.progress[0], 8);
});
