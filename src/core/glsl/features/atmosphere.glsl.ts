import type { ShaderFeature } from '../composer.js';

/** A glassy rim of air in flat translucent steps, widest on the lit side. */
export const atmosphere: ShaderFeature = {
  overlay: `
    // === ATMOSPHERE ===
    float air = r + 0.10 * dot(p, u_light_pos);
    if (r < 1.0) {
        if (air > 0.90) result = over(result, c_atmo1);
        if (air > 0.965) result = over(result, c_atmo2);
    } else if (r < BODY_SCALE) {
        result = r < mix(1.0, BODY_SCALE, 0.55) ? vec4(c_atmo2.rgb, c_atmo2.a * 1.8) : vec4(c_atmo3.rgb, c_atmo3.a);
    }`,
};
