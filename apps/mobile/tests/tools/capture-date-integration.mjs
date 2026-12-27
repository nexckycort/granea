import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {cache,disk,documents,fakeFileSystem,put,reads} from '../fixtures/fake-files';
import {heic,jpeg,tiff} from '../fixtures/dated-files';

// Decoding and saving a photo loses its metadata, as the native encoder does.
const encoded=jpeg().toString('latin1');
mock.module('react-native',()=>({Image:{getSize:(uri,done)=>done(uri.endsWith('large.heic')?60000:4000,3000)}}));
mock.module('@react-native-async-storage/async-storage',()=>({default:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('no samples here')}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('expo',()=>({requireOptionalNativeModule:()=>null}));
mock.module('expo-file-system',()=>fakeFileSystem);
let renders=0;
const qualities=[];
mock.module('expo-image-manipulator',()=>({SaveFormat:{JPEG:'jpeg'},ImageManipulator:{manipulate:uri=>({
 resize(){},release(){},
 renderAsync(){
  assert.ok(disk.has(uri));
  return Promise.resolve({width:uri.endsWith('wrong.heic')?60000:4000,height:3000,release(){},saveAsync({compress}){qualities.push(compress);const saved=cache+'render-'+ ++renders+'.jpg';put(saved,encoded);return Promise.resolve({uri:saved});}});
 },
})}}));
const {importOne}=await import('../../src/library/storage');
const {backfillCaptureDates,withCaptureDates}=await import('../../src/library/photo-dates');
const {developRawFiles}=await import('../../src/import/develop-raw');
const {importCapture}=await import('../../src/camera/import-capture');
const {keepNegative}=await import('../../src/raw/raw-files');
const {retouchedVersion,version}=await import('../../src/editor/versions');
const {blank,decodeLibrary,encodeLibrary}=await import('../../src/library/library-codec');

const t=key=>key;
const taken=Date.UTC(2019,6,14,16,30,5);
const exif=tiff('2019:07:14 18:30:05',{offset:'+02:00'});
const pick=(name,bytes)=>{const uri=cache+'ImagePicker/'+name;put(uri,bytes.toString('latin1'));return {uri,name,width:4000,height:3000};};

const large=pick('large.heic',heic(exif));
await assert.rejects(importOne({uri:large.uri,name:large.name},t),/150 MP/);
assert.equal(renders,0);
const wrong=pick('wrong.heic',heic(exif));
await assert.rejects(importOne(wrong,t),/150 MP/);
assert.equal([...disk.keys()].some(uri=>uri.startsWith(documents)),false);
assert.ok(disk.has(wrong.uri));

// Picker and files: a copied JPEG and a HEIC that is encoded again.
const before=Date.now();
const photo=await importOne(pick('a.jpg',jpeg(exif)),t);
assert.equal(photo.takenAt,taken);
assert.ok(photo.created>=before,'the library order still follows the import');
const converted=await importOne(pick('b.heic',heic(exif)),t);
assert.equal(converted.takenAt,taken);
// The converted original, its preview and its thumbnail. At 100 the original grew far beyond the HEIC.
assert.deepEqual(qualities.slice(-3),[.95,.86,.82]);
assert.equal(disk.get(converted.uri).text,encoded);
assert.equal((await importOne(pick('screenshot.jpg',jpeg()),t)).takenAt,null);

// RAW: the developed JPEG has no metadata.
const source=cache+'DocumentPicker/c.dng';
put(source,exif.toString('latin1'));
const module={develop:(_input,output)=>{put(output,encoded);return Promise.resolve({width:4000,height:3000});}};
const {items}=await developRawFiles(module,[{uri:source,name:'c.dng'}],new AbortController().signal,()=>{});
const developed=await importOne(items[0],t);
await keepNegative(items[0].uri,developed);
assert.equal(developed.takenAt,taken);

// Camera: the moment of the shot, also when a roll is developed days later. Gallery photos bring their own.
const look={profile:'field',exposure:0,temperature:0},shot=Date.UTC(2026,1,3);
const [captured]=await importCapture([pick('d.jpg',jpeg(exif))],look,{},t,shot);
assert.deepEqual([captured.created,captured.takenAt],[shot,shot]);
const [picked]=await importCapture([pick('e.jpg',jpeg(exif))],look,{},t);
assert.equal(picked.takenAt,taken);

// Copies keep the date.
assert.equal(version(photo,'B').takenAt,taken);
const flat=await importOne({uri:pick('flat.png',jpeg()).uri,takenAt:photo.takenAt},t);
assert.equal(retouchedVersion(photo,flat).takenAt,taken);

// Photos from version 10: originals with EXIF, versions that share a file, RAW developments and re-encoded photos.
const old=photo=>{const copy={...photo};delete copy.takenAt;return copy;};
const legacy=[photo,version(photo,'copy'),converted,developed,{...photo,id:'gone',uri:documents+'granea-photos/gone.jpg'}].map(old);
reads.length=0;
let library=legacy,writes=0;
const run=()=>backfillCaptureDates(library,()=>true,dates=>{writes++;library=withCaptureDates(library,dates);},0);
await run();
assert.deepEqual(library.map(item=>item.takenAt),[taken,taken,null,taken,undefined]);
assert.equal(writes,1);
assert.equal(reads.filter(uri=>uri===photo.uri).length,1);
assert.ok(library.every((item,index)=>item.created===legacy[index].created&&item.id===legacy[index].id));

// The next launch only looks again at the file it could not open.
library=decodeLibrary(encodeLibrary({...blank,photos:library}),documents).library.photos;
reads.length=0;
await run();
assert.deepEqual([reads.length,writes],[0,1]);

// Leaving stops it, and a date set meanwhile wins.
await backfillCaptureDates(legacy,()=>false,()=>assert.fail('stopped'),0);
assert.equal(withCaptureDates([{...photo,takenAt:5}],new Map([[photo.uri,taken]]))[0].takenAt,5);
