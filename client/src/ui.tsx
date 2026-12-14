import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { useLang } from './i18n';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

// —— 按钮（chat-client btn-lodge 手感）——
export function Btn({
  children, onClick, kind = 'primary', size = 'md', disabled, className, type = 'button',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  kind?: 'primary' | 'ghost' | 'amber' | 'quiet';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  const base = 'btn-lodge inline-flex items-center justify-center gap-2 rounded-full font-bold select-none transition-colors disabled:opacity-40 disabled:pointer-events-none';
  const kinds = {
    primary: 'bg-primary-500 text-white hover:bg-primary-600',
    amber: 'bg-amber-500 text-white hover:bg-amber-600',
    ghost: 'bg-white/70 dark:bg-stone-800/80 text-stone-700 dark:text-stone-200 border border-stone-200 dark:border-stone-700 hover:border-primary-400 hover:text-primary-700 dark:hover:text-primary-300',
    quiet: 'bg-transparent text-stone-500 dark:text-stone-400 hover:text-stone-700 dark:hover:text-stone-200',
  };
  const sizes = { sm: 'px-3.5 py-1.5 text-[13px]', md: 'px-5 py-2.5 text-sm', lg: 'px-7 py-3.5 text-base' };
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={cx(base, kinds[kind], sizes[size], className)}>
      {children}
    </button>
  );
}

// —— 座位章（玩家条）——
export function SeatDot({ seat, size = 10 }: { seat: 0 | 1; size?: number }) {
  return (
    <span
      className="inline-block rounded-full shrink-0"
      style={{
        width: size,
        height: size,
        background: seat === 0 ? 'rgb(62 142 109)' : '#d97706',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35)',
      }}
    />
  );
}

// —— 主题开关 ——
export function ThemeToggle() {
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'));
  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(next ? 'dark' : 'light');
    localStorage.setItem('otterplay:theme', next ? 'dark' : 'light');
  };
  return (
    <button
      onClick={flip}
      aria-label="Toggle theme"
      className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 dark:border-stone-700 bg-white/70 dark:bg-stone-800/80 text-stone-500 dark:text-stone-300 hover:text-primary-600 dark:hover:text-primary-300 transition-colors"
    >
      {dark ? <MoonIcon /> : <SunIcon />}
    </button>
  );
}

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <button
      onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}
      className="h-9 rounded-full border border-stone-200 dark:border-stone-700 bg-white/70 dark:bg-stone-800/80 px-3 text-[12px] font-bold text-stone-500 dark:text-stone-300 hover:text-primary-600 dark:hover:text-primary-300 transition-colors"
    >
      {lang === 'en' ? '中文' : 'EN'}
    </button>
  );
}

// —— 水獭贴纸 ——
export function Otter({ name, size = 64, className }: { name: string; size?: number; className?: string }) {
  return <img src={`/otter/${name}.webp`} alt="" width={size} height={size} className={cx('select-none', className)} draggable={false} />;
}

// —— 胜负彩带（座位釉色）——
export function fireSeatConfetti(seat: 0 | 1 | null) {
  const colors = seat === null ? ['#3E8E6D', '#d97706'] : seat === 0 ? ['#3E8E6D', '#8fc3a8'] : ['#d97706', '#f3ba7a'];
  confetti({ particleCount: 90, spread: 75, origin: { y: 0.62 }, colors, disableForReducedMotion: true });
  setTimeout(() => confetti({ particleCount: 60, spread: 100, origin: { y: 0.5 }, colors, disableForReducedMotion: true }), 260);
}

// —— 游戏线稿图标（24×24，圆帽描边，currentColor）——
export function GameIcon({ id, size = 22 }: { id: string; size?: number }) {
  const p = {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  };
  switch (id) {
    case 'gomoku':
      return (
        <svg {...p}>
          <circle cx="5" cy="19" r="2.1" /><circle cx="9.7" cy="14.3" r="2.1" /><circle cx="14.4" cy="9.6" r="2.1" fill="currentColor" /><circle cx="19" cy="5" r="2.1" />
        </svg>
      );
    case 'connect4':
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <circle cx="8" cy="9" r="1.7" fill="currentColor" stroke="none" /><circle cx="13" cy="9" r="1.7" /><circle cx="18" cy="9" r="1.7" />
          <circle cx="8" cy="15" r="1.7" fill="currentColor" stroke="none" /><circle cx="13" cy="15" r="1.7" /><circle cx="18" cy="15" r="1.7" />
        </svg>
      );
    case 'uttt':
      return (
        <svg {...p}>
          <path d="M9 4v16M15 4v16M4 9h16M4 15h16" />
          <circle cx="6.5" cy="6.5" r="1.4" fill="currentColor" stroke="none" /><path d="M17.2 15.8l1.6 1.6M18.8 15.8l-1.6 1.6" />
        </svg>
      );
    case 'battleship':
      return (
        <svg {...p}>
          <path d="M4 15h16l-2.5 4.5H6.5L4 15z" /><path d="M9 15V8h6v7" /><path d="M12 8V4l3 2-3 2" />
        </svg>
      );
    case 'memory':
      return (
        <svg {...p}>
          <rect x="3" y="6" width="11" height="14" rx="2.5" /><path d="M8 3h9a2.5 2.5 0 012.5 2.5V17" />
          <circle cx="8.5" cy="11" r="1.6" fill="currentColor" stroke="none" /><circle cx="8.5" cy="16" r="1.6" />
        </svg>
      );
    case 'drawguess':
      return (
        <svg {...p}>
          <path d="M4 17l8-8 3 3-8 8H4v-3z" /><path d="M14 7l1.5-1.5a1.8 1.8 0 012.6 0l.4.4a1.8 1.8 0 010 2.6L17 10" />
          <path d="M5 4.5h5M5 7.5h3" />
        </svg>
      );
    case 'reaction':
      return (
        <svg {...p}>
          <path d="M13 2L5 13h5l-1.5 9L19 10h-5l1-8z" fill="currentColor" stroke="none" opacity=".9" />
        </svg>
      );
    case 'puzzle':
      return (
        <svg {...p}>
          <rect x="4" y="4" width="16" height="16" rx="2.5" /><path d="M4 12h8M12 4v16" />
          <path d="M16 9.5h1.5M17 14.5h-1.5" />
        </svg>
      );
    default:
      return null;
  }
}

// —— 爪印（胜利盖章 + 记忆卡背）——
export function PawPrint({ size = 64, color = 'currentColor', className }: { size?: number; color?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="currentColor" className={className} style={{ color }}>
      <ellipse cx="32" cy="40" rx="14" ry="11.5" />
      <ellipse cx="15" cy="24" rx="5.5" ry="7" transform="rotate(-18 15 24)" />
      <ellipse cx="26" cy="16" rx="5.5" ry="7.5" transform="rotate(-7 26 16)" />
      <ellipse cx="38" cy="16" rx="5.5" ry="7.5" transform="rotate(7 38 16)" />
      <ellipse cx="49" cy="24" rx="5.5" ry="7" transform="rotate(18 49 24)" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5 5l1.7 1.7M17.3 17.3L19 19M19 5l-1.7 1.7M6.7 17.3L5 19" />
    </svg>
  );
}
function MoonIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" />
    </svg>
  );
}

// —— 规则抽屉 ——
export function RulesDrawer({ gameId, onClose }: { gameId: string; onClose: () => void }) {
  const { t } = useLang();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-stone-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="animate-msg-pop relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-stone-200/90 dark:border-stone-700/80 bg-white dark:bg-stone-800/95 p-6 pb-safe shadow-xl">
        <div className="flex items-center gap-2.5 mb-3 text-primary-600 dark:text-primary-300">
          <GameIcon id={gameId} size={22} />
          <h3 className="font-display font-bold text-stone-800 dark:text-stone-100 text-lg">{t(`${gameId}.name` as any)}</h3>
        </div>
        <p className="text-[13.5px] leading-relaxed text-stone-600 dark:text-stone-300">{t(`${gameId}.rules` as any)}</p>
        <div className="mt-5 flex justify-end">
          <Btn kind="ghost" size="sm" onClick={onClose}>{t('close')}</Btn>
        </div>
      </div>
    </div>
  );
}
