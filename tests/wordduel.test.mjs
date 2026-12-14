import test from 'node:test';
import assert from 'node:assert/strict';
import wordduel, { scoreGuess, WORDS5 } from '../server/games/wordduel.mjs';

test('word list integrity: 5 letters, no dups, includes otter', () => {
  assert.ok(WORDS5.length >= 200);
  assert.ok(WORDS5.every(w => /^[a-z]{5}$/.test(w)), 'all 5-letter');
  assert.equal(new Set(WORDS5).size, WORDS5.length, 'no duplicates');
  assert.ok(WORDS5.includes('otter'));
});

test('scoreGuess coloring rules (incl. duplicate letters)', () => {
  assert.deepEqual(scoreGuess('crane', 'crane'), [2, 2, 2, 2, 2]);
  // answer speed：eerie → e 只配额 2（无绿）→ [黄,黄,灰,灰,灰]
  assert.deepEqual(scoreGuess('eerie', 'speed'), [1, 1, 0, 0, 0]);
  // answer apple：paper → p 黄（非绿位配额 1）、a 黄、p 绿、e 黄、r 灰
  assert.deepEqual(scoreGuess('paper', 'apple'), [1, 1, 2, 1, 0]);
});

test('guess flow: valid word accepted, hints recorded', () => {
  const s = wordduel.create();
  s.answer = 'otter';
  const r = wordduel.move(s, 0, { word: 'water' });
  assert.ok(!r.error, `guess: ${r.error}`);
  assert.equal(s.tries[0], 1);
  assert.deepEqual(s.guesses[0].hints, scoreGuess('water', 'otter'));
});

test('invalid words rejected', () => {
  const s = wordduel.create();
  assert.ok(wordduel.move(s, 0, { word: 'zzzzz' }).error, 'not in list');
  assert.ok(wordduel.move(s, 0, { word: 'abc' }).error, 'bad length');
  assert.ok(wordduel.move(s, 0, { word: 'OTTER!!' }).error, 'not in list (punct)');
});

test('correct guess wins immediately', () => {
  const s = wordduel.create();
  s.answer = 'otter';
  wordduel.move(s, 1, { word: 'otter' });
  assert.ok(s.over);
  assert.equal(s.over.winner, 1);
});

test('both exhausted → draw', () => {
  const s = wordduel.create();
  s.answer = 'otter';
  for (let k = 0; k < 8; k++) {
    wordduel.move(s, 0, { word: 'crane' });
    if (!s.over) wordduel.move(s, 1, { word: 'crane' });
  }
  assert.ok(s.over);
  assert.equal(s.over.winner, null);
});

test('view never leaks the answer', () => {
  const s = wordduel.create();
  const v = wordduel.view(s, 0);
  assert.equal(v.answer, undefined);
  assert.equal(v.maxTries, 8);
});
