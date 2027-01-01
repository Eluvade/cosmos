import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../src', import.meta.url));
const ALLOWED = {
  core: ['core', 'ports'],
  ports: ['ports'],
  app: ['app', 'core', 'ports'],
  adapters: ['adapters', 'core', 'ports'],
};
const layerOf = path => relative(SRC, path).split(sep)[0];

for (const [layer, allowed] of Object.entries(ALLOWED)) {
  test(`${layer} only depends on ${allowed.join(', ')}`, () => {
    const files = readdirSync(join(SRC, layer), { recursive: true }).filter(name => name.endsWith('.ts'));
    assert.ok(files.length);
    for (const name of files) {
      const file = join(SRC, layer, name);
      const source = readFileSync(file, 'utf8');
      for (const [, path] of source.matchAll(/from '(.+)'/g)) {
        const target = layerOf(resolve(file, '..', path));
        assert.ok(path.startsWith('.') && allowed.includes(target), `${name} imports ${path}`);
      }
      if (layer !== 'adapters') assert.doesNotMatch(source, /\b(document|window)\.|getContext\(/, name);
    }
  });
}
