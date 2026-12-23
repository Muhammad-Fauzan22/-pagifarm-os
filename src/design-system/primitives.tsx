/**
 * PagiFarm OS — Governed Design System Primitives
 *
 * Design rationale:
 *   - Composed exclusively from DTCG semantic/component tokens in tokens.css & tokens.ts.
 *   - Apple Design Award criteria:
 *       * Interaction: 44px touch targets on primary controls, instant CSS-first transitions.
 *       * Visuals: concentric squircle radii (.pf-squircle), restrained overlay-only glass.
 *       * Inclusivity: SkipLink, color-independent status icons/labels, tabular-nums readouts.
 *       * Delight: calm spring easing that honors prefers-reduced-motion.
 *   - Webby criteria: clear visual hierarchy serving agricultural operations, never decorative chrome.
 */

import React, { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { Moon, Sun, CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'pagifarm_theme';

function readInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', mode);
}

/** Accessible keyboard-first skip link targeting #main-content */
export const SkipLink: React.FC<{ targetId?: string; label?: string }> = ({
  targetId = 'main-content',
  label = 'Langsung ke konten utama',
}) => (
  <a href={`#${targetId}`} className="pf-skip-link">
    {label}
  </a>
);

/** Light/Dark theme toggle applying separately tuned OKLCH token sets */
export const ThemeToggle: React.FC<{ className?: string }> = ({ className }) => {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);

  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }, [theme]);

  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
      aria-pressed={isDark}
      title={isDark ? 'Mode terang' : 'Mode gelap'}
      className={clsx(
        'p-2 rounded-input text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors duration-fast ease-standard',
        className
      )}
    >
      {isDark ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
    </button>
  );
};

/** Concentric squircle surface container bound strictly to semantic surface tokens */
export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  subtle?: boolean;
  padded?: boolean;
}

export const Surface: React.FC<SurfaceProps> = ({
  subtle = false,
  padded = true,
  className,
  children,
  ...props
}) => (
  <div
    className={clsx(
      'pf-squircle border border-line shadow-card',
      subtle ? 'bg-surface-subtle' : 'bg-surface',
      padded && 'p-4',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

/** Overlay-only translucent glass container with automatic accessible solid degradation */
export const GlassOverlay: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={clsx('pf-glass-overlay border-b border-line', className)} {...props}>
    {children}
  </div>
);

/** Tabular numeric KPI readout ensuring alignment across live updates */
export const MetricReadout: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  className?: string;
}> = ({ label, value, hint, className }) => (
  <div className={clsx('space-y-1', className)}>
    <div className="text-xs font-medium text-ink-muted">{label}</div>
    <div className="text-2xl font-bold text-ink tabular-nums tracking-tight">{value}</div>
    {hint && <div className="text-xs text-ink-secondary">{hint}</div>}
  </div>
);

export type StatusTone = 'success' | 'warning' | 'danger' | 'info';

const STATUS_META: Record<
  StatusTone,
  { icon: React.ComponentType<{ className?: string }>; textClass: string; borderClass: string }
> = {
  success: {
    icon: CheckCircle2,
    textClass: 'text-status-success',
    borderClass: 'border-status-success/40',
  },
  warning: {
    icon: AlertTriangle,
    textClass: 'text-status-warning',
    borderClass: 'border-status-warning/40',
  },
  danger: {
    icon: XCircle,
    textClass: 'text-status-danger',
    borderClass: 'border-status-danger/40',
  },
  info: {
    icon: Info,
    textClass: 'text-status-info',
    borderClass: 'border-status-info/40',
  },
};

/** Color-independent status indicator pairing semantic token + icon + text label */
export const StatusPill: React.FC<{
  tone: StatusTone;
  label: string;
  className?: string;
}> = ({ tone, label, className }) => {
  const { icon: Icon, textClass, borderClass } = STATUS_META[tone];
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill text-xs font-medium border bg-surface-subtle',
        textClass,
        borderClass,
        className
      )}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};
