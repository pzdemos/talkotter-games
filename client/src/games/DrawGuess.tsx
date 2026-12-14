import React, { useEffect, useRef, useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { Btn, cx, Otter } from '../ui';
import { useLang } from '../i18n';

// 心画心语：画布 4:3 固定内部分辨率，笔画按 0-1 归一化坐标同步
const CW = 800, CH = 600;
const PAPER = '#FFFDF8';
const PALETTE = ['#3a362e', '#3e8e6d', '#d97706', '#c2410c', '#1d4ed8', '#0284c7', '#7c3aed', '#be185d', '#57534e', PAPER];
const WIDTHS = [4, 10, 22];
const DRAW_MS = 90_000;

export default function DrawGuess({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const isDrawer = data.drawer === state.you;
  const [guess, setGuess] = useState('');
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const localPtsRef = useRef<[number, number][]>([]);
  const drawnCountRef = useRef(0);
  const [, forceRender] = useState(0);

  // —— 画布同步：增量画新笔画，undo/clear 全量重画 ——
  const strokes: any[] = data.strokes ?? [];
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    if (strokes.length < drawnCountRef.current) {
      ctx.fillStyle = PAPER;
      ctx.fillRect(0, 0, CW, CH);
      drawnCountRef.current = 0;
    }
    for (let i = drawnCountRef.current; i < strokes.length; i++) paintStroke(ctx, strokes[i]);
    drawnCountRef.current = strokes.length;
  }, [strokes.length]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, CW, CH);
    drawnCountRef.current = 0;
    strokes.forEach((s) => paintStroke(ctx, s));
    drawnCountRef.current = strokes.length;
  }, [data.round]);

  // 计时条
  useEffect(() => {
    if (data.phase !== 'drawing') return;
    const timer = setInterval(() => forceRender((n) => n + 1), 400);
    return () => clearInterval(timer);
  }, [data.phase, data.deadline]);

  // fx：接近提示
  const closeFx = session.fx.find((f) => f.type === 'close');

  const pos = (e: React.PointerEvent): [number, number] => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
  };

  const down = (e: React.PointerEvent) => {
    if (!isDrawer || data.phase !== 'drawing' || data.solvedBy !== null) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drawingRef.current = true;
    localPtsRef.current = [pos(e)];
  };
  const move = (e: React.PointerEvent) => {
    if (!drawingRef.current) return;
    e.preventDefault();
    const p = pos(e);
    const pts = localPtsRef.current;
    const last = pts[pts.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.004) return;
    pts.push(p);
    const ctx = canvasRef.current!.getContext('2d')!;
    paintSegment(ctx, last, p, { c: color, w: WIDTHS[width], e: color === 9 ? 1 : 0 });
  };
  const up = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = localPtsRef.current;
    if (pts.length >= 2) session.move({ type: 'stroke', pts, c: color, w: WIDTHS[width], e: color === 9 ? 1 : 0 });
    else {
      // 点一个点也画个小圆点
      const ctx = canvasRef.current!.getContext('2d')!;
      const [x, y] = pts[0] ?? [0.5, 0.5];
      paintSegment(ctx, [x, y], [x + 0.001, y], { c: color, w: WIDTHS[width], e: color === 9 ? 1 : 0 });
      session.move({ type: 'stroke', pts: [[x, y], [x + 0.001, y]], c: color, w: WIDTHS[width], e: color === 9 ? 1 : 0 });
    }
    localPtsRef.current = [];
  };

  const sendGuess = () => {
    const text = guess.trim();
    if (!text) return;
    session.move({ type: 'guess', text });
    setGuess('');
  };

  const remain = Math.max(0, (data.deadline ?? 0) - Date.now());
  const pct = data.phase === 'drawing' ? Math.min(100, (remain / DRAW_MS) * 100) : 0;
  const timeCritical = remain < 12_000;

  return (
    <div className="flex-1 flex flex-col">
      {/* 阶段头 */}
      <div className="flex items-center justify-between gap-2 mb-2.5 min-h-8">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2, 3].map((r) => (
            <span
              key={r}
              className={cx(
                'h-2 w-2 rounded-full',
                r === data.round && data.phase !== 'done' ? 'bg-primary-500 scale-125' : r < data.round ? 'bg-primary-400/50' : 'bg-stone-200 dark:bg-stone-700',
              )}
            />
          ))}
          <span className="ml-1.5 text-[11px] font-bold text-stone-400">
            {isDrawer ? t('dgYouDraw') : t('dgYouGuess')}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {([0, 1] as const).map((s) => (
            <span
              key={s}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-bold border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300"
            >
              <span className="h-2 w-2 rounded-full" style={{ background: s === 0 ? 'rgb(62 142 109)' : '#d97706' }} />
              {data.scores[s]}
            </span>
          ))}
        </div>
      </div>

      {/* 选词阶段 */}
      {data.phase === 'choosing' ? (
        isDrawer ? (
          <div className="flex-1 grid place-items-center">
            <div className="w-full max-w-sm text-center">
              <p className="font-display font-bold text-lg text-stone-700 dark:text-stone-200 mb-4">{t('dgPickPrompt')}</p>
              <div className="flex flex-col gap-2">
                {(data.options ?? []).map((w: { w: string; cat: string }, i: number) => (
                  <button
                    key={i}
                    onClick={() => session.move({ type: 'pick', i })}
                    className="btn-lodge flex items-center justify-between rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-4 py-3 text-left hover:border-primary-400 transition-colors active:scale-[0.98]"
                  >
                    <span className="font-bold text-[15px] text-stone-800 dark:text-stone-100">{w.w}</span>
                    <span className="rounded-full bg-stone-100 dark:bg-stone-700/70 px-2 py-0.5 text-[10px] font-bold text-stone-400">{w.cat}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 grid place-items-center">
            <div className="text-center animate-float-y">
              <Otter name="sleepy" size={64} />
              <p className="mt-2 text-[13.5px] text-stone-500 dark:text-stone-400">
                {t('dgPicking', { name: state.names[data.drawer] || '—' })}
              </p>
            </div>
          </div>
        )
      ) : (
        <>
          {/* 画布区 */}
          <BoardFrame className="p-2.5 sm:p-3 max-w-[min(96vw,720px)] w-full mx-auto">
            <div className="relative">
              <canvas
                ref={canvasRef}
                width={CW}
                height={CH}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
                className={cx(
                  'w-full rounded-xl border border-stone-200/70 dark:border-stone-700/50 touch-none block',
                  isDrawer && data.phase === 'drawing' ? 'cursor-crosshair' : 'cursor-default',
                )}
                style={{ aspectRatio: '4/3' }}
              />
              {/* 计时条 */}
              {data.phase === 'drawing' && (
                <div className="absolute -bottom-0 left-0 right-0 h-1 rounded-b-xl overflow-hidden bg-stone-100 dark:bg-stone-700/50">
                  <div
                    className={cx('h-full transition-[width] duration-300', timeCritical ? 'bg-red-400' : 'bg-primary-400')}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
              {/* 接近提示 toast */}
              {closeFx && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 animate-msg-pop rounded-full bg-amber-400/95 text-white text-[12px] font-bold px-4 py-1.5 shadow-lg pointer-events-none">
                  {t('dgTooClose')}
                </div>
              )}
              {/* 揭晓 */}
              {data.phase === 'reveal' && (
                <div className="absolute inset-0 grid place-items-center rounded-xl bg-stone-900/45 backdrop-blur-[2px]">
                  <div className="text-center animate-msg-pop">
                    <p className="text-[12px] font-bold text-white/80">{data.solvedBy !== null ? t('dgGuessed', { name: state.names[data.solvedBy] || '—' }) : t('dgTimesUp')}</p>
                    <p className="mt-1 text-[11px] text-white/60">{t('dgRevealWord')}</p>
                    <p className="font-display font-extrabold text-2xl text-white tracking-wide">{data.word}</p>
                  </div>
                </div>
              )}
            </div>

            {/* 画具条（画者） */}
            {isDrawer && data.phase === 'drawing' && (
              <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 flex-wrap">
                  {PALETTE.map((c, i) => (
                    <button
                      key={i}
                      onClick={() => setColor(i)}
                      aria-label={`color ${i}`}
                      className={cx(
                        'h-7 w-7 rounded-full border-2 transition-transform',
                        color === i ? 'scale-110 border-stone-400 dark:border-stone-300' : 'border-transparent hover:scale-105',
                      )}
                      style={{ background: c === PAPER ? 'linear-gradient(135deg,#fff 50%,#e7e0d2 50%)' : c }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 rounded-full border border-stone-200 dark:border-stone-700 px-1.5 py-1">
                    {WIDTHS.map((w, i) => (
                      <button
                        key={i}
                        onClick={() => setWidth(i)}
                        aria-label={`width ${i}`}
                        className={cx('grid place-items-center h-6 w-6 rounded-full', width === i ? 'bg-primary-100 dark:bg-primary-900/60' : '')}
                      >
                        <span className="rounded-full bg-stone-600 dark:bg-stone-300" style={{ width: 4 + i * 4, height: 4 + i * 4 }} />
                      </button>
                    ))}
                  </div>
                  <Btn kind="ghost" size="sm" onClick={() => session.move({ type: 'undo' })}>
                    <UndoIcon />
                  </Btn>
                  <Btn kind="ghost" size="sm" onClick={() => session.move({ type: 'clear' })}>{t('bsReset')}</Btn>
                </div>
              </div>
            )}
          </BoardFrame>

          {/* 猜词区（猜者） */}
          {!isDrawer && data.phase === 'drawing' && (
            <div className="mt-3 max-w-[min(96vw,720px)] w-full mx-auto">
              {/* 词格 */}
              {data.wordLen > 0 && (
                <div className="flex justify-center gap-1 mb-3 flex-wrap">
                  {Array.from({ length: data.wordLen }, (_, i) => (
                    <WordTile key={i} />
                  ))}
                </div>
              )}
              {data.category && (
                <p className="text-center text-[11px] font-bold tracking-wide text-stone-400 mb-2">{data.category}</p>
              )}
              <div className="flex gap-2">
                <input
                  value={guess}
                  onChange={(e) => setGuess(e.target.value.slice(0, 40))}
                  onKeyDown={(e) => e.key === 'Enter' && sendGuess()}
                  placeholder={t('dgGuessPlaceholder')}
                  className="min-w-0 flex-1 rounded-full border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 px-4 py-2.5 text-[14px] text-stone-800 dark:text-stone-100 outline-none focus:border-primary-400 transition-colors"
                />
                <Btn onClick={sendGuess} disabled={!guess.trim()}>{t('dgSend')}</Btn>
              </div>
              {/* 猜测流 */}
              <div className="mt-2.5 flex flex-col gap-1 max-h-32 overflow-y-auto custom-scroll">
                {(data.guesses ?? []).slice(-8).map((g: any, i: number) => (
                  <div
                    key={i}
                    className={cx(
                      'animate-msg-pop inline-flex items-center gap-2 self-start rounded-full border px-3 py-1 text-[12.5px]',
                      g.kind === 'correct'
                        ? 'border-primary-300 dark:border-primary-700 bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-bold'
                        : g.kind === 'close'
                          ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                          : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300',
                    )}
                  >
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ background: g.seat === 0 ? 'rgb(62 142 109)' : '#d97706' }} />
                    {g.text}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 画者的提示 */}
          {isDrawer && data.phase === 'drawing' && (
            <p className="mt-2.5 text-center text-[12px] font-bold text-stone-500 dark:text-stone-400">
              {data.word} · {t('dgDrawPrompt')}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function WordTile() {
  return <span className="inline-block h-6 w-5 rounded-sm border-b-2 border-stone-300 dark:border-stone-600" />;
}

function paintStroke(ctx: CanvasRenderingContext2D, s: any) {
  const pts: [number, number][] = s.pts;
  for (let i = 1; i < pts.length; i++) {
    paintSegment(ctx, pts[i - 1], pts[i], s);
  }
  if (pts.length === 1) paintSegment(ctx, pts[0], [pts[0][0] + 0.001, pts[0][1]], s);
}

function paintSegment(ctx: CanvasRenderingContext2D, a: [number, number], b: [number, number], s: { c: number; w: number; e?: number }) {
  ctx.strokeStyle = s.e ? PAPER : PALETTE[s.c] ?? PALETTE[0];
  ctx.lineWidth = s.e ? Math.max(14, s.w * 2.4) : s.w;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(a[0] * CW, a[1] * CH);
  ctx.lineTo(b[0] * CW, b[1] * CH);
  ctx.stroke();
}

function UndoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10a6 6 0 016 6v1" />
    </svg>
  );
}
