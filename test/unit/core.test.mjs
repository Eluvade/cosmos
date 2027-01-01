import test from 'node:test';
import assert from 'node:assert/strict';
import { createNoiseLattice, LATTICE_SIZE, LATTICE_Z_STEP } from '../../dist/core/noise.js';
import { bodyFrame, lightDirection, loopPosition, resolveConfig } from '../../dist/core/frame.js';
import { fragmentShader } from '../../dist/core/glsl/composer.js';
import { profileFor } from '../../dist/core/profiles.js';
import { nebulaPalette } from '../../dist/core/nebula-palette.js';
import { CelestialType } from '../../dist/core/types.js';
import { LOOP_SECONDS } from '../../dist/core/palettes.js';
import { pickWeighted } from '../../dist/core/seed.js';

const near = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= eps, `${actual} is not ${expected}`);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

test('lattice pairs hold the next z slice, wrapping at the edges', () => {
  const data = createNoiseLattice();
  const at = (x, y, c) => data[((y % LATTICE_SIZE) * LATTICE_SIZE + (x % LATTICE_SIZE)) * 4 + c];
  for (const [x, y] of [[0, 0], [13, 200], [LATTICE_SIZE - 1, LATTICE_SIZE - 1]]) {
    for (const field of [0, 2]) {
      assert.equal(at(x, y, field + 1), at(x + LATTICE_Z_STEP[0], y + LATTICE_Z_STEP[1], field));
    }
  }
});

test('lattice values are uniform', () => {
  const data = createNoiseLattice();
  for (const channel of [0, 2]) {
    const buckets = new Array(8).fill(0);
    for (let i = channel; i < data.length; i += 4) buckets[data[i] >> 5]++;
    const expected = data.length / 4 / 8;
    for (const count of buckets) assert.ok(Math.abs(count / expected - 1) < 0.06, `bucket ${count} of ${expected}`);
  }
});

test('loop position wraps, stays precise, and is 0 for still images', () => {
  near(loopPosition(50, 0.1, 20), 0.25);
  near(loopPosition(250, 0.1, 20), 0.25);
  near(loopPosition(-50, 0.1, 20), 0.75);
  near(loopPosition(200 * 1e6 + 50, 0.1, 20), 0.25, 1e-6);
  assert.equal(loopPosition(50, 0.1, 0), 0);
});

test('all animations share one clock', () => {
  const loops = Object.values(LOOP_SECONDS).filter(Boolean);
  const longest = Math.max(...loops);
  for (const loop of loops) assert.equal(longest % loop, 0);
});

test('weighted picks follow their weights to the ends of the range', () => {
  const items = [{ weight: 1 }, { weight: 3 }];
  assert.equal(pickWeighted(items, 0), items[0]);
  assert.equal(pickWeighted(items, 0.24), items[0]);
  assert.equal(pickWeighted(items, 0.26), items[1]);
  assert.equal(pickWeighted(items, 0.999999), items[1]);
});

test('light is a unit vector on the viewer side, wherever lightPos is', () => {
  for (const pos of [[0.39, 0.7], [0.5, 0.5], [0, 0], [5, -3]]) {
    const light = lightDirection(pos);
    near(dot(light, light), 1);
    assert.ok(light[2] > 0);
  }
  assert.ok(lightDirection([0.39, 0.7])[0] < 0 && lightDirection([0.39, 0.7])[1] > 0);
});

test('body frame is a rotation', () => {
  const m = bodyFrame(0.4, -0.3, 2.1);
  const columns = [m.slice(0, 3), m.slice(3, 6), m.slice(6, 9)];
  columns.forEach((a, i) => columns.forEach((b, j) => near(dot(a, b), i === j ? 1 : 0)));
  const [a, b, c] = columns;
  const cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  near(dot(cross, c), 1);
});

test('undefined config overrides keep the default', () => {
  const profile = profileFor(CelestialType.Aquatic);
  const config = resolveConfig(profile, { landCutoff: undefined, cloudCover: 0.2 });
  assert.equal(config.landCutoff, profile.defaults.landCutoff);
  assert.equal(config.cloudCover, 0.2);
});

test('octave config is compiled in, rounded and clamped', () => {
  const build = fbmOctaves => fragmentShader('void main() { fbm3_{fbmOctaves}(p); }', [], { fbmOctaves });
  assert.match(build(3), /vec2 fbm3_3\(vec3 p\)/);
  assert.match(build(2.6), /vec2 fbm3_3\(vec3 p\)/);
  assert.match(build(99), /vec2 fbm3_10\(vec3 p\)/);
  assert.match(build(0), /vec2 fbm3_1\(vec3 p\)/);
});

test('a shader only carries the noise functions it calls', () => {
  const source = fragmentShader('void main() { fbm3_2(p); fbm3_2(q); }', [], {});
  assert.equal(source.match(/vec2 fbm3_\d+\(vec3 p\)/g).length, 1);
  assert.doesNotMatch(source, /fbm2_\d|fbmSlope_\d/);
});

test('nebula palettes are seeded, in gamut, and equal the reference at variation 0', () => {
  const { palette } = profileFor(CelestialType.Nebula);
  assert.notDeepEqual(nebulaPalette(1, 1, palette), nebulaPalette(2, 1, palette));
  assert.deepEqual(nebulaPalette(1, 1, palette), nebulaPalette(1, 1, palette));
  for (const color of Object.values(nebulaPalette(7, 1, palette))) {
    assert.ok(color.length === 4 && color.every(v => v >= 0 && v <= 1));
  }
  const still = nebulaPalette(7, 0, palette);
  for (const slot in palette) still[slot].forEach((v, i) => near(v, palette[slot][i], 1e-3));
});
