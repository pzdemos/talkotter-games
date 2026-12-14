import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLang } from './i18n';
import { carryParams, gameUrl } from './net';
import { Btn, cx, GameIcon, LangToggle, Otter, ThemeToggle } from './ui';

const GAME_IDS = ['gomoku', 'connect4', 'uttt', 'battleship', 'memory', 'drawguess', 'reaction', 'puzzle', 'reversi', 'dots', 'checkers', 'hex', 'mines', 'twentyfour', 'echo', 'whack', 'wordduel', 'rps'] as const;

const META: Record<string, { minutes: number; turnBased: boolean }> = {
  gomoku: { minutes: 5, turnBased: true },
  connect4: { minutes: 3, turnBased: true },
  uttt: { minutes: 6, turnBased: true },
  battleship: { minutes: 8, turnBased: true },
  memory: { minutes: 4, turnBased: true },
  drawguess: { minutes: 8, turnBased: false },
  reaction: { minutes: 2, turnBased: false },
  puzzle: { minutes: 3, turnBased: false },
  reversi: { minutes: 8, turnBased: true },
  dots: { minutes: 6, turnBased: true },
  checkers: { minutes: 8, turnBased: true },
  hex: { minutes: 6, turnBased: true },
  mines: { minutes: 3, turnBased: false },
  twentyfour: { minutes: 5, turnBased: false },
  echo: { minutes: 5, turnBased: true },
  whack: { minutes: 2, turnBased: false },
  wordduel: { minutes: 6, turnBased: false },
  rps: { minutes: 3, turnBased: false },
};

export default function Lobby() {
  const { t, lang } = useLang();
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState(false);

  const join = () => {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z2-9]{4}$/.test(c)) {
      setCodeErr(true);
      return;
    }
    nav(`/r/${c}${carryParams()}`);
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="site-header sticky top-0 z-40 border-b border-stone-200/70 dark:border-stone-700/60 backdrop-blur-md bg-[#f5f0e8]/85 dark:bg-[#211e19]/85">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <img src="/otter/face.png" alt="" className="h-8 w-8 rounded-lg" />
            <div className="leading-none">
              <span className="font-display font-bold text-[17px] text-stone-800 dark:text-stone-100 tracking-tight">
                {t('brand')}
              </span>
              <span className="hidden sm:block text-[10.5px] text-stone-400 dark:text-stone-500 mt-0.5">{t('tagline')}</span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <LangToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-8 sm:pt-12 pb-16">
        {/* Hero */}
        <section className="text-center mb-10 sm:mb-14">
          <div className="flex justify-center mb-3">
            <div className="animate-float-y">
              <Otter name="hi" size={72} />
            </div>
          </div>
          <h1 className="font-display font-extrabold tracking-tight text-4xl sm:text-5xl text-stone-800 dark:text-stone-100">
            {lang === 'en' ? 'Play together,\nright here.' : '两个人，一起玩。'}
          </h1>
          <p className="mt-4 max-w-xl mx-auto text-[15px] leading-relaxed text-stone-500 dark:text-stone-400">
            {t('heroSub')}
          </p>
        </section>

        {/* Game cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {GAME_IDS.map((id, i) => (
            <button
              key={id}
              onClick={() => nav(gameUrl(id, carryParams()))}
              className={cx(
                'game-card-hover animate-slide-up group text-left rounded-2xl border border-stone-200/90 dark:border-stone-700/70',
                'bg-white dark:bg-stone-800/95 p-4 sm:p-5 shadow-sm focus-visible:outline-primary-500',
              )}
              style={{ animationDelay: `${i * 45}ms`, animationFillMode: 'both' }}
            >
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 dark:bg-primary-900/40 text-primary-600 dark:text-primary-300 group-hover:scale-105 transition-transform">
                  <GameIcon id={id} size={22} />
                </span>
                <span className="rounded-full bg-stone-100 dark:bg-stone-700/70 px-2 py-0.5 text-[10px] font-bold text-stone-400 dark:text-stone-400">
                  {t('minutes', { n: META[id].minutes })}
                </span>
              </div>
              <h3 className="mt-3 font-bold text-[15px] text-stone-800 dark:text-stone-100">{t(`${id}.name` as any)}</h3>
              <p className="mt-1 text-[12px] leading-relaxed text-stone-500 dark:text-stone-400 line-clamp-3">
                {t(`${id}.desc` as any)}
              </p>
              <p className="mt-2.5 text-[10px] font-bold tracking-wide text-primary-600/80 dark:text-primary-400/80">
                {META[id].turnBased ? t('turnBased') : t('realtime')}
              </p>
            </button>
          ))}
        </section>

        {/* Join by code */}
        <section className="mt-10 sm:mt-14">
          <div className="mx-auto max-w-md rounded-2xl border border-stone-200/90 dark:border-stone-700/70 bg-white dark:bg-stone-800/95 p-5 shadow-sm">
            <h2 className="font-bold text-[15px] text-stone-800 dark:text-stone-100">{t('joinTitle')}</h2>
            <div className="mt-3 flex gap-2">
              <input
                value={code}
                onChange={(e) => { setCode(e.target.value.toUpperCase()); setCodeErr(false); }}
                onKeyDown={(e) => e.key === 'Enter' && join()}
                placeholder={t('joinPlaceholder')}
                maxLength={4}
                aria-label={t('joinTitle')}
                className={cx(
                  'min-w-0 flex-1 rounded-xl border bg-stone-50/80 dark:bg-stone-900/60 px-4 py-2.5',
                  'font-display font-bold tracking-[0.3em] text-center uppercase placeholder:normal-case placeholder:tracking-normal placeholder:font-sans placeholder:text-[13px]',
                  'text-stone-800 dark:text-stone-100 outline-none transition-colors',
                  codeErr
                    ? 'border-red-300 dark:border-red-800'
                    : 'border-stone-200 dark:border-stone-700 focus:border-primary-400',
                )}
              />
              <Btn onClick={join} className="shrink-0">{t('joinBtn')}</Btn>
            </div>
            {codeErr && <p className="mt-2 text-[12px] text-red-500 dark:text-red-400">{t('invalidCode')}</p>}
          </div>
        </section>

        {/* How it works */}
        <section className="mt-12 sm:mt-16">
          <h2 className="text-center font-display font-bold text-xl text-stone-700 dark:text-stone-200">{t('howTitle')}</h2>
          <div className="mt-6 grid sm:grid-cols-3 gap-4 max-w-3xl mx-auto">
            {([['how1', 'how1d'], ['how2', 'how2d'], ['how3', 'how3d']] as const).map(([k, d], i) => (
              <div key={k} className="text-center px-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary-500/12 dark:bg-primary-400/15 text-primary-600 dark:text-primary-300 font-display font-bold text-sm">
                  {i + 1}
                </span>
                <h3 className="mt-2 font-bold text-[14px] text-stone-700 dark:text-stone-200">{t(k)}</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-stone-500 dark:text-stone-400">{t(d)}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer border-t border-stone-200/70 dark:border-stone-700/60 py-6">
        <p className="text-center text-[12px] text-stone-400 dark:text-stone-500">
          {t('from')} · <a href="https://talkotter.com" className="underline-offset-2 hover:underline text-primary-600 dark:text-primary-400">talkotter.com</a>
        </p>
      </footer>
    </div>
  );
}
