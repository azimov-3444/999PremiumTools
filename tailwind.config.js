/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--color-primary) / <alpha-value>)',
          foreground: 'rgb(var(--color-on-primary) / <alpha-value>)',
          container: 'rgb(var(--color-primary-container) / <alpha-value>)',
          'on-container': 'rgb(var(--color-on-primary-container) / <alpha-value>)',
        },
        gold: {
          DEFAULT: 'rgb(var(--color-gold) / <alpha-value>)',
          soft: 'rgb(var(--color-gold-soft) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--color-surface) / <alpha-value>)',
          lowest: 'rgb(var(--color-surface-lowest) / <alpha-value>)',
          low: 'rgb(var(--color-surface-low) / <alpha-value>)',
          container: 'rgb(var(--color-surface-container) / <alpha-value>)',
          high: 'rgb(var(--color-surface-high) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--color-on-surface) / <alpha-value>)',
          muted: 'rgb(var(--color-on-surface-variant) / <alpha-value>)',
        },
        outline: {
          DEFAULT: 'rgb(var(--color-outline) / <alpha-value>)',
          variant: 'rgb(var(--color-outline-variant) / <alpha-value>)',
        },
        obsidian: {
          DEFAULT: '#121316',
          elevated: '#1B1D22',
          border: '#2A2D35',
        },
        secondary: '#ffffff',
      },
      transitionTimingFunction: {
        'm3-emphasized': 'cubic-bezier(0.2, 0, 0, 1)',
        'm3-decelerate': 'cubic-bezier(0.05, 0.7, 0.1, 1)',
        'm3-accelerate': 'cubic-bezier(0.3, 0, 0.8, 0.15)',
      },
      boxShadow: {
        'tonal-sm': '0 1px 2px rgba(18, 19, 22, 0.04), 0 2px 6px rgba(18, 19, 22, 0.03)',
        'tonal-md': '0 4px 16px rgba(18, 19, 22, 0.06), 0 1px 3px rgba(18, 19, 22, 0.04)',
        'tonal-lg': '0 14px 36px rgba(18, 19, 22, 0.09), 0 2px 8px rgba(18, 19, 22, 0.04)',
        'primary-glow': '0 10px 24px -6px rgba(200, 30, 43, 0.34)',
      },
    },
  },
  plugins: [],
};
