import type { ShaderFeature } from '../composer.js';

/** Sizes of crater laid over each other, largest first. */
const SHEETS = [1, 1.7, 3.1];

/**
 * Flat craters: a dark disc, a darker crescent under the rim nearest the
 * light, and a lit lip on the far side.
 *
 * Craters are spheres scattered through 3D space and cut by the surface, so
 * they vary in size and never stretch toward the poles. Each one stays inside
 * its own lattice cell, which costs a single fetch per sheet.
 */
export const craters: ShaderFeature = {
  functions: `
// Returns masks: (floor, shadowed part of the floor, lit lip).
vec3 craterSheet(vec3 p, vec3 light) {
    vec3 cell = floor(p);
    vec4 h = lattice(cell3(cell));
    float radius = mix(0.10, 0.40, h.w * h.w);
    vec3 d = p - cell - 0.5 - (h.xyz - 0.5) * (1.0 - 2.4 * radius);
    float inside = step(length(d), radius);
    return vec3(inside, inside * step(radius, length(d + light * radius * 0.26)),
                (1.0 - inside) * step(length(d + light * radius * 0.13), radius));
}`,
  surface: `
    // === CRATERS ===
    vec3 crater_p = q * u_craterScale * 0.30 + seedOffset(u_seed2);
    vec3 crater_l = u_light_body;
    vec3 crater = vec3(0.0);
${SHEETS.map((scale, i) => `    crater = max(crater, craterSheet(crater_p * ${scale.toFixed(2)}, crater_l));
    crater_p = crater_p.yzx + ${(i * 1.7 + 0.3).toFixed(1)};
    crater_l = crater_l.yzx;`).join('\n')}
    if (crater.x > 0.0) color = crater.y > 0.0 || dusk > 0.45 ? c_crater2.rgb : c_crater1.rgb;
    else if (crater.z > 0.0 && dusk < 0.62) color = dusk < 0.4 ? mix(c_base1.rgb, vec3(1.0), 0.28) : c_base1.rgb;`,
};
