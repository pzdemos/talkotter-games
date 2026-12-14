import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 打地鼠对决：3×3 洞，服务端同序列冒头，先点先得
const MY = 'rgb(62 142 109)';
const FOE = '#d97706';

export default function Whack({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const me = state.you;
  const n: number = data.n;
  const scores: [number, number] = data.scores;
  const moles: { id: number; cell: number; until: number; hitBy: number | null }[] = data.moles ?? [];
  const [left, setLeft] = useState(30);
  const [pop, setPop] = useState<{ cell: number; by: number; id: number } | null>(null);
  const lastFx = useRef<number>(0);

  useEffect(() => {
    const iv = setInterval(() => setLeft(Math.max(0, Math.ceil((data.endAt - Date.now()) / 1000))), 250);
    return () => clearInterval(iv);
  }, [data.endAt]);

  // fx 命中动画
  useEffect(() => {
    const hits = (data.fx ?? []).filter((f: any) => f.type === 'hit');
    const last = hits[hits.length - 1];
    if (last && (data.rev ?? 0) > lastFx.current) {
      lastFx.current = data.rev ?? 0;
      setPop({ cell: last.cell, by: last.by, id: last.id });
      setTimeout(() => setPop(null), 380);
    }
  }, [data.rev]);

  const hit = (id: number) => { if (!data.over) session.move({ id }); };

  return (
    <div className="flex-1 flex flex-col">
      <div className="flex items-center justify-center gap-3 mb-2 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s === 0 ? MY : FOE }} />
            <span className={cx('text-lg font-bold tabular-nums', s === me ? 'text-primary-700 dark:text-primary-300' : 'text-amber-600 dark:text-amber-400')}>{scores[s]}</span>
          </div>
        ))}
        <span className={cx('ml-2 rounded-full px-3 py-0.5 text-[13px] font-bold tabular-nums', left <= 5 ? 'bg-red-500/15 text-red-500' : 'bg-stone-100 dark:bg-stone-700/60 text-stone-500 dark:text-stone-300')}>
          {t('wkTimeLeft', { n: left })}
        </span>
      </div>
      <BoardFrame className="max-w-[min(92vw,420px)] w-full mx-auto p-4">
        <div className="grid grid-cols-3 gap-3 select-none touch-manipulation">
          {Array.from({ length: n * n }, (_, cell) => {
            const mole = moles.find((m) => m.cell === cell && m.hitBy === null && Date.now() < m.until);
            const popHit = pop?.cell === cell;
            return (
              <button
                key={cell}
                onClick={() => mole && hit(mole.id)}
                aria-label={`hole-${cell}`}
                className={cx(
                  'relative aspect-square rounded-full overflow-hidden grid place-items-end justify-center',
                  'bg-stone-800/85 dark:bg-stone-950/80 shadow-inner',
                  mole && 'cursor-pointer',
                )}
              >
                {/* 洞口暗心 */}
                <span className="absolute inset-[12%] rounded-full bg-stone-950/70 dark:bg-black/60" />
                {mole && (
                  <span className="relative z-10 mb-[8%] text-[clamp(28px,9vw,44px)] animate-pop-from-hole select-none">🦦</span>
                )}
                {popHit && (
                  <span className="absolute inset-0 z-20 grid place-items-center">
                    <span className="text-2xl animate-pop-in">{pop?.by === me ? '⭐' : '💫'}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </BoardFrame>
    </div>
  );
}
