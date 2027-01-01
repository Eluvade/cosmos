/** Overlaid sheets of whirls. More sheets crowd more whirls together. */
const SHEETS = 4;

/**
 * GLSL `eddies(p)`: a displacement with round dips scattered through it. Added
 * to the coordinates of another noise, each dip drags that noise into the
 * concentric curls of a storm.
 */
export const EDDIES = `
float eddySheet(vec3 p) {
    vec3 cell = floor(p);
    vec4 h = lattice(cell3(cell));
    float radius = 0.20 + 0.28 * h.w;
    vec3 d = p - cell - 0.5 - (h.xyz - 0.5) * (1.0 - 2.0 * radius);
    return smoothstep(0.0, radius, length(d));
}

float eddies(vec3 p) {
    float sum = 0.0;
${Array.from({ length: SHEETS }, () => '    sum += eddySheet(p); p = p.yzx * 1.13 + 7.31;').join('\n')}
    return sum;
}`;
