// 记忆回响 · 轮流复述并延长光序；复述错即败，续写成功换人；共达 22 长为平局
// 注：seq 在复述阶段对双方可见（短时记忆游戏，客户端以逐个亮灯呈现）；
// AI 走服务端真值 + 遗忘率拟人，不做 view 掩蔽。
const COLORS = 4, MAX_LEN = 22;

export default {
  id: 'echo',
  create({ first = 0 } = {}) {
    return {
      seq: [Math.floor(Math.random() * COLORS)],
      progress: 0,
      turn: first,
      phase: 'recall', // recall 复述 | extend 续写
      over: null,
      fx: [],
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };
    if (seat !== st.turn) return { error: 'turn' };
    const type = p?.type;

    if (type === 'tap' && st.phase === 'recall') {
      const i = p?.i | 0;
      if (i < 0 || i >= COLORS) return { error: 'range' };
      if (st.seq[st.progress] !== i) {
        st.over = { winner: 1 - seat, wrong: i };
        st.fx.push({ type: 'wrong', by: seat });
        st.rev++;
        return { ok: true };
      }
      st.progress++;
      if (st.progress >= st.seq.length) {
        st.phase = 'extend'; // 复述完成 → 由同一玩家续写一色
        st.fx.push({ type: 'recalled', by: seat });
      }
      st.rev++;
      return { ok: true };
    }

    if (type === 'add' && st.phase === 'extend') {
      const v = p?.v | 0;
      if (v < 0 || v >= COLORS) return { error: 'range' };
      st.seq.push(v);
      if (st.seq.length >= MAX_LEN) {
        st.over = { winner: null }; // 两人合力到顶，平局
        st.fx.push({ type: 'summit' });
      } else {
        st.turn = 1 - st.turn;
        st.progress = 0;
        st.phase = 'recall';
      }
      st.rev++;
      return { ok: true };
    }
    return { error: 'phase' };
  },
  view(st) {
    return { ...st, colors: COLORS, maxLen: MAX_LEN };
  },
};
