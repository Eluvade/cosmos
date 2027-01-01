// ============================================================================
// Black hole: painted glows around a dark disc, with a tilted accretion plane
//
// A stack of soft layers, composited back to front with premultiplied alpha.
// The blurred gradients have closed forms: each colour's share of a layer is
// a bell curve over the radius, and each blurred disc a logistic edge. The
// constants were fitted to true Gaussian blurs, to within 1%.
// Lengths are in units where the hole has a radius of 40.
// ============================================================================

export const BLACK_HOLE_MAIN = `
const float UNIT   = 0.00435;   // one unit in v_pos
const float TILT_C = 0.10453;   // cos and sin of the plane's 84 degree tilt
const float TILT_S = 0.99452;
const float FOCAL  = 480.0;

float bell(float r, float height, float centre, float width) {
    float x = (r - centre) / width;
    return height * exp(-x * x);
}

/** Opacity of a blurred disc. */
float softDisc(float r, float height, float edge, float blur) {
    return height / (1.0 + exp((r - edge) / blur));
}

vec4 under(vec4 top, vec4 dst) { return top + dst * (1.0 - top.a); }
vec4 screen(vec4 src, vec4 dst) { return src + dst * (1.0 - src); }

/** Gas wound into a spiral, brighter inward. 'at' spans the unit disc. */
float spiral(vec2 at, float turns) {
    float d = length(at) + 0.001;
    float wind = log(d);
    vec2 dir = rotation(TAU * u_turn * turns + wind * 1.7) * at / d;
    vec2 arms = fbm3_3(vec3(dir * 4.2, wind * 1.3) + seedOffset(u_seed1));
    float fine = noise3(vec3(dir * 21.0, wind * 2.6) + seedOffset(u_seed2)).x;
    return clamp((arms.x - 0.27) * 2.0 + (fine - 0.5) * 0.35, 0.0, 1.0) * (1.0 - 0.55 * d) + 0.30 * exp(-d * 7.0);
}

/** Opacity falling linearly from the inner part of a disc to its rim. */
float falloff(float d, float inner) {
    return d < 0.283 ? mix(1.0, inner, d / 0.283) : inner * clamp((0.99 - d) / 0.707, 0.0, 1.0);
}

void main() {
    vec2 at = rotation(u_rotation) * v_pos / UNIT;
    float r = length(at);

    // Where this pixel meets the tilted plane, in the plane's own units.
    float along = -at.y / (TILT_C - at.y * TILT_S / FOCAL);
    float depth = along * TILT_S;
    vec2 plane = vec2(at.x * (1.0 - depth / FOCAL), along + 20.0);
    float pr = length(plane);
    bool seen = depth < FOCAL && pr < 320.0;
    if (r > 160.0 && !seen) { gl_FragColor = vec4(0.0); return; }
    float front = smoothstep(-50.0, 50.0, depth);

    // Warm glow behind everything.
    float gr = length(at * vec2(1.0, 1.143));
    vec4 glow = bell(gr, 0.266, 0.4, 22.2) * vec4(c_glow1.rgb, 1.0)
              + bell(gr, 0.447, 22.2, 28.5) * vec4(c_glow2.rgb, 1.0)
              + bell(gr, 0.385, 56.1, 23.4) * vec4(c_glow3.rgb, 1.0)
              + bell(gr, 0.102, 74.0, 19.3) * vec4(c_glow4.rgb, 1.0);

    // The accretion plane: glowing ring, purple haze and a sheet of thin gas.
    vec4 ring = vec4(0.0), sheet = vec4(0.0), haze = vec4(0.0);
    if (seen) {
        ring = bell(pr, 0.059, 121.5, 48.2) * vec4(c_glow1.rgb, 1.0)
             + bell(pr, 0.226, 137.2, 49.2) * vec4(c_glow2.rgb, 1.0)
             + bell(pr, 0.059, 150.1, 48.0) * vec4(c_glow3.rgb, 1.0)
             + bell(pr, 0.017, 117.4, 48.2) * vec4(1.0);
        haze = bell(pr, 0.087, 129.5, 51.2) * vec4(c_purple.rgb, 1.0);
        float d = pr / 315.0;
        sheet = vec4(vec3(spiral(plane / 315.0, 2.0)), 1.0) * falloff(d, 0.7) * 0.35;
    }

    vec4 result = screen(sheet * (1.0 - front), glow);
    result = under(ring * (1.0 - front), result);
    result = under(ring * (1.0 - front), result);
    if (r < 80.0) {
        float d = r / 80.0;
        result = screen(vec4(vec3(spiral(at / 80.0, 6.0)), 1.0) * falloff(d, 1.0) * 0.7, result);
    }
    result = under(haze, result);

    // The hole: purple bloom, white halo, dark gap, rim light, darkness.
    // Edges are never thinner than a pixel.
    float h = r * 2.5;
    float soft = max(1.16, pixelSize() / UNIT * 0.9);
    result = under(vec4(c_purple.rgb, 1.0) * softDisc(h, 0.30, 128.0, 51.4), result);
    result = under(vec4(1.0) * softDisc(h, 0.934, 96.2, 30.0), result);
    result = under(vec4(0.0, 0.0, 0.0, 1.0) * softDisc(h, 1.0, 108.0, soft), result);
    result = under(vec4(c_purple.rgb, 1.0) * softDisc(h, 0.60, 101.9, max(3.5, soft)), result);
    result = under(vec4(c_rim.rgb, 1.0) * softDisc(h, 1.0, 100.0, soft), result);
    result = under(vec4(0.0, 0.0, 0.0, 1.0) * softDisc(h, 1.0, 99.0, soft * 0.4), result);

    result = under(ring * front, result);
    result = under(ring * front, result);
    // The plane reaches past the frame, so let it thin out before the edge.
    gl_FragColor = screen(sheet * front, result) * (1.0 - smoothstep(0.90, 1.0, length(v_pos)));
}
`;
