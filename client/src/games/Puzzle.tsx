import { useEffect, useRef, useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 滑块竞速：同题 3×3，本地滑动解算，节流上报进度；先复原者胜
export default function Puzzle({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const [perm, setPerm] = useState<number[]>(data.perm ?? [1, 2, 3, 4, 5, 6, 7, 8, 0]);
  const [moves, setMoves] = useState(0);
  const solvedRef = useRef(false);
  const lastEmitRef = useRef(0);
  const permRef = useRef<number[]>(data.perm ?? [1, 2, 3, 4, 5, 6, 7, 8, 0]);
  const movesRef = useRef(0);
  const startAtRef = useRef<any>(null);

  // 新局重置：以 startAt 值为锚（socket 广播每次都产生新 perm 引用，不可按引用比较）
  useEffect(() => {
    if (data.startAt !== startAtRef.current) {
      startAtRef.current = data.startAt;
      permRef.current = Array.isArray(data.perm) ? data.perm.slice() : [1, 2, 3, 4, 5, 6, 7, 8, 0];
      setPerm(permRef.current);
      movesRef.current = 0;
      setMoves(0);
      solvedRef.current = false;
    }
  }, [data.startAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const placed = perm.reduce((n, v, i) => (v !== 0 && v === i + 1 ? n + 1 : n), 0);

  const emitProgress = (pl: number, mv: number) => {
    const now = Date.now();
    if (now - lastEmitRef.current < 400) return;
    lastEmitRef.current = now;
    session.move({ type: 'progress', placed: pl, moves: mv });
  };

  // 用 ref 读当前局面：快速连点不会因渲染延迟丢失步子
  const slide = (i: number) => {
    if (solvedRef.current || data.over) return;
    const cur = permRef.current;
    const blank = cur.indexOf(0);
    const ri = (i / 3) | 0, ci = i % 3;
    const rb = (blank / 3) | 0, cb = blank % 3;
    if (Math.abs(ri - rb) + Math.abs(ci - cb) !== 1) return;
    const next = cur.slice();
    [next[i], next[blank]] = [next[blank], next[i]];
    permRef.current = next;
    setPerm(next);
    const mv = movesRef.current + 1;
    movesRef.current = mv;
    setMoves(mv);
    const pl = next.reduce((n, v, idx) => (v !== 0 && v === idx + 1 ? n + 1 : n), 0);
    const isSolved = pl === 8 && next[8] === 0;
    if (isSolved && !solvedRef.current) {
      solvedRef.current = true;
      session.move({ type: 'solve', tiles: next });
    } else {
      emitProgress(pl, mv);
    }
  };

  // 键盘方向（桌面端）：方向键移动空格旁的滑块
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const blank = permRef.current.indexOf(0);
      const map: Record<string, number> = {
        ArrowUp: blank + 3, ArrowDown: blank - 3, ArrowLeft: blank + 1, ArrowRight: blank - 1,
      };
      const target = map[e.key];
      if (target === undefined) return;
      const rb = ((blank / 3) | 0), rt = ((target / 3) | 0);
      if (rb !== rt && Math.abs(blank - target) === 1) return; // 左右越行
      if (target < 0 || target > 8) return;
      e.preventDefault();
      slide(target);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [perm, moves, data.over]); // eslint-disable-line react-hooks/exhaustive-deps

  const opp = (state.you === 0 ? 1 : 0) as 0 | 1;
  const [, tickRender] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tickRender((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, Date.now() - (data.startAt ?? Date.now()));
  const mmss = `${String(Math.floor(elapsed / 60000))}:${String(Math.floor((elapsed % 60000) / 1000)).padStart(2, '0')}`;
  const myProg = Math.max(placed, data.progress?.[state.you] ?? 0);
  const oppProg = data.progress?.[opp] ?? 0;

  return (
    <div className="flex-1 flex flex-col">
      {/* 竞速进度 */}
      <div className="mx-auto w-full max-w-[380px] mb-3 space-y-1.5">
        <ProgressRow seat={state.you} label={t('you')} value={myProg} total={8} />
        <ProgressRow seat={opp} label={state.names[opp] || `P${opp + 1}`} value={oppProg} total={8} />
      </div>

      <BoardFrame className="max-w-[min(88vw,400px)] w-full mx-auto p-3.5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[12px] font-bold text-stone-500 dark:text-stone-400">{t('pzTimer')}</span>
          <span className="font-display font-bold text-[13px] text-stone-600 dark:text-stone-300 tabular-nums">{mmss}</span>
          <span className="text-[12px] font-bold text-stone-400">{moves} {t('score')}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {perm.map((v, i) => (
            <button
              key={v === 0 ? 'blank' : `t${v}`}
              onClick={() => slide(i)}
              disabled={v === 0 || data.over}
              aria-label={`tile-${v === 0 ? 'blank' : v}`}
              className={cx(
                'relative aspect-square rounded-xl font-display font-extrabold text-2xl transition-all select-none touch-manipulation',
                v === 0
                  ? 'bg-transparent'
                  : 'btn-lodge text-white cursor-pointer active:scale-95',
                v !== 0 && v === i + 1 ? 'bg-primary-600 shadow-none' : v !== 0 ? 'bg-primary-500' : '',
              )}
              style={v !== 0 ? { boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25), 0 3px 8px rgba(58,54,46,0.18)' } : undefined}
            >
              {v !== 0 && v}
            </button>
          ))}
        </div>
        {data.over && solvedRef.current && (
          <p className="mt-2 text-center font-bold text-[13px] text-primary-600 dark:text-primary-300">{t('pzSolved')}</p>
        )}
      </BoardFrame>
    </div>
  );
}

function ProgressRow({ seat, label, value, total }: { seat: 0 | 1; label: string; value: number; total: number }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex items-center gap-1.5 w-24 shrink-0">
        <span className="h-2 w-2 rounded-full shrink-0" style={{ background: seat === 0 ? 'rgb(62 142 109)' : '#d97706' }} />
        <span className="text-[11.5px] font-bold text-stone-500 dark:text-stone-400 truncate">{label}</span>
      </span>
      <div className="flex-1 h-2.5 rounded-full bg-stone-100 dark:bg-stone-700/60 overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${(value / total) * 100}%`, background: seat === 0 ? 'rgb(62 142 109)' : '#d97706' }}
        />
      </div>
      <span className="w-8 text-right text-[11px] font-bold tabular-nums text-stone-400">{value}/{total}</span>
    </div>
  );
}
