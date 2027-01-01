import type { RenderProfile } from '../core/types.js';
import { CelestialType } from '../core/types.js';
import { PALETTES, COLOR_SLOTS, LOOP_LCMS } from '../core/palettes.js';
import { FRAG_GALAXY } from '../glsl/standalone/galaxy.glsl.js';
import { galaxyPalette } from '../core/galaxy-palette.js';

export const galaxyProfile: RenderProfile = {
  type: CelestialType.Galaxy,
  mode: 'standalone',
  uvScaling: 1.0,
  standaloneGlsl: FRAG_GALAXY,
  palette: PALETTES[CelestialType.Galaxy],
  seededPalette: galaxyPalette,
  colorSlots: COLOR_SLOTS[CelestialType.Galaxy],
  loopLCM: LOOP_LCMS[CelestialType.Galaxy],
  defaults: { inclinationMin: 12, inclinationMax: 74, colorVariation: 0.35 },
};
