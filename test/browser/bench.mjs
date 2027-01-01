// Milliseconds per frame for each type. readPixels forces the GPU to finish,
// so the figure covers real rendering, not just command submission.
export default async function bench({ dist = '/dist', size = 512, rounds = 8, batchMs = 60, skip = [] }) {
  const { CelestialGenerator, CelestialType } = await import(`${dist}/index.js`);
  const gen = new CelestialGenerator();
  const gl = gen.getCanvas().getContext('webgl');
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const pixel = new Uint8Array(4);

  const time = (type, frames) => {
    const start = performance.now();
    for (let i = 0; i < frames; i++) gen.render({ type, seed: 9000, resolution: size }, i * 0.37);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return performance.now() - start;
  };

  const types = Object.values(CelestialType).filter(type => !skip.includes(type));
  const firstMs = Object.fromEntries(types.map(type => [type, time(type, 1)]));
  // Size batches only once the GPU is at full speed. A batch sized during
  // warm-up is too short, and then mostly measures the cost of readPixels.
  for (const type of types) time(type, 200);
  const frames = Object.fromEntries(types.map(type => {
    const each = Math.max(time(type, 100) / 100, 0.005);
    return [type, Math.max(1, Math.round(batchMs / each))];
  }));

  // Interleaving types spreads clock changes evenly; the best round is the one
  // least disturbed by other work on the machine.
  const ms = Object.fromEntries(types.map(type => [type, Infinity]));
  for (let round = 0; round < rounds; round++) {
    for (const type of types) {
      ms[type] = Math.min(ms[type], time(type, frames[type]) / frames[type]);
    }
  }
  return { gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown', ms, firstMs };
}
