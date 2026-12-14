import test from 'node:test';
import assert from 'node:assert/strict';
import checkers from '../server/games/checkers.mjs';

const N = 8;
const move = (s, seat, from, to) => {
  const r = checkers.move(s, seat, { from, to });
  assert.ok(!r.error, `${from}->${to}: ${r.error}`);
  return r;
};
const idx = (r, c) => r * N + c;

test('initial layout: 12 pieces each, only on dark squares', () => {
  const s = checkers.create();
  let red = 0, black = 0;
  for (let i = 0; i < 64; i++) {
    const v = s.board[i];
    if (v === 1 || v === 3) red++;
    if (v === 2 || v === 4) black++;
    assert.equal((r => (r + (i % N)) % 2)((i / N) | 0) === 1 || v === 0, true);
  }
  assert.equal(red, 12);
  assert.equal(black, 12);
});

test('basic slide works, backward slide rejected for men', () => {
  const s = checkers.create();
  move(s, 0, idx(5, 2), idx(4, 3)); // 红兵前进
  assert.equal(s.turn, 1);
  assert.ok(checkers.move(s, 1, idx(2, 3), idx(3, 2)).error, 'black man cannot move backward');
  move(s, 1, idx(2, 3), idx(3, 4));
  assert.equal(s.turn, 0);
});

test('capture is mandatory', () => {
  const s = checkers.create();
  // 红兵 (4,3)，黑兵 (3,4)，(2,5) 空 → 红必吃
  s.board = new Array(64).fill(0);
  s.board[idx(4, 3)] = 1;
  s.board[idx(3, 4)] = 2;
  s.turn = 0;
  assert.ok(checkers.move(s, 0, idx(4, 3), idx(3, 4) * 0 + idx(3, 2)).error, 'slide forbidden when capture exists');
  move(s, 0, idx(4, 3), idx(2, 5));
  assert.equal(s.board[idx(3, 4)], 0, 'captured piece removed');
  assert.equal(s.turn, 1);
});

test('multi-jump must continue with the same piece', () => {
  const s = checkers.create();
  s.board = new Array(64).fill(0);
  s.board[idx(5, 2)] = 1;
  s.board[idx(4, 3)] = 2;
  s.board[idx(2, 3)] = 2; // 与 (4,3) 不同列制造连续跳：(5,2)x(4,3)->(3,4)，再 x(2,3)? (3,4) 的跳需要 (2,5) 邻黑。改放 (2,5)。
  s.board[idx(2, 3)] = 0;
  s.board[idx(2, 5)] = 2;
  s.turn = 0;
  move(s, 0, idx(5, 2), idx(3, 4)); // 第一跳吃 (4,3)
  assert.equal(s.mustCont, idx(3, 4), 'must continue');
  assert.equal(s.turn, 0, 'still red turn');
  // 别的子不能动（也只有一个子）
  move(s, 0, idx(3, 4), idx(1, 6)); // 第二跳吃 (2,5)
  assert.equal(s.board[idx(2, 5)], 0);
  assert.equal(s.mustCont, null, 'no more eats → turn passes');
  assert.equal(s.turn, 1);
});

test('coronation at far row stops multi-jump', () => {
  const s = checkers.create();
  s.board = new Array(64).fill(0);
  s.board[idx(2, 3)] = 1; // 红兵还差两步到底
  s.board[idx(1, 4)] = 2;
  s.turn = 0;
  move(s, 0, idx(2, 3), idx(0, 5)); // 跳吃并升王
  assert.equal(s.board[idx(0, 5)], 3, 'crowned');
  assert.equal(s.mustCont, null);
  assert.equal(s.turn, 1);
});

test('player with no legal moves loses', () => {
  const s = checkers.create();
  s.board = new Array(64).fill(0);
  s.board[idx(0, 1)] = 2; // 黑兵在顶角，三个可落点全被红堵
  s.board[idx(1, 0)] = 1;
  s.board[idx(1, 2)] = 1;
  s.board[idx(2, 3)] = 1; // 堆 (1,2) 的跳落点
  s.turn = 0;
  const legal = checkers.movesFor(s, 1);
  assert.equal(legal.eats.length + legal.slides.length, 0, 'black stuck');
  // 红走一步后换黑 → 无着判负
  s.board[idx(5, 4)] = 1;
  move(s, 0, idx(5, 4), idx(4, 5));
  assert.ok(s.over, 'black stuck loses');
  assert.equal(s.over.winner, 0);
});

test('80 idle half-moves end in a draw (anti-stall rule)', () => {
  const s = checkers.create();
  s.board = new Array(64).fill(0);
  s.board[idx(3, 2)] = 3; // 红王
  s.board[idx(4, 5)] = 4; // 黑王，互不接触
  s.turn = 0;
  s.idle = 79;
  // 一手普通滑步（无吃无升王）→ idle 80 → 和局
  move(s, 0, idx(3, 2), idx(2, 3));
  assert.ok(s.over, 'stalled game drawn');
  assert.equal(s.over.winner, null);
});

test('capture resets idle counter', () => {
  const s = checkers.create();
  s.board = new Array(64).fill(0);
  s.board[idx(4, 3)] = 1;
  s.board[idx(3, 4)] = 2;
  s.board[idx(6, 5)] = 2;
  s.turn = 0;
  s.idle = 79;
  move(s, 0, idx(4, 3), idx(2, 5)); // 吃子 → idle 归零，不终局
  assert.equal(s.idle, 0);
  assert.equal(s.over, null);
});
