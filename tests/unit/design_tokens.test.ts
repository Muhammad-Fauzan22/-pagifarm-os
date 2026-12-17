import { describe, expect, it } from 'vitest';
import {
  componentTokens,
  concentricRadius,
  primitiveTokens,
  semanticColors,
  type OklchColor,
} from '@/design-system/tokens';

/**
 * Convert OKLCH (CSS Color 4) -> linear sRGB -> WCAG 2.1 relative luminance.
 * Reference: Björn Ottosson OKLab matrices & WCAG 2.1 §Relative luminance.
 */
function oklchToLinearSrgb({ l, c, h }: OklchColor): [number, number, number] {
  const hRad = (h * Math.PI) / 180;
  const a = c * Math.cos(hRad);
  const b = c * Math.sin(hRad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.2914855480 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const r = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bOut = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;

  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  return [clamp01(r), clamp01(g), clamp01(bOut)];
}

function relativeLuminance(color: OklchColor): number {
  const [r, g, b] = oklchToLinearSrgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: OklchColor, bg: OklchColor): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('PagiFarm OS Design System Tokens (WCAG & Geometry)', () => {
  (['light', 'dark'] as const).forEach((mode) => {
    const palette = semanticColors[mode];

    it(`${mode} mode: body & secondary text meet WCAG AA (>= 4.5:1) on canvas, surface & surfaceSubtle`, () => {
      for (const [bgName, bg] of [
        ['canvas', palette.canvas],
        ['surface', palette.surface],
        ['surfaceSubtle', palette.surfaceSubtle],
      ] as const) {
        for (const [fgName, fg] of [
          ['textPrimary', palette.textPrimary],
          ['textSecondary', palette.textSecondary],
          ['textMuted', palette.textMuted],
        ] as const) {
          const ratio = contrastRatio(fg, bg);
          expect(
            ratio,
            `${mode} ${fgName} on ${bgName} = ${ratio.toFixed(2)}:1`
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    it(`${mode} mode: brand text on brandSurface & textOnBrand on brand meet WCAG AA (>= 4.5:1)`, () => {
      const brandOnSurface = contrastRatio(palette.brand, palette.surface);
      const brandOnBrandSurface = contrastRatio(palette.brand, palette.brandSurface);
      const onBrandRatio = contrastRatio(palette.textOnBrand, palette.brand);

      expect(brandOnSurface, `${mode} brand on surface = ${brandOnSurface.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      expect(brandOnBrandSurface, `${mode} brand on brandSurface = ${brandOnBrandSurface.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      expect(onBrandRatio, `${mode} textOnBrand on brand = ${onBrandRatio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    });

    it(`${mode} mode: status text tokens meet WCAG AA (>= 4.5:1) on surface`, () => {
      for (const [name, fg] of [
        ['statusSuccess', palette.statusSuccess],
        ['statusWarning', palette.statusWarning],
        ['statusDanger', palette.statusDanger],
        ['statusInfo', palette.statusInfo],
      ] as const) {
        const ratio = contrastRatio(fg, palette.surface);
        expect(ratio, `${mode} ${name} on surface = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${mode} mode: UI strong borders & focus ring meet WCAG 1.4.11 (>= 3.0:1)`, () => {
      const borderRatio = contrastRatio(palette.borderStrong, palette.surface);
      const focusRatio = contrastRatio(palette.focusRing, palette.surface);

      expect(borderRatio, `${mode} borderStrong on surface = ${borderRatio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0);
      expect(focusRatio, `${mode} focusRing on surface = ${focusRatio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0);
    });
  });

  it('enforces concentric radius math R_inner = max(2px, R_outer - padding)', () => {
    expect(concentricRadius(16, 8)).toBe(8);
    expect(concentricRadius(16, 16)).toBe(2);
    expect(concentricRadius(12, 16)).toBe(2);
    expect(componentTokens.button.radiusPx).toBe(8);
    expect(componentTokens.card.innerRadiusPx).toBe(2);
  });

  it('enforces 12px minimum font floor across all fluid clamp() type steps', () => {
    for (const [step, def] of Object.entries(primitiveTokens.fontSize)) {
      expect(def.minPx, `fontSize.${step}.minPx`).toBeGreaterThanOrEqual(12);
      expect(def.clamp.startsWith('clamp(')).toBe(true);
    }
  });
});
