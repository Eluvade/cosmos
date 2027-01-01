import type { ShaderFeature } from '../composer.js';
import { EDDIES } from './eddies.glsl.js';

/** Marbled gas: bright air under dark cloud, churned by passing eddies. */
export const gasMarble: ShaderFeature = {
  functions: EDDIES,
  surface: `
    // === GAS MARBLE ===
    vec3 gas_q = q * vec3(1.0, 1.9, 1.0);
    float churn = eddies(turned(q, 2.0) * vec3(1.0, 1.4, 1.0) * 0.85 + seedOffset(u_seed1));
    vec2 gas = fbm3_5(gas_q * 2.0 + churn + seedOffset(u_seed2));
    color = dusk + gas.y * 0.2 < 0.5 && gas.y > 0.56 ? c_gas_base2.rgb
          : shade3(dusk + gas.y * 0.2, c_gas_base1, c_gas_base3, c_gas_base4);
    if (gas.x > 0.520) {
        color = shade3(dusk + gas.x * 0.2, c_gas_dark1, c_gas_dark3, c_gas_dark4);
    } else if (gas.x > 0.505) {
        // A thin fringe where the dark cloud frays.
        color = shade3(dusk + gas.x * 0.2, c_gas_base3, c_gas_base4, c_gas_dark2);
    }`,
};

/** Zonal bands in eight flat tones, frayed by turbulence. */
export const gasBands: ShaderFeature = {
  functions: EDDIES,
  surface: `
    // === GAS BANDS ===
    vec3 gas_o = seedOffset(u_seed1);
    float churn = eddies(turned(q, 2.0) * 1.3 + gas_o);
    float zone = fbm3_4(vec3(u_seed2, q.y * 3.6, u_seed3)).x;
    vec2 fray = fbm3_4(q * 3.4 + gas_o.zxy);
    float gas = fbm3_5(q * vec3(2.6, 7.0, 2.6) + fray.x * 1.5 + churn * 0.7 + gas_o).x;
    gas *= zone * zone * 7.5;
    float gas_dusk = gas + dusk * 1.8;
    gas += dusk - 0.3;
    gas = smoothstep(-0.2, 4.0 - gas, gas_dusk);
    float tier = floor(gas * 4.0) * 0.5;
    color = gas < 0.625 ? steps4(tier, c_gas1, c_gas2, c_gas3, c_gas4)
                        : steps4(tier - 1.0, c_gas_dark1, c_gas_dark2, c_gas_dark3, c_gas_dark4);`,
};
