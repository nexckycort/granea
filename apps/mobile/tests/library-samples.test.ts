import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {blank,decodeLibrary,encodeLibrary} from '../src/library/library-codec';
import {freshEdit,type Photo} from '../src/editor/model';

const newRoot='file:///var/mobile/Containers/Data/Application/NEW-UUID/Documents/';
const photo=(id:string):Photo=>({id,uri:newRoot+'granea-photos/'+id+'.jpg',preview:newRoot+'granea-photos/'+id+'-preview.jpg',name:id,
 width:4000,height:3000,created:1,favorite:false,edit:freshEdit(),history:[]});

test('bundled samples of older libraries are recognized once, and later only by their mark',()=>{
 const bundled={...photo('demo'),name:'Costa.jpg',width:1080,height:1350};
 const own={...photo('own'),name:'Costa.jpg'};
 const migrated=decodeLibrary(JSON.stringify({...blank,version:13,photos:[bundled,{...bundled,id:'en',name:'Sea.jpg'},own]}),newRoot).library;
 assert.deepEqual(migrated.photos.map(item=>item.sample),[true,true,undefined]);
 // From version 14 on, a photo of the user can have the name and size of a sample.
 migrated.photos.push({...bundled,id:'imported'});
 const saved=decodeLibrary(encodeLibrary(migrated),newRoot).library;
 assert.deepEqual(saved.photos.map(item=>item.sample),[true,true,undefined,undefined]);
});

test('every bundled sample is covered by the migration',async()=>{
 const {readFileSync}=await import('node:fs');
 const {translators}=await import('../src/i18n/copy');
 const source=readFileSync(import.meta.dir+'/../src/library/storage.ts','utf8');
 const names=[...source.matchAll(/asset:images\.\w+,name:'([^']+)'/g)].map(match=>match[1]!);
 assert.equal(names.length,10);
 for(const name of [...names,...names.map(name=>translators.en(name))]){
  const old=JSON.stringify({...blank,version:13,photos:[{...photo('a'),name:name+'.jpg',width:1080,height:1350}]});
  assert.equal(decodeLibrary(old,newRoot).library.photos[0]!.sample,true,name);
 }
});
