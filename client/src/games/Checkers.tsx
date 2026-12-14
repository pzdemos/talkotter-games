import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame, TurnLine } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

const MY = 'rgb(62 142 109)';
const FOE = '#d97706';

interface Mv { from: number; to: number }

export default function Checkers({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const [picked, setPicked] = useState<number | null>(null);
  const me = state.you;
  const board: number[] = data.board;
  const owner = (v: number) => (v === 1 || v === 3 ? 0 : v === 2 || v === 4 ? 1 : -1);

  // 视角内合法着法：引擎 movesFor 未下发，客户端镜像判定（含必吃）
  const legal = (): Mv[] => {
    if (data.over || data.turn !== me) return [];
    const fwd = me === 0 ? -1 : 1;
    const eats: Mv[] = [], slides: Mv[] = [];
    for (let i = 0; i < 64; i++) {
      if (owner(board[i]) !== me) continue;
      if (data.mustCont !== null && data.mustCont !== undefined && i !== data.mustCont) continue;
      const r = (i / 8) | 0, c = i % 8;
      const king = board[i] >= 3;
      const dirs = king ? [[fwd, -1], [fwd, 1], [-fwd, -1], [-fwd, 1]] : [[fwd, -1], [fwd, 1]];
      for (const [dr, dc] of dirs) {
        const mr = r + dr, mc = c + dc, tr = r + 2 * dr, tc = c + 2 * dc;
        if (tr >= 0 && tr < 8 && tc >= 0 && tc < 8) {
          const mid = board[mr * 8 + mc];
          if (mid !== 0 && owner(mid) === 1 - me && board[tr * 8 + tc] === 0) eats.push({ from: i, to: tr * 8 + tc });
        }
        if (!data.mustCont && board[(r + dr) * 8 + (c + dc)] === 0 && (r + dr) >= 0 && (r + dr) < 8 && (c + dc) >= 0 && (c + dc) < 8) {
          slides.push({ from: i, to: (r + dr) * 8 + (c + dc) });
        }
      }
    }
    return eats.length ? eats : slides;
  };
  const moves = legal();
  const mustJump = moves.length > 0 && moves.some((m) => Math.abs(((m.to / 8) | 0) - ((m.from / 8) | 0)) === 2);
  const fromCells = new Set(moves.map((m) => m.from));
  const toCells = new Set(moves.filter((m) => picked === null || m.from === picked).map((m) => m.to));

  const tap = (i: number) => {
    if (data.over || data.turn !== me) return;
    if (picked !== null && toCells.has(i)) {
      const mv = moves.find((m) => m.from === picked && m.to === i);
      if (mv) { session.move({ from: mv.from, to: mv.to }); setPicked(null); return; }
    }
    if (fromCells.has(i)) { setPicked(picked === i ? null : i); return; }
    setPicked(null);
  };

  return (
    <div className="flex-1 flex flex-col">
      <TurnLine state={state} data={data} extra={mustJump && data.turn === me ? t('ckMustJump') : undefined} />
      <BoardFrame className="max-w-[min(92vw,470px)] w-full mx-auto p-3">
        <div className="grid grid-cols-8 rounded-xl overflow-hidden select-none touch-manipulation" style={{ aspectRatio: '1' }}>
          {board.map((v, i) => {
            const r = (i / 8) | 0, c = i % 8;
            const dark = (r + c) % 2 === 1;
            const own = owner(v);
            return (
              <button
                key={i}
                onClick={() => tap(i)}
                aria-label={`sq${i}`}
                className={cx(
                  'relative grid place-items-center',
                  dark ? 'bg-stone-300/70 dark:bg-stone-700/50' : 'bg-stone-100 dark:bg-stone-800/40',
                  toCells.has(i) && 'bg-primary-500/20 dark:bg-primary-400/20',
                )}
              >
                {fromCells.has(i) && <span className="absolute inset-1 rounded-full border-2 border-dashed border-primary-500/50" />}
                {v !== 0 && (
                  <span
                    className={cx('relative block h-[72%] w-[72%] rounded-full shadow animate-pop-in', data.mustCont === i && 'ring-2 ring-amber-400 animate-pulse')}
                    style={{
                      background: own === 0 ? MY : FOE,
                      boxShadow: 'inset 0 -3px 4px rgba(0,0,0,0.25), inset 0 2px 3px rgba(255,255,255,0.35)',
                    }}
                  >
                    {v >= 3 && <span className="absolute inset-0 grid place-items-center text-[10px]">👑</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </BoardFrame>
    </div>
  );
}
