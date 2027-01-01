// ============================================================================
// Cosmos: public API, and the one place adapters are wired to the application
// ============================================================================

import { CelestialType, type NebulaColors, type Palette, type RGB, type RGBA } from './core/types.js';
import { COLOR_SLOTS, LOOP_SECONDS, PALETTES } from './core/palettes.js';
import { DEFAULT_TIME_SPEED, resolveConfig, resolvePalette } from './core/frame.js';
import { profileFor } from './core/profiles.js';
import { BodyRenderer } from './app/body-renderer.js';
import { WebGLRenderer } from './adapters/webgl-renderer.js';
import type { Surface } from './ports/renderer.js';

/**
 * WebGL renderer for 12 celestial types: planets, stars, black holes,
 * galaxies and nebulae. Works on the main thread and in workers.
 *
 * @example
 * ```ts
 * const gen = new CelestialGenerator();
 * await gen.precompile();
 * const canvas = gen.render({ type: CelestialType.Star, seed: 42 }, 0);
 * ```
 */
export class CelestialGenerator extends BodyRenderer {
  /** @param canvas Canvas to render into. If omitted, creates one. */
  constructor(canvas?: Surface) {
    super(new WebGLRenderer(canvas));
  }

  /** The canvas every type except Nebula is rendered into. */
  getCanvas(): HTMLCanvasElement {
    return this.renderer.surface as HTMLCanvasElement;
  }

  /**
   * True while the browser has taken the WebGL context away. Rendering does
   * nothing until it is given back, and then carries on by itself.
   */
  isContextLost(): boolean {
    return this.renderer.isLost();
  }

  /**
   * Seamless animation loop duration in seconds.
   *
   * @param timeSpeed Animation speed multiplier (default 0.1).
   * @returns 0 for static types (Nebula).
   */
  getLoopDuration(type: CelestialType, timeSpeed = DEFAULT_TIME_SPEED): number {
    return LOOP_SECONDS[type] / timeSpeed;
  }

  /** @deprecated Does nothing. All surface detail is now procedural. */
  async loadNoiseTexture(_src: string): Promise<void> {}

  /** @deprecated Does nothing. All surface detail is now procedural. */
  setNoiseTexture(_source: TexImageSource): void {}

  /** All available celestial types. */
  static getCelestialTypes(): CelestialType[] {
    return Object.values(CelestialType);
  }

  /** Names of the color slots a type's `colors` may override. */
  static getColorSlots(type: CelestialType): string[] {
    return [...COLOR_SLOTS[type]];
  }

  /** A copy of the reference color palette for a type. */
  static getDefaultPalette(type: CelestialType): Palette {
    return { ...PALETTES[type] };
  }

  /**
   * The palette a seed actually renders with, before `colors` overrides. Equals
   * `getDefaultPalette` for types without a seeded palette, or at variation 0.
   *
   * @param variation Drift from the reference palette, [0, 1].
   *                  Omit to use the type's default.
   */
  static getSeededPalette(type: CelestialType, seed: number, variation?: number): Palette {
    const profile = profileFor(type);
    const config = resolveConfig(profile, { colorVariation: variation });
    return resolvePalette(profile, seed, config.colorVariation ?? 0);
  }
}

/** Shared by every `renderNebula` call on this thread. */
let baker: CelestialGenerator | undefined;

const toRgba = ([r, g, b]: RGB): RGBA => [r / 255, g / 255, b / 255, 1];

/**
 * Render a nebula to a canvas of its own. Works on the main thread and in
 * workers.
 *
 * @param seed   Deterministic seed for repeatable output.
 * @param size   Output canvas size in pixels (square).
 * @param colors Optional color overrides; the rest come from the seed.
 */
export function renderNebula(seed: number, size = 512, colors: NebulaColors = {}): Surface {
  // A nebula cannot wait for its context to come back, so start afresh.
  if (baker?.isContextLost()) {
    baker.dispose();
    baker = undefined;
  }
  baker ??= new CelestialGenerator();

  const overrides: Palette = {};
  if (colors.dominant) overrides.dominant = toRgba(colors.dominant);
  colors.accents?.slice(0, 3).forEach((accent, i) => { overrides[`accent${i + 1}`] = toRgba(accent); });
  return baker.render({ type: CelestialType.Nebula, seed, resolution: size, colors: overrides }, 0);
}

export { CelestialType } from './core/types.js';
export type { CelestialParams, CelestialConfig, RGBA, RGB, NebulaColors } from './core/types.js';
export { hashSeed, inclinationFor, unitFromSeed } from './core/seed.js';
export { galaxyPalette, GALAXY_BASINS, type HueBasin } from './core/galaxy-palette.js';
export { applyTheme, planetThemeFor, PLANET_THEMES, type PlanetTheme, type Recolor } from './core/planet-palette.js';
export { starPalette, starClassFor, starTemperature, STAR_CLASSES, type StarClass } from './core/star-palette.js';
export { srgbToOklch, oklchToSrgb, mixOklab, blackbodyToSrgb, type OKLCh } from './core/color.js';
