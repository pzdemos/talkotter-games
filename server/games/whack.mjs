// 打地鼠对决 · 30 秒，服务端驱动水獭冒头（双方同序列）；每只先点先得，分高者胜
const N = 3; // 3×3 洞
const DUR_MS = 30_000;
const LIFE_START = 700, LIFE_END = 460; // 冒头存活时间随赛程收窄

export default {
  id: 'whack',
  create() {
    return {
      startAt: Date.now(),
      endAt: Date.now() + DUR_MS,
      nextAt: Date.now() + 900,
      moles: [], // {id, cell, until, hitBy: null|seat}
      nextId: 1,
      scores: [0, 0],
      over: null,
      fx: [],
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    const id = p?.id | 0;
    const m = st.moles.find(x => x.id === id);
    if (!m || m.hitBy !== null) return { error: 'miss' };
    if (Date.now() > m.until) return { error: 'miss' };
    m.hitBy = seat;
    st.scores[seat]++;
    st.fx.push({ type: 'hit', id, cell: m.cell, by: seat });
    st.rev++;
    return { ok: true };
  },
  tick(st, now) {
    if (st.over) return false;
    let changed = false;
    if (now >= st.endAt) {
      const [a, b] = st.scores;
      st.over = { winner: a === b ? null : (a > b ? 0 : 1) };
      return true;
    }
    // 过期清理：未打的直接消失，被打的留 900ms 供客户端播打扁动画
    const before = st.moles.length;
    st.moles = st.moles.filter(m => m.hitBy !== null ? now < m.until + 900 : now < m.until);
    if (st.moles.length !== before) changed = true;
    // 生成
    if (now >= st.nextAt) {
      const alive = new Set(st.moles.filter(m => m.hitBy === null && now < m.until).map(m => m.cell));
      const free = [];
      for (let c = 0; c < N * N; c++) if (!alive.has(c)) free.push(c);
      const cell = free[Math.floor(Math.random() * free.length)];
      const t = (now - st.startAt) / DUR_MS;
      const life = LIFE_START + (LIFE_END - LIFE_START) * Math.min(1, t);
      st.moles.push({ id: st.nextId++, cell, until: now + life, hitBy: null });
      st.nextAt = now + 520 + Math.random() * 420;
      changed = true;
    }
    if (changed) st.rev++;
    return changed;
  },
  view(st) {
    return { ...st, n: N };
  },
};
