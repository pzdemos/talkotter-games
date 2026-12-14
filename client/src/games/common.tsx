import React from 'react';
import type { RoomState } from '../net';
import type { useRoomSession } from '../net';
import { useLang } from '../i18n';
import { cx } from '../ui';

export interface GameProps {
  state: RoomState;
  session: ReturnType<typeof useRoomSession>;
}

export const SEAT_HEX = ['rgb(62,142,109)', '#d97706'];

// 回合状态条：轮到你 / 等对方
export function TurnLine({ state, data, playing, extra }: { state: RoomState; data: any; playing?: boolean; extra?: string }) {
  const { t } = useLang();
  const oppName = state.names[state.you === 0 ? 1 : 0] || '—';
  const myTurn = data?.turn === state.you;
  const waiting = !data?.over && !myTurn;
  return (
    <div className="flex items-center justify-center gap-2 mb-3 min-h-8">
      {extra !== undefined ? (
        <p className="text-[13px] font-semibold text-stone-600 dark:text-stone-300">{extra}</p>
      ) : data?.over ? null : myTurn || playing ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-500/12 dark:bg-primary-400/15 px-3.5 py-1 text-[12.5px] font-bold text-primary-700 dark:text-primary-300">
          <span className="h-1.5 w-1.5 rounded-full bg-primary-500 animate-pulse" />
          {t('yourMove')}
        </span>
      ) : waiting ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 dark:bg-stone-700/60 px-3.5 py-1 text-[12.5px] font-semibold text-stone-500 dark:text-stone-400">
          {t('waitingMove', { name: oppName })}
        </span>
      ) : null}
    </div>
  );
}

// 落子点击工具：把 pointer 事件换算成棋盘格
export function gridCellFromEvent(e: { clientX: number; clientY: number }, el: SVGSVGElement | HTMLElement, n: number): [number, number] | null {
  const rect = el.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  const c = Math.floor(x * n);
  const r = Math.floor(y * n);
  return [Math.min(r, n - 1), Math.min(c, n - 1)];
}

export function BoardFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cx('mx-auto w-full rounded-3xl border border-stone-200/80 dark:border-stone-700/60 bg-white dark:bg-stone-800/70 shadow-sm', className)}>
      {children}
    </div>
  );
}
