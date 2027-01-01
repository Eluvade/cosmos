import type { ShaderFeature } from '../composer.js';

/** Bare ground or open sea: three shades meeting in ragged, scalloped edges. */
export const ground: ShaderFeature = {
  surface: `
    // === GROUND ===
    vec3 ground_p = q * u_noiseScale * 0.25 + seedOffset(u_seed1);
    float ground_h = fbm3_{fbmOctaves}(ground_p * 2.0).x;
    color = shade3(dusk + (ground_h - 0.35) * 0.16, c_base1, c_base2, c_base3);`,
};
