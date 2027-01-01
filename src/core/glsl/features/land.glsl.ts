import type { ShaderFeature } from '../composer.js';

/**
 * Continents above `landCutoff`. Slopes falling away from the light step
 * through the darker land colours, which draws the relief as contours. The
 * slope spans a long stride, so the contours stay broad and mostly seaward.
 */
export const land: ShaderFeature = {
  surface: `
    // === LAND ===
    vec3 land_p = q * u_noiseScale * 0.19 + seedOffset(u_seed2);
    vec3 land_h = fbmSlope_{fbmOctaves}(land_p, u_light_body * 0.42);
    // 3D noise swings less than the cutoffs were designed for.
    if ((land_h.x - 0.47) * 1.2 + 0.49 > u_landCutoff) {
        float drop = dusk * dusk * 0.10 - 0.018 - land_h.z + (dusk > 0.6 ? 0.04 : 0.0);
        color = drop < 0.0 ? c_land1.rgb : drop < 0.032 ? c_land2.rgb : drop < 0.070 ? c_land3.rgb : c_land4.rgb;
    }`,
};
