import React, { useRef } from 'react';
import type { GameProps } from './common';
import { BoardFrame, gridCellFromEvent, TurnLine } from './common';

const N = 15;

export default function Gomoku({ state, session }: GameProps) {
  const data = state.data;
  const board: number[][] = data.board;
  const svgRef = useRef<SVGSVGElement>(null);
  const myTurn = data.turn === state.you && !data.over && state.phase === 'playing';

  const tap = (e: React.PointerEvent) => {
    if (!myTurn || !svgRef.current) return;
    const cell = gridCellFromEvent(e, svgRef.current, N);
    if (!cell) return;
    const [r, c] = cell;
    if (board[r][c] !== 0) return;
    session.move({ r, c });
  };

  const winSet = new Set((data.winLine ?? []).map(([r, c]: [number, number]) => `${r}-${c}`));

  return (
    <div className="flex-1 flex flex-col">
      <TurnLine state={state} data={data} />
      <BoardFrame className="max-w-[min(94vw,560px)] p-3 sm:p-4 flex-1">
        <svg
          ref={svgRef}
          viewBox="0 0 15 15"
          className={myTurn ? 'w-full aspect-square cursor-pointer touch-manipulation' : 'w-full aspect-square'}
          onPointerDown={tap}
          role="grid"
          aria-label="Gomoku board"
        >
          <defs>
            <radialGradient id="stone-g" cx="0.35" cy="0.3" r="0.9">
              <stop offset="0%" stopColor="#5aab85" />
              <stop offset="60%" stopColor="#3e8e6d" />
              <stop offset="100%" stopColor="#2d6b52" />
            </radialGradient>
            <radialGradient id="stone-a" cx="0.35" cy="0.3" r="0.9">
              <stop offset="0%" stopColor="#f0a84e" />
              <stop offset="60%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#a85a05" />
            </radialGradient>
          </defs>
          {/* 网格线 */}
          {Array.from({ length: N }, (_, i) => (
            <React.Fragment key={i}>
              <line x1={0.5} y1={i + 0.5} x2={14.5} y2={i + 0.5} className="stroke-stone-300/70 dark:stroke-stone-600/60" strokeWidth="0.02" />
              <line x1={i + 0.5} y1={0.5} x2={i + 0.5} y2={14.5} className="stroke-stone-300/70 dark:stroke-stone-600/60" strokeWidth="0.02" />
            </React.Fragment>
          ))}
          {/* 星位 */}
          {[[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].map(([r, c]) => (
            <circle key={`${r}${c}`} cx={c + 0.5} cy={r + 0.5} r="0.09" className="fill-stone-400/70 dark:fill-stone-500/70" />
          ))}
          {/* 胜利连线 */}
          {data.winLine && (
            <polyline
              points={data.winLine.map(([r, c]: [number, number]) => `${c + 0.5},${r + 0.5}`).join(' ')}
              fill="none"
              stroke="#fff"
              strokeWidth="0.1"
              strokeLinecap="round"
              opacity="0.7"
            />
          )}
          {/* 棋子 */}
          {board.map((row, r) =>
            row.map((v, c) => {
              if (!v) return null;
              const key = `${r}-${c}`;
              const isLast = data.last && data.last.r === r && data.last.c === c;
              const isWin = winSet.has(key);
              return (
                <g key={key} className="animate-pop-in" style={{ transformOrigin: `${c + 0.5}px ${r + 0.5}px` }}>
                  <circle
                    cx={c + 0.5}
                    cy={r + 0.5}
                    r="0.43"
                    fill={v === 1 ? 'url(#stone-g)' : 'url(#stone-a)'}
                    stroke={isWin ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.12)'}
                    strokeWidth={isWin ? 0.07 : 0.02}
                  />
                  <circle cx={c + 0.35} cy={r + 0.33} r="0.1" fill="rgba(255,255,255,0.4)" />
                  {isLast && (
                    <circle cx={c + 0.5} cy={r + 0.5} r="0.14" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="0.05" />
                  )}
                </g>
              );
            }),
          )}
          {/* 最后一手提示环（空盘时） */}
          {!board.flat().some(Boolean) && myTurn && (
            <circle cx={7.5} cy={7.5} r="0.4" fill="none" stroke="rgba(62,142,109,0.35)" strokeWidth="0.05" strokeDasharray="0.12 0.1" />
          )}
        </svg>
      </BoardFrame>
    </div>
  );
}
