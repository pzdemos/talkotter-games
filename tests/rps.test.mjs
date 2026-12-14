import test from 'node:test';
import assert from 'node:assert/strict';
import rps from '../server/games/rps.mjs';

test('pending hands hidden from opponent view', () => {
  const s = rps.create();
  rps.move(s, 0, { hand: 2 });
  const v0 = rps.view(s, 0);
  const v1 = rps.view(s, 1);
  assert.equal(v0.hands[0], 2, 'own hand visible');
  assert.equal(v1.hands[0], null, 'foe hand hidden');
});

test('reveal on both hands; scoring rules correct', () => {
  const s = rps.create();
  rps.move(s, 0, { hand: 0 }); // rock
  rps.move(s, 1, { hand: 2 }); // scissors → rock wins
  assert.deepEqual(s.history[0].hands, [0, 2]);
  assert.equal(s.history[0].winner, 0);
  assert.equal(s.scores[0], 1);
  assert.deepEqual(s.hands, [null, null], 'new round');
  assert.equal(s.round, 2);
});

test('draw scores nothing but advances round', () => {
  const s = rps.create();
  rps.move(s, 0, { hand: 1 });
  rps.move(s, 1, { hand: 1 });
  assert.equal(s.history[0].winner, null);
  assert.equal(s.scores[0] + s.scores[1], 0);
  assert.equal(s.round, 2);
});

test('first to 3 wins the match', () => {
  const s = rps.create();
  for (let k = 0; k < 3; k++) {
    rps.move(s, 0, { hand: 0 });
    rps.move(s, 1, { hand: 2 });
  }
  assert.ok(s.over);
  assert.equal(s.over.winner, 0);
});

test('double submission rejected', () => {
  const s = rps.create();
  assert.ok(rps.move(s, 0, { hand: 0 }).ok);
  assert.ok(rps.move(s, 0, { hand: 1 }).error, 'already');
  assert.ok(rps.move(s, 0, { hand: 5 }).error, 'range');
});
