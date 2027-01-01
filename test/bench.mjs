// npm run bench [-- <other dist folder>] : ms per frame at 512px, optionally
// against another build of the library.
import { resolve } from 'node:path';
import { runInBrowser } from './support/browser.mjs';

const other = process.argv[2];
const mounts = other ? { '/other': resolve(other) } : {};
const run = (dist, skip) => runInBrowser('/test/browser/bench.mjs', { dist, skip }, { mounts });

const now = await run('/dist', []);
// Nebulae are still images, and took seconds each before 1.4.
const before = other ? await run('/other', ['nebula']) : undefined;

console.log(now.gpu);
console.table(Object.fromEntries(Object.entries(now.ms).map(([type, ms]) => {
  const old = before?.ms[type];
  return [type, {
    'ms/frame': +ms.toFixed(3),
    'first frame ms': Math.round(now.firstMs[type]),
    ...(old && { 'other ms/frame': +old.toFixed(3), speedup: `${(old / ms).toFixed(2)}x` }),
  }];
})));
