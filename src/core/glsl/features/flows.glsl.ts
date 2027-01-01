import type { ShaderFeature } from '../composer.js';

/**
 * Winding channels that open into pools above `flowCutoff`, in three flat
 * shades with a darker bank.
 *
 * @param slot   Prefix of the three palette slots, lit to shadowed.
 * @param seed   Layer seed to draw from.
 */
export const flows = (slot: string, seed: number): ShaderFeature => ({
  surface: `
    // === FLOWS ===
    vec3 flow_o = seedOffset(u_seed${seed});
    vec2 flow_bed = fbm3_{flowOctaves}(q * u_flowScale * 0.22 + flow_o);
    float flow = fbm3_{flowOctaves}(q * 1.2 + flow_bed.x * 2.5 + flow_o.zxy).x;
    // Channels follow a contour of the bed, so every world has some.
    float channel = 0.018 * smoothstep(0.42, 0.56, flow_bed.y) - abs(flow_bed.x - 0.47);
    float depth = max(flow - u_flowCutoff + 0.055, channel);
    if (depth > 0.0) {
        float bank = depth < 0.008 ? 0.2 : 0.0;
        color = shade3(dusk + bank, c_${slot}1, c_${slot}2, c_${slot}3);
    }`,
});
