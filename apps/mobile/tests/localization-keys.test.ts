import {expect,test} from 'bun:test';
import {hasTranslation} from '../src/i18n/copy.ts';

test('editor panels and English-source labels are translated in both languages',()=>{
 for(const key of ['Capas','Composición','Photo stamp','Bottom right'])expect(hasTranslation(key)).toBe(true);
});

test('errors shown to the user have a translation',async()=>{
 const {readdirSync,readFileSync}=await import('node:fs');
 const {join}=await import('node:path');
 const dir=join(import.meta.dir,'../src');
 const missing=readdirSync(dir,{recursive:true,encoding:"utf8"}).filter(name=>/\.tsx?$/.test(name)).flatMap(name=>
  [...readFileSync(join(dir,name),'utf8').matchAll(/new Error\('((?:[^'\\]|\\.)+)'\)/g)]
   .map(match=>match[1]!).filter(message=>!hasTranslation(message)).map(message=>`${name}: ${message}`));
 expect(missing).toEqual([]);
});
