import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame, TurnLine } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 记忆回响：4 色灯块；回合开始回放整条光序，播完才可输入；复述完追加一盏
const LAMP = ['rgb(62 142 109)', '#d97706', '#2563eb', '#be185d'];
const STEP_MS = 620;

export default function Echo({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const me = state.you;
  const seq: number[] = data.seq;
  const [lit, setLit] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [flashWrong, setFlashWrong] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // 新回合（turn 或 seq 变化）→ 回放光序
  const playKey = `${data.turn}:${seq.length}:${data.phase}`;
  const lastPlay = useRef('');
  useEffect(() => {
    if (data.over || lastPlay.current === playKey) return;
    lastPlay.current = playKey;
    timerRef.current.forEach(clearTimeout);
    timerRef.current = [];
    if (data.phase !== 'recall') { setPlaying(false); return; }
    setPlaying(true);
    seq.forEach((v, k) => {
      timerRef.current.push(setTimeout(() => setLit(v), k * STEP_MS + 350));
      timerRef.current.push(setTimeout(() => setLit(null), k * STEP_MS + 350 + 380));
    });
    timerRef.current.push(setTimeout(() => setPlaying(false), seq.length * STEP_MS + 800));
    return () => timerRef.current.forEach(clearTimeout);
  }, [playKey, data.over]);

  const myTurn = data.turn === me && !data.over;
  const tap = (v: number) => {
    if (!myTurn || playing) return;
    setLit(v);
    setTimeout(() => setLit(null), 220);
    const correct = data.phase === 'recall' ? seq[data.progress] === v : true;
    if (!correct) { setFlashWrong(true); setTimeout(() => setFlashWrong(false), 700); }
    session.move({ type: data.phase === 'recall' ? 'tap' : 'add', ...(data.phase === 'recall' ? { i: v } : { v }) });
  };

  const wrongFx = (data.fx ?? []).some((f: any) => f.type === 'wrong');
  void wrongFx;

  return (
    <div className="flex-1 flex flex-col">
      <TurnLine state={state} data={data} />
      <p className="text-center text-[13px] font-bold text-stone-500 dark:text-stone-400 -mt-1 mb-2 min-h-5">
        {data.over
          ? seq.length >= (data.maxLen ?? 22) ? t('ecSummit') : t('ecWrong')
          : playing ? t('ecWatch') : myTurn && data.phase === 'recall' ? t('ecRecall') : myTurn && data.phase === 'extend' ? t('ecExtend') : '\u00A0'}
      </p>
      <BoardFrame className="max-w-[min(92vw,440px)] w-full mx-auto p-4">
        <div className={cx('grid grid-cols-2 gap-3', flashWrong && 'animate-shake')}>
          {[0, 1, 2, 3].map((v) => {
            const on = lit === v;
            return (
              <button
                key={v}
                onClick={() => tap(v)}
                disabled={!myTurn || playing || !!data.over}
                aria-label={`lamp-${v}`}
                className={cx(
                  'relative rounded-2xl aspect-[5/4] transition-all duration-100 select-none touch-manipulation overflow-hidden',
                  on ? 'scale-[1.03] shadow-lg' : 'opacity-70 active:scale-[0.98]',
                  !myTurn || playing ? 'cursor-default' : 'cursor-pointer',
                )}
                style={{ background: LAMP[v], filter: on ? 'brightness(1.35)' : 'saturate(0.85)' }}
              >
                {on && <span className="absolute inset-0 bg-white/30 animate-pop-in" />}
              </button>
            );
          })}
        </div>
        {/* 进度：第几盏 */}
        <div className="flex items-center justify-center gap-1.5 mt-4">
          {seq.map((_, k) => (
            <span key={k} className={cx('h-1.5 rounded-full transition-all', k === seq.length - 1 ? 'w-5 bg-primary-500' : 'w-1.5 bg-stone-300 dark:bg-stone-600')} />
          ))}
          <span className="ml-2 text-[12px] font-bold tabular-nums text-stone-400">{seq.length}</span>
        </div>
      </BoardFrame>
    </div>
  );
}
