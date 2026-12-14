import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 猜词决斗：共享黑板，着色行；先猜中者胜
const MY = 'rgb(62 142 109)';
const FOE = '#d97706';

export default function WordDuel({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const me = state.you;
  const guesses: { by: number; word: string; hints: number[] }[] = data.guesses ?? [];
  const tries: [number, number] = data.tries;
  const maxTries: number = data.maxTries ?? 8;
  const [word, setWord] = useState('');
  const [err, setErr] = useState('');

  const submit = async () => {
    const w = word.trim().toLowerCase();
    if (!/^[a-z]{5}$/.test(w)) { setErr(t('wdBadWord')); setTimeout(() => setErr(''), 1600); return; }
    const r = await session.move({ word: w });
    if (r?.error === 'not-in-list') { setErr(t('wdNotInList')); setTimeout(() => setErr(''), 1600); return; }
    setWord('');
  };

  const over = data.over;
  const myDone = tries[me] >= maxTries;

  return (
    <div className="flex-1 flex flex-col">
      {/* 尝试数 */}
      <div className="flex items-center justify-center gap-3 mb-2 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s === 0 ? MY : FOE }} />
            <span className="text-[13px] font-bold tabular-nums text-stone-600 dark:text-stone-300">{tries[s]}/{maxTries}</span>
          </div>
        ))}
      </div>

      <BoardFrame className="max-w-[min(94vw,420px)] w-full mx-auto p-4">
        {/* 黑板 */}
        <div className="flex flex-col gap-1.5 mb-4 max-h-[46vh] overflow-y-auto">
          {guesses.length === 0 && (
            <p className="text-center text-[12.5px] font-semibold text-stone-400 py-6">— {t('rpsTheirTally') ? '' : ''}{t('rules')} —</p>
          )}
          {guesses.map((g, k) => (
            <div key={k} className="flex items-center gap-2">
              <span className={cx('h-1.5 w-1.5 rounded-full shrink-0', g.by === 0 ? '' : '')} style={{ background: g.by === 0 ? MY : FOE }} />
              <div className="flex gap-1">
                {g.word.split('').map((ch, i) => (
                  <span
                    key={i}
                    className={cx(
                      'w-9 h-11 rounded-lg grid place-items-center text-lg font-bold uppercase font-display animate-pop-in',
                      g.hints[i] === 2 ? 'text-white' : g.hints[i] === 1 ? 'text-white' : 'text-stone-500 dark:text-stone-300',
                    )}
                    style={{
                      background: g.hints[i] === 2 ? MY : g.hints[i] === 1 ? FOE : 'rgba(0,0,0,0.04)',
                      animationDelay: `${i * 40}ms`,
                    }}
                  >
                    {ch}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* 输入 */}
        {over ? (
          <div className="text-center py-2">
            <p className="text-[14px] font-bold text-primary-600 dark:text-primary-300 animate-pop-in">
              {over.winner !== null
                ? t('wdDone', { name: over.winner === me ? t('you') : state.names[over.winner] || `P${over.winner + 1}` })
                : t('wdDrawnOut', { word: over.answer?.toUpperCase() })}
            </p>
          </div>
        ) : myDone ? (
          <p className="text-center text-[12.5px] font-semibold text-stone-400 py-2">{t('wdGuessN', { n: maxTries })} · ✓</p>
        ) : (
          <>
            <div className="flex gap-2">
              <input
                value={word}
                onChange={(e) => setWord(e.target.value.replace(/[^a-zA-Z]/g, '').slice(0, 5))}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
                placeholder={t('wdPlaceholder')}
                aria-label="word-input"
                className="flex-1 min-w-0 rounded-xl border border-stone-200 dark:border-stone-600 bg-white dark:bg-stone-800 px-3 py-2 text-[15px] font-bold uppercase tracking-[0.25em] text-stone-700 dark:text-stone-200 placeholder:normal-case placeholder:tracking-normal placeholder:font-normal placeholder:text-stone-300 dark:placeholder:text-stone-500 outline-none focus:border-primary-400"
              />
              <button
                onClick={submit}
                aria-label="word-submit"
                className="rounded-xl bg-primary-500 px-4 py-2 text-[13.5px] font-bold text-white hover:bg-primary-600 active:scale-95 transition-all"
              >
                {t('wdSend')}
              </button>
            </div>
            <p className={cx('text-center text-[12px] font-semibold min-h-4 mt-1.5', err ? 'text-red-500' : 'text-stone-400')}>
              {err || t('wdGuessN', { n: tries[me] + 1 })}
            </p>
          </>
        )}
      </BoardFrame>
    </div>
  );
}
