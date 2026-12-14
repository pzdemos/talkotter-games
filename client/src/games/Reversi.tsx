import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame, TurnLine, gridCellFromEvent } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 黑白棋：8×8 SVG 棋盘，合法点淡显，釉色圆子
const N = 8;
const MY = 'rgb(62 142 109)'; // 我方釉（落点指示用主色）
const FOE = '#d97706';

export default function Reversi({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const counts: [number, number] = data.counts ?? [2, 2];
  const board: number[] = data.board;
  const me = state.you;
  const myMark = me + 1;

  // 合法落点（客户端镜像翻转判定，纯展示）
  const legal = new Set<number>();
  if (!data.over && data.turn === me) {
    const foe = 3 - myMark;
    const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    for (let i = 0; i < 64; i++) {
      if (board[i] !== 0) continue;
      const r = (i / 8) | 0, c = i % 8;
      let ok = false;
      for (const [dr, dc] of DIRS) {
        let rr = r + dr, cc = c + dc, seen = 0;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === foe) { seen++; rr += dr; cc += dc; }
        if (seen && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === myMark) { ok = true; break; }
      }
      if (ok) legal.add(i);
    }
  }

  const tap = (e: React.PointerEvent) => {
    if (!svg || data.over) return;
    const cell = gridCellFromEvent(e, svg, N);
    if (!cell) return;
    const i = cell[0] * 8 + cell[1];
    if (!legal.has(i)) return;
    session.move({ i });
  };

  const passes = (data.fx ?? []).filter((f: any) => f.type === 'pass');

  return (
    <div className="flex-1 flex flex-col">
      {/* 棋数条 */}
      <div className="flex items-center justify-center gap-4 mb-2 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-2">
            <span className="h-4 w-4 rounded-full shadow-inner" style={{ background: s === 0 ? MY : FOE }} />
            <span className={cx('text-lg font-bold tabular-nums', data.turn === s && !data.over ? 'text-primary-700 dark:text-primary-300' : 'text-stone-600 dark:text-stone-300')}>
              {counts[s]}
            </span>
          </div>
        ))}
      </div>
      <TurnLine state={state} data={data} />
      {passes.length > 0 && (
        <p className="text-center text-[12px] font-semibold text-amber-600 dark:text-amber-400 -mt-1 mb-1">
          {t('rvPass', { name: passes[passes.length - 1].seat === me ? t('you') : state.names[passes[passes.length - 1].seat] || `P${passes[passes.length - 1].seat + 1}` })}
        </p>
      )}
      <BoardFrame className="max-w-[min(92vw,470px)] w-full mx-auto p-3">
        <svg
          ref={setSvg}
          viewBox="0 0 8 8"
          onPointerDown={tap}
          className={cx('w-full touch-manipulation select-none', data.turn === me && !data.over && 'cursor-pointer')}
          style={{ aspectRatio: '1' }}
        >
          {/* 纸感底 */}
          <rect x="0" y="0" width="8" height="8" rx="0.3" className="fill-stone-100 dark:fill-stone-900/60" />
          {Array.from({ length: 9 }, (_, k) => (
            <g key={k} className="stroke-stone-300/70 dark:stroke-stone-600/50" strokeWidth="0.02">
              <line x1={k} y1="0" x2={k} y2="8" />
              <line x1="0" y1={k} x2="8" y2={k} />
            </g>
          ))}
          {/* 星位 */}
          {[[2, 2], [6, 2], [2, 6], [6, 6]].map(([r, c]) => (
            <circle key={`${r}${c}`} cx={c + 0.5} cy={r + 0.5} r="0.05" className="fill-stone-300 dark:fill-stone-600" />
          ))}
          {/* 合法落点 */}
          {data.turn === me && !data.over && [...legal].map((i) => (
            <circle key={`l${i}`} cx={(i % 8) + 0.5} cy={((i / 8) | 0) + 0.5} r="0.14" className="fill-primary-500/25" />
          ))}
          {/* 棋子 */}
          {board.map((v, i) => v === 0 ? null : (
            <g key={i} className="animate-pop-in">
              <circle
                cx={(i % 8) + 0.5} cy={((i / 8) | 0) + 0.5} r="0.38"
                fill={v === 1 ? MY : FOE}
                stroke="rgba(0,0,0,0.15)" strokeWidth="0.03"
              />
              <circle cx={(i % 8) + 0.38} cy={((i / 8) | 0) + 0.38} r="0.1" fill="rgba(255,255,255,0.35)" />
            </g>
          ))}
        </svg>
      </BoardFrame>
    </div>
  );
}
