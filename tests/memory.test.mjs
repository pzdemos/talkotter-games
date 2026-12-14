import test from 'node:test';
import assert from 'node:assert/strict';
import mem from '../server/games/memory.mjs';

const flip = (s, seat, i) => {
  const r = mem.move(s, seat, { i });
  assert.ok(!r.error, `flip ${i}: ${r.error}`);
  return r;
};

function indexOfValue(s, v, exclude = new Set()) {
  return s.cards.findIndex((c, i) => !exclude.has(i) && c.v === v);
}

test('match grants extra turn and claims pair', () => {
  const s = mem.create();
  // 找一对
  const a = s.cards.findIndex(c => c.v === 0);
  const b = indexOfValue(s, 0, new Set([a]));
  flip(s, 0, a);
  flip(s, 0, b);
  assert.equal(s.cards[a].claimed, 0);
  assert.equal(s.turn, 0);
  assert.equal(s.claimed[0].length, 2);
});

test('mismatch schedules flip-back and passes turn', async () => {
  const s = mem.create();
  const v0 = s.cards[0].v;
  const other = s.cards.findIndex((c, i) => i > 0 && c.v !== v0);
  flip(s, 0, 0);
  flip(s, 0, other);
  assert.ok(s.pending, 'pending flip-back');
  // 未到期翻牌被拒
  assert.equal(mem.move(s, 1, { i: 3 }).error, 'wait');
  const before = s.turn;
  mem.tick(s, Date.now() + 2000);
  assert.equal(s.pending, null);
  assert.equal(s.turn, 1 - before);
});

test('view masks unopened cards', () => {
  const s = mem.create();
  const v = mem.view(s, 0);
  const known = v.cards.filter(c => c.v !== null);
  assert.equal(known.length, 0);
  // 翻开一张后再看
  mem.move(s, 0, { i: 2 });
  const v2 = mem.view(s, 0);
  assert.equal(v2.cards.filter(c => c.v !== null).length, 1);
});

test('full claim ends game with correct winner', () => {
  const s = mem.create();
  // 座位0 拿走全部配对
  for (let v = 0; v < 8; v++) {
    const a = s.cards.findIndex(c => c.claimed === null && c.v === v);
    const b = s.cards.findIndex((c, i) => i !== a && c.claimed === null && c.v === v);
    flip(s, 0, a);
    flip(s, 0, b);
  }
  assert.ok(s.over);
  assert.equal(s.over.winner, 0);
});
