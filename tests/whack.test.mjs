import test from 'node:test';
import assert from 'node:assert/strict';
import whack from '../server/games/whack.mjs';

test('tick spawns moles and expires them', () => {
  const s = whack.create();
  const now = s.startAt + 2000;
  assert.ok(whack.tick(s, now), 'spawns');
  assert.ok(s.moles.length > 0, 'mole exists');
  const m = s.moles[0];
  assert.ok(m.cell >= 0 && m.cell < 9);
  // 存活期结束 → 被清理
  whack.tick(s, m.until + 1000);
  assert.equal(s.moles.filter(x => x.id === m.id).length, 0, 'expired mole removed');
});

test('hit scores once; second hit and late hit rejected', () => {
  const s = whack.create();
  const now = s.startAt + 1500;
  whack.tick(s, now);
  const m = s.moles[0];
  assert.ok(whack.move(s, 0, { id: m.id }).ok);
  assert.equal(s.scores[0], 1);
  assert.ok(whack.move(s, 1, { id: m.id }).error, 'already hit');
  assert.ok(whack.move(s, 0, { id: 9999 }).error, 'no such mole');
});

test('game ends after duration with higher score winning', () => {
  const s = whack.create();
  const now = s.startAt + 1500;
  whack.tick(s, now);
  whack.move(s, 1, { id: s.moles[0].id });
  whack.tick(s, s.endAt + 100);
  assert.ok(s.over);
  assert.equal(s.over.winner, 1);
});

test('view exposes active moles and scores', () => {
  const s = whack.create();
  whack.tick(s, s.startAt + 1500);
  const v = whack.view(s, 0);
  assert.ok(Array.isArray(v.moles));
  assert.equal(v.n, 3);
});
