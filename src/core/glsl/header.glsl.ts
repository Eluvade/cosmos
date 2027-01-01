// ============================================================================
// Vertex shader and the declarations every fragment shader starts with
// ============================================================================

/** Fullscreen quad. v_pos spans [-1, 1] across the surface. */
export const VERTEX_SHADER = `
attribute vec2 a_position;
varying vec2 v_pos;
void main() {
    v_pos = a_position;
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

/** Uniform name of a palette slot. */
export const colorUniform = (slot: string): string => `c_${slot}`;

/** Uniform name of a config value. */
export const configUniform = (key: string): string => `u_${key}`;

/**
 * Precision, varyings and uniforms. Palette slots and config values are
 * declared by name, so a shader that asks for one its profile lacks fails to
 * compile instead of silently reading the wrong index.
 */
export function fragmentHeader(colorSlots: readonly string[], configKeys: readonly string[]): string {
  return `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_pos;

uniform sampler2D u_noise;
uniform float u_pixels;      // surface size
uniform float u_turn;        // position in the animation loop, [0, 1)
uniform vec2 u_phase;        // (cos, sin) of that position as an angle
uniform float u_rotation;
uniform float u_incl;        // cosine of the viewing inclination
uniform vec2 u_light_pos;    // where the light is centred, in body radii
uniform vec3 u_light;        // unit vector to the light, view space
uniform vec3 u_light_body;   // the same in the body's rotating frame
uniform mat3 u_body;         // view space -> body frame
uniform float u_seed1, u_seed2, u_seed3, u_seed4, u_seed5, u_seed6;
${colorSlots.map(slot => `uniform vec4 ${colorUniform(slot)};`).join('\n')}
${configKeys.map(key => `uniform float ${configUniform(key)};`).join('\n')}
`;
}
