import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { translators } from '../src/i18n/copy.ts';

const sources = readdirSync('src',{recursive:true,encoding:"utf8"}).filter(file => /\.tsx?$/.test(file)).map(file => 'src/' + file);
const literal = /(?<!=)'((?:[^'\\\n]|\\.)*)'/g;

test('translate every literal message passed to the translator', () => {
  const missing = new Set<string>();
  for (const file of sources) {
    const text = readFileSync(file, 'utf8');
    for (const call of text.matchAll(/\bt\(([^()]*?)\)/g)) {
      for (const [, key] of call[1].matchAll(literal)) {
        if (/[A-Za-zÁ-ú]{2}/.test(key) && translators.en(key) === key) missing.add(`${file}: ${key}`);
      }
    }
  }
  expect([...missing]).toEqual([]);
});

test('translate effect, camera and color band names shown in the editor', async () => {
  const { effects } = await import('../src/layers/layers.ts');
  const { cameras } = await import('../src/camera/analog-camera.ts');
  const { bands } = await import('../src/editor/model.ts');
  const shared = new Set(['Gamma', 'Bloom', '3D LUT', 'Patio 120', 'C8 / Chromatic','G8 / WARM PORTRAIT','C7 / Chromatic', 'G6 / NEUTRAL PORTRAIT', 'G4 / COOL PORTRAIT', 'L9 / Coast', 'Magenta', 'CCD · 4:3', 'VHS · 4:3', '35 mm · 3:2', '120 · 1:1', '120 · 4:3']);
  const names = [...effects.map(effect => effect.name), ...cameras.flatMap(camera => [camera.name, camera.format, camera.tip]), ...bands];
  expect(names.filter(name => !shared.has(name) && translators.en(name) === name)).toEqual([]);
});

test('translate editor categories and their tools', async () => {
  const { categories } = await import('../src/editor/editor-categories.ts');
  const shared = new Set(['Presets', 'Color', 'HSL']);
  const names = categories.flatMap(category => [category.name, ...category.panels]);
  expect(names.filter(name => !shared.has(name) && translators.en(name) === name)).toEqual([]);
});
