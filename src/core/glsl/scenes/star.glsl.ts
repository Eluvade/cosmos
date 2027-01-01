// ============================================================================
// Star: a surface in flat tones, a rayed corona and prominence loops
// Colour comes from the seeded spectral class; see core/star-palette.ts.
// ============================================================================

export const STAR_MAIN = `
const float STAR_R = 0.56;   // leaves room for the corona inside the frame

/** The surface in flat tones: grains, bright filaments and dark spots. */
vec3 photosphere(vec2 p, float r) {
    float height = sqrt(max(1.0 - r * r, 0.0));
    vec3 q = u_body * vec3(p, height);
    vec3 o = seedOffset(u_seed1);
    vec2 broad = fbm3_4(turned(q, 2.0) * 2.4 + o + drift(0.8));
    vec2 grain = fbm3_3(turned(q, 3.0) * 5.0 + o.zxy + broad.xyx * 1.6 + drift(1.4));
    float filament = abs(broad.y - 0.47);
    float spot = broad.x + (grain.x - 0.44) * 0.12;

    float heat = 0.66 + (grain.y - 0.44) * 1.35 + (broad.y - 0.47) * 0.7 - 0.20 * pow(r, 6.0);
    heat = max(heat, 0.27);   // the darkest tone is kept for spots
    if (filament < 0.026) heat += 0.25;
    if (spot > 0.640) heat = spot > 0.668 ? 0.0 : 0.3;
    if (filament < 0.009 && spot < 0.640) return mix(c_star1.rgb, vec3(1.0), 0.55);
    return steps4(1.0 - heat, c_star1, c_star2, c_star3, c_star4);
}

/** Loops of plasma anchored on the limb: 0 outside, 1 in the band, 2 in its hot core. */
float prominences(vec2 p, float r) {
    float acc = 0.0;
    if (r > 1.40) return acc;
    for (int i = 0; i < 5; i++) {
        float k = float(i);
        vec4 h = lattice(vec2(k * 3.0, 11.0) + floor(u_seed3 * 2.5));
        float a = TAU * (h.x + k * 0.2 + u_turn);
        // Each loop swells and sinks on its own beat, a whole number per cycle.
        float life = 0.5 - 0.5 * cos(TAU * (u_turn * (6.0 + k) + h.y));
        float radius = (0.114 + 0.250 * h.z) * (0.35 + 0.65 * life);
        float d = abs(length(p - vec2(cos(a), sin(a)) * 0.96) - radius);
        float thick = (0.012 + 0.020 * h.z) * smoothstep(0.0, 0.35, life);
        acc = max(acc, step(d, thick) + step(d, thick * 0.35));
    }
    return acc;
}

void main() {
    vec2 p = v_pos / STAR_R;
    float r = length(p);
    float rim = length(v_pos);
    if (rim >= 1.0) { gl_FragColor = vec4(0.0); return; }
    if (r < 0.985) { gl_FragColor = vec4(photosphere(p, r), 1.0); return; }

    // Two inverse powers of the distance in stellar radii: a steep one for the
    // bright ring at the limb, a shallow one for the faint tail.
    float x = max(r, 1.0);
    float near = pow(x, -9.0), far = pow(x, -2.6);
    vec2 dir = p / r;
    // Sampling on a circle in 3D leaves no seam where the angle wraps.
    vec2 rays = fbm3_4(vec3(dir * 2.4, x * 0.35) + seedOffset(u_seed5) + drift(1.2));
    vec2 threads = fbm3_2(vec3(dir * 13.0, x * 0.9) + seedOffset(u_seed6) + drift(1.5));
    float equator = 1.0 - 0.38 * abs(dot(dir, vec2(cos(u_seed2), sin(u_seed2))));
    float plume = 0.25 + 3.4 * pow(rays.x, 1.9) * (0.45 + 1.3 * threads.x);
    float corona = near * 0.62 + far * equator * plume * 0.46;
    // The frame is square; without this the faint tail would clip as a box.
    corona *= (1.0 - smoothstep(0.62, 1.0, rim)) * (1.0 + 0.08 * sin(TAU * u_turn * 10.0));
    vec3 corona_col = mix(c_glow.rgb, c_star1.rgb, clamp(near * 1.9, 0.0, 1.0));
    vec4 result = vec4(corona_col, clamp(corona, 0.0, 1.0) * 0.92 * c_glow.a);

    // Flat tongues of flame: a thin bright rim that flares up here and there.
    // Sliding the sample with height leans each tongue over.
    vec2 lean = rotation((x - 1.0) * 1.1) * dir;
    vec2 lick = fbm3_2(vec3(lean * 4.2, 0.0) + seedOffset(u_seed4) + drift(2.0));
    float flare = max(lick.x - 0.40, 0.0);
    float flame = (x - 1.0) / (0.016 + 2.6 * flare * flare + 0.10 * flare);
    if (flame < 1.0) result = vec4(flame < 0.5 ? c_star1.rgb : c_star2.rgb, 1.0);

    float loops = prominences(p, r);
    if (loops > 0.0) result = vec4(loops > 1.0 ? c_star1.rgb : c_star2.rgb, 1.0);
    gl_FragColor = result;
}
`;
