import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useLang } from './i18n';
import { useRoomSession, carryParams, type RoomState, type Seat, socket } from './net';
import { Btn, cx, fireSeatConfetti, GameIcon, Otter, PawPrint, RulesDrawer, SeatDot } from './ui';
import { GAME_COMPONENTS } from './games';

const POKE_STICKERS = ['hi', 'lol', 'wow', 'love', 'sad', 'ok'];

function loadName(): string {
  const fromUrl = new URLSearchParams(location.search).get('n');
  if (fromUrl) {
    const name = fromUrl.slice(0, 16);
    localStorage.setItem('otterplay:name', name); // URL 昵称持久化，便于 carryParams 剥掉 n
    return name;
  }
  const saved = localStorage.getItem('otterplay:name');
  if (saved) return saved;
  return '';
}

export default function RoomPage() {
  const { code = '' } = useParams();
  const [sp] = useSearchParams();
  const { t } = useLang();
  const isCreate = code === 'new';
  const createGame = isCreate ? (sp.get('g') ?? '') : undefined;
  const [name, setName] = useState(loadName);

  const session = useRoomSession(isCreate ? 'new' : code, {
    createGame: isCreate && createGame ? createGame : undefined,
    name,
  });

  if (isCreate && !createGame) {
    return <Shell><ErrorCard message={t('roomNotFound')} /></Shell>;
  }
  if (session.error) {
    return (
      <Shell>
        <ErrorCard
          message={session.error === 'full' ? t('roomFull') : session.error === 'unknown-game' ? t('roomNotFound') : t('roomNotFound')}
        />
      </Shell>
    );
  }
  if (!session.state) {
    return <Shell><div className="animate-pulse-slow text-stone-400 text-sm">{t('waitingFriend')}</div></Shell>;
  }
  return <RoomLive session={session} name={name} setName={setName} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh grid place-items-center px-4">
      <div className="w-full max-w-sm text-center">{children}</div>
    </div>
  );
}

function ErrorCard({ message }: { message: string }) {
  const { t } = useLang();
  return (
    <div className="rounded-3xl border border-stone-200/90 dark:border-stone-700/70 bg-white dark:bg-stone-800/95 p-8 shadow-sm">
      <div className="flex justify-center mb-3"><Otter name="sad" size={56} /></div>
      <p className="text-[14px] leading-relaxed text-stone-600 dark:text-stone-300">{message}</p>
      <Link to={`/${carryParams()}`} className="mt-5 inline-block">
        <Btn kind="ghost">{t('backLobby')}</Btn>
      </Link>
    </div>
  );
}

function RoomLive({
  session, name, setName,
}: {
  session: ReturnType<typeof useRoomSession>;
  name: string;
  setName: (n: string) => void;
}) {
  const state = session.state!;
  const { t } = useLang();
  const [rulesOpen, setRulesOpen] = useState(false);
  const Game = GAME_COMPONENTS[state.gameId];

  const over = state.over;
  useEffect(() => {
    if (over) fireSeatConfetti(over.winner === state.you ? state.you : over.winner);
  }, [over?.winner, state.you]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-dvh flex flex-col">
      {/* 顶栏 */}
      <header className="border-b border-stone-200/70 dark:border-stone-700/60 bg-white/70 dark:bg-stone-900/40 backdrop-blur-md">
        <div className="mx-auto max-w-3xl px-3 sm:px-4 h-13 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link to={`/${carryParams()}`} aria-label="lobby" className="shrink-0 flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 dark:border-stone-700 text-stone-400 hover:text-primary-600 transition-colors">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
            </Link>
            <span className="flex items-center gap-1.5 text-primary-600 dark:text-primary-300 shrink-0">
              <GameIcon id={state.gameId} size={18} />
            </span>
            <span className="font-bold text-[14px] text-stone-700 dark:text-stone-200 truncate">
              {t(`${state.gameId}.name` as any)}
            </span>
            <button
              onClick={() => setRulesOpen(true)}
              className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold text-stone-400 hover:text-primary-600 dark:hover:text-primary-300 transition-colors"
            >
              {t('rules')}
            </button>
          </div>
          <RoomCodeChip code={state.code} />
        </div>
      </header>

      {/* 玩家条 */}
      <PlayersStrip state={state} />

      {/* 主舞台 */}
      <main className="flex-1 mx-auto w-full max-w-3xl px-3 sm:px-4 py-4 flex flex-col">
        {state.phase === 'waiting' ? (
          <WaitingRoom state={state} session={session} name={name} setName={setName} />
        ) : state.phase === 'closed' ? (
          <div className="flex-1 grid place-items-center">
            <ErrorCard message={t('roomClosedLeft')} />
          </div>
        ) : (
          Game && <Game state={state} session={session} />
        )}
      </main>

      {/* 贴纸互动条 */}
      {state.phase !== 'waiting' && <PokeDock session={session} />}

      {/* 飘浮贴纸 */}
      <FloatingPokes session={session} />

      {/* 结算面板 */}
      {state.phase === 'over' && <GameOverPanel state={state} session={session} />}

      {rulesOpen && <RulesDrawer gameId={state.gameId} onClose={() => setRulesOpen(false)} />}
    </div>
  );
}

function RoomCodeChip({ code }: { code: string }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/r/${code}${carryParams()}`);
    } catch {
      /* 剪贴板不可用就忽略 */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <button
      onClick={copy}
      title={t('tapCopy')}
      className="shrink-0 flex items-center gap-1.5 rounded-full border border-primary-200/80 dark:border-primary-700/50 bg-primary-50/60 dark:bg-primary-900/30 px-3 py-1.5 transition-colors hover:border-primary-400"
    >
      <span className="text-[10px] font-bold text-primary-500/80 dark:text-primary-300/70">{t('roomCode')}</span>
      <span className="font-display font-bold tracking-[0.18em] text-[13px] text-primary-700 dark:text-primary-200">{code}</span>
      <span className={cx('text-[10px] font-bold', copied ? 'text-primary-600' : 'text-stone-300 dark:text-stone-600')}>
        {copied ? t('copied') : '⧉'}
      </span>
    </button>
  );
}

function PlayersStrip({ state }: { state: RoomState }) {
  const { t } = useLang();
  const chips = ([0, 1] as Seat[]).map((seat) => {
    const me = seat === state.you;
    const isBot = !!state.bots?.[seat];
    const nm = isBot ? t('botName') : (state.names[seat] || `P${seat + 1}`);
    return { seat, me, nm, present: state.presence[seat], isBot };
  });
  return (
    <div className="mx-auto w-full max-w-3xl px-3 sm:px-4 pt-2.5">
      <div className="flex items-stretch gap-2">
        {chips.map((c, i) => (
          <React.Fragment key={c.seat}>
            {i === 1 && <div className="flex items-center text-[10px] font-bold text-stone-300 dark:text-stone-600 shrink-0">vs</div>}
            <div
              className={cx(
                'flex flex-1 min-w-0 items-center gap-2 rounded-xl border px-3 py-1.5 transition-colors',
                c.me
                  ? 'border-primary-200 dark:border-primary-800 bg-primary-50/60 dark:bg-primary-900/25'
                  : 'border-amber-200/80 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-900/15',
                !c.present && 'opacity-50',
              )}
            >
              <SeatDot seat={c.seat} />
              <span className="truncate text-[12.5px] font-semibold text-stone-700 dark:text-stone-200">{c.nm}</span>
              {c.isBot && (
                <span className="shrink-0 rounded-full bg-amber-500/15 dark:bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-700 dark:text-amber-300">
                  AI
                </span>
              )}
              {c.me && (
                <span className="shrink-0 rounded-full bg-primary-500/15 dark:bg-primary-400/20 px-1.5 py-0.5 text-[9px] font-bold text-primary-700 dark:text-primary-300">
                  {t('you')}
                </span>
              )}
              {c.present && (
                <span className="ml-auto shrink-0 h-1.5 w-1.5 rounded-full bg-primary-400 dark:bg-primary-500 animate-pulse-slow" />
              )}
            </div>
          </React.Fragment>
        ))}
      </div>
      {!state.presence[state.you === 0 ? 1 : 0] && state.phase !== 'waiting' && (
        <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-amber-600 dark:text-amber-400">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
          {t('peerOffline')}
        </p>
      )}
    </div>
  );
}

function WaitingRoom({ state, session, name, setName }: { state: RoomState; session: ReturnType<typeof useRoomSession>; name: string; setName: (n: string) => void }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const joined = state.presence[0] && state.presence[1];

  const share = async () => {
    const url = `${location.origin}/r/${state.code}${carryParams()}`;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try { await nav.share({ title: t('brand'), text: t('heroSub'), url }); return; } catch { /* 用户取消 */ }
    }
    try { await navigator.clipboard.writeText(url); } catch { /* ignore */ }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="flex-1 grid place-items-center py-6">
      <div className="w-full max-w-sm rounded-3xl border border-stone-200/90 dark:border-stone-700/70 bg-white dark:bg-stone-800/95 shadow-sm overflow-hidden">
        <div className="gold-hairline px-6 pt-6 pb-0" />
        <div className="px-6 pt-5 pb-6 text-center">
          <div className="flex justify-center">
            <div className={joined ? 'animate-pop-in' : 'animate-float-y'}>
              <Otter name={joined ? 'party' : 'sleepy'} size={72} />
            </div>
          </div>
          <p className={cx('mt-2 text-[14px] font-bold', joined ? 'text-primary-600 dark:text-primary-300' : 'text-stone-500 dark:text-stone-400')}>
            {joined ? t('friendJoined') : t('waitingFriend')}
          </p>
          {!joined && <p className="mt-1 text-[11.5px] text-stone-400 dark:text-stone-500">{t('startWhenJoin')}</p>}

          {/* 房间码 */}
          <div className="mt-5 rounded-2xl border border-stone-200/80 dark:border-stone-700/60 bg-stone-50/70 dark:bg-stone-900/50 py-4">
            <p className="text-[10px] font-bold tracking-wide text-stone-400">{t('roomCode')}</p>
            <p className="mt-1 font-display text-4xl font-extrabold tracking-[0.35em] text-primary-600 dark:text-primary-300 select-all">
              {state.code}
            </p>
          </div>

          <div className="mt-4 flex gap-2">
            <Btn kind="ghost" className="flex-1" onClick={share}>{copied ? t('copied') : t('copyLink')}</Btn>
            <Btn kind="ghost" size="md" onClick={() => { navigator.clipboard?.writeText(state.code); }}>{t('roomCode')}</Btn>
          </div>

          {/* AI 陪玩 */}
          {state.gameId === 'drawguess' ? (
            <p className="mt-4 text-center text-[11.5px] text-stone-400 dark:text-stone-500">{t('noBotGame')}</p>
          ) : !joined && (
            <div className="mt-4">
              <Btn kind="amber" className="w-full" onClick={() => session.summonBot().then(() => void 0)}>{t('summonBot')}</Btn>
              <p className="mt-1.5 text-center text-[11px] text-stone-400 dark:text-stone-500">{t('summonHint')}</p>
            </div>
          )}

          {/* 名字 */}
          <div className="mt-5 text-left">
            <label className="text-[11px] font-bold text-stone-400 dark:text-stone-500">{t('nameYou')}</label>
            <input
              value={name}
              maxLength={16}
              placeholder={t('namePlaceholder')}
              onChange={(e) => setName(e.target.value.slice(0, 16))}
              onBlur={() => { if (name.trim()) { localStorage.setItem('otterplay:name', name.trim()); socket.emit('rename', name.trim()); } }}
              className="mt-1 w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/80 dark:bg-stone-900/60 px-3.5 py-2 text-[14px] text-stone-800 dark:text-stone-100 outline-none focus:border-primary-400 transition-colors"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function PokeDock({ session }: { session: ReturnType<typeof useRoomSession> }) {
  const { t } = useLang();
  const coolRef = useRef(0);
  const [cooling, setCooling] = useState(false);
  const poke = (s: string) => {
    const now = Date.now();
    if (now - coolRef.current < 2500) return;
    coolRef.current = now;
    setCooling(true);
    setTimeout(() => setCooling(false), 2500);
    session.poke(s);
  };
  return (
    <div className="mx-auto w-full max-w-3xl px-3 sm:px-4 pb-3 pt-1">
      <div className="flex items-center justify-center gap-1.5">
        <span className="text-[10px] font-bold text-stone-300 dark:text-stone-600 mr-1">{t('pokeHint')}</span>
        {POKE_STICKERS.map((s) => (
          <button
            key={s}
            onClick={() => poke(s)}
            aria-label={`poke ${s}`}
            className={cx(
              'h-9 w-9 rounded-full grid place-items-center bg-white/70 dark:bg-stone-800/70 border border-stone-200/70 dark:border-stone-700/60',
              'hover:border-primary-400 hover:bg-primary-50/60 dark:hover:bg-primary-900/30 transition-all active:scale-90',
              cooling && 'opacity-40 pointer-events-none',
            )}
          >
            <img src={`/otter/${s}.webp`} alt="" className="h-6 w-6" draggable={false} />
          </button>
        ))}
      </div>
    </div>
  );
}

function FloatingPokes({ session }: { session: ReturnType<typeof useRoomSession> }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-16 z-40 flex justify-center">
      {session.pokes.map((p) => (
        <div
          key={p.id}
          className="absolute animate-msg-pop"
          style={{ left: `${28 + ((p.id * 37) % 44)}%` }}
        >
          <div className="animate-float-y">
            <img
              src={`/otter/${p.sticker}.webp`}
              alt=""
              className="h-16 w-16 drop-shadow-lg"
              draggable={false}
              style={{ transform: 'scale(-1,1)' }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function GameOverPanel({ state, session }: { state: RoomState; session: ReturnType<typeof useRoomSession> }) {
  const { t } = useLang();
  const over = state.over!;
  const iWon = over.winner === state.you;
  const oppName = state.names[state.you === 0 ? 1 : 0] || '—';
  const title = over.winner === null ? t('draw') : iWon ? t('win') : t('lose', { name: oppName });
  const bothReady = state.rematch[0] && state.rematch[1];
  const myReady = state.rematch[state.you];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div className="absolute inset-0 bg-stone-900/45 backdrop-blur-[3px]" />
      <div className="animate-msg-pop relative w-full max-w-sm rounded-3xl border border-stone-200/90 dark:border-stone-700/70 bg-white dark:bg-stone-800/95 shadow-2xl overflow-hidden">
        <div className="gold-hairline h-6" />
        <div className="px-8 pb-7 pt-2 text-center relative">
          {/* 爪印盖章 */}
          <div className="absolute right-5 top-1 animate-stamp text-primary-500/25 dark:text-primary-300/20">
            <PawPrint size={58} />
          </div>
          <div className="flex justify-center -mt-6">
            <Otter name={over.winner === null ? 'ok' : iWon ? 'party' : 'sad'} size={64} />
          </div>
          <h2 className="mt-2 font-display font-extrabold text-2xl text-stone-800 dark:text-stone-100">{title}</h2>

          {/* 再战状态 */}
          <div className="mt-5 flex items-center justify-center gap-3 text-[12px] font-bold">
            {([0, 1] as Seat[]).map((s) => (
              <span
                key={s}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 border',
                  state.rematch[s]
                    ? 'border-primary-300 dark:border-primary-700 bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                    : 'border-stone-200 dark:border-stone-700 text-stone-400',
                )}
              >
                <SeatDot seat={s} size={8} />
                {s === state.you ? t('you') : state.names[s] || `P${s + 1}`}
                {state.rematch[s] && '✓'}
              </span>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-2">
            <Btn
              size="lg"
              kind={myReady ? 'ghost' : 'primary'}
              onClick={() => session.rematch(!myReady)}
              disabled={bothReady}
            >
              {bothReady ? t('rematchReady') : myReady ? t('rematchWait', { name: oppName }) : t('rematch')}
            </Btn>
            <Btn kind="quiet" size="sm" onClick={session.leave}>{t('changeGame')}</Btn>
          </div>
          {state.bots?.[state.you === 0 ? 1 : 0] && bothReady && (
            <p className="mt-3 text-center text-[11px] text-stone-400 dark:text-stone-500">{t('botRematch')}</p>
          )}
        </div>
      </div>
    </div>
  );
}
