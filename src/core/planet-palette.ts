// ============================================================================
// Planets: curated colour themes
// ============================================================================
//
// A planet's colours are not independent: the sky takes after the sea, scree
// after the rock above it. So the seed never picks colours. It picks a theme,
// written by hand, and the theme recolours whole groups of slots at once.
// Lightness is left almost alone, because the flat style draws light and
// relief with the steps between a group's shades.

import { CelestialType, type Palette, type RGBA } from './types.js';
import { pickWeighted, rangeFromSeed, unitFromSeed } from './seed.js';
import { mixOklab, oklchToSrgb, srgbToOklch } from './color.js';

/** How a theme recolours one group of slots. */
export interface Recolor {
  /** New OKLCh hue for the group's first shade, in degrees. */
  hue?: number;
  /** Chroma multiplier. */
  chroma?: number;
  /** Lightness shift. */
  light?: number;
}

/**
 * A named set of colours that belong together. Groups are slot names without
 * their number, e.g. `land` for land1 to land4; groups left out keep the
 * reference colours.
 */
export interface PlanetTheme {
  name: string;
  /** Relative selection weight. */
  weight: number;
  groups: Record<string, Recolor>;
}

const theme = (name: string, weight: number, groups: PlanetTheme['groups'] = {}): PlanetTheme =>
  ({ name, weight, groups });

/** Gas giants: one hue for the bright gas, a related one for the dark, quieter rings. */
const gasThemes = (bright: string, dark: string): PlanetTheme[] => {
  const gas = (name: string, weight: number, light: Recolor, deep: Recolor, ring: Recolor = {}) =>
    theme(name, weight, { [bright]: light, [dark]: deep, ring });
  return [
    theme('amber', 0.30),
    gas('cream', 0.16, { hue: 88, chroma: 0.55, light: 0.05 }, { hue: 60, chroma: 1.1, light: 0.12 }, { chroma: 0.5 }),
    gas('azure', 0.16, { hue: 235, chroma: 0.85 }, { hue: 268, chroma: 2.0, light: 0.04 }, { hue: 240, chroma: 0.3 }),
    gas('jade', 0.12, { hue: 165, chroma: 0.70 }, { hue: 195, chroma: 1.5 }, { hue: 110, chroma: 0.4 }),
    gas('rose', 0.12, { hue: 15, chroma: 0.80, light: 0.02 }, { hue: 345, chroma: 1.6 }, { hue: 40, chroma: 0.5 }),
    gas('violet', 0.08, { hue: 305, chroma: 0.80 }, { hue: 280, chroma: 2.0 }, { hue: 320, chroma: 0.35 }),
  ];
};

/** Themes per planet type. The first is the reference palette, and the likeliest. */
export const PLANET_THEMES: Partial<Record<CelestialType, PlanetTheme[]>> = {
  [CelestialType.TerrainWet]: [
    theme('verdant', 0.34),
    theme('autumn', 0.13, { land: { hue: 72, chroma: 0.95 }, base: { hue: 215 } }),
    theme('savanna', 0.13, { land: { hue: 95, chroma: 0.70 }, base: { hue: 195 }, atmo: { hue: 205 } }),
    theme('rainforest', 0.13, { land: { hue: 150, chroma: 0.95, light: -0.05 }, base: { hue: 240, chroma: 1.2, light: -0.06 } }),
    theme('crimson flora', 0.10, { land: { hue: 26, chroma: 1.15, light: -0.17 }, base: { hue: 195, chroma: 0.8 }, atmo: { hue: 200 } }),
    theme('violet flora', 0.09, { land: { hue: 325, chroma: 0.85, light: -0.06 }, base: { hue: 220 }, cloud: { hue: 290 } }),
    theme('jade sea', 0.08, { base: { hue: 170, chroma: 0.9 }, land: { hue: 80, chroma: 0.55 }, atmo: { hue: 180, chroma: 0.8 }, cloud: { hue: 190 } }),
  ],
  [CelestialType.Aquatic]: [
    theme('ocean', 0.36),
    theme('lagoon', 0.18, { base: { hue: 205, chroma: 0.75, light: 0.10 }, land: { hue: 125 }, atmo: { hue: 210 } }),
    theme('abyss', 0.16, { base: { hue: 280, chroma: 0.95, light: -0.03 }, land: { hue: 165, chroma: 0.7 }, atmo: { hue: 280 } }),
    theme('kelp', 0.12, { base: { hue: 168, chroma: 0.65 }, land: { hue: 88, chroma: 0.75 }, atmo: { hue: 180, chroma: 0.8 }, cloud: { hue: 200 } }),
    theme('coral', 0.10, { base: { hue: 225, chroma: 0.8, light: 0.06 }, land: { hue: 22, chroma: 0.85, light: 0.03 } }),
    theme('wine sea', 0.08, { base: { hue: 350, chroma: 0.75, light: -0.03 }, land: { hue: 75, chroma: 0.6 }, atmo: { hue: 330, chroma: 0.7 }, cloud: { hue: 330, chroma: 0.8 } }),
  ],
  [CelestialType.TerrainDry]: [
    theme('desert', 0.32),
    theme('rust', 0.20, { col: { hue: 48, chroma: 1.35, light: -0.05 } }),
    theme('ochre', 0.14, { col: { hue: 95, chroma: 1.05 } }),
    theme('salt flat', 0.12, { col: { hue: 75, chroma: 0.30, light: 0.02 } }),
    theme('rose', 0.10, { col: { hue: 20, chroma: 0.85 } }),
    theme('sage', 0.07, { col: { hue: 130, chroma: 0.50, light: -0.03 } }),
    theme('slate', 0.05, { col: { hue: 245, chroma: 0.50, light: -0.06 } }),
  ],
  [CelestialType.Barren]: [
    theme('lunar', 0.32),
    theme('ash', 0.20, { base: { chroma: 0.20 }, crater: { chroma: 0.20 } }),
    theme('copper', 0.16, { base: { hue: 55, chroma: 1.4 }, crater: { hue: 40, chroma: 1.1 } }),
    theme('dust', 0.14, { base: { hue: 85, chroma: 0.9 }, crater: { hue: 70, chroma: 0.7 } }),
    theme('verdigris', 0.10, { base: { hue: 170, chroma: 0.9 }, crater: { hue: 185, chroma: 0.8 } }),
    theme('mauve', 0.08, { base: { hue: 325, chroma: 1.1 }, crater: { hue: 310, chroma: 1.0 } }),
  ],
  [CelestialType.Molten]: [
    theme('magma', 0.36),
    theme('basalt', 0.22, { base: { hue: 265, chroma: 0.25, light: -0.05 }, crater: { hue: 265, chroma: 0.3, light: -0.05 } }),
    theme('sulfur', 0.18, { base: { hue: 85, chroma: 0.60 }, crater: { hue: 75, chroma: 0.8 }, river: { hue: 98, light: 0.08 } }),
    theme('blue flame', 0.10, { base: { hue: 265, chroma: 0.45, light: -0.08 }, crater: { hue: 270, chroma: 0.7, light: -0.05 }, river: { hue: 228, chroma: 0.85, light: 0.02 } }),
    theme('plasma', 0.08, { base: { hue: 295, chroma: 0.55, light: -0.06 }, crater: { hue: 290, chroma: 0.9, light: -0.04 }, river: { hue: 342, chroma: 0.95, light: -0.05 } }),
    theme('witchfire', 0.06, { base: { hue: 200, chroma: 0.35, light: -0.08 }, crater: { hue: 200, chroma: 0.7, light: -0.05 }, river: { hue: 145, chroma: 0.95, light: 0.06 } }),
  ],
  [CelestialType.Ice]: [
    theme('glacial', 0.36),
    theme('deep freeze', 0.18, { base: { hue: 235, chroma: 1.3 }, lake: { hue: 262, chroma: 1.2 } }),
    theme('tholin', 0.16, { base: { hue: 80, chroma: 0.8 }, lake: { hue: 45, chroma: 1.1 }, cloud: { hue: 70, chroma: 0.5 } }),
    theme('mint', 0.14, { base: { hue: 175, chroma: 0.9 }, lake: { hue: 170, chroma: 1.0 }, cloud: { hue: 200, chroma: 0.8 } }),
    theme('blush', 0.10, { base: { hue: 5, chroma: 0.9 }, lake: { hue: 340, chroma: 1.0 }, cloud: { hue: 320, chroma: 0.7 } }),
    theme('methane', 0.06, { base: { hue: 290, chroma: 1.1 }, lake: { hue: 300, chroma: 1.3 }, cloud: { hue: 285 } }),
  ],
  [CelestialType.GasGiant]: gasThemes('gas_base', 'gas_dark'),
  [CelestialType.GasGiantRinged]: gasThemes('gas', 'gas_dark'),
};

/** The theme a seed gives a planet type, or undefined for types without any. */
export function planetThemeFor(type: CelestialType, seed: number): PlanetTheme | undefined {
  const themes = PLANET_THEMES[type];
  return themes && pickWeighted(themes, unitFromSeed(seed, 24));
}

/**
 * How much of a group's own hue drift from shade to shade survives a new hue.
 * All of it would spread the darkest shades into unrelated colours.
 */
const HUE_SPREAD = 0.45;
/** Seeded play within a theme, so two worlds that share one still differ. */
const HUE_JITTER = [-7, 7] as const;
const CHROMA_JITTER = [0.88, 1.10] as const;

const groupOf = (slot: string) => slot.replace(/\d+$/, '');
const turnBetween = (from: number, to: number) => ((to - from) % 360 + 540) % 360 - 180;

/** Apply a theme to a palette. `variation` 0 keeps the palette, 1 applies it fully. */
export function applyTheme(
  { groups }: PlanetTheme, base: Palette, variation = 1, hueShift = 0, chromaScale = 1,
): Palette {
  const out: Palette = {};
  for (const [slot, [r, g, b, a]] of Object.entries(base)) {
    const from = srgbToOklch(r, g, b);
    const { hue, chroma = 1, light = 0 } = groups[groupOf(slot)] ?? {};
    const [fr, fg, fb] = base[`${groupOf(slot)}1`] ?? base[slot];
    const drift = turnBetween(anchorHue([fr, fg, fb, 1], from.h), from.h);
    const h = (hue === undefined ? from.h : hue + drift * HUE_SPREAD) + hueShift;
    const target = { L: from.L + light, C: from.C * chroma * chromaScale, h };
    out[slot] = [...oklchToSrgb(mixOklab(from, target, variation)), a] as RGBA;
  }
  return out;
}

/** Hue of a group's first shade; near-greys have no hue worth measuring from. */
function anchorHue([r, g, b]: RGBA, fallback: number): number {
  const { C, h } = srgbToOklch(r, g, b);
  return C < 0.02 ? fallback : h;
}

/** Seeded palette model for a planet type, for `RenderProfile.seededPalette`. */
export const planetPalette = (type: CelestialType) =>
  (seed: number, variation: number, base: Palette): Palette => {
    const chosen = planetThemeFor(type, seed);
    return chosen
      ? applyTheme(chosen, base, variation, rangeFromSeed(seed, 25, HUE_JITTER), rangeFromSeed(seed, 26, CHROMA_JITTER))
      : { ...base };
  };
