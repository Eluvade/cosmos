import test from 'node:test';
import assert from 'node:assert/strict';
import { findBrowser, runInBrowser } from './support/browser.mjs';

// A missing browser is a skip on a laptop, but a failure in CI.
const skip = !findBrowser() && !process.env.CI && 'no Chromium-family browser; set COSMOS_BROWSER';

test('rendering in a real browser', { skip }, async t => {
  const results = await runInBrowser('/test/browser/checks.mjs');
  assert.ok(results.length > 0);
  for (const { name, error } of results) await t.test(name, () => assert.equal(error, undefined));
});
