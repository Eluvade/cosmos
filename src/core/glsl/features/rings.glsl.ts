import type { ShaderFeature } from '../composer.js';

/**
 * A thin disc of debris around the body's equator, in four flat tones. It is
 * intersected exactly, so it passes in front of and behind the globe, and each
 * casts a hard shadow on the other.
 */
export const rings: ShaderFeature = {
  functions: `
const float RING_INNER = 1.30;
const float RING_OUTER = 1.94;

/** The body's spin axis in view space. */
vec3 ringAxis() { return vec3(u_body[0][1], u_body[1][1], u_body[2][1]); }

/** (density, tone) of the debris at a point in the ring plane, body frame. */
vec2 debris(vec3 at) {
    float d = length(at);
    float x = (d - RING_INNER) / (RING_OUTER - RING_INNER);
    if (x < 0.0 || x > 1.0) return vec2(0.0);
    // Long in the direction of travel, thin across it: streaks, not lumps.
    vec3 lane = vec3(at.xz / d * 3.2, x * 15.0 + u_seed5);
    vec2 streak = fbm3_3(lane);
    float body = smoothstep(0.0, 0.14, x) * (1.0 - smoothstep(0.80, 1.0, x));
    return vec2(body * (streak.x + 0.20), streak.y * 1.5 - 0.12 + x * 0.25);
}`,
  surface: `
    // === RING SHADOW ===
    vec3 ring_n = ringAxis();
    float ring_t = -dot(ring_n, n) / (dot(ring_n, u_light) + 0.0001);
    if (ring_t > 0.0 && debris(u_body * (n + u_light * ring_t)).x > 0.52) color = c_gas_dark2.rgb;`,
  overlay: `
    // === RINGS ===
    vec3 ring_axis = ringAxis();
    vec3 ring_p = vec3(p, -dot(ring_axis.xy, p) / ring_axis.z);
    vec2 ring = debris(u_body * ring_p);
    if (ring.x > 0.34 && (r >= 1.0 || ring_p.z > 0.0)) {
        float along = dot(ring_p, u_light);
        float eclipse = step(along, 0.0) * step(length(ring_p - along * u_light), 1.0);
        result = vec4(steps4(ring.y + eclipse * 0.6, c_ring1, c_ring2, c_ring3, c_ring4), 1.0);
    }`,
};
