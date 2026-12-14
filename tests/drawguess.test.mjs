import test from 'node:test';
import assert from 'node:assert/strict';
import dg from '../server/games/drawguess.mjs';

const setup = () => {
  const s = dg.create();
  assert.equal(s.phase, 'choosing');
  assert.equal(s.options.length, 3);
  return s;
};

test('drawer picks word then draws; guesser sees no word', () => {
  const s = setup();
  const v0 = dg.view(s, 0);
  assert.ok(v0.options.length === 3);
  assert.equal(dg.view(s, 1).options, null);
  assert.ok(!dg.move(s, 0, { type: 'pick', i: 0 }).error);
  assert.equal(dg.move(s, 0, { type: 'pick', i: 0 }).error, 'bad-move'); // 已进入绘画阶段
  assert.equal(s.phase, 'drawing');
  // 猜词者偷看 → null
  assert.equal(dg.view(s, 1).word, null);
  assert.equal(dg.view(s, 0).word, s.word);
  // 笔画中继
  assert.ok(!dg.move(s, 0, { type: 'stroke', pts: [[0.1, 0.1], [0.2, 0.2]], c: 0, w: 4 }).error);
  assert.equal(s.strokes.length, 1);
  // 猜词者不能画
  assert.equal(dg.move(s, 1, { type: 'stroke', pts: [[0, 0]] }).error, 'bad-move');
});

test('exact guess scores and reveals', () => {
  const s = setup();
  dg.move(s, 0, { type: 'pick', i: 0 });
  const word = s.word;
  const r = dg.move(s, 1, { type: 'guess', text: `  ${word.toUpperCase()}!! ` });
  assert.equal(r.kind, 'correct');
  assert.equal(s.phase, 'reveal');
  assert.equal(dg.view(s, 1).word, word); // 揭晓阶段人人可见
  assert.ok(s.scores[1] >= 100);
  assert.equal(s.scores[0], 60);
});

test('close guess hints without revealing', () => {
  const s = setup();
  dg.move(s, 0, { type: 'pick', i: 0 });
  const word = s.word;
  // 构造接近词：去尾字符
  const near = word.length > 3 ? word.slice(0, -1) : word + 'x';
  const r = dg.move(s, 1, { type: 'guess', text: near });
  if (r.kind === 'close') {
    assert.ok(s.fx.some(f => f.type === 'close'));
    assert.notEqual(s.phase, 'reveal');
  } else {
    assert.equal(r.kind, 'guess');
  }
});

test('timeout path: draw expires then reveal then next round', () => {
  const s = setup();
  dg.move(s, 0, { type: 'pick', i: 0 });
  const t = Date.now() + 91_000;
  dg.tick(s, t); // drawing 超时 → reveal
  assert.equal(s.phase, 'reveal');
  assert.equal(s.solvedBy, null);
  dg.tick(s, t + 7_000); // reveal 结束 → 下一轮
  assert.equal(s.round, 1);
  assert.equal(s.drawer, 1);
  assert.equal(s.phase, 'choosing');
});

test('four rounds: mixed guess and timeout decide winner', () => {
  const s = setup();
  let guard = 0;
  while (!s.over && guard++ < 20) {
    if (s.phase === 'choosing') dg.move(s, s.drawer, { type: 'pick', i: 0 });
    else if (s.phase === 'drawing') {
      if (s.round === 0) dg.move(s, 1 - s.drawer, { type: 'guess', text: s.word }); // 首轮猜对
      dg.tick(s, s.deadline + 10);
    } else if (s.phase === 'reveal') dg.tick(s, s.deadline + 10);
  }
  assert.ok(s.over);
  assert.notEqual(s.scores[0], s.scores[1]);
});
