import test from 'node:test';
import assert from 'node:assert/strict';
import { findEngines, runInBrowser } from './support/browser.mjs';

const engines = findEngines();

// No browser at all is a skip on a laptop, but a failure in CI.
test('a browser is available', { skip: !process.env.CI && !engines.length && 'none found' }, () => {
  assert.ok(engines.length);
});

for (const engine of engines) {
  test(`rendering in ${engine}`, async t => {
    const results = await runInBrowser('/test/browser/checks.mjs', {}, { engine });
    assert.ok(results.length > 0);
    for (const { name, error, skip } of results) await t.test(name, { skip }, () => assert.equal(error, undefined));
  });
}
