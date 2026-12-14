import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame, TurnLine } from './common';
import { cx } from '../ui';

const COLS = 7, ROWS = 6;

export default function Connect4({ state, session }: GameProps) {
  const data = state.data;
  const board: number[][] = data.board;
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const myTurn = data.turn === state.you && !data.over && state.phase === 'playing';

  const drop = (c: number) => {
    if (!myTurn) return;
    session.move({ c });
  };

  const winSet = new Set((data.winLine ?? []).map(([r, c]: [number, number]) => `${r}-${c}`));

  return (
    <div className="flex-1 flex flex-col">
      <TurnLine state={state} data={data} />
      <BoardFrame className="max-w-[min(96vw,560px)] p-3 sm:p-4">
        {/* 悬停 ghost 行 */}
        <div className="grid grid-cols-7 mb-1.5 px-1" aria-hidden>
          {Array.from({ length: COLS }, (_, c) => (
            <div key={c} className="grid place-items-center h-5">
              {hoverCol === c && myTurn && (
                <span
                  className="h-3.5 w-3.5 rounded-full opacity-60"
                  style={{ background: state.you === 0 ? '#3e8e6d' : '#d97706' }}
                />
              )}
            </div>
          ))}
        </div>
        <div
          className="relative rounded-2xl p-1.5 sm:p-2"
          style={{ background: 'linear-gradient(180deg, rgb(62 142 109 / .12), rgb(62 142 109 / .05))' }}
          onMouseLeave={() => setHoverCol(null)}
        >
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {Array.from({ length: ROWS * COLS }, (_, i) => {
              const r = (i / COLS) | 0;
              const c = i % COLS;
              const v = board[r][c];
              const isWin = winSet.has(`${r}-${c}`);
              const isLast = data.last && data.last.r === r && data.last.c === c;
              return (
                <div
                  key={i}
                  className="relative grid place-items-center aspect-square rounded-full bg-[#f5f0e8] dark:bg-[#211e19] shadow-[inset_0_2px_4px_rgba(0,0,0,0.12)]"
                >
                  {v !== 0 && (
                    <span
                      className={cx('absolute inset-[9%] rounded-full animate-drop-in', isWin && 'ring-2 ring-white/90 dark:ring-white/60')}
                      style={{
                        background: v === 1
                          ? 'radial-gradient(circle at 35% 30%, #5aab85, #3e8e6d 60%, #2d6b52)'
                          : 'radial-gradient(circle at 35% 30%, #f0a84e, #d97706 60%, #a85a05)',
                      }}
                    >
                      {isLast && (
                        <span className="absolute left-[22%] top-[18%] h-[26%] w-[26%] rounded-full bg-white/45" />
                      )}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {/* 列点击层 */}
          <div className="absolute inset-0 grid grid-cols-7">
            {Array.from({ length: COLS }, (_, c) => (
              <button
                key={c}
                aria-label={`column ${c + 1}`}
                disabled={!myTurn || board[0][c] !== 0}
                onClick={() => drop(c)}
                onMouseEnter={() => setHoverCol(c)}
                className={cx('h-full w-full', myTurn && board[0][c] === 0 ? 'cursor-pointer' : 'cursor-default')}
              />
            ))}
          </div>
        </div>
      </BoardFrame>
    </div>
  );
}
