import test from 'node:test';
import assert from 'node:assert/strict';
import dots from '../server/games/dots.mjs';

const move = (s, seat, t, i) => {
  const r = dots.move(s, seat, { t, i });
  assert.ok(!r.error, `${t}${i}: ${r.error}`);
  return r;
};

test('claim a box grants extra turn and scores', () => {
  const s = dots.create();
  move(s, 0, 'h', 0); // 盒(0,0) 上边
  move(s, 1, 'h', 4); // 盒(0,0) 下边
  move(s, 0, 'v', 0); // 左边
  move(s, 1, 'h', 1); // 无关边
  move(s, 0, 'v', 1); // 右边 → 座0 得格
  assert.equal(s.boxes[0], 0);
  assert.equal(s.scores[0], 1);
  assert.equal(s.turn, 0, 'extra turn after claiming');
});

test('duplicate edge rejected', () => {
  const s = dots.create();
  move(s, 0, 'h', 0);
  assert.ok(dots.move(s, 1, { t: 'h', i: 0 }).error, 'taken');
});

test('all edges drawn → 16 boxes claimed, higher score wins', () => {
  const s = dots.create();
  let seat = 0, drawn = 0;
  while (!s.over && drawn < 40) {
    // 找下一条未画边（先 h 后 v）
    let t = 'h', i = s.h.findIndex(x => x === null);
    if (i < 0) { t = 'v'; i = s.v.findIndex(x => x === null); }
    if (i < 0) break;
    move(s, seat, t, i);
    seat = s.turn;
    drawn++;
  }
  assert.ok(s.over, 'all edges drawn ends game');
  assert.equal(s.scores[0] + s.scores[1], 16);
  const [a, b] = s.scores;
  assert.equal(s.over.winner, a === b ? null : (a > b ? 0 : 1), 'winner consistent with score');
});
