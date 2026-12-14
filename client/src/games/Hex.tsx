import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame, TurnLine } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 六贯棋：9×9 菱形六边形 SVG；绿连上下、琥珀连左右，胜利描金线
const N = 9;
const MY = 'rgb(62 142 109)';
const FOE = '#d97706';

// 菱形布局：格心在 (c + r*0.5) * s, (r + c*0.5) * s 的斜网格？标准 hex 展示用 pointy-top 交错网格。
// 简化：用「轴向坐标直接映射为平行四边形」，每格画正六边形（pointy-top），视觉即菱形棋盘。
const R = 0.5;
const VB_W = 10.6, VB_H = 8.7;

function hexPoints(cx: number, cy: number): string {
  const pts: string[] = [];
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 180 * (60 * k - 90);
    pts.push(`${(cx + R * Math.cos(a)).toFixed(3)},${(cy + R * Math.sin(a)).toFixed(3)}`);
  }
  return pts.join(' ');
}

export default function Hex({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const me = state.you;
  const board: number[] = data.board;
  // 格心：axial→pixel（pointy-top），r 纵向行、c 斜排列
  const center = (r: number, c: number): [number, number] => [Math.sqrt(3) * R * (c + r / 2) + 0.9, 1.5 * R * r + 0.9];
  const cellC = (i: number): [number, number] => center((i / N) | 0, i % N);

  const tap = (e: React.PointerEvent) => {
    if (!svg || data.over || data.turn !== me) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VB_W;
    const y = ((e.clientY - rect.top) / rect.height) * VB_H;
    let best = -1, bd = Infinity;
    for (let i = 0; i < N * N; i++) {
      if (board[i] !== 0) continue;
      const [hx, hy] = cellC(i);
      const d = Math.hypot(x - hx, y - hy);
      if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0 && bd < 0.72) session.move({ i: best });
  };

  const line = data.over?.line as number[] | undefined;

  return (
    <div className="flex-1 flex flex-col">
      <TurnLine state={state} data={data} />
      <p className="text-center text-[12px] font-semibold text-stone-500 dark:text-stone-400 -mt-1 mb-2">
        {me === 0 ? t('hexGoalYours') : t('hexGoalYoursLR')}
        {' · '}
        {me === 0 ? t('hexGoalTheirs', { name: state.names[1] || 'P2' }) : t('hexGoalTheirs', { name: state.names[0] || 'P1' })}
      </p>
      <BoardFrame className="max-w-[min(94vw,500px)] w-full mx-auto p-3">
        <svg
          ref={setSvg}
          viewBox="0 0 10.6 8.7"
          onPointerDown={tap}
          className={cx('w-full touch-manipulation select-none', data.turn === me && !data.over && 'cursor-pointer')}
          style={{ aspectRatio: '10.6/8.7' }}
        >
          <rect x="0" y="0" width="10.6" height="8.7" rx="0.4" className="fill-stone-50 dark:fill-stone-900/60" />
          {/* 边框：上/下=我的目标色，左/右=对手色 */}
          {me === 0 ? (
            <>
              <line x1="1.6" y1="0.4" x2="9.4" y2="0.4" stroke={MY} strokeWidth="0.09" strokeLinecap="round" />
              <line x1="1.6" y1="8.3" x2="9.4" y2="8.3" stroke={MY} strokeWidth="0.09" strokeLinecap="round" />
              <line x1="0.42" y1="0.9" x2="0.42" y2="7.8" stroke={FOE} strokeWidth="0.09" strokeLinecap="round" />
              <line x1="10.2" y1="0.9" x2="10.2" y2="7.8" stroke={FOE} strokeWidth="0.09" strokeLinecap="round" />
            </>
          ) : (
            <>
              <line x1="1.6" y1="0.4" x2="9.4" y2="0.4" stroke={FOE} strokeWidth="0.09" strokeLinecap="round" />
              <line x1="1.6" y1="8.3" x2="9.4" y2="8.3" stroke={FOE} strokeWidth="0.09" strokeLinecap="round" />
              <line x1="0.42" y1="0.9" x2="0.42" y2="7.8" stroke={MY} strokeWidth="0.09" strokeLinecap="round" />
              <line x1="10.2" y1="0.9" x2="10.2" y2="7.8" stroke={MY} strokeWidth="0.09" strokeLinecap="round" />
            </>
          )}
          {/* 格子 */}
          {board.map((v, i) => {
            const [hx, hy] = cellC(i);
            const isMine = data.turn === me && !data.over && v === 0;
            return (
              <polygon
                key={i}
                points={hexPoints(hx, hy)}
                className={cx(v === 0 && 'fill-stone-200/60 dark:fill-stone-800/50', isMine && 'hover:fill-primary-500/20 cursor-pointer')}
                stroke={v === 0 ? undefined : 'rgba(0,0,0,0.12)'}
                strokeWidth="0.02"
                fill={v === 1 ? MY : v === 2 ? FOE : undefined}
              />
            );
          })}
          {/* 胜利金线 */}
          {line && line.length > 1 && (
            <polyline
              points={line.map((i) => cellC(i).join(',')).join(' ')}
              fill="none" stroke="#d4af37" strokeWidth="0.09" strokeLinecap="round" strokeLinejoin="round" className="animate-pop-in"
            />
          )}
        </svg>
      </BoardFrame>
    </div>
  );
}
