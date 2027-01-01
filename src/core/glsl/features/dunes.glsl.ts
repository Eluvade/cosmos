import type { ShaderFeature } from '../composer.js';

/** Arid ground in four flat tones, light and altitude deciding together. */
export const dunes: ShaderFeature = {
  surface: `
    // === DUNES ===
    vec2 dune = fbm3_{fbmOctaves}(q * u_noiseScale * 0.25 + seedOffset(u_seed1));
    float dune_dusk = smoothstep(-0.3, 1.2, dusk * 0.78);
    color = steps4(dune_dusk * (dune.x * 1.12 + 0.02) * 3.05, c_col1, c_col2, c_col3, c_col4);
    // Dry riverbeds, one tone darker than the ground they cut.
    if (abs(dune.y - 0.47) < 0.007 && dune.x > 0.44) {
        color = steps4(dune_dusk * (dune.x * 1.12 + 0.02) * 3.05 + 0.25, c_col1, c_col2, c_col3, c_col4);
    }`,
};
