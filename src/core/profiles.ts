// ============================================================================
// Render profiles: what each celestial type is made of
// ============================================================================

import { CelestialType, type AxisRange, type CelestialConfig, type RenderProfile } from './types.js';
import { COLOR_SLOTS, LOOP_SECONDS, PALETTES } from './palettes.js';
import { galaxyPalette } from './galaxy-palette.js';
import { nebulaPalette } from './nebula-palette.js';
import { planetPalette } from './planet-palette.js';
import { starPalette } from './star-palette.js';
import { globeScene, type ShaderFeature } from './glsl/composer.js';
import { atmosphere } from './glsl/features/atmosphere.glsl.js';
import { clouds } from './glsl/features/clouds.glsl.js';
import { craters } from './glsl/features/craters.glsl.js';
import { dunes } from './glsl/features/dunes.glsl.js';
import { flows } from './glsl/features/flows.glsl.js';
import { gasBands, gasMarble } from './glsl/features/gas.glsl.js';
import { ground } from './glsl/features/ground.glsl.js';
import { land } from './glsl/features/land.glsl.js';
import { rings } from './glsl/features/rings.glsl.js';
import { BLACK_HOLE_MAIN } from './glsl/scenes/black-hole.glsl.js';
import { GALAXY_MAIN } from './glsl/scenes/galaxy.glsl.js';
import { NEBULA_MAIN } from './glsl/scenes/nebula.glsl.js';
import { STAR_MAIN } from './glsl/scenes/star.glsl.js';

interface ProfileOptions {
  defaults?: Partial<CelestialConfig>;
  seededPalette?: RenderProfile['seededPalette'];
  axis?: AxisRange;
}

/** Leaning enough to look natural, with the poles still near the top and bottom. */
const TILTED: AxisRange = { roll: [-0.45, 0.45], pitch: [-0.35, 0.35] };
/** Always seen from above the ring plane, never edge-on. */
const RINGED: AxisRange = { roll: [-0.40, 0.40], pitch: [-0.36, -0.15] };

const profile = (type: CelestialType, main: string, options: ProfileOptions = {}): RenderProfile => ({
  type,
  shader: main,
  palette: PALETTES[type],
  seededPalette: options.seededPalette,
  colorSlots: COLOR_SLOTS[type],
  loop: LOOP_SECONDS[type],
  axis: options.axis ?? TILTED,
  defaults: options.defaults ?? {},
});

/** A globe the player can land on, coloured by a seeded theme. */
const planet = (type: CelestialType, features: readonly ShaderFeature[], margin: number, options: ProfileOptions = {}) =>
  profile(type, globeScene(features, margin), {
    ...options,
    defaults: { ...options.defaults, colorVariation: 1 },
    seededPalette: planetPalette(type),
  });

const GROUND = { fbmOctaves: 6, noiseScale: 10 };
const CLOUDS = { cloudCover: 0.546, cloudScale: 4 };

/** Surface half-width, in body radii, that leaves room for an atmosphere. */
const AIR_MARGIN = 1.05;
/** The same for a ring system. */
const RING_MARGIN = 2;

const LIST: RenderProfile[] = [
  planet(CelestialType.TerrainWet, [ground, land, clouds, atmosphere], AIR_MARGIN, {
    defaults: { ...GROUND, ...CLOUDS, landCutoff: 0.5 },
  }),
  planet(CelestialType.Aquatic, [ground, land, clouds, atmosphere], AIR_MARGIN, {
    defaults: { ...GROUND, ...CLOUDS, landCutoff: 0.65 },
  }),
  planet(CelestialType.TerrainDry, [dunes], 1, {
    defaults: { ...GROUND, fbmOctaves: 4 },
  }),
  planet(CelestialType.Barren, [ground, craters], 1, {
    defaults: { ...GROUND, fbmOctaves: 5, craterScale: 5 },
  }),
  planet(CelestialType.Molten, [ground, craters, flows('river', 3)], 1, {
    defaults: { ...GROUND, fbmOctaves: 5, craterScale: 5, flowCutoff: 0.6, flowOctaves: 5, flowScale: 10 },
  }),
  planet(CelestialType.Ice, [ground, flows('lake', 2), clouds], 1, {
    defaults: { ...GROUND, ...CLOUDS, fbmOctaves: 5, flowCutoff: 0.6, flowOctaves: 4, flowScale: 10 },
  }),
  planet(CelestialType.GasGiant, [gasMarble], 1),
  planet(CelestialType.GasGiantRinged, [gasBands, rings], RING_MARGIN, {
    axis: RINGED,
  }),
  profile(CelestialType.Star, STAR_MAIN, {
    // Full range by default: a star's colour *is* its temperature, and the
    // reference palette is one K-type sample rather than an approved design.
    defaults: { colorVariation: 1 },
    seededPalette: starPalette,
  }),
  profile(CelestialType.Galaxy, GALAXY_MAIN, {
    defaults: { inclinationMin: 12, inclinationMax: 74, colorVariation: 0.35 },
    seededPalette: galaxyPalette,
  }),
  profile(CelestialType.BlackHole, BLACK_HOLE_MAIN),
  profile(CelestialType.Nebula, NEBULA_MAIN, {
    defaults: { colorVariation: 1 },
    seededPalette: nebulaPalette,
  }),
];

const PROFILES = new Map(LIST.map(entry => [entry.type, entry]));

export function profileFor(type: CelestialType): RenderProfile {
  const found = PROFILES.get(type);
  if (!found) throw new Error(`Unknown celestial type: ${type}`);
  return found;
}
