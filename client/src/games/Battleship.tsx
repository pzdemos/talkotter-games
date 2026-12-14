import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame, TurnLine } from './common';
import { Btn, cx } from '../ui';
import { useLang } from '../i18n';

// 海战棋：座位0 绿色舰队 vs 座位1 琥珀舰队
const N = 10;
const SIZES = [5, 4, 3, 3, 2];
const SHIP_NAMES_EN = ['Carrier', 'Battleship', 'Cruiser', 'Submarine', 'Destroyer'];
const SHIP_NAMES_ZH = ['航空母舰', '战列舰', '巡洋舰', '潜艇', '驱逐舰'];

type Placement = { id: number; r: number; c: number; dir: 0 | 1 };

export default function Battleship({ state, session }: GameProps) {
  const data = state.data;
  const { t, lang } = useLang();
  const myTurn = data.turn === state.you && !data.over && state.phase === 'playing';
  const placing = data.phase === 'placing';
  const myPlaced = data.placed[state.you];
  const enemy = (state.you === 0 ? 1 : 0) as 0 | 1;

  // 开炮结果反馈（服务端 lastShot 驱动）
  const shot = data.lastShot;
  const myShot = shot && shot.by === state.you;
  const feedback =
    !shot || placing
      ? null
      : myShot
        ? shot.result === 'sunk'
          ? t('bsSunk')
          : shot.result === 'hit'
            ? t('bsHit')
            : t('bsMiss')
        : shot.result === 'miss'
          ? null // 对方脱靶不用惊动你
          : t('bsTheyHit');

  return (
    <div className="flex-1 flex flex-col">
      <TurnLine
        state={state}
        data={data}
        extra={
          placing
            ? !myPlaced
              ? t('bsPlacePrompt')
              : t('bsWaitingPlace', { name: state.names[enemy] || '—' })
            : data.over
              ? undefined
              : myTurn
                ? t('bsFirePrompt')
                : t('bsWaitingFire', { name: state.names[enemy] || '—' })
        }
      />
      {feedback && (
        <div className="flex justify-center mb-2.5 min-h-6">
          <span
            className={cx(
              'animate-msg-pop inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[12.5px] font-bold border',
              shot.result === 'sunk'
                ? 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300'
                : shot.result === 'hit'
                  ? myShot
                    ? 'border-primary-300 dark:border-primary-700 bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                    : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300'
                  : 'border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-500 dark:text-stone-400',
            )}
          >
            {feedback}
          </span>
        </div>
      )}
      <div className="grid gap-3 sm:gap-4 sm:grid-cols-2 max-w-[min(96vw,900px)] mx-auto w-full">
        <BoardFrame className="p-3">
          <SectionTitle label={t('bsMyFleet')} seat={state.you} />
          {placing && !myPlaced ? (
            <PlacementBoard onDone={(ships) => session.move({ type: 'place', ships })} lang={lang} t={t} />
          ) : (
            <FleetGrid
              board={data.boards[0]}
              shots={data.shots[0]}
              own
              dim={!placing}
            />
          )}
          {placing && myPlaced && (
            <p className="mt-2.5 text-center text-[12px] font-bold text-primary-600 dark:text-primary-300">{t('bsReady')}</p>
          )}
        </BoardFrame>
        <BoardFrame className="p-3">
          <SectionTitle label={t('bsEnemyWaters')} seat={enemy} />
          {placing ? (
            <div className="grid place-items-center aspect-square max-w-[420px] mx-auto w-full rounded-xl border border-dashed border-stone-200 dark:border-stone-700 text-stone-300 dark:text-stone-600 text-[12px] text-center px-6">
              {t('bsWaitingPlace', { name: state.names[enemy] || '—' })}
            </div>
          ) : (
            <EnemyGrid
              shots={data.shots[1]}
              ships={data.boards[1].ships}
              sunk={data.sunk[enemy]}
              canFire={myTurn}
              onFire={(r, c) => session.move({ r, c })}
            />
          )}
        </BoardFrame>
      </div>
    </div>
  );
}

function SectionTitle({ label, seat }: { label: string; seat: 0 | 1 }) {
  return (
    <div className="flex items-center gap-2 mb-2">
      <span
        className="h-2.5 w-2.5 rounded-full"
        style={{ background: seat === 0 ? 'rgb(62 142 109)' : '#d97706' }}
      />
      <span className="text-[12px] font-bold text-stone-600 dark:text-stone-300">{label}</span>
    </div>
  );
}

/* ---------- 布阵 ---------- */
function PlacementBoard({ onDone, lang, t }: { onDone: (ships: Placement[]) => void; lang: string; t: any }) {
  const [ships, setShips] = useState<Placement[]>([]);
  const [sel, setSel] = useState(0);
  const names = lang === 'zh' ? SHIP_NAMES_ZH : SHIP_NAMES_EN;

  const cellTaken = (r: number, c: number, ignore?: number) =>
    ships.some((s, idx) => {
      if (idx === ignore) return false;
      const size = SIZES[s.id];
      for (let i = 0; i < size; i++) {
        const rr = s.dir === 1 ? s.r + i : s.r;
        const cc = s.dir === 1 ? s.c : s.c + i;
        if (rr === r && cc === c) return true;
      }
      return false;
    });

  const tapCell = (r: number, c: number) => {
    if (sel >= 5 || ships.length >= 5) return;
    if (ships.length > sel) {
      // 已放到下一艘 → 先换选中
      setSel(ships.length);
      return;
    }
    const id = sel;
    const size = SIZES[id];
    // 点击同一格换向
    const existing = ships.findIndex((s) => s.r === r && s.c === c && s.id === id);
    if (existing >= 0) {
      const nd = (ships[existing].dir === 1 ? 0 : 1) as 0 | 1;
      const fits = (nd === 1 ? r + size : r) < N && (nd === 0 ? c + size : c) < N;
      const clash = Array.from({ length: size }, (_, i) => cellTaken(nd === 1 ? r + i : r, nd === 0 ? c + i : c, existing)).some(Boolean);
      if (fits && !clash) setShips(ships.map((s, i) => (i === existing ? { ...s, dir: nd } : s)));
      return;
    }
    // 常规放置：默认水平，越界自动转竖，竖也越界则自动贴边
    let dir: 0 | 1 = 0;
    let rr = r, cc = c;
    if (c + size > N) { dir = 1; }
    if (dir === 1 && r + size > N) { dir = 0; cc = N - size; }
    const cells = Array.from({ length: size }, (_, i) => (dir === 1 ? [rr + i, cc] : [rr, cc + i]));
    if (cells.some(([a, b]) => cellTaken(a, b))) return;
    const next = [...ships.slice(0, id), { id, r: rr, c: cc, dir }, ...ships.slice(id + 1)].slice(0, 5);
    setShips(next);
    setSel(Math.min(next.length, 4));
  };

  const reset = () => { setShips([]); setSel(0); };
  const randomize = () => {
    for (;;) {
      const taken = new Set<string>();
      const out: Placement[] = [];
      let ok = true;
      for (let id = 0; id < 5 && ok; id++) {
        let tries = 0;
        for (; tries < 200; tries++) {
          const dir = (Math.random() < 0.5 ? 0 : 1) as 0 | 1;
          const r = Math.floor(Math.random() * (dir === 1 ? N - SIZES[id] + 1 : N));
          const c = Math.floor(Math.random() * (dir === 0 ? N - SIZES[id] + 1 : N));
          const cells = Array.from({ length: SIZES[id] }, (_, i) => `${dir === 1 ? r + i : r},${dir === 0 ? c + i : c}`);
          if (cells.some((k) => taken.has(k))) continue;
          cells.forEach((k) => taken.add(k));
          out.push({ id, r, c, dir });
          break;
        }
        if (tries >= 200) ok = false;
      }
      if (ok && out.length === 5) { setShips(out); setSel(5); return; }
    }
  };

  const shipAtCell = (r: number, c: number) => {
    const idx = ships.findIndex((s) => {
      const size = SIZES[s.id];
      for (let i = 0; i < size; i++) {
        const rr = s.dir === 1 ? s.r + i : s.r;
        const cc = s.dir === 1 ? s.c : s.c + i;
        if (rr === r && cc === c) return true;
      }
      return false;
    });
    return idx >= 0 ? ships[idx] : null;
  };

  return (
    <div>
      <div className="grid place-items-center aspect-square max-w-[420px] mx-auto w-full">
        <div className="relative w-full h-full">
          <div className="grid grid-cols-10 grid-rows-10 w-full h-full rounded-xl overflow-hidden border border-stone-200/80 dark:border-stone-700/60">
            {Array.from({ length: N * N }, (_, i) => {
              const r = (i / N) | 0, c = i % N;
              const ship = shipAtCell(r, c);
              return (
                <button
                  key={i}
                  onClick={() => tapCell(r, c)}
                  aria-label={`water ${r + 1}-${c + 1}`}
                  className={cx(
                    'border-[0.5px] border-stone-100 dark:border-stone-700/40 transition-colors',
                    ship
                      ? ship.id === sel
                        ? 'bg-primary-500/80'
                        : 'bg-primary-500/45'
                      : 'bg-[#f5f0e8]/60 dark:bg-[#26221c] hover:bg-primary-100/70 dark:hover:bg-primary-900/50',
                  )}
                />
              );
            })}
          </div>
        </div>
      </div>
      <p className="mt-1.5 text-center text-[11px] text-stone-400 dark:text-stone-500">{t('bsTapToPlace')}</p>
      {/* 舰船托盘 */}
      <div className="mt-2 flex flex-wrap justify-center gap-1.5">
        {SIZES.map((size, id) => {
          const placed = ships.find((s) => s.id === id);
          return (
            <button
              key={id}
              onClick={() => !placed && (setSel(id), setShips(ships.filter((s) => s.id !== id)))}
              className={cx(
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors',
                placed
                  ? 'border-primary-300 dark:border-primary-700 bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300'
                  : sel === id
                    ? 'border-primary-400 bg-primary-100/60 dark:bg-primary-900/50 text-primary-700 dark:text-primary-200'
                    : 'border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400',
              )}
            >
              <span className="flex gap-0.5">
                {Array.from({ length: size }, (_, i) => (
                  <span key={i} className={cx('h-1.5 w-1.5 rounded-full', placed || sel === id ? 'bg-current' : 'bg-stone-300 dark:bg-stone-600')} />
                ))}
              </span>
              {names[id]}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex justify-center gap-2">
        <Btn kind="ghost" size="sm" onClick={reset}>{t('bsReset')}</Btn>
        <Btn kind="ghost" size="sm" onClick={randomize}>{t('bsRandom')}</Btn>
        <Btn size="sm" disabled={ships.length < 5} onClick={() => onDone(ships)}>{t('bsDeploy')}</Btn>
      </div>
    </div>
  );
}

/* ---------- 自己的舰队盘 ---------- */
function FleetGrid({ board, shots, own, dim }: { board: any; shots: number[][]; own?: boolean; dim?: boolean }) {
  return (
    <div className="grid place-items-center aspect-square max-w-[420px] mx-auto w-full">
      <div className={cx('grid grid-cols-10 grid-rows-10 w-full h-full rounded-xl overflow-hidden border border-stone-200/80 dark:border-stone-700/60', dim && 'opacity-95')}>
        {Array.from({ length: N * N }, (_, i) => {
          const r = (i / N) | 0, c = i % N;
          const shot = shots[r][c]; // 0/1 miss/2 hit
          const shipHere = board.ships?.find((s: any) => s.cells?.some(([rr, cc]: [number, number]) => rr === r && cc === c));
          const sunkShip = shipHere && shipHere.hits >= shipHere.size;
          return (
            <div
              key={i}
              className={cx(
                'relative border-[0.5px] border-stone-100 dark:border-stone-700/40',
                shipHere ? (sunkShip ? 'bg-stone-300/70 dark:bg-stone-600/50' : 'bg-primary-500/45') : 'bg-[#f5f0e8]/60 dark:bg-[#26221c]',
              )}
            >
              {shot === 1 && <span className="absolute inset-0 grid place-items-center"><span className="h-1.5 w-1.5 rounded-full bg-stone-400 dark:bg-stone-500" /></span>}
              {shot === 2 && (
                <span className="absolute inset-0 grid place-items-center">
                  <CrossMark color={own ? '#dc2626' : '#dc2626'} />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- 敌方海域 ---------- */
function EnemyGrid({ shots, ships, sunk, canFire, onFire }: { shots: number[][]; ships: any[]; sunk: boolean[]; canFire: boolean; onFire: (r: number, c: number) => void }) {
  return (
    <div className="grid place-items-center aspect-square max-w-[420px] mx-auto w-full">
      <div className="grid grid-cols-10 grid-rows-10 w-full h-full rounded-xl overflow-hidden border border-stone-200/80 dark:border-stone-700/60">
        {Array.from({ length: N * N }, (_, i) => {
          const r = (i / N) | 0, c = i % N;
          const shot = shots[r][c];
          // 已沉舰显示完整舰形
          const sunkShipHere = ships?.find((s) => sunk[s.id] && s.cells?.some(([rr, cc]: [number, number]) => rr === r && cc === c));
          const shipsLeft = 5 - sunk.filter(Boolean).length;
          void shipsLeft;
          return (
            <button
              key={i}
              disabled={!canFire || shot !== 0}
              onClick={() => onFire(r, c)}
              aria-label={`enemy water ${r + 1}-${c + 1}`}
              className={cx(
                'relative border-[0.5px] border-stone-100 dark:border-stone-700/40 transition-colors',
                sunkShipHere ? 'bg-stone-300/70 dark:bg-stone-600/50' : 'bg-[#f5f0e8]/60 dark:bg-[#26221c]',
                canFire && shot === 0 && 'hover:bg-primary-200/60 dark:hover:bg-primary-800/60 cursor-pointer active:scale-95',
              )}
            >
              {shot === 1 && <span className="absolute inset-0 grid place-items-center"><span className="h-1.5 w-1.5 rounded-full bg-stone-400 dark:bg-stone-500" /></span>}
              {shot === 2 && <span className="absolute inset-0 grid place-items-center"><CrossMark color="#dc2626" /></span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CrossMark({ color }: { color: string }) {
  return (
    <svg width="70%" height="70%" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
