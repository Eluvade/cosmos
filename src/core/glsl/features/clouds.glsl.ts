import type { ShaderFeature } from '../composer.js';
import { EDDIES } from './eddies.glsl.js';

/**
 * Flat painted clouds with live weather. The deck gains one turn a day on the
 * ground, and the winds and eddies that bend it gain more, so cloud shapes
 * keep curling, merging and breaking up instead of riding past unchanged.
 */
export const clouds: ShaderFeature = {
  functions: EDDIES,
  surface: `
    // === CLOUDS ===
    vec3 cloud_o = seedOffset(u_seed3);
    vec3 cloud_q = turned(q, 1.0) * vec3(1.0, 2.5, 1.0);
    // Winds bow the streaks into arcs; eddies curl them up.
    cloud_q.y += 1.3 * noise3(turned(q, 2.0) * 1.3 + cloud_o.yzx).x;
    float weather = eddies(turned(q, 4.0) * vec3(1.0, 1.6, 1.0) * u_cloudScale * 0.17 + cloud_o);
    float cloud = fbm3_4(cloud_q * u_cloudScale * 0.25 + cloud_o.zxy + weather).x;
    if (cloud > u_cloudCover - 0.02) {
        // Clouds ride high: they stay white over the whole lit side and only
        // darken where the ground below is already in shadow.
        float cloud_dusk = dusk + (cloud - u_cloudCover) * 0.5;
        color = cloud_dusk > 0.60 ? shade3(cloud_dusk - 0.08, c_cloud2, c_cloud3, c_cloud4)
              : cloud < u_cloudCover + 0.01 || cloud_dusk > 0.52 ? c_cloud2.rgb : c_cloud1.rgb;
    }`,
};
