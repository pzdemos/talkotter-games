import test from 'node:test';
import assert from 'node:assert/strict';
import bs, { randomFleet } from '../server/games/battleship.mjs';

const SIZES = [5, 4, 3, 3, 2];
const fleet = (rows) => rows.map(({ id, r, c, dir }) => ({ id, r, c, dir }));
const basicFleet = () => fleet([
  { id: 0, r: 0, c: 0, dir: 0 },
  { id: 1, r: 1, c: 0, dir: 0 },
  { id: 2, r: 2, c: 0, dir: 0 },
  { id: 3, r: 3, c: 0, dir: 0 },
  { id: 4, r: 4, c: 0, dir: 0 },
]);
const setupBattle = () => {
  const s = bs.create();
  bs.move(s, 0, { type: 'place', ships: basicFleet() });
  bs.move(s, 1, { type: 'place', ships: basicFleet() });
  s.turn = 0;
  return s;
};

test('placement validation: overlap rejected', () => {
  const s = bs.create();
  const bad = fleet([
    { id: 0, r: 0, c: 0, dir: 0 },
    { id: 1, r: 0, c: 2, dir: 0 }, // size4 与 carrier5 在 c2-c4 重叠
    { id: 2, r: 5, c: 0, dir: 0 },
    { id: 3, r: 6, c: 0, dir: 0 },
    { id: 4, r: 7, c: 0, dir: 0 },
  ]);
  assert.equal(bs.move(s, 0, { type: 'place', ships: bad }).error, 'overlap');
});

test('placement validation: off board rejected', () => {
  const s = bs.create();
  const bad = fleet([
    { id: 0, r: 9, c: 8, dir: 0 }, // 越界
    { id: 1, r: 1, c: 0, dir: 0 },
    { id: 2, r: 2, c: 0, dir: 0 },
    { id: 3, r: 3, c: 0, dir: 0 },
    { id: 4, r: 4, c: 0, dir: 0 },
  ]);
  assert.equal(bs.move(s, 0, { type: 'place', ships: bad }).error, 'off-board');
});

test('full legal placement enters battle when both placed', () => {
  const s = bs.create();
  assert.ok(!bs.move(s, 0, { type: 'place', ships: basicFleet() }).error);
  assert.equal(s.phase, 'placing');
  assert.ok(!bs.move(s, 1, { type: 'place', ships: basicFleet() }).error);
  assert.equal(s.phase, 'battle');
});

test('hit → shoot again; miss → pass turn', () => {
  const s = setupBattle();
  assert.equal(bs.move(s, 0, { r: 0, c: 0 }).result, 'hit');
  assert.equal(s.turn, 0);
  assert.equal(bs.move(s, 0, { r: 9, c: 9 }).result, 'miss');
  assert.equal(s.turn, 1);
});

test('sinking whole fleet wins', () => {
  const s = setupBattle();
  for (let shipRow = 0; shipRow < 5; shipRow++) {
    for (let i = 0; i < SIZES[shipRow]; i++) {
      if (s.over) break;
      const r = bs.move(s, 0, { r: shipRow, c: i });
      assert.ok(['hit', 'sunk'].includes(r.result), `expected hit/sunk, got ${r.result}`);
    }
    if (s.over) break;
  }
  assert.ok(s.over, 'game should be over');
  assert.equal(s.over.winner, 0);
});

test('masked view hides unsunk ships', () => {
  const s = setupBattle();
  const v0 = bs.view(s, 0);
  assert.ok(v0.boards[0].ships[0].cells, 'own fleet visible');
  assert.equal(v0.boards[1].ships[0].cells, null, 'enemy fleet hidden');
  for (let i = 0; i < 3; i++) bs.move(s, 0, { r: 2, c: i });
  const v0b = bs.view(s, 0);
  assert.ok(v0b.boards[1].ships[2].cells, 'sunk ship revealed');
});

test('randomFleet never overlaps and fits board', () => {
  for (let k = 0; k < 200; k++) {
    const f = randomFleet();
    const seen = new Set();
    for (const { id, r, c, dir } of f) {
      const size = SIZES[id];
      for (let i = 0; i < size; i++) {
        const row = dir === 1 ? r + i : r;
        const col = dir === 1 ? c : c + i;
        assert.ok(row < 10 && col < 10, `out of board: ${row},${col}`);
        assert.ok(!seen.has(`${row},${col}`), 'overlap in random fleet');
        seen.add(`${row},${col}`);
      }
    }
  }
});

test('view remaps shots per seat: [own, enemy]', () => {
  const s = bs.create();
  const f = fleet([
    { id: 0, r: 0, c: 0, dir: 0 },
    { id: 1, r: 1, c: 0, dir: 0 },
    { id: 2, r: 2, c: 0, dir: 0 },
    { id: 3, r: 3, c: 0, dir: 0 },
    { id: 4, r: 4, c: 0, dir: 0 },
  ]);
  bs.move(s, 0, { type: 'place', ships: f });
  bs.move(s, 1, { type: 'place', ships: f });
  s.turn = 0;
  bs.move(s, 0, { r: 9, c: 9 }); // A 打 B 盘 (9,9) miss
  const v0 = bs.view(s, 0);
  assert.equal(v0.shots[0][9][9], 0, 'own board untouched');
  assert.equal(v0.shots[1][9][9], 1, 'enemy board has my miss');
  const v1 = bs.view(s, 1);
  assert.equal(v1.shots[0][9][9], 1, 'my board carries incoming miss');
  assert.equal(v1.shots[1][9][9], 0, 'enemy board shows no marks of mine');
});
