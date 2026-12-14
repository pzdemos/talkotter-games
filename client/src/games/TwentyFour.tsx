import { useState } from 'react';
import type { GameProps } from './common';
import { BoardFrame } from './common';
import { cx } from '../ui';
import { useLang } from '../i18n';

// 24 点对决：4 张牌两两合并，四则运算环选一，3 分胜
const MY = 'rgb(62 142 109)';
const FOE = '#d97706';
const OPS = ['+', '-', '*', '/'] as const;
const OP_ICON: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

interface Step { a: string; op: string; b: string }

export default function TwentyFour({ state, session }: GameProps) {
  const data = state.data;
  const { t } = useLang();
  const me = state.you;
  const scores: [number, number] = data.scores;
  const nums: number[] = data.nums;

  // 槽：原始 4 张（0-3）+ 已合并结果（r0, r1）
  const [used, setUsed] = useState<boolean[]>([false, false, false, false]);
  const [picked, setPicked] = useState<{ ref: string; val: number } | null>(null);
  const [pickedB, setPickedB] = useState<{ ref: string; val: number } | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [pending, setPending] = useState<{ ref: string; val: number }[]>([]);
  const [showOps, setShowOps] = useState(false);
  const [errFlash, setErrFlash] = useState(false);

  const reset = () => {
    setUsed([false, false, false, false]);
    setPicked(null); setPickedB(null); setSteps([]); setPending([]); setShowOps(false); setErrFlash(false);
  };

  const slots = (): { ref: string; val: number; orig: boolean }[] => {
    const list = nums.map((v, i) => ({ ref: String(i), val: v, orig: !used[i] }));
    for (const p of pending) list.push({ ref: p.ref, val: p.val, orig: true });
    return list;
  };

  const pick = (s: { ref: string; val: number; orig: boolean }) => {
    if (!s.orig || data.over || data.solvedBy !== null) return;
    // 第二次选择：记录右操作数并弹运算环；重复点同一张则取消
    if (picked && picked.ref !== s.ref) { setPickedB(s); setShowOps(true); return; }
    if (pickedB && pickedB.ref === s.ref) { setPickedB(null); setShowOps(false); return; }
    setPicked({ ref: s.ref, val: s.val });
    setPickedB(null);
    setShowOps(false);
  };

  const merge = (op: string) => {
    if (!picked || !pickedB) return;
    const calc = (a: number, o: string, bv: number) => (o === '+' ? a + bv : o === '-' ? a - bv : o === '*' ? a * bv : bv === 0 ? NaN : a / bv);
    const nv = calc(picked.val, op, pickedB.val);
    if (!Number.isFinite(nv)) { setErrFlash(true); setTimeout(() => setErrFlash(false), 500); return; }
    const newRef = `r${pending.length}`;
    const newSteps = [...steps, { a: picked.ref, op, b: pickedB.ref }];
    setUsed((u) => {
      const nu = [...u];
      if (/^\d$/.test(picked.ref)) nu[+picked.ref] = true;
      if (/^\d$/.test(pickedB.ref)) nu[+pickedB.ref] = true;
      return nu;
    });
    setPending((p) => [...p, { ref: newRef, val: nv }]);
    setSteps(newSteps);
    setPicked(null);
    setPickedB(null);
    setShowOps(false);
    // 三步齐 → 自动提交
    if (newSteps.length === 3) {
      const r = session.move({ steps: newSteps });
      void r;
      setTimeout(reset, 600);
    }
  };

  const solvedNow = data.solvedBy !== null;
  const lastSolved = data.lastSolved;

  return (
    <div className="flex-1 flex flex-col">
      {/* 比分 + 回合 */}
      <div className="flex items-center justify-center gap-3 mb-2 min-h-8">
        {([0, 1] as const).map((s) => (
          <div key={s} className="flex items-center gap-1">
            {Array.from({ length: 3 }, (_, i) => (
              <span key={i} className={cx('h-2.5 w-2.5 rounded-full', i < scores[s] ? '' : 'bg-stone-200 dark:bg-stone-700')} style={i < scores[s] ? { background: s === 0 ? MY : FOE } : undefined} />
            ))}
          </div>
        ))}
        <span className="text-[12px] font-bold text-stone-400">{t('tfRoundOf', { n: data.round })}</span>
      </div>

      <BoardFrame className="max-w-[min(94vw,470px)] w-full mx-auto p-4">
        <div className="text-center mb-1">
          <span className="inline-block rounded-full bg-primary-500/12 dark:bg-primary-400/15 px-4 py-1 text-[13px] font-bold text-primary-700 dark:text-primary-300 font-display tracking-wide">
            {t('tfTarget')} · 24
          </span>
        </div>
        <div className="text-center min-h-6 mb-3">
          {solvedNow ? (
            <p className="text-[13px] font-bold text-primary-600 dark:text-primary-300 animate-pop-in">
              {data.solvedBy === me ? t('tfYouSolved') : t('tfSolvedRound', { name: state.names[data.solvedBy] || `P${data.solvedBy + 1}` })}
            </p>
          ) : lastSolved && lastSolved.round === data.round - 1 ? (
            <p className="text-[12.5px] font-semibold text-stone-400">
              {t('tfSolvedRound', { name: lastSolved.by === me ? t('you') : state.names[lastSolved.by] || `P${lastSolved.by + 1}` })}
            </p>
          ) : (
            <p className="text-[12.5px] font-semibold text-stone-400">&nbsp;</p>
          )}
        </div>

        {/* 牌面 */}
        <div className={cx('flex flex-wrap justify-center gap-2 mb-4', errFlash && 'animate-shake')}>
          {slots().map((s) => {
            const isPicked = picked?.ref === s.ref;
            const isPickedB = pickedB?.ref === s.ref;
            const dim = !s.orig;
            return (
              <button
                key={s.ref}
                onClick={() => pick(s)}
                disabled={dim || data.over || solvedNow}
                aria-label={`card-${s.ref}`}
                className={cx(
                  'relative w-16 h-20 rounded-xl border grid place-items-center font-display font-bold text-xl transition-all select-none touch-manipulation',
                  dim
                    ? 'border-stone-200/60 dark:border-stone-700/40 bg-stone-100/50 dark:bg-stone-800/30 text-stone-300 dark:text-stone-600'
                    : 'border-stone-200 dark:border-stone-600 bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 shadow-sm active:scale-95',
                  (isPicked || isPickedB) && 'ring-2 ring-primary-500 scale-105 shadow-md',
                )}
              >
                {s.val % 1 === 0 ? s.val : s.val.toFixed(2).replace(/\.?0+$/, '')}
                {!dim && <span className="absolute bottom-1 right-1.5 text-[9px] font-sans text-stone-300 dark:text-stone-600">{s.ref.startsWith('r') ? '★' : ''}</span>}
              </button>
            );
          })}
        </div>

        {/* 运算环 */}
        {showOps && picked && (
          <div className="flex justify-center gap-2 animate-pop-in">
            {OPS.map((op) => (
              <button
                key={op}
                onClick={() => merge(op)}
                aria-label={`op-${op}`}
                className="h-11 w-11 rounded-full bg-primary-500/12 dark:bg-primary-400/15 text-primary-700 dark:text-primary-300 text-lg font-bold font-display hover:bg-primary-500/20 active:scale-95 transition-all"
              >
                {OP_ICON[op]}
              </button>
            ))}
          </div>
        )}
        {!showOps && steps.length > 0 && (
          <p className="text-center text-[11px] font-medium text-stone-400 font-mono">
            {steps.map((st) => `${st.a.startsWith('r') ? '★' : (+st.a + 1)}${OP_ICON[st.op]}${st.b.startsWith('r') ? '★' : (+st.b + 1)}`).join(' → ')}
          </p>
        )}
      </BoardFrame>
    </div>
  );
}
