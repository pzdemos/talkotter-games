/** @type {import('tailwindcss').Config} */
import colors from 'tailwindcss/colors';

// 与 chat-client（水獭旅馆 v2）同款映射：white=暖白、slate→stone 暖茶灰、primary 动态色阶。
// 保证两边的 class 词汇表与色彩气质完全一致，将来嵌入聊天端零违和。
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Quicksand', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'system-ui', 'sans-serif'],
        display: ['Outfit', 'sans-serif'],
      },
      colors: {
        white: '#FFFDF8',
        slate: colors.stone,
        primary: {
          50: 'rgb(var(--cp-50) / <alpha-value>)',
          100: 'rgb(var(--cp-100) / <alpha-value>)',
          200: 'rgb(var(--cp-200) / <alpha-value>)',
          300: 'rgb(var(--cp-300) / <alpha-value>)',
          400: 'rgb(var(--cp-400) / <alpha-value>)',
          500: 'rgb(var(--cp-500) / <alpha-value>)',
          600: 'rgb(var(--cp-600) / <alpha-value>)',
          700: 'rgb(var(--cp-700) / <alpha-value>)',
          800: 'rgb(var(--cp-800) / <alpha-value>)',
          900: 'rgb(var(--cp-900) / <alpha-value>)',
        },
      },
      padding: {
        safe: 'env(safe-area-inset-bottom)',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'msg-pop': 'msgPop 0.28s cubic-bezier(0.22, 1.25, 0.36, 1) both',
        'pop-in': 'popIn 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) both',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'drop-in': 'dropIn 0.4s cubic-bezier(0.22, 1.25, 0.36, 1) both',
        'stamp': 'stampIn 0.5s cubic-bezier(0.2, 0.9, 0.3, 1) both',
        'float-y': 'floatY 5s ease-in-out infinite',
        'flip': 'flipIn 0.5s cubic-bezier(0.22, 1.25, 0.36, 1) both',
        'shake': 'shakeX 0.5s ease-in-out both',
        'pop-from-hole': 'popFromHole 0.28s cubic-bezier(0.22, 1.4, 0.36, 1) both',
        'pulse-slow': 'pulseSlow 2.6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        msgPop: {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.94)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'scale(0.6)' },
          '70%': { opacity: '1', transform: 'scale(1.08)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        dropIn: {
          '0%': { transform: 'translateY(-140%)', opacity: '0' },
          '70%': { transform: 'translateY(6%) scale(1.04)' },
          '85%': { transform: 'translateY(-3%)' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        stampIn: {
          '0%': { opacity: '0', transform: 'scale(1.6) rotate(-14deg)' },
          '60%': { opacity: '1', transform: 'scale(0.96) rotate(-8deg)' },
          '100%': { opacity: '1', transform: 'scale(1) rotate(-8deg)' },
        },
        floatY: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        flipIn: {
          '0%': { transform: 'rotateY(180deg)' },
          '100%': { transform: 'rotateY(0deg)' },
        },
        shakeX: {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-7px)' },
          '40%': { transform: 'translateX(6px)' },
          '60%': { transform: 'translateX(-4px)' },
          '80%': { transform: 'translateX(3px)' },
        },
        popFromHole: {
          '0%': { transform: 'translateY(70%) scale(0.7)', opacity: '0' },
          '100%': { transform: 'translateY(0) scale(1)', opacity: '1' },
        },
        pulseSlow: {
          '0%, 100%': { opacity: '0.25' },
          '50%': { opacity: '0.6' },
        },
      },
    },
  },
  plugins: [],
};
