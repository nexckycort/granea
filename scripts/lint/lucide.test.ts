import {expect, test} from 'bun:test';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {join} from 'node:path';

const mobile = join(import.meta.dir, '../../apps/mobile');
const read = (file: string) => readFileSync(join(mobile, file), 'utf8');
const packageDir = 'node_modules/lucide-react-native/dist/esm';

test('Metro includes only the icons used in app views, with the original Lucide aliases', () => {
  const used = new Set<string>();
  for (const file of readdirSync(join(mobile, 'src'), {recursive: true})) {
    if (!/\.tsx?$/.test(file)) continue;
    const source = read(join('src', file));
    for (const [, names] of source.matchAll(/import\s*\{([^{}]+)\}\s*from\s*['"]lucide-react-native['"]/g)) {
      for (const specifier of names.split(',')) {
        const name = specifier.trim().split(/\s+/)[0];
        if (name && name !== 'type') used.add(name);
      }
    }
  }

  const original = read(packageDir + '/lucide-react-native.js');
  const aliases = new Map<string, string>();
  for (const [, names, file] of original.matchAll(/export \{ ([^{}]+) \} from '\.\/icons\/([\w-]+\.js)'/g)) {
    for (const [, name] of names.matchAll(/default as (\w+)/g)) aliases.set(name, file);
  }
  const included = new Set<string>();
  for (const line of read('lucide-icons.js').trim().split('\n')) {
    if (line.startsWith('//')) continue;
    const match = /^export \{ default as (\w+) \} from '\.\/node_modules\/lucide-react-native\/dist\/esm\/icons\/([\w-]+\.js)';$/.exec(line);
    if (!match) throw new Error('Expected a direct icon export: ' + line);
    const [, name, file] = match;
    expect(existsSync(join(mobile, packageDir, 'icons', file))).toBe(true);
    expect(aliases.get(name)).toBe(file);
    included.add(name);
  }
  expect([...included].sort()).toEqual([...used].sort());
});
