// ============================================================================
// Shader composer: assembles fragment shaders from features or scenes
// ============================================================================

import { fragmentHeader } from './header.glsl.js';
import { fractalsIn, GLSL_LIB } from './lib.glsl.js';
import type { CelestialConfig } from '../types.js';

/**
 * A reusable piece of a globe. Snippets run inside main() and share the locals
 * documented in `globeScene`; each may contribute to either stage.
 */
export interface ShaderFeature {
  /** Helper functions, emitted once before main(). */
  functions?: string;
  /** Paints the globe, later features over earlier ones. */
  surface?: string;
  /** Composites onto the painted globe, including outside its silhouette. */
  overlay?: string;
}

/**
 * Compose features into the main() of a rotating globe in the flat style:
 * every pixel is one exact palette colour. Shape and light are drawn by where
 * the colours change, never by blending between them.
 *
 * Locals available to every snippet:
 *   BODY_SCALE  surface half-width in body radii
 *   p     position in body radii          r      distance from the centre
 *   n     surface normal, view space      q      the same point, body frame
 *   dusk  how far into shadow, for `shade3`: 0 under the light, 1 opposite
 * The surface stage writes `color`; the overlay stage edits `result`,
 * straight-alpha RGBA.
 *
 * @param bodyScale Above 1 leaves a margin around the body.
 */
export function globeScene(features: readonly ShaderFeature[], bodyScale: number): string {
  const collect = (part: keyof ShaderFeature) =>
    [...new Set(features.map(feature => feature[part] ?? ''))].join('\n');

  return `
const float BODY_SCALE = ${bodyScale.toFixed(4)};
${collect('functions')}

void main() {
    vec2 p = v_pos * BODY_SCALE;
    float r = length(p);
    vec3 n = vec3(p, sqrt(max(1.0 - r * r, 0.0)));
    vec3 q = u_body * n;
    float dusk = distance(p, u_light_pos) * 0.5;
    vec4 result = vec4(0.0);

    if (r < 1.0) {
        vec3 color = vec3(0.0);
${collect('surface')}
        result = vec4(color, 1.0);
    }
${collect('overlay')}
    gl_FragColor = result;
}
`;
}

const MAX_OCTAVES = 10;

/**
 * Complete fragment shader for a main() body.
 *
 * Octave counts are part of the program, not uniforms: `fbm3_{fbmOctaves}(p)`
 * takes its count from that config value.
 */
export function fragmentShader(
  main: string,
  colorSlots: readonly string[],
  config: Partial<CelestialConfig>,
): string {
  const body = main.replace(/_\{(\w+)\}/g, (_, key: keyof CelestialConfig) =>
    `_${Math.min(MAX_OCTAVES, Math.max(1, Math.round(config[key] ?? 1)))}`);
  return [fragmentHeader(colorSlots, Object.keys(config)), GLSL_LIB, fractalsIn(body), body].join('\n');
}
