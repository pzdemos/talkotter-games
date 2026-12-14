import { useEffect, useRef } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 反应对决：亮灯抢拍 + 对色速判；反应时以本地 go 事件到达时刻为基线（双方同权）
const TARGET = 5;
const LAMP_COLORS = ['#3e8e6d', '#d97706', '#2563eb', '#be185d'];

export default function Reaction({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const goLocalRef = useRef<number | null>(null);
  const prevPhaseRef = useRef<string>(data.phase);

  useEffect(() => {
    if (data.phase === 'go' && prevPhaseRef.current !== 'go') {
      goLocalRef.current = performance.now();
    }
    if (data.phase !== 'go') goLocalRef.current = null;
    prevPhaseRef.current = data.phase;
  }, [data.phase]);

  const tap = () => {
    if (data.over) return;
    const tLocal = goLocalRef.current !== null ? Math.round(performance.now() - goLocalRef.current) : 0;
    session.move({ type: 'tap', t: tLocal });
  };

  const scores: [number, number] = data.scores;
  const last = data.lastRound;
  const matching = data.lamps && data.lamps.outer === data.lamps.inner;
  const goNow = data.phase === 'go';
  const armed = data.phase === 'armed';
  const isMatchKind = data.kind === 'match';

  return (
    <div className="flex-1 flex flex-col">
      {/* 比分点 */}
      <div className="flex items-center justify-center gap-3 mb-3 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: s === 0 ? 'rgb(62 142 109)' : '#d97706' }} />
            <div className="flex gap-1">
              {Array.from({ length: TARGET }, (_, i) => (
                <span
                  key={i}
                  className={cx('h-2.5 w-2.5 rounded-full transition-colors', i < scores[s] ? '' : 'bg-stone-200 dark:bg-stone-700')}
                  style={i < scores[s] ? { background: s === 0 ? 'rgb(62 142 109)' : '#d97706' } : undefined}
                />
              ))}
            </div>
            <span className="text-[11px] font-bold text-stone-400 w-14 truncate">
              {s === state.you ? t('you') : state.names[s] || `P${s + 1}`}
            </span>
          </div>
        ))}
      </div>

      <BoardFrame className="max-w-[min(94vw,460px)] w-full mx-auto p-4">
        {/* 回合横幅 */}
        <div className="text-center mb-3 min-h-6">
          {last && data.phase !== 'go' && !armed ? (
            last.void ? (
              <p className="text-[13px] font-bold text-stone-400">{t('rxVoid')}</p>
            ) : last.foul !== undefined ? (
              <p className="text-[13px] font-bold text-red-500 dark:text-red-400">
                {last.kind === 'match' ? t('rxWrongColor') : t('rxTooEarly')} · {seatName(last.foul)}
              </p>
            ) : (
              <p className={cx('text-[13px] font-bold', last.winner === state.you ? 'text-primary-600 dark:text-primary-300' : 'text-amber-600 dark:text-amber-400')}>
                {last.winner === state.you ? t('rxRoundWin') : t('rxRoundLose')}
                {last.times && ` · ${last.times[last.winner === 0 ? 0 : 1]} ms`}
              </p>
            )
          ) : isMatchKind ? (
            <p className="text-[12.5px] font-bold text-stone-500 dark:text-stone-400">{t('rxMatchHint')}</p>
          ) : (
            <p className="text-[12.5px] font-bold text-stone-500 dark:text-stone-400">&nbsp;</p>
          )}
        </div>

        {/* 反应垫 */}
        <button
          onClick={tap}
          disabled={data.over || (!armed && !goNow)}
          aria-label="reaction pad"
          className={cx(
            'relative w-full aspect-[4/3] rounded-2xl border grid place-items-center select-none touch-manipulation transition-colors duration-100 overflow-hidden',
            goNow
              ? isMatchKind
                ? 'border-stone-300 dark:border-stone-600'
                : 'border-primary-600'
              : 'border-stone-200 dark:border-stone-700',
            (armed || goNow) && 'active:scale-[0.985]',
          )}
          style={
            goNow
              ? isMatchKind
                ? { background: LAMP_COLORS[data.lamps.outer], opacity: 1 }
                : { background: 'rgb(62 142 109)' }
              : armed
                ? { background: '#26221c' }
                : { background: 'rgba(0,0,0,0.02)' }
          }
        >
          {/* 对色盘：外环 + 内盘 */}
          {goNow && isMatchKind && (
            <span className="relative grid place-items-center">
              <span
                className="block h-28 w-28 sm:h-36 sm:w-36 rounded-full"
                style={{ boxShadow: `0 0 0 10px ${LAMP_COLORS[data.lamps.outer]}` }}
              >
                <span
                  className={cx('absolute inset-[18%] rounded-full transition-colors duration-75', matching && 'animate-pop-in')}
                  style={{ background: LAMP_COLORS[data.lamps.inner] }}
                />
              </span>
            </span>
          )}
          {/* 文案 */}
          {armed && (
            <span className="font-display font-bold tracking-widest text-white/80 text-lg">{t('rxWaitGreen')}</span>
          )}
          {goNow && !isMatchKind && (
            <span className="font-display font-extrabold tracking-widest text-white text-3xl animate-pop-in">{t('rxTapNow')}</span>
          )}
          {data.phase === 'idle' && (
            <span className="font-display font-bold text-stone-300 dark:text-stone-600 text-lg animate-pulse-slow">
              {t('round')} {data.roundNo}
            </span>
          )}
          {data.over && (
            <span className="font-display font-bold text-stone-400 text-lg">&nbsp;</span>
          )}
        </button>

        {scores[0] === TARGET - 1 || scores[1] === TARGET - 1 ? (
          <p className="mt-2 text-center text-[11px] font-bold tracking-wide text-amber-500">{t('rxMatchPoint')}</p>
        ) : null}
      </BoardFrame>
    </div>
  );

  function seatName(seat: number) {
    return seat === state.you ? t('you') : state.names[seat] || `P${seat + 1}`;
  }
}
