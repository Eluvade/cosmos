// ============================================================================
// Galaxy: grand-design density wave on a tilted disc
// u_incl is cos(inclination): 1.0 face-on, ~0.22 near edge-on.
// ============================================================================

export const GALAXY_MAIN = `
const float GX_ARMS  = 2.0;
const float GX_CLUMP = 0.78;

void main() {
    // Everything below works in half-frame units, as v_pos does in full ones.
    float ci = clamp(u_incl, 0.16, 1.0);
    vec2 p = rotation(u_seed1 * 0.0628 + u_rotation) * v_pos * 0.5;
    // Un-projecting y by cos(inclination) is a real tilt, not a squash, so the
    // arms foreshorten correctly.
    vec2 nq = vec2(p.x, p.y / ci) * 2.0;
    float r = length(nq);
    if (r > 1.5 && length(p) > 0.42) { gl_FragColor = vec4(0.0); return; }

    float edge  = 1.0 - smoothstep(0.28, 0.95, ci);   // 0 face-on -> 1 edge-on
    float pitch = mix(2.7, 4.1, fract(u_seed6 * 0.731));
    // A density wave is a pattern, not matter: it turns at one rigid speed. The
    // sin term is the bounded shear of material passing through it. An unbounded
    // 1/r term would wind the spiral tighter forever and read as a collapse.
    float spin  = TAU * 5.0 * u_turn + 0.20 * sin(TAU * 5.0 * u_turn - min(r, 1.5) * 3.2);
    float logr  = log(max(r, 0.03));
    // +logr winds the arms the other way from a trailing spiral, which is what
    // makes the crests sweep inward toward the core rather than out of frame.
    float phase = GX_ARMS * (atan(nq.y, nq.x) + spin + logr * pitch);
    float wave  = pow(cos(phase) * 0.5 + 0.5, 2.2);

    // Sampled in the spiral frame, so clumps and dust ride with the arms.
    vec2 wq = rotation(-logr * pitch + spin) * nq;
    vec4 broad = fbm2_4(wq * 5.0 + u_seed2);
    vec4 tight = fbm2_4(wq * 13.0 + u_seed3);
    float clump = tight.x, knots = tight.y, haze = broad.x;

    float env = smoothstep(0.07, 0.36, r) * (1.0 - smoothstep(0.55, 1.10, r));
    float arm = wave * env * mix(0.55, clump * 2.0, GX_CLUMP) * (0.72 + broad.y * 0.60);
    float disc = (1.0 - smoothstep(0.12, 1.10, r)) * (0.26 + haze * 0.92);

    // Bulge and core live in screen space: a spheroid stays round as the disc
    // tilts away, which is what sells the third dimension.
    float rb    = length(vec2(p.x, p.y / mix(1.0, 0.62, edge))) / 0.150;
    float bulge = exp(-rb * rb * 1.55);
    float core  = exp(-rb * rb * 9.0);
    float halo  = exp(-(p.x * p.x / 0.055 + p.y * p.y / mix(0.055, 0.017, edge)));

    // Spiral dust on the trailing edge of each crest, feathered by the haze.
    float dust = pow(cos(phase - 0.7 + (broad.z - 0.47) * 2.2) * 0.5 + 0.5, 3.5) * env
               * (0.35 + tight.z * 1.25) * smoothstep(0.22, 0.48, r);
    // A single lane across the disc plane, only once it is tilted enough for
    // the near side to cross in front of the bulge.
    float lw   = (0.012 + 0.011 * noise2(vec2(p.x * 9.0, u_seed4)).x) * mix(2.4, 1.0, edge);
    float ly   = p.y / lw;
    float ax   = abs(p.x);
    float lane = exp(-ly * ly) * (1.0 - smoothstep(0.24, 0.46, ax)) * smoothstep(0.03, 0.14, ax) * edge;

    vec3 light = c_halo.rgb * halo * 0.18;
    light += c_arm2.rgb * disc * mix(0.30, 0.52, edge);
    light += mix(c_arm2.rgb, c_arm1.rgb, smoothstep(0.22, 1.05, arm)) * arm * 1.05;
    light += c_knot.rgb * arm * smoothstep(0.50, 0.72, knots) * 2.30;
    light += c_bulge.rgb * bulge * 1.05;
    light += c_core.rgb * core * 1.50;
    light += starField(v_pos, 115.0, 0.88, u_seed5) * (0.12 + (arm + disc) * 0.85);

    float shield = 1.0 - core;
    light *= 1.0 - dust * 0.62 * shield - lane * 0.85;
    light  = mix(light, c_dust.rgb, clamp(dust * 0.20 + lane * 0.32, 0.0, 1.0) * shield);
    gl_FragColor = emitted(max(light, 0.0), 0.0);
}
`;
