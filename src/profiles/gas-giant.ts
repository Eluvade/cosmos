import type { RenderProfile } from '../core/types.js';
import { CelestialType } from '../core/types.js';
import { PALETTES, COLOR_SLOTS, LOOP_LCMS } from '../core/palettes.js';
import { FRAG_GAS_GIANT } from '../glsl/standalone/gas-giant.glsl.js';

export const gasGiantProfile: RenderProfile = {
  type: CelestialType.GasGiant,
  mode: 'standalone',
  uvScaling: 1.0,
  standaloneGlsl: FRAG_GAS_GIANT,
  palette: PALETTES[CelestialType.GasGiant],
  colorSlots: COLOR_SLOTS[CelestialType.GasGiant],
  loopLCM: LOOP_LCMS[CelestialType.GasGiant],
  defaults: {},
};
