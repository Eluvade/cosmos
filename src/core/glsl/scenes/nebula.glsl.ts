// ============================================================================
// Nebula: domain-warped gas lit by the young stars inside it
// ============================================================================

export const NEBULA_MAIN = `
void main() {
    float rim = length(v_pos);
    if (rim >= 1.0) { gl_FragColor = vec4(0.0); return; }

    vec2 o = vec2(u_seed1, u_seed2);
    vec2 p = rotation(u_seed3) * v_pos;

    // Each pass bends the next, which turns plain noise into folded filaments.
    vec4 w1 = fbm2_4(p * 1.25 + o) - 0.47;
    vec4 w2 = fbm2_5(p * 1.9 + w1.xy * 3.2 + o.yx) - 0.47;
    vec4 gas = fbm2_7(p * vec2(1.7, 2.3) + w2.xy * 2.6 + w1.zw + o * 1.7);

    // An irregular body: the cloud tears open well before the frame.
    float reach = rim * 1.15 + w1.z * 1.5 + w2.z * 0.5;
    float body = (1.0 - smoothstep(0.20, 0.95, reach)) * (1.0 - smoothstep(0.70, 0.98, rim));
    float density = smoothstep(0.28, 0.76, gas.x + body * 0.12) * body;
    // Bright creases where a field crosses its midpoint.
    float filament = (1.0 - smoothstep(0.0, 0.16, abs(gas.y - 0.485)));
    float dust = smoothstep(0.47, 0.62, gas.z + w2.w * 0.35);

    // Hot young clusters hollow out the cloud and light what is left.
    float lamp = 0.0, spark = 0.0;
    for (int i = 0; i < 3; i++) {
        vec4 h = lattice(vec2(float(i) * 5.0, 3.0) + floor(o));
        vec2 d = p - (h.xy - 0.5) * 0.85 + w1.xy * 0.10;
        float d2 = dot(d, d);
        lamp += (0.35 + 0.65 * h.z) / (1.0 + d2 * 26.0);
        spark += h.z * 0.00050 / (d2 + 0.0008);
    }

    vec3 col = mix(c_dominant.rgb, c_accent2.rgb, smoothstep(-0.10, 0.16, w2.x));
    col = mix(col, c_accent3.rgb, smoothstep(0.00, 0.20, w1.w + w2.y * 0.5) * 0.80);
    col = mix(col, c_accent1.rgb, clamp(lamp * 0.45 - 0.10, 0.0, 0.6));
    vec3 light = col * density * (0.46 + 0.90 * lamp);
    light += mix(col, c_accent1.rgb, 0.45) * filament * filament * (0.10 + 0.60 * lamp) * (0.25 + density) * body;
    light *= 1.0 - dust * 0.85;
    light += mix(c_accent1.rgb, vec3(1.0), 0.5) * spark * body * 0.55;
    light += starField(p, 90.0, 0.93, u_seed5) * (0.10 + body * 0.75);
    light += starField(p, 34.0, 0.965, u_seed6) * body * vec3(0.9, 0.95, 1.0);
    light *= 1.0 - smoothstep(0.80, 1.0, rim);
    gl_FragColor = emitted(max(light, 0.0), 0.0);
}
`;
