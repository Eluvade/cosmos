// ============================================================================
// Frame: turns render parameters into shader uniforms. Pure, no GL.
// ============================================================================

import type { CelestialConfig, CelestialParams, Palette, RenderProfile } from './types.js';
import type { Uniforms } from '../ports/renderer.js';
import { hashSeed, inclinationFor, rangeFromSeed } from './seed.js';
import { colorUniform, configUniform } from './glsl/header.glsl.js';

export const DEFAULT_RESOLUTION = 512;
export const DEFAULT_TIME_SPEED = 0.1;
const DEFAULT_LIGHT: [number, number] = [0.39, 0.7];

/** How far off-centre lightPos swings the light around the sphere. */
const LIGHT_REACH = 1.6;
const SEED_LAYERS = [1, 2, 3, 4, 5, 6];

type Vec3 = [number, number, number];
/** Column-major, as GLSL expects. */
type Mat3 = number[];

/**
 * Position in the animation loop, [0, 1). Reducing time here, in double
 * precision, keeps long sessions smooth and makes every loop seamless.
 */
export function loopPosition(time: number, timeSpeed: number, loop: number): number {
  if (!loop) return 0;
  const turns = (time * timeSpeed) / loop;
  return turns - Math.floor(turns);
}

/** A point in [0,1] UV space, in body radii from the centre. */
const fromUv = ([u, v]: readonly [number, number]): [number, number] => [u * 2 - 1, v * 2 - 1];

/** Unit vector toward a light placed in [0,1] UV space, in front of the body. */
export function lightDirection(lightPos: readonly [number, number]): Vec3 {
  let [x, y] = fromUv(lightPos).map(c => c * LIGHT_REACH);
  const length = Math.hypot(x, y);
  if (length > 0.98) { x *= 0.98 / length; y *= 0.98 / length; }
  return [x, y, Math.sqrt(1 - x * x - y * y)];
}

/** View space -> body frame: undo the roll, then the pitch, then the spin. */
export function bodyFrame(roll: number, pitch: number, spin: number): Mat3 {
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const [cs, ss] = [Math.cos(spin), Math.sin(spin)];
  return [
    cs * cr + ss * sp * sr, cp * sr, -ss * cr + cs * sp * sr,
    -cs * sr + ss * sp * cr, cp * cr, ss * sr + cs * sp * cr,
    ss * cp, -sp, cs * cp,
  ];
}

const transform = (m: Mat3, [x, y, z]: Vec3): Vec3 => [
  m[0] * x + m[3] * y + m[6] * z,
  m[1] * x + m[4] * y + m[7] * z,
  m[2] * x + m[5] * y + m[8] * z,
];

/** Profile defaults with the caller's overrides; an undefined override is ignored. */
export function resolveConfig(
  profile: RenderProfile,
  overrides: Partial<CelestialConfig> = {},
): Partial<CelestialConfig> {
  const given = Object.entries(overrides).filter(([, value]) => value !== undefined);
  return { ...profile.defaults, ...Object.fromEntries(given) };
}

/** The palette a seed gives a profile, before the caller's `colors`. */
export function resolvePalette(profile: RenderProfile, seed: number, variation: number): Palette {
  return profile.seededPalette && variation > 0
    ? profile.seededPalette(seed, variation, profile.palette)
    : { ...profile.palette };
}

/** Every uniform a shader may declare, for one frame of one body. */
export function frameUniforms(
  profile: RenderProfile,
  params: CelestialParams,
  config: Partial<CelestialConfig>,
  palette: Palette,
  time: number,
): Uniforms {
  const { seed, rotationAngle = 0, timeSpeed = DEFAULT_TIME_SPEED, lightPos = DEFAULT_LIGHT } = params;
  const turn = loopPosition(time, timeSpeed, profile.loop);
  const angle = turn * Math.PI * 2;
  const light = lightDirection(lightPos);
  const body = bodyFrame(
    rotationAngle + rangeFromSeed(seed, 31, profile.axis.roll),
    rangeFromSeed(seed, 32, profile.axis.pitch),
    angle,
  );
  const inclination = config.inclinationDeg
    ?? inclinationFor(seed, config.inclinationMin ?? 0, config.inclinationMax ?? 0);

  const uniforms: Uniforms = {
    u_pixels: params.resolution || DEFAULT_RESOLUTION,
    u_turn: turn,
    u_phase: [Math.cos(angle), Math.sin(angle)],
    u_rotation: rotationAngle,
    u_incl: Math.cos((inclination * Math.PI) / 180),
    u_light_pos: fromUv(lightPos),
    u_light: light,
    u_light_body: transform(body, light),
    u_body: body,
  };
  for (const layer of SEED_LAYERS) uniforms[`u_seed${layer}`] = hashSeed(seed, layer);
  for (const [key, value] of Object.entries(config)) uniforms[configUniform(key)] = value;
  for (const slot of profile.colorSlots) {
    uniforms[colorUniform(slot)] = params.colors?.[slot] ?? palette[slot];
  }
  return uniforms;
}
