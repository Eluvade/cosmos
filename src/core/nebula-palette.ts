// ============================================================================
// Nebula: procedural palette derivation
// ============================================================================

import type { Palette } from './types.js';
import { rangeFromSeed, unitFromSeed } from './seed.js';
import { mixOklab, oklchToSrgb, srgbToOklch, type OKLCh } from './color.js';

/** Main gas hues: teal round to amber. The olive greens between look muddy. */
const HUES = [165, 425] as const;

/**
 * Derive a nebula palette from a seed: one hue for the main gas, a cooler and
 * a warmer neighbour for ionised and dusty regions, and a pale tint of the
 * main hue where the gas is brightest.
 *
 * @param variation 0 returns the reference palette, 1 the full range.
 */
export function nebulaPalette(seed: number, variation: number, base: Palette): Palette {
  const hue = rangeFromSeed(seed, 21, HUES);
  const spread = rangeFromSeed(seed, 22, [45, 85]);
  const side = unitFromSeed(seed, 23) < 0.5 ? -1 : 1;
  const targets: Record<string, OKLCh> = {
    dominant: { L: 0.58, C: 0.17, h: hue },
    accent1: { L: 0.89, C: 0.05, h: hue + side * 20 },
    accent2: { L: 0.62, C: 0.14, h: hue + side * spread },
    accent3: { L: 0.68, C: 0.14, h: hue - side * spread * 0.7 },
  };
  return Object.fromEntries(Object.entries(targets).map(([slot, target]) => {
    const [r, g, b, a] = base[slot];
    return [slot, [...oklchToSrgb(mixOklab(srgbToOklch(r, g, b), target, variation)), a]];
  }));
}
