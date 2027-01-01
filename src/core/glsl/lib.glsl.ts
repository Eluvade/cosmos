// ============================================================================
// GLSL library shared by every shader
// ============================================================================

import { LATTICE_SIZE, LATTICE_Z_STEP } from '../noise.js';

export const GLSL_LIB = `
const float TAU = 6.2831853;

// --- Noise ---------------------------------------------------------------
// The lattice texture holds two independent fields, each with its next z
// slice alongside (see core/noise.ts), so one fetch does the work of sixteen
// hash evaluations.

vec4 lattice(vec2 cell) {
    return texture2D(u_noise, (cell + 0.5) / ${LATTICE_SIZE}.0);
}

/** The lattice cell a 3D integer coordinate lands on. */
vec2 cell3(vec3 i) { return i.xy + vec2(${LATTICE_Z_STEP.map(v => v.toFixed(1)).join(', ')}) * i.z; }

vec2 noiseAt(vec3 cell, vec3 f) {
    vec4 s = lattice(cell3(cell) + f.xy);
    return mix(s.xz, s.yw, f.z);
}

/** Two independent 3D value noises in [0, 1]. */
vec2 noise3(vec3 p) {
    vec3 f = fract(p);
    return noiseAt(p - f, f * f * (3.0 - 2.0 * f));
}

/** noise3 without the easing, for octaves too fine to show the difference. */
vec2 noise3Fine(vec3 p) {
    vec3 f = fract(p);
    return noiseAt(p - f, f);
}

/** Four independent 2D value noises in [0, 1]. */
vec4 noise2(vec2 p) {
    vec2 i = floor(p), f = p - i;
    return lattice(i + f * f * (3.0 - 2.0 * f));
}

// Each octave is rotated as well as scaled, which hides the lattice axes. In 3D
// that is one plane's rotation plus a swizzle: every axis gets its turn, for
// half the arithmetic of a full matrix.
vec3 octave3(vec3 p) { return vec3(p.z * 2.02, p.x * 1.616 + p.y * 1.212, p.y * 1.616 - p.x * 1.212); }
const mat2 OCTAVE2 = mat2(1.616, 1.212, -1.212, 1.616);

/** Where in noise space a layer seed looks. */
vec3 seedOffset(float seed) { return vec3(seed, seed * 1.731, seed * 2.417); }

/** Turn a body-frame point about the axis, a whole number of times per loop. */
vec3 turned(vec3 q, float turns) {
    float a = TAU * u_turn * turns, c = cos(a), s = sin(a);
    return vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z);
}

/** A closed path through noise space: motion that ends the loop where it began. */
vec3 drift(float radius) { return vec3(u_phase, 0.0) * radius; }

// --- Geometry ------------------------------------------------------------

mat2 rotation(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }

/** One surface pixel, measured in v_pos units. */
float pixelSize() { return 2.0 / u_pixels; }

// --- Color ---------------------------------------------------------------

/** One of three shades, by how far into shadow. The light falls off in flat steps. */
vec3 shade3(float dusk, vec4 bright, vec4 dim, vec4 dark) {
    return dusk < 0.4 ? bright.rgb : dusk < 0.6 ? dim.rgb : dark.rgb;
}

/** One of four colours, in even steps of t. */
vec3 steps4(float t, vec4 a, vec4 b, vec4 c, vec4 d) {
    return t < 0.25 ? a.rgb : t < 0.5 ? b.rgb : t < 0.75 ? c.rgb : d.rgb;
}

/** Straight-alpha source-over. */
vec4 over(vec4 bg, vec4 fg) {
    float a = fg.a + bg.a * (1.0 - fg.a);
    return vec4((fg.rgb * fg.a + bg.rgb * bg.a * (1.0 - fg.a)) / max(a, 0.0001), a);
}

/**
 * Light with no body behind it, as straight alpha: brightness becomes
 * opacity, so it fades out without a dark fringe. Overexposed light keeps its
 * hue and only leans toward white. 'solid' is the opacity of any matter the
 * light sits on.
 */
vec4 emitted(vec3 light, float solid) {
    float peak = max(light.r, max(light.g, light.b));
    float a = clamp(max(peak, solid), 0.0, 1.0);
    vec3 col = light / max(max(peak, a), 0.0001);
    return vec4(mix(col, vec3(1.0), 0.35 * max(1.0 - 1.0 / max(peak, 1.0), 0.0)), a);
}

/** Sparse points of light: 'density' cells across v_pos, 'rarity' of them empty. */
float starField(vec2 p, float density, float rarity, float seed) {
    vec2 g = p * density * 0.5 + seed;
    vec2 i = floor(g);
    vec4 h = lattice(i);
    float d = length(g - i - 0.5 - (h.yz - 0.5) * 0.6);
    return step(rarity, h.x) * smoothstep(0.20, 0.0, d) * (0.35 + h.w * 0.65);
}
`;

/** Octaves from this one on are drawn with the cheaper noise. */
const FINE_FROM = 4;

/**
 * Fractal noise written out octave by octave, because a loop over them costs
 * about a fifth more. All average just under 0.5.
 *
 *   fbm3_N(p)           two fields of 3D noise
 *   fbm2_N(p)           four fields of 2D noise
 *   fbmSlope_N(p, dir)  fbm3, with the fall of its first field along dir in z
 */
const FRACTALS: Record<string, (octaves: number) => string> = {
  fbm3: n => unrolled(`vec2 fbm3_${n}(vec3 p)`, 'vec2', n, 'p = octave3(p);', i =>
    `sum += ${amplitude(i)} * ${noise3At(i)}(p);`),
  fbm2: n => unrolled(`vec4 fbm2_${n}(vec2 p)`, 'vec4', n, 'p = OCTAVE2 * p;', i =>
    `sum += ${amplitude(i)} * noise2(p);`),
  fbmSlope: n => unrolled(`vec3 fbmSlope_${n}(vec3 p, vec3 dir)`, 'vec3', n, 'p = octave3(p); dir = octave3(dir);', i =>
    `n = ${noise3At(i)}(p); sum += ${amplitude(i)} * vec3(n, n.x - ${noise3At(i)}(p + dir).x);`, 'vec2 n;'),
};

const amplitude = (octave: number) => (0.5 ** (octave + 1)).toFixed(8);
const noise3At = (octave: number) => (octave < FINE_FROM ? 'noise3' : 'noise3Fine');

function unrolled(
  signature: string, type: string, octaves: number, step: string, body: (octave: number) => string, locals = '',
): string {
  const lines = Array.from({ length: octaves }, (_, i) => `    ${body(i)}`);
  return `${signature} {\n    ${type} sum = ${type}(0.0); ${locals}\n${lines.join(`\n    ${step}\n`)}\n    return sum;\n}`;
}

/** Definitions of the fractal functions a shader body calls. */
export function fractalsIn(source: string): string {
  const calls = new Set(source.match(/\b(fbm3|fbm2|fbmSlope)_\d+/g));
  return [...calls].map(call => {
    const [name, octaves] = call.split('_');
    return FRACTALS[name](Number(octaves));
  }).join('\n');
}
