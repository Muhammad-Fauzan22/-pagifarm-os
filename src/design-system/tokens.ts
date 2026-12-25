/**
 * PagiFarm OS — DTCG-compatible Three-Tier Design Token Schema
 *
 * Tier 1: Primitive tokens (raw OKLCH values, spacing, fluid type scale, radii, motion)
 * Tier 2: Semantic tokens (role-based light & dark surfaces, text, borders, status, focus)
 * Tier 3: Component tokens (scoped button, card, input, pill, overlay dimensions)
 *
 * Design rationale:
 *   - Draws on Tide Guide (calm, glanceable OKLCH hierarchy for data-heavy farm metrics),
 *     Things 3 (typographic precision, zero visual noise), Moonlitt (restrained overlay-only glass),
 *     and Linear (separately tuned dark-mode surfaces, instant CSS-first interaction feedback).
 */

export interface OklchColor {
  l: number; // 0..1
  c: number; // 0..0.4
  h: number; // 0..360
}

export const oklchCss = ({ l, c, h }: OklchColor): string =>
  `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;

/* ── TIER 1: PRIMITIVE TOKENS ────────────────────────────────────────────── */

export const primitiveTokens = {
  color: {
    botanical: {
      50: { l: 0.965, c: 0.022, h: 150 },
      100: { l: 0.918, c: 0.036, h: 152.0 },
      200: { l: 0.860, c: 0.080, h: 150 },
      400: { l: 0.592, c: 0.165, h: 147 },
      600: { l: 0.445, c: 0.098, h: 155.0 },
      700: { l: 0.506, c: 0.145, h: 148.0 },
      800: { l: 0.436, c: 0.113, h: 151.2 },
      900: { l: 0.215, c: 0.042, h: 158.0 },
    },
    neutral: {
      0: { l: 1.0, c: 0.0, h: 150.0 },
      25: { l: 0.982, c: 0.005, h: 100.0 },
      50: { l: 0.964, c: 0.007, h: 150.0 },
      100: { l: 0.922, c: 0.009, h: 150.0 },
      200: { l: 0.855, c: 0.012, h: 150.0 },
      400: { l: 0.560, c: 0.018, h: 154.0 },
      500: { l: 0.460, c: 0.022, h: 155.0 },
      700: { l: 0.310, c: 0.020, h: 156.0 },
      850: { l: 0.215, c: 0.014, h: 158.0 },
      900: { l: 0.178, c: 0.013, h: 158.0 },
      950: { l: 0.142, c: 0.011, h: 158.0 },
    },
    status: {
      // Sengaja kebiruan supaya "aman/lunas" tidak rancu dengan hijau merek.
      successLight: { l: 0.460, c: 0.085, h: 200 },
      successDark: { l: 0.780, c: 0.105, h: 195 },
      warningLight: { l: 0.515, c: 0.125, h: 68.0 },
      warningDark: { l: 0.790, c: 0.130, h: 74.0 },
      dangerLight: { l: 0.495, c: 0.178, h: 25.0 },
      dangerDark: { l: 0.710, c: 0.165, h: 24.0 },
      infoLight: { l: 0.455, c: 0.132, h: 252.0 },
      infoDark: { l: 0.740, c: 0.120, h: 248.0 },
    },
  },
  fontSize: {
    // Fluid clamp() type steps — strict 12px (0.75rem) minimum floor
    xs: { minPx: 12, clamp: 'clamp(0.75rem, 0.73rem + 0.10vw, 0.8125rem)' },
    sm: { minPx: 13, clamp: 'clamp(0.8125rem, 0.79rem + 0.12vw, 0.875rem)' },
    base: { minPx: 14, clamp: 'clamp(0.875rem, 0.84rem + 0.18vw, 1rem)' },
    lg: { minPx: 16, clamp: 'clamp(1rem, 0.94rem + 0.28vw, 1.125rem)' },
    xl: { minPx: 19, clamp: 'clamp(1.1875rem, 1.08rem + 0.48vw, 1.375rem)' },
    '2xl': { minPx: 22, clamp: 'clamp(1.375rem, 1.20rem + 0.85vw, 1.75rem)' },
    '3xl': { minPx: 28, clamp: 'clamp(1.75rem, 1.45rem + 1.35vw, 2.25rem)' },
  },
  radius: {
    outerCardPx: 16,
    cardPaddingPx: 16,
    innerInputPx: 8,
    pillPx: 9999,
  },
  motion: {
    durationFastMs: 140,
    durationBaseMs: 220,
    durationSlowMs: 360,
    easeSpring: 'cubic-bezier(0.22, 1.0, 0.36, 1.0)',
    easeStandard: 'cubic-bezier(0.2, 0.0, 0.0, 1.0)',
  },
} as const;

/** Concentric nesting formula: R_inner = max(2px, R_outer - padding) */
export function concentricRadius(outerPx: number, paddingPx: number): number {
  return Math.max(2, outerPx - paddingPx);
}

/* ── TIER 2: SEMANTIC TOKENS (separately tuned light & dark sets) ────────── */

export interface SemanticColorSet {
  canvas: OklchColor;
  surface: OklchColor;
  surfaceSubtle: OklchColor;
  textPrimary: OklchColor;
  textSecondary: OklchColor;
  textMuted: OklchColor;
  borderDefault: OklchColor;
  borderStrong: OklchColor;
  brand: OklchColor;
  brandHover: OklchColor;
  brandSurface: OklchColor;
  textOnBrand: OklchColor;
  focusRing: OklchColor;
  statusSuccess: OklchColor;
  statusWarning: OklchColor;
  statusDanger: OklchColor;
  statusInfo: OklchColor;
}

export const semanticColors: Record<'light' | 'dark', SemanticColorSet> = {
  light: {
    canvas: primitiveTokens.color.neutral[25],
    surface: primitiveTokens.color.neutral[0],
    surfaceSubtle: primitiveTokens.color.neutral[50],
    textPrimary: { l: 0.245, c: 0.030, h: 158.0 },
    textSecondary: { l: 0.395, c: 0.028, h: 156.0 },
    textMuted: { l: 0.465, c: 0.022, h: 156.0 },
    borderDefault: { l: 0.895, c: 0.012, h: 152.0 },
    borderStrong: { l: 0.560, c: 0.024, h: 155.0 },
    brand: primitiveTokens.color.botanical[700],
    brandHover: primitiveTokens.color.botanical[800],
    brandSurface: primitiveTokens.color.botanical[50],
    textOnBrand: primitiveTokens.color.neutral[0],
    focusRing: primitiveTokens.color.botanical[700],
    statusSuccess: primitiveTokens.color.status.successLight,
    statusWarning: primitiveTokens.color.status.warningLight,
    statusDanger: primitiveTokens.color.status.dangerLight,
    statusInfo: primitiveTokens.color.status.infoLight,
  },
  // Separately tuned dark palette (not an inversion — calm Linear-grade contrast floors)
  dark: {
    canvas: primitiveTokens.color.neutral[950],
    surface: primitiveTokens.color.neutral[900],
    surfaceSubtle: primitiveTokens.color.neutral[850],
    textPrimary: { l: 0.945, c: 0.010, h: 150.0 },
    textSecondary: { l: 0.810, c: 0.016, h: 152.0 },
    textMuted: { l: 0.715, c: 0.018, h: 152.0 },
    borderDefault: { l: 0.295, c: 0.016, h: 156.0 },
    borderStrong: { l: 0.580, c: 0.024, h: 155.0 },
    brand: { l: 0.740, c: 0.150, h: 149 },
    brandHover: { l: 0.790, c: 0.150, h: 149 },
    brandSurface: { l: 0.265, c: 0.050, h: 150 },
    textOnBrand: { l: 0.165, c: 0.025, h: 158.0 },
    focusRing: { l: 0.790, c: 0.150, h: 149 },
    statusSuccess: primitiveTokens.color.status.successDark,
    statusWarning: primitiveTokens.color.status.warningDark,
    statusDanger: primitiveTokens.color.status.dangerDark,
    statusInfo: primitiveTokens.color.status.infoDark,
  },
};

/* ── TIER 3: COMPONENT TOKENS ────────────────────────────────────────────── */

export const componentTokens = {
  button: {
    heightSmPx: 34,
    heightMdPx: 40,
    heightLgPx: 44, // Touch target floor
    radiusPx: concentricRadius(primitiveTokens.radius.outerCardPx, 8),
  },
  card: {
    radiusPx: primitiveTokens.radius.outerCardPx,
    paddingPx: primitiveTokens.radius.cardPaddingPx,
    innerRadiusPx: concentricRadius(
      primitiveTokens.radius.outerCardPx,
      primitiveTokens.radius.cardPaddingPx
    ),
  },
  prose: {
    maxWidthCh: 65,
  },
} as const;
