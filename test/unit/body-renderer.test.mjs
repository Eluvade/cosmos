import test from 'node:test';
import assert from 'node:assert/strict';
import { BodyRenderer } from '../../dist/app/body-renderer.js';
import { CelestialType } from '../../dist/core/types.js';

/** In-memory Renderer port: records what it is asked to draw. */
function fakeRenderer() {
  const draws = [], prepared = [];
  return {
    draws, prepared,
    surface: { name: 'shared' },
    prepare: async programs => { prepared.push(...programs); },
    draw: (program, uniforms, size) => { draws.push({ program, uniforms, size }); },
    snapshot: () => ({ name: 'copy' }),
    readPixels: () => new Uint8ClampedArray(4),
    isLost: () => false,
    dispose: () => {},
  };
}

const types = Object.values(CelestialType);
const draw = params => {
  const renderer = fakeRenderer();
  new BodyRenderer(renderer).render({ seed: 9000, ...params }, 1);
  return renderer.draws[0];
};

for (const type of types) {
  test(`${type}: supplies every uniform its shader declares`, () => {
    const { program, uniforms } = draw({ type });
    const sizes = { float: undefined, vec2: 2, vec3: 3, vec4: 4, mat3: 9 };
    const declared = [...program.fragment.matchAll(/uniform (float|vec\d|mat3) ([^;]+);/g)]
      .flatMap(([, kind, names]) => names.split(',').map(name => [name.trim(), kind]));
    assert.ok(declared.length > 10);
    for (const [name, kind] of declared) {
      assert.ok(name in uniforms, `missing ${name}`);
      assert.equal(uniforms[name].length, sizes[kind], name);
      assert.ok([uniforms[name]].flat().every(Number.isFinite), `${name} = ${uniforms[name]}`);
    }
  });
}

test('resolution defaults to 512 and reaches both the surface and the shader', () => {
  assert.equal(draw({ type: CelestialType.Ice }).size, 512);
  const { size, uniforms } = draw({ type: CelestialType.Ice, resolution: 64 });
  assert.deepEqual([size, uniforms.u_pixels], [64, 64]);
});

test('color and config overrides win over palette and defaults', () => {
  const green = [0, 1, 0, 1];
  const { uniforms } = draw({ type: CelestialType.Star, colors: { glow: green } });
  assert.deepEqual(uniforms.c_glow, green);
  assert.notDeepEqual(uniforms.c_star1, green);
  assert.equal(draw({ type: CelestialType.Ice, config: { cloudCover: 0.1 } }).uniforms.u_cloudCover, 0.1);
});

test('programs are shared between seeds and split by octave count', () => {
  const id = params => draw({ type: CelestialType.Barren, ...params }).program.id;
  assert.equal(id({ seed: 1 }), id({ seed: 2 }));
  assert.notEqual(id({}), id({ config: { fbmOctaves: 2 } }));
});

test('a nebula gets its own canvas, everything else the shared one', () => {
  const bodies = new BodyRenderer(fakeRenderer());
  assert.equal(bodies.render({ type: CelestialType.Nebula, seed: 1 }, 0).name, 'copy');
  assert.equal(bodies.render({ type: CelestialType.Star, seed: 1 }, 0).name, 'shared');
});

test('precompile prepares the same programs render uses', async () => {
  const renderer = fakeRenderer();
  const bodies = new BodyRenderer(renderer);
  await bodies.precompile();
  assert.equal(renderer.prepared.length, types.length - 1);
  bodies.render({ type: CelestialType.Molten, seed: 3 }, 0);
  assert.ok(renderer.prepared.includes(renderer.draws[0].program));
});

test('unknown types are rejected', () => {
  assert.throws(() => draw({ type: 'moon' }), /Unknown celestial type: moon/);
});
