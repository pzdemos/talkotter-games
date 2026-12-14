import test from 'node:test';
import assert from 'node:assert/strict';
import react from '../server/games/reaction.mjs';

const toArmed = (s) => {
  for (let i = 0; i < 10; i++) if (!react.tick(s, s.phase === 'idle' ? s.armedAt + 10 : Date.now())) break;
  assert.equal(s.phase, 'armed');
};
const toGo = (s) => {
  toArmed(s);
  for (let i = 0; i < 10; i++) if (!react.tick(s, s.goAt + 50)) break;
  assert.equal(s.phase, 'go');
};
// 打完一个完整回合（双方同拍，座位0 快 10ms）
const playRound = (s) => {
  toGo(s);
  react.move(s, 0, { type: 'tap', t: 200 });
  react.move(s, 1, { type: 'tap', t: 210 });
};

test('early tap = foul, opponent scores', () => {
  const s = react.create();
  toArmed(s);
  assert.equal(s.phase, 'armed');
  react.move(s, 0, { type: 'tap', t: 100 });
  assert.equal(s.lastRound.winner, 1);
  assert.equal(s.lastRound.foul, 0);
  assert.equal(s.scores[1], 1);
});

test('go phase: both report, faster wins', () => {
  const s = react.create();
  toGo(s);
  react.move(s, 0, { type: 'tap', t: 220 });
  assert.equal(s.scores.reduce((a, b) => a + b, 0), 0);
  react.move(s, 1, { type: 'tap', t: 180 });
  assert.equal(s.lastRound.winner, 1);
  assert.deepEqual(s.lastRound.times, [220, 180]);
});

test('match round: inner flips to match at matchAt; wrong tap is a foul', () => {
  const s = react.create();
  playRound(s); // round0 = light
  toArmed(s);
  assert.equal(s.kind, 'match');
  assert.notEqual(s.lamps.outer, s.lamps.inner, 'starts mismatched');
  toGo(s);
  react.tick(s, s.goAt + 50); // 确认在 go，且 matchAt 未到
  if (s.lamps.outer !== s.lamps.inner) {
    react.move(s, 0, { type: 'tap', t: 120 });
    assert.equal(s.lastRound.foul, 0);
    assert.equal(s.lastRound.winner, 1);
  } else {
    // matchAt 已过 → 同色可拍
    const r = react.move(s, 0, { type: 'tap', t: 120 });
    assert.ok(!r.error);
    assert.equal(s.scores[0], 1);
  }
});

test('no response in window voids the round', () => {
  const s = react.create();
  toArmed(s);
  for (let i = 0; i < 10; i++) if (!react.tick(s, s.goAt + 2000)) break;
  assert.equal(s.lastRound.void, true);
  assert.equal(s.round, 1);
});

test('first to five wins the match', () => {
  const s = react.create();
  let guard = 0;
  while (!s.over && guard++ < 40) {
    if (s.phase === 'idle') react.tick(s, s.armedAt + 10);
    else if (s.phase === 'armed') react.tick(s, s.goAt + 50);
    else if (s.phase === 'go') {
      react.move(s, 0, { type: 'tap', t: 200 });
      react.move(s, 1, { type: 'tap', t: 300 });
    } else break;
  }
  assert.ok(s.over, 'match ends');
  assert.equal(s.scores[0], 5);
});
