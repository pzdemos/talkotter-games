import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame, TurnLine } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 点格棋：5×5 点阵 SVG，连线用釉色，成格填淡釉
const D = 4, PTS = 5;
const MY = 'rgb(62 142 109)';
const FOE = '#d97706';
const PAD = 0.45, SPAN = PTS - 1;

export default function Dots({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const me = state.you;
  const scores: [number, number] = data.scores;

  // 命中检测：找最近的边（闭包无法收窄，直接收集全部候选再选最近）
  const tap = (e: React.PointerEvent) => {
    if (!svg || data.over || data.turn !== me) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * (SPAN + PAD * 2) - PAD;
    const y = ((e.clientY - rect.top) / rect.height) * (SPAN + PAD * 2) - PAD;
    const cands: { t: 'h' | 'v'; i: number; d: number }[] = [];
    const consider = (t: 'h' | 'v', i: number, mx: number, my: number, hx: number, hy: number) => {
      const dx = x - (mx + (hx - mx) / 2), dy = y - (my + (hy - my) / 2);
      const half = Math.abs(hx - mx) + Math.abs(hy - my);
      const d = Math.hypot(dx, dy) - half / 2 + 0.12;
      if (d < 0) cands.push({ t, i, d });
    };
    for (let r = 0; r < PTS; r++) for (let c = 0; c < D; c++) {
      if (data.h[r * D + c] !== null) continue;
      consider('h', r * D + c, c, r, c + 1, r);
    }
    for (let r = 0; r < D; r++) for (let c = 0; c < PTS; c++) {
      if (data.v[r * (D + 1) + c] !== null) continue;
      consider('v', r * (D + 1) + c, c, r, c, r + 1);
    }
    const best = cands.sort((a, b) => a.d - b.d)[0];
    if (best) session.move({ t: best.t, i: best.i });
  };

  const pt = (r: number, c: number): [number, number] => [PAD + c, PAD + r];
  const hex = (s: number) => (s === 0 ? MY : FOE);

  return (
    <div className="flex-1 flex flex-col">
      <div className="flex items-center justify-center gap-4 mb-2 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded" style={{ background: s === 0 ? MY : FOE }} />
            <span className={cx('text-lg font-bold tabular-nums', data.turn === s && !data.over ? 'text-primary-700 dark:text-primary-300' : 'text-stone-600 dark:text-stone-300')}>
              {scores[s]}
            </span>
            <span className="text-[11px] font-semibold text-stone-400">{t('score')}</span>
          </div>
        ))}
      </div>
      <TurnLine state={state} data={data} />
      <BoardFrame className="max-w-[min(92vw,440px)] w-full mx-auto p-3">
        <svg
          ref={setSvg}
          viewBox={`0 0 ${SPAN + PAD * 2} ${SPAN + PAD * 2}`}
          onPointerDown={tap}
          className={cx('w-full touch-manipulation select-none', data.turn === me && !data.over && 'cursor-pointer')}
          style={{ aspectRatio: '1' }}
        >
          <rect x="0" y="0" width={SPAN + PAD * 2} height={SPAN + PAD * 2} rx="0.4" className="fill-stone-50 dark:fill-stone-900/60" />
          {/* 成格填色 */}
          {(data.boxes as (number | null)[]).map((owner, b) => owner === null ? null : (
            <rect
              key={`b${b}`}
              x={PAD + (b % D) + 0.08} y={PAD + ((b / D) | 0) + 0.08}
              width={0.84} height={0.84} rx="0.12"
              fill={hex(owner)} opacity="0.18"
              className="animate-pop-in"
            />
          ))}
          {/* 已画边 */}
          {(data.h as (number | null)[]).map((owner, i) => owner === null ? null : (() => {
            const r = (i / D) | 0, c = i % D;
            const [x1, y1] = pt(r, c), [x2, y2] = pt(r, c + 1);
            return <line key={`h${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={hex(owner)} strokeWidth="0.09" strokeLinecap="round" className="animate-pop-in" />;
          })())}
          {(data.v as (number | null)[]).map((owner, i) => owner === null ? null : (() => {
            const r = (i / (D + 1)) | 0, c = i % (D + 1);
            const [x1, y1] = pt(r, c), [x2, y2] = pt(r + 1, c);
            return <line key={`v${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={hex(owner)} strokeWidth="0.09" strokeLinecap="round" className="animate-pop-in" />;
          })())}
          {/* 点阵 */}
          {Array.from({ length: PTS * PTS }, (_, k) => {
            const r = (k / PTS) | 0, c = k % PTS;
            const [x, y] = pt(r, c);
            return <circle key={k} cx={x} cy={y} r="0.075" className="fill-stone-400 dark:fill-stone-500" />;
          })}
        </svg>
      </BoardFrame>
    </div>
  );
}
