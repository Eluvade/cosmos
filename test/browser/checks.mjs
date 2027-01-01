// Checks that need a real WebGL context. Returns { name, error?, skip? } per check.
import { CelestialGenerator, CelestialType, renderNebula } from '/dist/index.js';

const SIZE = 96;
const types = Object.values(CelestialType);
/** Soft, glowing bodies. The rest are globes in the flat palette style. */
const BACKDROP = ['star', 'black_hole', 'galaxy', 'nebula'];
const globes = types.filter(type => !BACKDROP.includes(type));
const animated = types.filter(type => type !== CelestialType.Nebula);

const assert = (ok, message) => { if (!ok) throw new Error(message); };

/** The black hole keeps one look: seeds and time only stir its thin gas. */
const gentle = (type, threshold) => (type === 'black_hole' ? threshold * 0.2 : threshold);

/** Mean absolute difference per channel, 0-255, weighting colour by opacity. */
function difference(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) {
    for (let c = 0; c < 3; c++) sum += Math.abs(a[i + c] * a[i + 3] - b[i + c] * b[i + 3]) / 255;
    sum += Math.abs(a[i + 3] - b[i + 3]);
  }
  return sum / a.length;
}

function stats(pixels) {
  let opaque = 0, border = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4) % SIZE, y = Math.floor(i / 4 / SIZE), a = pixels[i + 3];
    if (a > 8) opaque++;
    if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) border = Math.max(border, a);
  }
  return { coverage: opaque / (SIZE * SIZE), border };
}

const inWorker = () => new Promise((resolve, reject) => {
  const source = `
    import { renderNebula } from '${location.origin}/dist/index.js';
    const canvas = renderNebula(9000, ${SIZE});
    postMessage(canvas.getContext('2d').getImageData(0, 0, ${SIZE}, ${SIZE}).data);`;
  const worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })), { type: 'module' });
  worker.onmessage = e => { worker.terminate(); resolve(e.data); };
  worker.onerror = e => { worker.terminate(); reject(new Error(e.message)); };
});

export default async function checks() {
  const gen = new CelestialGenerator();
  const shot = (type, { seed = 9000, time = 1, ...rest } = {}) =>
    gen.renderToImageData({ type, seed, resolution: SIZE, timeSpeed: 1, ...rest }, time).data;

  const results = [];
  const check = async (name, run) => {
    try { await run(); results.push({ name }); }
    catch (e) { results.push({ name, error: String(e?.message ?? e) }); }
  };

  await check('precompile builds every animated type', () => gen.precompile());

  for (const type of types) {
    await check(`${type}: draws inside its frame`, () => {
      const { coverage, border } = stats(shot(type));
      assert(coverage > 0.08 && coverage < 0.95, `coverage ${coverage}`);
      // Globes may touch the middle of each side; glows must fade out.
      if (BACKDROP.includes(type)) assert(border <= 8, `cut off at the frame with alpha ${border}`);
    });
    await check(`${type}: same seed repeats exactly, another differs`, () => {
      const first = shot(type);
      assert(difference(first, shot(type, { seed: 4321 })) > gentle(type, 1), `seeds look alike: ${difference(first, shot(type, { seed: 4321 }))}`);
      assert(difference(first, shot(type)) === 0, 'not deterministic');
    });
  }

  for (const type of animated) {
    await check(`${type}: moves, and loops without a jump`, () => {
      const loop = gen.getLoopDuration(type, 1), step = loop / 2000;
      const start = shot(type, { time: 0 });
      assert(difference(start, shot(type, { time: loop * 0.37 })) > gentle(type, 0.5), `does not move: ${difference(start, shot(type, { time: loop * 0.37 }))}`);
      const seam = difference(shot(type, { time: loop - step }), start);
      const usual = difference(start, shot(type, { time: step }));
      assert(seam < usual * 2 + 0.3, `seam ${seam.toFixed(2)} against a usual step of ${usual.toFixed(2)}`);
    });
  }

  for (const type of globes) {
    await check(`${type}: paints only exact palette colours`, () => {
      const palette = CelestialGenerator.getSeededPalette(type, 9000);
      const allowed = Object.values(palette).map(color => color.slice(0, 3).map(v => Math.round(v * 255)));
      const pixels = shot(type);
      let solid = 0, off = 0;
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        // The air rim is translucent, so look inside it.
        if (Math.hypot(x - SIZE / 2, y - SIZE / 2) > SIZE * (type === 'gas_giant_ringed' ? 0.24 : 0.40)) continue;
        const i = (y * SIZE + x) * 4;
        solid++;
        if (!allowed.some(color => color.every((v, c) => Math.abs(v - pixels[i + c]) <= 1))) off++;
      }
      // The lit lip of a crater is the one tint outside the palette.
      assert(off / solid < 0.03, `${off} of ${solid} pixels are off-palette`);
    });
  }

  /**
   * Weather has to change shape, not just ride along: line the clouds up with
   * where the deck has turned to, and they must still differ.
   */
  await check('clouds change shape over time', () => {
    const white = [1, 1, 1, 1], black = [0, 0, 0, 1];
    const slots = CelestialGenerator.getColorSlots(CelestialType.Aquatic);
    const colors = Object.fromEntries(slots.map(slot => [slot, slot.startsWith('cloud') ? white : black]));
    for (const air of ['atmo1', 'atmo2', 'atmo3']) colors[air] = [0, 0, 0, 0];
    // The deck makes 2 turns a loop in all, so half a loop brings it back.
    const loop = gen.getLoopDuration(CelestialType.Aquatic, 1);
    const config = { cloudCover: 0.5 };
    const before = shot(CelestialType.Aquatic, { time: 0, colors, config });
    const after = shot(CelestialType.Aquatic, { time: loop / 2, colors, config });
    assert(difference(before, before) === 0 && difference(before, after) > 15, `changed by ${difference(before, after)}`);
  });

  const reacts = (type, config) => check(`${type}: responds to ${Object.keys(config)}`, () =>
    assert(difference(shot(type), shot(type, { config })) > 0.5, 'no visible effect'));
  await reacts(CelestialType.TerrainWet, { cloudCover: 0.4 });
  await reacts(CelestialType.TerrainWet, { cloudScale: 8 });
  await reacts(CelestialType.Aquatic, { landCutoff: 0.45 });
  await reacts(CelestialType.TerrainDry, { noiseScale: 20 });
  await reacts(CelestialType.TerrainDry, { fbmOctaves: 1 });
  await reacts(CelestialType.Barren, { craterScale: 9 });
  await reacts(CelestialType.Molten, { flowCutoff: 0.45 });
  await reacts(CelestialType.Molten, { flowScale: 20 });
  await reacts(CelestialType.Ice, { flowOctaves: 1 });
  await reacts(CelestialType.Galaxy, { inclinationDeg: 5 });

  await check('a light placed dead centre is valid', () => {
    const { coverage } = stats(shot(CelestialType.Aquatic, { lightPos: [0.5, 0.5] }));
    assert(coverage > 0.7, `coverage ${coverage}`);
  });

  await check('light and rotation are honoured', () => {
    const lit = (pixels, left) => {
      let sum = 0;
      for (let i = 0; i < pixels.length; i += 4) if (((i / 4) % SIZE < SIZE / 2) === left) sum += pixels[i];
      return sum;
    };
    const fromLeft = shot(CelestialType.Barren, { lightPos: [0.1, 0.5] });
    const fromRight = shot(CelestialType.Barren, { lightPos: [0.9, 0.5] });
    assert(lit(fromLeft, true) > lit(fromLeft, false) * 1.3, 'left light does not light the left');
    assert(lit(fromRight, false) > lit(fromRight, true) * 1.3, 'right light does not light the right');
    assert(difference(shot(CelestialType.GasGiant), shot(CelestialType.GasGiant, { rotationAngle: 1 })) > 1, 'no rotation');
  });

  await check('pixel readback matches the canvas, top row first', () => {
    const params = { type: CelestialType.Barren, seed: 5, resolution: SIZE };
    const data = gen.renderToImageData(params, 0).data;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(gen.render(params, 0), 0, 0);
    assert(difference(data, ctx.getImageData(0, 0, SIZE, SIZE).data) < 1, 'differs');
  });

  await check('renderNebula returns independent canvases and takes colors', () => {
    const read = canvas => canvas.getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
    const first = renderNebula(1, SIZE), before = read(first);
    const red = renderNebula(1, SIZE, { dominant: [255, 0, 0], accents: [[255, 0, 0], [255, 0, 0], [255, 0, 0]] });
    // Re-reading a canvas may round nearly transparent colours differently.
    assert(first !== red && difference(before, read(first)) < 0.1, 'an earlier canvas was overwritten');
    assert(difference(before, read(red)) > 0.5, 'colors ignored');
  });

  const workerCheck = 'renderNebula in a worker matches the main thread';
  if (typeof OffscreenCanvas === 'undefined') results.push({ name: workerCheck, skip: 'no OffscreenCanvas in this build' });
  else await check(workerCheck, async () => {
    const main = renderNebula(9000, SIZE).getContext('2d').getImageData(0, 0, SIZE, SIZE).data;
    const gap = difference(main, await inWorker());
    assert(gap < 0.5, `differs by ${gap}`);
  });

  await check('survives losing and regaining the context', async () => {
    const canvas = gen.getCanvas();
    const loss = canvas.getContext('webgl').getExtension('WEBGL_lose_context');
    const event = name => new Promise(done => canvas.addEventListener(name, done, { once: true }));
    const before = shot(CelestialType.Aquatic);

    const lost = event('webglcontextlost');
    loss.loseContext();
    await lost;
    assert(gen.isContextLost(), 'not reported as lost');
    gen.render({ type: CelestialType.Aquatic, seed: 1, resolution: SIZE }, 0);
    await gen.precompile();

    const restored = event('webglcontextrestored');
    await new Promise(done => setTimeout(done, 50));
    loss.restoreContext();
    await restored;
    assert(difference(before, shot(CelestialType.Aquatic)) === 0, 'draws differently afterwards');
  });

  await check('dispose leaves no GL errors behind', () => {
    const gl = gen.getCanvas().getContext('webgl');
    gen.dispose();
    const error = gl.getError();
    assert(error === gl.NO_ERROR, `GL error ${error}`);
  });
  return results;
}
