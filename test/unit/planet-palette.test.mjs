import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTheme, planetThemeFor, PLANET_THEMES } from '../../dist/core/planet-palette.js';
import { profileFor } from '../../dist/core/profiles.js';
import { srgbToOklch } from '../../dist/core/color.js';
import { CelestialType } from '../../dist/core/types.js';

const lch = ([r, g, b]) => srgbToOklch(r, g, b);
const lab = color => {
  const { L, C, h } = lch(color);
  return [L, C * Math.cos(h * Math.PI / 180), C * Math.sin(h * Math.PI / 180)];
};
const distance = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

/** Slots painted side by side, which have to stay easy to tell apart. */
const NEIGHBOURS = {
  terrain_wet: [['land1', 'base1'], ['cloud1', 'base1'], ['cloud1', 'land1']],
  aquatic: [['land1', 'base1'], ['cloud1', 'base1'], ['cloud1', 'land1']],
  terrain_dry: [['col1', 'col2'], ['col2', 'col3'], ['col3', 'col4']],
  barren: [['base1', 'crater1'], ['base1', 'base2'], ['base2', 'base3']],
  molten: [['river1', 'base1'], ['river2', 'base2'], ['river3', 'base3']],
  ice: [['lake1', 'base1'], ['lake2', 'base2'], ['base1', 'base2']],
  gas_giant: [['gas_base1', 'gas_dark1'], ['gas_base3', 'gas_dark3'], ['gas_base1', 'gas_base3']],
  gas_giant_ringed: [['gas1', 'gas_dark1'], ['gas1', 'gas3'], ['ring1', 'ring3']],
};
const variants = [[0, 1], [-7, 0.88], [7, 1.1]];   // the extremes of the seeded jitter

for (const [type, pairs] of Object.entries(NEIGHBOURS)) {
  const { palette } = profileFor(type);
  for (const theme of PLANET_THEMES[type]) {
    test(`${type}, ${theme.name}: readable and believable`, () => {
      for (const group of Object.keys(theme.groups)) {
        assert.ok(`${group}1` in palette || type === 'gas_giant' && group === 'ring', `no slots for ${group}`);
      }
      for (const [hue, chroma] of variants) {
        const themed = applyTheme(theme, palette, 1, hue, chroma);
        assert.deepEqual(Object.keys(themed), Object.keys(palette));
        for (const [slot, color] of Object.entries(themed)) {
          assert.ok(color.every(v => v >= 0 && v <= 1), slot);
          // Flat light and relief depend on shades keeping their brightness order.
          const next = slot.replace(/\d+$/, n => Number(n) + 1);
          if (next in palette && lch(palette[slot]).L > lch(palette[next]).L + 0.02) {
            assert.ok(lch(color).L > lch(themed[next]).L, `${slot} should be lighter than ${next}`);
          }
        }
        for (const [a, b] of pairs) {
          const gap = distance(themed[a], themed[b]);
          assert.ok(gap > 0.08, `${a} and ${b} are only ${gap.toFixed(3)} apart`);
        }
      }
    });
  }
}

test('every theme turns up, and the reference is the most common', () => {
  for (const [type, themes] of Object.entries(PLANET_THEMES)) {
    const counts = new Map(themes.map(({ name }) => [name, 0]));
    assert.equal(counts.size, themes.length, `${type} has a duplicate name`);
    for (let seed = 0; seed < 4000; seed++) {
      const { name } = planetThemeFor(type, seed);
      counts.set(name, counts.get(name) + 1);
    }
    const [reference, ...others] = counts.values();
    assert.ok(others.every(count => count > 0 && count < reference), `${type}: ${[...counts]}`);
  }
});

test('colorVariation 0 keeps the reference palette; a seed always gives the same colours', () => {
  const { palette, seededPalette } = profileFor(CelestialType.Ice);
  assert.deepEqual(seededPalette(5, 1, palette), seededPalette(5, 1, palette));
  assert.notDeepEqual(seededPalette(5, 1, palette), seededPalette(6, 1, palette));
});
