import test from 'node:test';
import assert from 'node:assert/strict';
import tf, { solve24, evalSteps } from '../server/games/twentyfour.mjs';

test('solve24 finds a valid solution for solvable hands', () => {
  for (let k = 0; k < 50; k++) {
    const nums = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 13));
    const steps = solve24(nums);
    if (!steps) continue; // 无解手牌允许（deal 会过滤，这里只验证有解时的正确性）
    const r = evalSteps(nums, steps);
    assert.ok(r.ok, `solve24(${nums}) → evalSteps should pass: ${JSON.stringify(steps)}`);
  }
});

test('known hands solve', () => {
  assert.ok(solve24([4, 6, 1, 2]), '4*6*1*... classic');
  assert.ok(solve24([3, 3, 8, 8]), '(8/(3-8/3)) = 24');
  assert.equal(solve24([1, 1, 1, 1]), null, 'no solution');
});

test('evalSteps rejects malformed inputs', () => {
  assert.equal(evalSteps([1, 2, 3, 4], []).ok, false, 'too few steps');
  assert.equal(evalSteps([1, 2, 3, 4], [{ a: '0', op: '+', b: '0' }, { a: 'r0', op: '+', b: '1' }, { a: 'r1', op: '+', b: '2' }]).ok, false, 'reuse same card');
  assert.equal(evalSteps([1, 2, 3, 4], [{ a: '0', op: '%', b: '1' }, { a: 'r0', op: '+', b: '2' }, { a: 'r1', op: '+', b: '3' }]).ok, false, 'bad op');
  assert.equal(evalSteps([1, 2, 3, 4], [{ a: '9', op: '+', b: '1' }, { a: 'r0', op: '+', b: '2' }, { a: 'r1', op: '+', b: '3' }]).ok, false, 'range');
});

test('correct submission scores; wrong rejected', () => {
  const s = tf.create();
  s.nums = [1, 2, 3, 4];
  // 1*2*3*4 = 24
  assert.ok(tf.move(s, 0, { steps: [{ a: '0', op: '*', b: '1' }, { a: 'r0', op: '*', b: '2' }, { a: 'r1', op: '*', b: '3' }] }).ok);
  assert.equal(s.scores[0], 1);
  assert.equal(s.round, 2, 'new hand dealt');
  assert.notDeepEqual(s.nums, [1, 2, 3, 4], 'cards changed');
});

test('tick deals new hand after deadline', () => {
  const s = tf.create();
  const old = s.nums;
  const changed = tf.tick(s, s.deadline + 10);
  assert.ok(changed);
  assert.equal(s.round, 2);
});

test('first to 3 wins', () => {
  const s = tf.create();
  s.nums = [1, 2, 3, 4];
  const win = [{ a: '0', op: '*', b: '1' }, { a: 'r0', op: '*', b: '2' }, { a: 'r1', op: '*', b: '3' }];
  for (let k = 0; k < 3; k++) {
    s.nums = [1, 2, 3, 4];
    tf.move(s, 1, { steps: win });
  }
  assert.ok(s.over);
  assert.equal(s.over.winner, 1);
});
