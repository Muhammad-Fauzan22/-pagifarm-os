/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Backed directly by Tier-2 DTCG CSS custom properties (src/design-system/tokens.css)
        forest: {
          DEFAULT: 'var(--pf-brand)',
          hover: 'var(--pf-brand-hover)',
          secondary: 'var(--pf-brand-secondary)',
          soft: 'var(--pf-brand-soft)',
          surface: 'var(--pf-brand-surface)',
        },
        canvas: 'var(--pf-canvas)',
        surface: {
          DEFAULT: 'var(--pf-surface)',
          subtle: 'var(--pf-surface-subtle)',
        },
        ink: {
          DEFAULT: 'var(--pf-ink)',
          secondary: 'var(--pf-ink-secondary)',
          muted: 'var(--pf-ink-muted)',
        },
        line: {
          DEFAULT: 'var(--pf-line)',
          strong: 'var(--pf-line-strong)',
        },
        'on-brand': 'var(--pf-on-brand)',
        status: {
          success: 'var(--pf-status-success)',
          warning: 'var(--pf-status-warning)',
          danger: 'var(--pf-status-danger)',
          info: 'var(--pf-status-info)',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      fontSize: {
        // Fluid clamp() scale with strict 12px floor
        xs: ['var(--pf-text-xs)', { lineHeight: '1.4' }],
        sm: ['var(--pf-text-sm)', { lineHeight: '1.45' }],
        base: ['var(--pf-text-base)', { lineHeight: '1.5' }],
        lg: ['var(--pf-text-lg)', { lineHeight: '1.35' }],
        xl: ['var(--pf-text-xl)', { lineHeight: '1.28' }],
        '2xl': ['var(--pf-text-2xl)', { lineHeight: '1.2' }],
      },
      borderRadius: {
        card: 'var(--pf-radius-card)',
        input: 'var(--pf-radius-input)',
        pill: 'var(--pf-radius-pill)',
      },
      boxShadow: {
        card: 'var(--pf-shadow-card)',
      },
      transitionDuration: {
        fast: 'var(--pf-duration-fast)',
        base: 'var(--pf-duration-base)',
        slow: 'var(--pf-duration-slow)',
      },
      transitionTimingFunction: {
        spring: 'var(--pf-ease-spring)',
        standard: 'var(--pf-ease-standard)',
      },
    },
  },
  plugins: [],
};
