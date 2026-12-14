// 海战棋 · 10×10，经典舰队 [5,4,3,3,2]；命中再打，全歼制胜
// shots[seat] = 打在 seat 舰盘上的炮痕（对手射入）：0 未打 / 1 miss / 2 hit
const N = 10;
const FLEET = [
  { id: 0, size: 5 }, { id: 1, size: 4 }, { id: 2, size: 3 }, { id: 3, size: 3 }, { id: 4, size: 2 },
];

export default {
  id: 'battleship',
  create({ first = 0 } = {}) {
    return {
      phase: 'placing', // placing → battle → done
      turn: first, // battle 阶段的炮手
      boards: [newBoard(), newBoard()], // boards[seat] = seat 的舰队盘
      placed: [false, false],
      shots: [blankShots(), blankShots()],
      sunk: [[false, false, false, false, false], [false, false, false, false, false]],
      lastShot: null, // {by, r, c, result:'miss'|'hit'|'sunk', shipId?}
      over: null,
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (st.phase === 'placing') {
      if (p?.type === 'place') return placeFleet(st, seat, p.ships);
      if (p?.type === 'random') return placeFleet(st, seat, randomFleet());
      return { error: 'bad-move' };
    }
    if (seat !== st.turn) return { error: 'turn' };
    const r = p?.r | 0, c = p?.c | 0;
    if (r < 0 || r >= N || c < 0 || c >= N) return { error: 'range' };

    const enemy = 1 - seat;
    if (st.shots[enemy][r][c] !== 0) return { error: 'already' };

    const hitId = shipAt(st.boards[enemy], r, c);
    let result = 'miss';
    if (hitId !== null) {
      st.shots[enemy][r][c] = 2;
      const ship = FLEET[hitId];
      const record = st.boards[enemy].ships[hitId];
      if (record.hits + 1 >= ship.size) {
        record.hits = ship.size;
        st.sunk[enemy][hitId] = true;
        result = 'sunk';
      } else {
        record.hits++;
        result = 'hit';
      }
    } else {
      st.shots[enemy][r][c] = 1;
    }
    st.lastShot = { by: seat, r, c, result, shipId: result === 'sunk' ? hitId : undefined };

    if (st.sunk[enemy].every(Boolean)) {
      st.over = { winner: seat };
    } else if (result === 'miss') {
      st.turn = enemy; // 未中换手；命中/击沉继续
    }
    st.rev++;
    return { ok: true, result };
  },
  view(st, seat) {
    // 全量状态 + 按视角重排：boards/shots 的 [0]=自己的盘，[1]=对手的盘
    // shots 不重排的话，seat1 的客户端会拿到自己盘子上的炮痕，敌方海域被错误禁用
    return { ...st, boards: [st.boards[seat], maskedBoard(st, 1 - seat)], shots: [st.shots[seat], st.shots[1 - seat]] };
  },
};

function newBoard() {
  return {
    cells: Array.from({ length: N }, () => Array(N).fill(0)),
    ships: FLEET.map(f => ({ id: f.id, size: f.size, hits: 0, cells: null })),
  };
}
function blankShots() {
  return Array.from({ length: N }, () => Array(N).fill(0));
}
function shipAt(board, r, c) {
  for (const s of board.ships) {
    if (s.cells && s.cells.some(([rr, cc]) => rr === r && cc === c)) return s.id;
  }
  return null;
}
function maskedBoard(st, enemy) {
  // 对手舰盘：舰位隐藏，仅已沉舰露出完整舰形
  return {
    cells: Array.from({ length: N }, () => Array(N).fill(0)),
    ships: FLEET.map(f => {
      const orig = st.boards[enemy].ships[f.id];
      if (st.sunk[enemy][f.id]) return { ...orig };
      return { id: f.id, size: f.size, hits: orig.hits, cells: null };
    }),
  };
}

function placeFleet(st, seat, ships) {
  if (st.placed[seat]) return { error: 'already' };
  if (!Array.isArray(ships) || ships.length !== FLEET.length) return { error: 'bad-ships' };
  const seen = new Set();
  const ids = new Set();
  const layout = [];
  for (const s of ships) {
    const { id, r, c, dir } = s ?? {};
    if (!Number.isInteger(id) || !Number.isInteger(r) || !Number.isInteger(c) || (dir !== 0 && dir !== 1)) return { error: 'bad-ships' };
    if (id < 0 || id >= FLEET.length || ids.has(id)) return { error: 'bad-ships' };
    ids.add(id);
    const cells = [];
    for (let i = 0; i < FLEET[id].size; i++) {
      const row = dir === 1 ? r + i : r;
      const col = dir === 1 ? c : c + i;
      if (row < 0 || row >= N || col < 0 || col >= N) return { error: 'off-board' };
      const key = row * N + col;
      if (seen.has(key)) return { error: 'overlap' };
      seen.add(key);
      cells.push([row, col]);
    }
    layout.push({ id, cells });
  }
  for (const { id, cells } of layout) st.boards[seat].ships[id].cells = cells;
  st.placed[seat] = true;
  if (st.placed[0] && st.placed[1]) st.phase = 'battle';
  st.rev++;
  return { ok: true };
}

export function randomFleet(rand = Math.random) {
  const taken = new Set();
  return FLEET.map(f => {
    for (;;) {
      const dir = rand() < 0.5 ? 0 : 1;
      const r = Math.floor(rand() * (dir === 1 ? N - f.size + 1 : N));
      const c = Math.floor(rand() * (dir === 0 ? N - f.size + 1 : N));
      const cells = [];
      let clash = false;
      for (let i = 0; i < f.size; i++) {
        const row = dir === 1 ? r + i : r;
        const col = dir === 1 ? c : c + i;
        const key = row * N + col;
        if (taken.has(key)) { clash = true; break; }
        cells.push(key);
      }
      if (clash) continue;
      for (const k of cells) taken.add(k);
      return { id: f.id, r, c, dir };
    }
  });
}
