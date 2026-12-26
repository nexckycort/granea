import {expect,test} from 'bun:test';
import {coverFrame,wheelItem} from '../src/library/roll-order';

test('a new library has no cover and a single import needs no edit',()=>{
 expect(coverFrame([])).toBeUndefined();
 const photo={created:10,history:[]};
 expect(coverFrame([photo])).toBe(photo);
});

test('cover follows the most recent edit without reordering photos',()=>{
 const a={created:120,history:[{time:120}]};
 const b={created:40,history:[{time:40},{time:130}]};
 const photos=[a,b];
 expect(coverFrame(photos)).toBe(b);
 expect(photos).toEqual([a,b]);
 expect(coverFrame([a,{...a}])).toBe(a);
});

test('a wheel rounds to the closest stop and clamps elastic scrolling',()=>{
 const items=['a','b','c'];
 expect(wheelItem(items,-110,100)).toBe('a');
 expect(wheelItem(items,51,100)).toBe('b');
 expect(wheelItem(items,330,100)).toBe('c');
 expect(wheelItem(items,0,0)).toBeUndefined();
 expect(wheelItem([],0,90)).toBeUndefined();
});

test('the native cover gradient receives ordered, parseable SVG offsets',async()=>{
 const source=await Bun.file(new URL('../src/library/roll-header.tsx',import.meta.url)).text();
 const offsets=[...source.matchAll(/<Stop offset="([^"]+)"/g)].map(match=>match[1]);
 expect(offsets).toEqual(['0','36%','58%','1']);
});
