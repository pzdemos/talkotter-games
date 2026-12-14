import type { GameProps } from './common';
import { BoardFrame, TurnLine } from './common';
import { cx } from '../ui';

// 终极井字棋：9 盘套 9 盘；座位0 = 绿 O，座位1 = 琥珀 X（与全席位釉色一致）

function Mark({ seat, size = 22 }: { seat: number; size?: number }) {
  const c = seat === 1 ? '#3e8e6d' : '#d97706';
  return seat === 1 ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="3.2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="3.2">
      <circle cx="12" cy="12" r="7" />
    </svg>
  );
}

export default function UTTT({ state, session }: GameProps) {
  const data = state.data;
  const boards: number[][] = data.boards;
  const mini: number[] = data.mini;
  const myTurn = data.turn === state.you && !data.over && state.phase === 'playing';
  const winLine: number[] | null = data.winLine;

  const play = (b: number, c: number) => {
    if (!myTurn) return;
    session.move({ b, c });
  };

  const winSet = new Set(winLine ?? []);

  return (
    <div className="flex-1 flex flex-col">
      <TurnLine state={state} data={data} />
      <BoardFrame className="max-w-[min(94vw,540px)] p-3 sm:p-4">
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {Array.from({ length: 9 }, (_, b) => {
            const done = mini[b] !== 0;
            const active = data.active === null ? !done : data.active === b;
            const clickable = myTurn && !done && (data.active === null || data.active === b);
            const inWinLine = winSet.has(b);
            return (
              <div
                key={b}
                className={cx(
                  'relative rounded-xl border p-1 transition-colors',
                  inWinLine
                    ? mini[b] === 1
                      ? 'border-primary-300 dark:border-primary-700 bg-primary-50/80 dark:bg-primary-900/40'
                      : 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-900/30'
                    : active
                      ? 'border-primary-300/90 dark:border-primary-700/70 bg-primary-50/40 dark:bg-primary-900/20'
                      : 'border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-900/40',
                  !active && !done && 'opacity-55',
                )}
              >
                <div className="grid grid-cols-3 gap-0.5">
                  {Array.from({ length: 9 }, (_, c) => {
                    const v = boards[b][c];
                    const canClick = clickable && v === 0;
                    const isLast = data.last && data.last.b === b && data.last.c === c;
                    return (
                      <button
                        key={c}
                        onClick={() => play(b, c)}
                        disabled={!canClick}
                        aria-label={`board ${b + 1} cell ${c + 1}`}
                        className={cx(
                          'aspect-square rounded-md grid place-items-center transition-colors',
                          canClick ? 'cursor-pointer hover:bg-primary-100/60 dark:hover:bg-primary-900/40 active:scale-95' : 'cursor-default',
                          isLast && !v && 'bg-amber-100/70 dark:bg-amber-900/40',
                        )}
                      >
                        {v !== 0 && <Mark seat={v} size={20} />}
                      </button>
                    );
                  })}
                </div>
                {/* 小盘归属大标 */}
                {done && (
                  <div className="absolute inset-0 grid place-items-center pointer-events-none">
                    {mini[b] === 3 ? (
                      <span className="font-display font-extrabold text-3xl text-stone-300 dark:text-stone-600">=</span>
                    ) : (
                      <span className="drop-shadow-sm">
                        <Mark seat={mini[b]} size={44} />
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </BoardFrame>
    </div>
  );
}
