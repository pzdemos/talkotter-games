import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 猜拳天梯：同步出拳、对撞揭晓；先 3 分胜；出拳史统计
const MY = 'rgb(62 142 109)';
const FOE = '#d97706';
const EMOJI = ['✊', '✋', '✌️'];
const KEY = ['rpsHandRock', 'rpsHandPaper', 'rpsHandScissors'];

export default function Rps({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const me = state.you;
  const scores: [number, number] = data.scores;
  const hands: (number | null)[] = data.hands ?? [null, null];
  const history: { hands: [number, number]; winner: number | null }[] = data.history ?? [];
  const revealed = hands[0] !== null && hands[1] !== null;
  const myHand = hands[me];

  // 对手出拳统计
  const opp = 1 - me;
  const tally = [0, 0, 0];
  for (const h of history) {
    const v = h.hands[opp];
    if (v !== null && v !== undefined) tally[v]++;
  }
  const last = history[history.length - 1];

  return (
    <div className="flex-1 flex flex-col">
      <div className="flex items-center justify-center gap-3 mb-2 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-1">
            {Array.from({ length: 3 }, (_, i) => (
              <span key={i} className={cx('h-2.5 w-2.5 rounded-full', i < scores[s] ? '' : 'bg-stone-200 dark:bg-stone-700')} style={i < scores[s] ? { background: s === 0 ? MY : FOE } : undefined} />
            ))}
          </div>
        ))}
        <span className="text-[12px] font-bold text-stone-400">{t('round')} {data.round}</span>
      </div>

      <BoardFrame className="max-w-[min(94vw,430px)] w-full mx-auto p-5">
        {/* 对撞区 */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 mb-5 min-h-24">
          <div className="grid place-items-center">
            {revealed || myHand !== null ? (
              <span className={cx('text-[clamp(44px,14vw,64px)]', revealed && 'animate-pop-in')} style={{ filter: `drop-shadow(0 4px 10px ${MY}55)` }}>
                {EMOJI[revealed ? hands[me]! : myHand!]}
              </span>
            ) : (
              <span className="text-[clamp(28px,9vw,40px)] opacity-30 grayscale animate-pulse-slow">✊</span>
            )}
            <span className="mt-1 text-[11px] font-bold text-primary-600 dark:text-primary-300">{t('you')}</span>
          </div>
          <span className="font-display font-bold text-stone-300 dark:text-stone-600 text-lg">VS</span>
          <div className="grid place-items-center">
            {revealed ? (
              <span className="text-[clamp(44px,14vw,64px)] animate-pop-in" style={{ filter: `drop-shadow(0 4px 10px ${FOE}55)` }}>
                {EMOJI[hands[opp]!]}
              </span>
            ) : (
              <span className="text-[clamp(28px,9vw,40px)] opacity-30 grayscale animate-pulse-slow">✊</span>
            )}
            <span className="mt-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">{state.names[opp] || `P${opp + 1}`}</span>
          </div>
        </div>

        {/* 本轮结果 */}
        <div className="text-center min-h-6 mb-4">
          {revealed && last ? (
            <p className={cx('text-[13.5px] font-bold animate-pop-in', last.winner === me ? 'text-primary-600 dark:text-primary-300' : last.winner === opp ? 'text-amber-600 dark:text-amber-400' : 'text-stone-400')}>
              {last.winner === null ? t('rpsRoundDraw') : last.winner === me ? t('rpsRoundWin') : t('rpsRoundLose')}
            </p>
          ) : myHand !== null ? (
            <p className="text-[12.5px] font-semibold text-stone-400">{t('rpsWaitingHand', { name: state.names[opp] || `P${opp + 1}` })}</p>
          ) : (
            <p className="text-[12.5px] font-semibold text-stone-400">{t('rpsChoose')}</p>
          )}
        </div>

        {/* 出拳 */}
        <div className="flex justify-center gap-3 mb-5">
          {[0, 1, 2].map((h) => (
            <button
              key={h}
              onClick={() => !data.over && myHand === null && session.move({ hand: h })}
              disabled={!!data.over || myHand !== null}
              aria-label={t(KEY[h] as any)}
              className={cx(
                'w-[4.4rem] h-[4.4rem] rounded-2xl border text-[34px] leading-none grid place-items-center select-none touch-manipulation transition-all',
                myHand === h
                  ? 'border-primary-500 bg-primary-500/12 dark:bg-primary-400/15 scale-105'
                  : 'border-stone-200 dark:border-stone-600 bg-white dark:bg-stone-800 active:scale-95 shadow-sm',
                (!!data.over || myHand !== null) && 'opacity-50 cursor-default',
              )}
            >
              {EMOJI[h]}
            </button>
          ))}
        </div>

        {/* 对手出拳史 */}
        <div className="text-center">
          <p className="text-[11px] font-bold tracking-wide text-stone-400 mb-1.5">{t('rpsTheirTally')}</p>
          <div className="flex justify-center gap-1.5">
            {[0, 1, 2].map((h) => (
              <span key={h} className={cx('rounded-full px-2.5 py-0.5 text-[12px] font-bold tabular-nums', tally[h] ? 'bg-stone-100 dark:bg-stone-700/60 text-stone-600 dark:text-stone-300' : 'bg-stone-50 dark:bg-stone-800/50 text-stone-300 dark:text-stone-600')}>
                {EMOJI[h]} {tally[h]}
              </span>
            ))}
          </div>
        </div>
      </BoardFrame>
    </div>
  );
}
