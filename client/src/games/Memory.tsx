import { useEffect, useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 獭崽翻翻乐：4×4，服务端权威发牌；配对成对归座位釉色

export default function Memory({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const cards: { v: number | null; claimed: 0 | 1 | null }[] = data.cards;
  const flip: number[] = data.flip ?? [];
  const pending: { pair: number[] } | null = data.pending;
  const myTurn = data.turn === state.you && !data.over && state.phase === 'playing';
  const faceUp = new Set([...flip, ...(pending?.pair ?? [])]);

  const tap = (i: number) => {
    if (!myTurn || pending) return;
    if (cards[i].claimed !== null || faceUp.has(i)) return;
    session.move({ i });
  };

  // 失手回扣：本地按服务端时限自然翻回（服务端 tick 兜底同步）
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => forceTick((n) => n + 1), 200);
    return () => clearInterval(timer);
  }, [pending]);

  const pairsOf = (seat: 0 | 1) => data.claimed[seat].length / 2;

  return (
    <div className="flex-1 flex flex-col">
      {/* 比分 */}
      <div className="flex items-center justify-center gap-2 mb-3 min-h-8">
        {([0, 1] as const).map((s) => (
          <span
            key={s}
            data-my-turn={data.turn === s && !data.over ? 'true' : 'false'}
            className={cx(
              'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[12.5px] font-bold border transition-all',
              data.turn === s && !data.over
                ? s === 0
                  ? 'border-primary-300 bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                  : 'border-amber-300 bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
                : 'border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400',
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: s === 0 ? 'rgb(62 142 109)' : '#d97706' }}
            />
            {s === state.you ? t('you') : state.names[s] || `P${s + 1}`}
            · {t('mmPairs', { n: pairsOf(s) })}
          </span>
        ))}
      </div>
      <BoardFrame className="max-w-[min(94vw,480px)] p-3 sm:p-4">
        <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
          {cards.map((card, i) => {
            const isUp = faceUp.has(i);
            const claimed = card.claimed;
            return (
              <button
                key={i}
                onClick={() => tap(i)}
                disabled={!myTurn || !!pending || claimed !== null || isUp}
                aria-label={`card ${i + 1}`}
                className={cx(
                  'relative aspect-[3/4] rounded-xl border transition-transform select-none',
                  claimed === null && !isUp && myTurn && 'hover:scale-[1.04] active:scale-95 cursor-pointer',
                  claimed === null && !isUp && !myTurn && 'cursor-default',
                )}
                style={{ perspective: '600px' }}
              >
                {/* 卡背 */}
                <div
                  className={cx(
                    'absolute inset-0 rounded-xl border transition-all duration-300 grid place-items-center',
                    claimed !== null && 'opacity-0 pointer-events-none',
                    isUp ? 'opacity-0 scale-90' : 'opacity-100',
                    'bg-primary-600/90 border-primary-700/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]',
                  )}
                  style={{ transformStyle: 'preserve-3d', backfaceVisibility: 'hidden' }}
                >
                  <PawPattern />
                </div>
                {/* 卡面 */}
                <div
                  className={cx(
                    'absolute inset-0 rounded-xl border grid place-items-center transition-all duration-300 overflow-hidden',
                    claimed === 0 && 'border-primary-400 dark:border-primary-600 bg-primary-50 dark:bg-primary-900/40',
                    claimed === 1 && 'border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-900/30',
                    claimed === null && 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800',
                    isUp ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none',
                  )}
                  style={{ transformStyle: 'preserve-3d', backfaceVisibility: 'hidden' }}
                >
                  {card.v !== null && <img src={`/otter/${STICKERS[card.v]}.webp`} alt="" className="h-[72%] w-[72%] object-contain" draggable={false} />}
                </div>
                {/* 归属角标 */}
                {claimed !== null && (
                  <span
                    className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-stone-800"
                    style={{ background: claimed === 0 ? 'rgb(62 142 109)' : '#d97706' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </BoardFrame>
    </div>
  );
}

const STICKERS = ['hi', 'love', 'lol', 'wow', 'sleepy', 'ok', 'party', 'sad'];

function PawPattern() {
  return (
    <svg width="46%" height="46%" viewBox="0 0 64 64" fill="rgba(255,255,255,0.28)">
      <ellipse cx="32" cy="42" rx="14" ry="11" />
      <ellipse cx="15" cy="26" rx="5.5" ry="7" transform="rotate(-18 15 26)" />
      <ellipse cx="26" cy="18" rx="5.5" ry="7.5" transform="rotate(-7 26 18)" />
      <ellipse cx="38" cy="18" rx="5.5" ry="7.5" transform="rotate(7 38 18)" />
      <ellipse cx="49" cy="26" rx="5.5" ry="7" transform="rotate(18 49 26)" />
    </svg>
  );
}
