import test from 'node:test';
import assert from 'node:assert/strict';
import uttt from '../server/games/uttt.mjs';

const mv = (s, seat, b, c) => {
  const r = uttt.move(s, seat, { b, c });
  assert.ok(!r.error, `uttt ${b}/${c} seat${seat}: ${r.error}`);
  return r;
};

test('active board follows opponent cell', () => {
  const s = uttt.create();
  mv(s, 0, 4, 0);
  assert.equal(s.active, 0);
  assert.equal(uttt.move(s, 1, { b: 5, c: 0 }).error, 'board-locked');
  mv(s, 1, 0, 4);
  assert.equal(s.active, 4);
});

test('finished active board frees choice', () => {
  const s = uttt.create();
  mv(s, 0, 4, 0);
  s.mini[4] = 3; // 盘4已完结
  mv(s, 1, 0, 4); // 落点送回完结盘 → active 变 null
  assert.equal(s.active, null);
  assert.ok(!uttt.move(s, 0, { b: 6, c: 0 }).error);
});

test('mini win detected on third mark', () => {
  const s = uttt.create();
  s.active = null;
  s.boards[3] = [1, 1, 0, 0, 0, 0, 0, 0, 0];
  mv(s, 0, 3, 2);
  assert.equal(s.mini[3], 1);
});

test('global win completes line and sets winLine', () => {
  const s = uttt.create();
  s.active = null;
  s.mini = [1, 1, 0, 0, 0, 0, 0, 0, 0];
  s.boards[2] = [1, 1, 0, 0, 0, 0, 0, 0, 0];
  mv(s, 0, 2, 2);
  assert.deepEqual(s.over, { winner: 0 });
  assert.deepEqual(s.winLine, [0, 1, 2]);
});

test('full mini board becomes draw cell 3', () => {
  const s = uttt.create();
  s.active = null;
  s.boards[2] = [1, 2, 1, 1, 2, 2, 2, 1, 0];
  mv(s, 0, 2, 8);
  assert.equal(s.mini[2], 3);
});

test('all minis done without line = draw', () => {
  const s = uttt.create();
  s.active = null;
  s.mini = [1, 1, 2, 2, 0, 1, 1, 2, 2];
  s.boards[4] = [1, 2, 1, 1, 2, 2, 2, 1, 0];
  mv(s, 0, 4, 8);
  assert.ok(s.over);
  assert.equal(s.over.winner, null);
});
