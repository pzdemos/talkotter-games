import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 扫雷对决：12×12 共享雷图竞速；左键开、右键/长按旗
const TARGET = 40;
const NUM_COLORS = ['', 'text-primary-600', 'text-emerald-600', 'text-sky-600', 'text-indigo-600', 'text-amber-600', 'text-orange-600', 'text-rose-600', 'text-red-600'];
const MY = 'rgb(62 142 109)';
const FOE = '#d97706';

export default function Mines({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const me = state.you;
  const N: number = data.N;
  const revealed: ({ n: number; by: number } | null)[] = data.revealed;
  const flags: (number | null)[] = data.flags;
  const opened: [number, number] = data.opened;
  const boom = data.over?.boom;
  const bombs: number[] | null = data.over ? data.bombs : null;
  const [longPress, setLongPress] = useState<ReturnType<typeof setTimeout> | null>(null);

  const act = (i: number, flag: boolean) => {
    if (data.over || revealed[i]) return;
    session.move({ i, act: flag ? 'flag' : 'open' });
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* 进度条 */}
      <div className="flex items-center justify-center gap-3 mb-2 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s === 0 ? MY : FOE }} />
            <span className={cx('text-[15px] font-bold tabular-nums', opened[s] >= TARGET ? 'text-primary-600' : 'text-stone-600 dark:text-stone-300')}>
              {Math.min(opened[s], TARGET)}
            </span>
          </div>
        ))}
        <span className="text-[12px] font-semibold text-stone-400">{t('mnOpened', { n: Math.min(opened[me], TARGET) })}</span>
      </div>
      <div className="h-1.5 w-full max-w-[470px] mx-auto rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden mb-3">
        <div className="h-full transition-all duration-500" style={{ width: `${Math.min(100, (opened[me] / TARGET) * 100)}%`, background: MY }} />
      </div>

      {data.over && data.over.boom !== undefined && (
        <p className="text-center text-[13px] font-bold text-red-500 dark:text-red-400 mb-2 animate-pop-in">
          {t('mnBoom', { name: data.over.winner === me ? (state.names[1 - me] || 'P2') : t('you') })}
        </p>
      )}

      <BoardFrame className="max-w-[min(94vw,470px)] w-full mx-auto p-2">
        <div className="grid gap-[2px] select-none touch-manipulation" style={{ gridTemplateColumns: `repeat(${N}, 1fr)` }}>
          {Array.from({ length: N * N }, (_, i) => {
            const cell = revealed[i];
            const flag = flags[i] !== null;
            const isBoom = boom === i;
            const isBomb = bombs?.includes(i);
            const byMe = cell?.by === me;
            return (
              <button
                key={i}
                aria-label={`m${i}`}
                className={cx(
                  'relative rounded-[3px] aspect-square grid place-items-center text-[10px] sm:text-[12px] font-bold',
                  cell
                    ? byMe ? 'bg-primary-500/8 dark:bg-primary-400/8' : 'bg-amber-500/8 dark:bg-amber-400/8'
                    : 'bg-stone-300/80 dark:bg-stone-700/70 active:bg-stone-400 dark:active:bg-stone-600 shadow-sm',
                  isBoom && 'bg-red-500/30 dark:bg-red-500/40 animate-pop-in',
                  isBomb && !cell && 'bg-red-500/20 dark:bg-red-500/25',
                )}
                onClick={() => act(i, false)}
                onContextMenu={(e) => { e.preventDefault(); act(i, true); }}
                onTouchStart={() => { setLongPress(setTimeout(() => act(i, true), 420)); }}
                onTouchEnd={() => { if (longPress) { clearTimeout(longPress); setLongPress(null); } }}
              >
                {cell && <span className={cx(NUM_COLORS[cell.n], 'animate-pop-in')}>{cell.n > 0 ? cell.n : ''}</span>}
                {flag && !cell && <span className="text-[9px] sm:text-[11px]">🚩</span>}
                {isBomb && !cell && !flag && <span>💥</span>}
              </button>
            );
          })}
        </div>
      </BoardFrame>
      <p className="text-center text-[11px] font-medium text-stone-400 mt-2">{t('mnFlagHint')}</p>
    </div>
  );
}
