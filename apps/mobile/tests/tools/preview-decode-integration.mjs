import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {cache,disk,documents,fakeFileSystem,put} from '../fixtures/fake-files';

// The size of each photo as shown, which the encoder double decodes within the requested bounds, as Glide and ImageIO do.
const sizes=new Map(),decodes=[];
// Decides which files the decoder rejects.
let unreadable=()=>false;
// ImageIO can fail to reduce a photo, and then the library decodes it whole.
let ignoresBounds=false,open=0;
const sizeOf=uri=>sizes.get(uri)??sizes.get(sourceOf(uri));
// A copied original has the text of its source, which names it.
const sourceOf=uri=>disk.get(uri)?.text;
let renders=0;
mock.module('react-native',()=>({Image:{getSize:(uri,done)=>{const {width,height}=sizeOf(uri);done(width,height);}}}));
mock.module('@react-native-async-storage/async-storage',()=>({default:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('no samples here')}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('expo',()=>({requireOptionalNativeModule:()=>null}));
mock.module('expo-file-system',()=>fakeFileSystem);
mock.module('expo-image-manipulator',()=>({SaveFormat:{JPEG:'jpeg'},ImageManipulator:{manipulate(uri,bounds){
 let resize;
 return {
  resize(value){resize=value;},release(){},
  async renderAsync(){
   await Promise.resolve();
   const full=sizeOf(uri);
   const scale=ignoresBounds?1:Math.min(1,(bounds?.maxWidth??Infinity)/full.width,(bounds?.maxHeight??Infinity)/full.height);
   let width=Math.round(full.width*scale),height=Math.round(full.height*scale);
   decodes.push({uri,width,height,bounds});
   if(unreadable(uri))throw new Error('decode failed');
   if(resize){const ratio=width/height;if(resize.width){width=resize.width;height=Math.trunc(width/ratio);}else{height=resize.height;width=Math.trunc(height*ratio);}}
   open++;
   return {width,height,release(){open--;},saveAsync(){
    const saved=cache+'ImageManipulator/'+ ++renders+'.jpg';
    put(saved,saved);sizes.set(saved,{width,height});
    return Promise.resolve({uri:saved});
   }};
  },
 };
}}}));
const {importOne,refreshDerivedFiles}=await import('../../src/library/storage');

const t=key=>key;
const pick=(name,width,height)=>{const uri=cache+'ImagePicker/'+name;put(uri,uri);sizes.set(uri,{width,height});return {uri,name,takenAt:null};};
const shown=uri=>{const {width,height}=sizeOf(uri);return [width,height];};
const bounds={maxWidth:1280,maxHeight:1280};
const run=async item=>{decodes.length=0;return importOne(item,t);};

for(const [name,width,height,preview,thumb] of [
 ['108.jpg',12000,9000,[1280,960],[640,480]],
 ['48.jpg',6000,8000,[960,1280],[480,640]],
 ['12.png',4000,3000,[1280,960],[640,480]],
 ['wide.webp',6000,4000,[1280,853],[720,480]],
 ['small.jpg',800,600,[800,600],[640,480]],
]){
 const photo=await run(pick(name,width,height));
 assert.deepEqual([photo.width,photo.height],[width,height]);
 assert.equal(disk.get(photo.uri).text,cache+'ImagePicker/'+name,'the original keeps its bytes');
 assert.deepEqual(shown(photo.preview),preview);
 assert.deepEqual(shown(photo.thumb),thumb);
 // The preview from the original and the thumbnail from the preview. Nothing decodes the original whole.
 assert.deepEqual(decodes.map(item=>[item.uri,item.bounds]),[[photo.uri,bounds],[photo.preview,undefined]]);
 assert.ok(decodes.every(item=>Math.max(item.width,item.height)<=1280));
}

// Some pickers report the size before the EXIF rotation. The preview is bounded all the same.
const turned=await run({...pick('turned.jpg',3000,4000),width:4000,height:3000});
assert.deepEqual(shown(turned.preview),[960,1280]);

// A HEIC becomes a JPEG with every pixel, and only its preview is reduced.
const heic=await run(pick('a.heic',8000,6000));
assert.deepEqual([heic.width,heic.height,...shown(heic.uri)],[8000,6000,8000,6000]);
assert.deepEqual(decodes.map(item=>item.bounds),[undefined,bounds,undefined]);
assert.deepEqual(shown(heic.preview),[1280,960]);

// The copy fails to decode, so the source is encoded again whole and the preview comes from that one.
const source=pick('bundled.webp',5000,4000);
unreadable=uri=>uri.endsWith('.webp')&&uri!==source.uri;
const normalized=await run(source);
assert.match(normalized.uri,/-normalized\.jpg$/);
assert.deepEqual([normalized.width,normalized.height,...shown(normalized.uri)],[5000,4000,5000,4000]);
assert.deepEqual(decodes.map(item=>[item.uri,item.bounds]),[
 [normalized.uri.replace('-normalized.jpg','.webp'),bounds],[source.uri,undefined],[normalized.uri,bounds],[normalized.preview,undefined],
]);
assert.deepEqual(shown(normalized.preview),[1280,1024]);

// When nothing can decode it, the import fails and leaves no file behind.
unreadable=uri=>uri.endsWith('.webp');
const before=[...disk.keys()].filter(uri=>uri.startsWith(documents));
await assert.rejects(run(source),/decode failed/);
assert.deepEqual([...disk.keys()].filter(uri=>uri.startsWith(documents)),before);

// A decoder that ignores the bounds. The preview is resized, and nothing keeps the whole photo.
ignoresBounds=true;
for(const [name,width,height,preview] of [['whole.jpg',8000,6000,[1280,960]],['whole-tall.jpg',3000,4000,[960,1280]]]){
 const photo=await run(pick(name,width,height));
 assert.deepEqual(shown(photo.preview),preview);
 assert.deepEqual([photo.width,photo.height],[width,height]);
 assert.deepEqual(decodes.map(item=>item.uri),[photo.uri,photo.uri,photo.preview]);
}
ignoresBounds=false;
assert.equal(open,0);

// Repairs use the same bounds. When the original cannot be read, the saved preview stays.
decodes.length=0;
const repaired=await refreshDerivedFiles(heic);
assert.notEqual(repaired.preview,heic.preview);
assert.deepEqual(shown(repaired.preview),[1280,960]);
assert.deepEqual(decodes.map(item=>[item.uri,item.bounds]),[[heic.uri,bounds],[repaired.preview,undefined]]);
unreadable=uri=>uri===heic.uri;
assert.equal((await refreshDerivedFiles(heic)).preview,heic.preview);
