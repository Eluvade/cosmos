import type { RenderProfile } from '../core/types.js';
import { CelestialType } from '../core/types.js';
import { LOOP_LCMS } from '../core/palettes.js';

export const nebulaProfile: RenderProfile = {
  type: CelestialType.Nebula,
  mode: 'canvas2d',
  uvScaling: 1.0,
  palette: {},
  colorSlots: [],
  loopLCM: LOOP_LCMS[CelestialType.Nebula],
  defaults: {},
};
