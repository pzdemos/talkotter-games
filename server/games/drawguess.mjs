// 心画心语 · 你画我猜：各画 2 轮共 4 轮，词三选一，限时 90s
// 笔画全程服务端中继；猜词精确匹配得分，接近给提示不泄底
import { shuffle, levenshtein, normalizeGuess, clamp } from '../util.mjs';
import { WORDS, CATEGORIES } from '../words.mjs';

const CHOICE_MS = 12_000; // 选词限时
const DRAW_MS = 90_000; // 绘画限时
const REVEAL_MS = 6_000; // 揭晓停顿
const ROUNDS = 4; // 每人 2 轮
const GUESSER_BASE = 100;
const GUESSER_TIME_BONUS = 50; // 剩余秒数比例折算
const DRAWER_REWARD = 60;
const STROKES_MAX = 600;

export default {
  id: 'drawguess',
  create() {
    return {
      phase: 'choosing', // choosing → drawing → reveal → (next | done)
      round: 0, // 0..ROUNDS-1
      drawer: 0,
      options: pickWords(), // 3 个词
      word: null, // 仅画者可见（view 裁剪）
      category: null,
      strokes: [], // {pts:[[x,y]..], c:色idx, w:线宽, e:擦除}
      guesses: [], // {seat, text, kind:'guess'|'close'|'correct', t}
      deadline: Date.now() + CHOICE_MS,
      scores: [0, 0],
      solvedBy: null,
      solvedAt: 0,
      fx: [], // 一次性广播效果（接近提示等）
      over: null,
      rev: 0,
    };
  },
  move(st, seat, p) {
    if (st.over) return { error: 'over' };

    if (st.phase === 'choosing' && seat === st.drawer && p?.type === 'pick') {
      const w = st.options[p.i | 0];
      if (!w) return { error: 'range' };
      st.word = w.w;
      st.category = w.cat;
      st.phase = 'drawing';
      st.deadline = Date.now() + DRAW_MS;
      st.rev++;
      return { ok: true };
    }

    if (st.phase === 'drawing' && seat === st.drawer && p?.type === 'stroke') {
      if (st.strokes.length >= STROKES_MAX) return { error: 'too-many' };
      const pts = Array.isArray(p.pts) ? p.pts : [];
      if (!pts.length) return { error: 'bad-stroke' };
      st.strokes.push({
        pts: pts.slice(0, 400).map(([x, y]) => [clamp(+x || 0, 0, 1), clamp(+y || 0, 0, 1)]),
        c: clamp(p.c | 0, 0, 9),
        w: clamp(p.w | 0, 1, 40),
        e: p.e ? 1 : 0,
      });
      st.rev++;
      return { ok: true };
    }
    if (st.phase === 'drawing' && seat === st.drawer && p?.type === 'undo') {
      st.strokes.pop();
      st.rev++;
      return { ok: true };
    }
    if (st.phase === 'drawing' && seat === st.drawer && p?.type === 'clear') {
      st.strokes = [];
      st.rev++;
      return { ok: true };
    }

    if (st.phase === 'drawing' && seat !== st.drawer && p?.type === 'guess') {
      const raw = String(p.text ?? '').slice(0, 40);
      if (!raw) return { error: 'empty' };
      const g = normalizeGuess(raw);
      const target = normalizeGuess(st.word);
      let kind = 'guess';
      if (g === target) kind = 'correct';
      else if (g && (target.includes(g) || levenshtein(g, target) <= 2)) kind = 'close';
      st.guesses.push({ seat, text: raw, kind, t: Date.now() });
      if (kind === 'correct') {
        st.solvedBy = seat;
        st.solvedAt = Date.now();
        const remain = Math.max(0, st.deadline - st.solvedAt);
        st.scores[seat] += GUESSER_BASE + Math.round(GUESSER_TIME_BONUS * (remain / DRAW_MS));
        st.scores[st.drawer] += DRAWER_REWARD;
        st.phase = 'reveal';
        st.deadline = st.solvedAt + REVEAL_MS;
      } else if (kind === 'close') {
        st.fx.push({ type: 'close', seat });
      }
      st.rev++;
      return { ok: true, kind };
    }

    return { error: 'bad-move' };
  },
  tick(st, now) {
    if (st.over) return false;
    if (st.fx.length) { st.fx = []; return true; } // fx 已随上次广播带出
    if (st.phase === 'choosing' && now >= st.deadline) {
      st.word = st.options[0].w;
      st.category = st.options[0].cat;
      st.phase = 'drawing';
      st.deadline = now + DRAW_MS;
      st.rev++;
      return true;
    }
    if (st.phase === 'drawing' && now >= st.deadline) {
      st.phase = 'reveal';
      st.solvedBy = null; // 超时未猜出
      st.deadline = now + REVEAL_MS;
      st.rev++;
      return true;
    }
    if (st.phase === 'reveal' && now >= st.deadline) {
      st.round++;
      if (st.round >= ROUNDS) {
        st.over = { winner: st.scores[0] === st.scores[1] ? null : (st.scores[0] > st.scores[1] ? 0 : 1) };
      } else {
        st.drawer = st.round % 2;
        st.phase = 'choosing';
        st.options = pickWords();
        st.word = null;
        st.category = null;
        st.strokes = [];
        st.guesses = [];
        st.solvedBy = null;
        st.deadline = now + CHOICE_MS;
      }
      st.rev++;
      return true;
    }
    return false;
  },
  view(st, seat) {
    const isDrawer = seat === st.drawer;
    return {
      ...st,
      word: st.phase === 'reveal' || st.over ? st.word : (isDrawer && st.phase !== 'choosing' ? st.word : null),
      options: isDrawer && st.phase === 'choosing' ? st.options : null,
      wordLen: st.word ? st.word.replace(/[^a-zA-Z0-9]/g, '').length : 0, // 猜者词格提示，不泄词
      // fx 随下一次广播带出一次（rooms 的 tick 会立即清空），客户端做一次性提示
    };
  },
};

function pickWords() {
  return shuffle(WORDS).slice(0, 3);
}

export { CATEGORIES, DRAW_MS, CHOICE_MS };
