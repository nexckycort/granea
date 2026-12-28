// Runs the real import of a batch: storage, negatives and picked copies, with a decoder double that takes uneven time.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {cache,disk,documents,fakeFileSystem,put} from '../fixtures/fake-files';

let decoding=0,whole=0,most=0,saves=0,cramped=()=>false,broken=()=>false;
const wholes=[];
// Every copy keeps the text of its source, which names it.
const nameOf=uri=>disk.get(uri)?.text.split('|')[1]??'';
mock.module('react-native',()=>({Image:{getSize:(_,done)=>done(4000,3000)}}));
mock.module('@react-native-async-storage/async-storage',()=>({default:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('no samples here')}));
mock.module('../../src/lib/images',()=>({images:{}}));
const reported=[];
mock.module('../../src/lib/report-error',()=>({reportError:(area,error)=>reported.push([area,error.message])}));
mock.module('expo',()=>({requireOptionalNativeModule:()=>null}));
mock.module('expo-file-system',()=>fakeFileSystem);
mock.module('expo-image-manipulator',()=>({SaveFormat:{JPEG:'jpeg'},ImageManipulator:{manipulate(uri,bounds){
 const derived=uri.includes('-preview'),all=!bounds&&!derived;
 return {resize(){},release(){},async renderAsync(){
  const name=nameOf(uri);
  decoding++;whole+=Number(all);most=Math.max(most,decoding);
  if(all)wholes.push(name);
  const check=()=>assert.ok(!whole||decoding===1,'a whole decode must run alone');
  try{
   check();
   await Bun.sleep(Number(name.match(/\d+/)?.[0]??0)*7%5);
   check();
   if(broken(name,uri,all)||cramped(name)&&decoding>1)throw new Error('decode failed '+name);
  }finally{decoding--;whole-=Number(all);}
  return {width:1280,height:960,release(){},async saveAsync(){
   const saved=cache+'ImageManipulator/'+ ++saves+'.jpg';put(saved,disk.get(uri).text);return {uri:saved};
  }};
 }};
}}}));
const {importPhotos}=await import('../../src/import/import-photos');
const {stageNegative,findNegative}=await import('../../src/raw/raw-files');

const baseline='\xFF\xD8\xFF\xC0\0\x11',progressive='\xFF\xD8\xFF\xC2\0\x11';
const pick=(name,header=baseline,folder='ImagePicker/')=>{const uri=cache+folder+name;put(uri,header+'|'+name);return {uri,name,width:4000,height:3000};};
const stored=()=>[...disk.keys()].filter(uri=>uri.startsWith(documents+'granea-photos/'));
async function run(items,{abortAt,...options}={}){
 most=0;wholes.length=0;reported.length=0;
 const controller=new AbortController(),progress=[];
 const result=await importPhotos(items,{album:null,signal:controller.signal,t:text=>text,shown:3,onProgress(done){progress.push(done);if(done===abortAt)controller.abort();},...options});
 assert.deepEqual(new Set(stored()),new Set(result.photos.flatMap(({uri,preview,thumb})=>[uri,preview,thumb])),'the library names every file, and no file is left over');
 return {...result,progress,names:result.photos.map(({uri})=>nameOf(uri))};
}
const reset=()=>{disk.clear();cramped=()=>false;broken=()=>false;};
const list=(count,header)=>Array.from({length:count},(_,index)=>pick(index+'.jpg',header));

// The order, the dates and the progress match an import one by one, and the copies on screen are kept.
const many=list(40);
let result=await run(many,{album:'viaje'});
assert.equal(most,3);
assert.deepEqual(result.names,many.map(({name})=>name));
assert.deepEqual(result.progress,many.map((_,index)=>index+1));
assert.ok(result.photos.every((photo,index,all)=>photo.albumId==='viaje'&&photo.history[0].time===photo.created&&(!index||photo.created>all[index-1].created)));
assert.deepEqual(many.filter(({uri})=>disk.has(uri)),many.slice(0,3));
assert.equal(wholes.length,0);

// One damaged photo does not stop the rest, and the first failure shown is the first one picked.
reset();
broken=name=>name==='2.jpg'||name==='3.jpg';
result=await run(list(8));
assert.deepEqual(result.names,['0.jpg','1.jpg','4.jpg','5.jpg','6.jpg','7.jpg']);
assert.deepEqual(result.failures,['decode failed 2.jpg','decode failed 3.jpg']);
assert.deepEqual(reported.map(([area])=>area),['import','import']);
assert.equal(result.progress.at(-1),8);

// A damaged photo from another app hides the text of the decoder.
reset();
broken=()=>true;
result=await run([{...pick('9.jpg'),received:'photo'}]);
assert.deepEqual(result.failures,['No se pudo abrir la imagen.']);

// HEIC, a HEIC with the name of a JPEG, a progressive JPEG and a PNG have no company.
reset();
const mixed=[pick('1.jpg'),pick('2.heic','\0\0\0\x18ftypheic'),pick('3.jpg'),pick('4.jpg',progressive),pick('5.png','\x89PNG\r\n'),pick('6.jpg'),pick('7.jpg')];
result=await run(mixed);
assert.deepEqual(result.names,mixed.map(({name})=>name));
assert.deepEqual(wholes,['2.heic']);
for(const header of [progressive,'\x89PNG\r\n','\0\0\0\x18ftypheic']){reset();assert.equal((await run(list(5,header))).photos.length,5);assert.equal(most,1);}

// A copy that cannot be decoded is encoded again from the source, alone, even when several fail together.
reset();
broken=(name,uri,all)=>!all&&/^[0-4]\.jpg$/.test(name)&&uri.startsWith(documents)&&!uri.includes('-normalized')&&!uri.includes('-preview');
result=await run(list(9));
assert.equal(result.photos.length,9);
assert.equal(wholes.length,5);
assert.equal(result.photos.filter(({uri})=>uri.endsWith('-normalized.jpg')).length,5);

// The same when the copy itself fails, which happens before any decoding.
reset();
const working=Object.getOwnPropertyDescriptor(fakeFileSystem.File.prototype,'copy').value;
fakeFileSystem.File.prototype.copy=function(to,options){return /ImagePicker\/[1-3]\.jpg$/.test(this.uri)?Promise.reject(new Error('copy failed')):working.call(this,to,options);};
result=await run(list(6));
fakeFileSystem.File.prototype.copy=working;
assert.equal(result.photos.length,6);
assert.deepEqual(new Set(wholes),new Set(['1.jpg','2.jpg','3.jpg']));

// One that only failed for lack of memory tries again alone and keeps its original bytes.
reset();
cramped=name=>name==='1.jpg';
result=await run(list(6));
assert.deepEqual([result.photos.length,wholes.length,result.failures.length],[6,0,0]);
assert.ok(result.photos.every(({uri})=>!uri.endsWith('-normalized.jpg')));

// Cancelling keeps what had started. `run` checks that nothing else is on disk.
for(const abortAt of [1,2,5,12]){
 reset();
 result=await run(list(12),{abortAt});
 const count=result.photos.length;
 assert.ok(count>=abortAt&&count<=abortAt+2,`${count} photos after cancelling at ${abortAt}`);
 assert.deepEqual(result.names,list(count).map(({name})=>name));
}

// Each photo developed from a RAW keeps its own negative, and one that cannot be kept does not lose the photo.
reset();
const developed=[];
for(let index=0;index<4;index++){
 const item=pick('granea-raw-'+index+'.jpg',baseline,'');
 put(cache+index+'.dng','raw '+index);
 await stageNegative(item.uri,{uri:cache+index+'.dng',name:index+'.dng'});
 developed.push(item);
}
disk.delete(cache+'granea-raw-2.dng');
result=await run(developed);
assert.equal(result.withoutNegative,1);
assert.deepEqual(result.photos.map(photo=>findNegative(photo)?.name),['0.dng','1.dng',undefined,'3.dng']);

// RAW files from another app fail one by one when this build cannot develop them.
reset();
result=await run([{...pick('1.dng','II*\0'),received:'raw'},pick('2.jpg')]);
assert.equal(result.failures.length,1);
assert.deepEqual(result.names,['2.jpg']);
