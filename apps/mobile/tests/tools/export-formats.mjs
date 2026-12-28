// Exports photos through the real renderer, with the web build of Skia and a stand-in for the native encoder.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import CanvasKitInit from 'canvaskit-wasm';

const require=createRequire(import.meta.url);
const CK=await CanvasKitInit({locateFile:file=>path.join(path.dirname(require.resolve('canvaskit-wasm')),file)});
const entry=path.dirname(require.resolve('@shopify/react-native-skia'));
const {JsiSkApi}=await import(path.join(entry,'skia/web/JsiSkia.js'));
const types=await import(path.join(entry,'skia/types/index.js'));
const shaders=await import(path.join(entry,'skia/core/index.js')).catch(()=>({}));
const Skia=JsiSkApi(CK);

/** Native Skia writes into the array it receives. CanvasKit needs its own heap, so this copies in and out of it. */
function nativeReads(canvas){
 canvas.readPixels=(x,y,info,image,rowBytes)=>{
  const heap=CK.Malloc(Uint8Array,image.length);
  try{
   heap.toTypedArray().set(image);
   const target={width:info.width,height:info.height,colorType:CK.ColorType.RGBA_8888,alphaType:CK.AlphaType.Premul,colorSpace:CK.ColorSpace.SRGB};
   if(!canvas.ref.readPixels(x,y,target,heap,rowBytes))return null;
   image.set(heap.toTypedArray());
   return image;
  }finally{CK.Free(heap);}
 };
 return canvas;
}
const makeSurface=Skia.Surface.Make.bind(Skia.Surface);
Skia.Surface.Make=Skia.Surface.MakeOffscreen=(width,height)=>{
 const surface=makeSurface(width,height),canvas=nativeReads(surface.getCanvas());
 surface.getCanvas=()=>canvas;
 const flush=surface.flush.bind(surface);
 surface.flush=()=>{
  flush();
  if(!cache.resident)cache.uploads++;
  cache.resident=cache.textures<=cache.limit;
 };
 return surface;
};
/**
 * Stands in for the encoder of the Skia patch, which takes rows as they arrive. The web build has no JPEG encoder
 * either, and these tests only need to tell that this path was taken.
 */
const encoders=[];
let failsAfter=Infinity;
Skia.Image.MakeRowEncoder=(width,height,format,quality)=>{
 const pixels=new Uint8Array(width*height*4),state={calls:[],disposed:false,held:0};
 let next=0;
 encoders.push(state);
 return {
  encodeRows(rows,count){
   assert.ok(count>0&&next+count<=height&&rows.length>=count*width*4);
   if(next>=failsAfter)throw new Error('memory');
   pixels.set(rows.subarray(0,count*width*4),next*width*4);next+=count;
   state.calls.push(count);state.held=Math.max(state.held,rows.length/width/4);
  },
  finish(){
   assert.equal(next,height);
   if(format===types.ImageFormat.JPEG)return new Uint8Array([0xff,0xd8]);
   return Skia.Image.MakeImage({width,height,colorType:4,alphaType:2},Skia.Data.fromBytes(pixels),width*4).encodeToBytes(format,quality);
  },
  dispose(){state.disposed=true;},
 };
};
/**
 * Stands in for the texture cache of native Skia. After a flush it drops every texture once they exceed the limit,
 * and the next tile has to decode and upload its photo again.
 */
const cache={limit:256*2**20,textures:0,resident:false,uploads:0};
let limitWhileWriting=0;
Skia.Surface.getGpuCacheLimit=()=>cache.limit;
Skia.Surface.setGpuCacheLimit=bytes=>{cache.limit=bytes;if(cache.textures>bytes)cache.resident=false;};
const stub=()=>null;
const views=Object.fromEntries(['Canvas','Fill','Group','Picture','Rect','Shader','ImageShader','Text','useFont'].map(name=>[name,stub]));
mock.module('@shopify/react-native-skia',()=>({...views,processUniforms:shaders.processUniforms,...types,Skia}));

const fontUri='inter.ttf';
const fontBytes=await Bun.file(import.meta.dir+'/../../node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf').bytes();
mock.module('@expo-google-fonts/inter/400Regular',()=>({Inter_400Regular:fontUri}));
mock.module('@expo-google-fonts/instrument-serif/400Regular',()=>({InstrumentSerif_400Regular:0}));
mock.module('@expo-google-fonts/instrument-serif/400Regular_Italic',()=>({InstrumentSerif_400Regular_Italic:0}));
mock.module('../../src/lib/asset-file',()=>({assetFile:async uri=>({uri})}));
let reads=0,parses=0,releases=0;
const parse=Skia.Typeface.MakeFreeTypeFaceFromData.bind(Skia.Typeface);
Skia.Typeface.MakeFreeTypeFaceFromData=data=>{
 parses++;
 const face=parse(data),dispose=face.dispose.bind(face);
 face.dispose=()=>{releases++;dispose();};
 return face;
};
const disk=new Map();
class File{
 constructor(...parts){this.uri=parts.map(part=>part.uri??part).join('/');}
 get exists(){return disk.has(this.uri);}
 create(){disk.set(this.uri,new Uint8Array());}
 async bytes(){
  if(this.uri===fontUri){reads++;return fontBytes;}
  return disk.get(this.uri);
 }
 async write(bytes){disk.set(this.uri,bytes);}
 delete(){if(!disk.delete(this.uri))throw new Error('missing '+this.uri);}
}
mock.module('expo-file-system',()=>({File,Paths:{cache:{uri:'file:///cache'}}}));
mock.module('react-native',()=>({ActivityIndicator:stub,AppState:{addEventListener(){}},Image:stub,PixelRatio:{get:()=>1},View:stub}));
for(const [file,names] of Object.entries({
 'signature/signature-ui':['SignedPreview'],
 'lib/image-cache':['useImageResult'],
 'i18n/language-provider':['useTranslation'],'components/ui/ui':['Txt'],'theme/theme':['C'],'render/staged-preview':['useStagedPicture'],
}))mock.module(import.meta.dir+'/../../src/'+file,()=>Object.fromEntries(names.map(name=>[name,stub])));
const signed=[];
mock.module(import.meta.dir+'/../../src/signature/draw',()=>({drawSignature:(rgba,width,height)=>{signed.push([rgba.length,width,height]);rgba[(width*height-1)*4]=7;}}));
mock.module(import.meta.dir+'/../../src/lib/permissions',()=>({requireGallery:async()=>{}}));

const gallery=[],shared=[];
mock.module(import.meta.dir+'/../../src/lib/gallery',()=>({addToGallery:async uri=>{gallery.push({uri,bytes:disk.get(uri)});}}));
mock.module('expo-sharing',()=>({isAvailableAsync:async()=>true,shareAsync:async(uri,options)=>{shared.push({uri,...options});}}));

const picture=(width,height,color)=>{
 const data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...color((x+.5)/width,(y+.5)/height),255],(y*width+x)*4);
 return Skia.Image.MakeImage({width,height,colorType:4,alphaType:1},Skia.Data.fromBytes(data),width*4).encodeToBytes(types.ImageFormat.PNG,100);
};
const decode=bytes=>{
 const image=Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(bytes));
 return {width:image.width(),height:image.height(),pixels:image.readPixels(0,0,{width:image.width(),height:image.height(),colorType:4,alphaType:1})};
};

// Failures are expected below and reported on the console.
console.warn=()=>{};

// The native module. `loaded` proves that the shared buffer is always handed back.
let loaded=null,heif=true,gainMap=null,hdrWorks=true,heifWorks=true;
const heifFiles=[],hdrFiles=[];
const encoder={
 supportsHeif:()=>heif,
 supportsGainMap:()=>true,
 load(pixels,width,height){assert.equal(pixels.length,width*height*4);assert.equal(loaded,null);loaded={pixels,width,height};},
 unload(){loaded=null;},
 async writeHeif(uri,quality){
  await Promise.resolve();
  if(!heifWorks)throw new Error('codec');
  heifFiles.push({uri,quality,width:loaded.width,height:loaded.height,pixels:loaded.pixels.slice()});
  limitWhileWriting=cache.limit;
  disk.set(uri,new Uint8Array([1]));
 },
 async extractGainMap(photo,output){if(!gainMap)return false;disk.set(output,gainMap);return true;},
 async writeHdrJpeg(uri,quality,map){
  await Promise.resolve();
  if(!hdrWorks)return false;
  hdrFiles.push({uri,map:decode(disk.get(map)),width:loaded.width,height:loaded.height,pixels:loaded.pixels.slice()});
  disk.set(uri,new Uint8Array([2]));
  return true;
 },
};
let native=encoder;
mock.module('expo',()=>({requireOptionalNativeModule:()=>native}));

const {exportBatch}=await import('../../src/export/export-batch.ts');
const {freshEdit,defaults}=await import('../../src/editor/model.ts');
const {keepsHdr}=await import('../../src/export/photo-encoder.ts');

// Bright only in the top left corner, so that every crop, turn and mirror moves it somewhere else.
const corner=(u,v)=>u<.5&&v<.5?[240,240,240]:[30,30,30];
const photoUri='file:///photos/a.jpg';
disk.set(photoUri,picture(81,60,corner));
const photo={id:'a',uri:photoUri,preview:photoUri,name:'a',width:81,height:60,created:0,favorite:false,edit:freshEdit(),history:[]};
const run=async(settings,edit=photo.edit,share=false)=>{
 const kept=[];
 await exportBatch({photos:[{...photo,edit}],settings:{...defaults,...settings},share,shareTitle:'',signal:new AbortController().signal,
  onProgress(){},onSaved:(_,hdr)=>kept.push(hdr)});
 assert.equal(loaded,null);
 return kept[0];
};
/** Only the photo may remain in the cache once an export is over. */
const leftovers=()=>[...disk.keys()].filter(uri=>uri!==photoUri&&!shared.some(file=>file.uri===uri));

await run({format:'HEIF',quality:80});
assert.match(gallery[0].uri,/\.heic$/);
const [first]=heifFiles;
assert.deepEqual([first.width,first.height,first.quality],[80,60,80]);
assert.ok(first.pixels[0]>200&&first.pixels[(59*80+79)*4]<60,'HEIF pixels are upright');
await run({format:'HEIF'},photo.edit,true);
assert.deepEqual([shared[0].mimeType,shared[0].UTI],['image/heic','public.heic']);
assert.match(shared[0].uri,/\.heic$/);

heifWorks=false;
await assert.rejects(run({format:'HEIF'}),/HEIF/);
assert.equal(loaded,null);
assert.deepEqual(leftovers(),[]);

await run({format:'PNG'},photo.edit,true);
assert.equal(shared[1].mimeType,'image/png');
assert.equal(decode(disk.get(shared[1].uri)).width,81);

// A photo taller than two rows of tiles, whose pixels tell their own row, is encoded in strips without a full copy.
const tallUri='file:///photos/tall.png',tall={width:8,height:4500};
const rowColor=y=>[y%256,Math.floor(y/256)*10,90];
disk.set(tallUri,picture(tall.width,tall.height,(_,v)=>rowColor(Math.floor(v*tall.height))));
const exportTall=(settings,signal=new AbortController().signal)=>exportBatch({photos:[{...photo,...tall,uri:tallUri,preview:tallUri}],
 settings:{...defaults,format:'PNG',size:'Original',...settings},share:false,shareTitle:'',signal,onProgress(){},onSaved(){}});
await exportTall({});
assert.deepEqual(encoders.at(-1),{calls:[2048,2048,404],disposed:true,held:2048});
const checkRows=(bytes,last)=>{
 const {width,height,pixels}=decode(bytes);
 assert.deepEqual([width,height],[tall.width,tall.height]);
 for(let y=0;y<height;y++)for(const x of [0,width-1]){
  if(y===height-1&&x===width-1){assert.equal(pixels.at(-4),last);continue;}
  const color=rowColor(y),at=(y*width+x)*4;
  assert.ok(color.every((value,i)=>Math.abs(value-pixels[at+i])<=1),`row ${y} moved`);
 }
};
checkRows(gallery.at(-1).bytes,rowColor(tall.height-1)[0]);
// The signature reads the photo it covers, so it receives all of it.
await exportTall({signature:true});
assert.deepEqual(signed.at(-1),[tall.width*tall.height*4,tall.width,tall.height]);
checkRows(gallery.at(-1).bytes,7);
// The photo alone exceeds the usual limit, as one of 108 MP does, and still reaches the GPU once per export.
const usual=tall.width*tall.height*4-1;
const uploads=async(...args)=>{
 Object.assign(cache,{limit:usual,textures:usual+1,resident:false,uploads:0});
 await exportTall(...args);
 assert.equal(cache.limit,usual,'the limit returns to its value');
 return cache.uploads;
};
assert.equal(await uploads({}),1);
checkRows(gallery.at(-1).bytes,rowColor(tall.height-1)[0]);
heifWorks=true;
await uploads({format:'HEIF'});
assert.equal(limitWhileWriting,usual,'textures are free before the finished photo is encoded');
failsAfter=2048;
await assert.rejects(exportTall({}),/No se pudo codificar la foto/);
failsAfter=Infinity;
assert.equal(encoders.at(-1).disposed,true);
assert.equal(cache.limit,usual,'a failure restores the limit');
const stop=new AbortController(),finishRow=Skia.Image.MakeRowEncoder;
Skia.Image.MakeRowEncoder=(...args)=>{
 const encoder=finishRow(...args),encode=encoder.encodeRows;
 encoder.encodeRows=(...rows)=>{encode(...rows);stop.abort();};
 return encoder;
};
await exportTall({},stop.signal).catch(error=>assert.match(error.message,/cancelada/));
Skia.Image.MakeRowEncoder=finishRow;
assert.deepEqual(encoders.at(-1),{calls:[2048],disposed:true,held:2048});
assert.equal(cache.limit,usual,'a cancellation restores the limit');
disk.delete(tallUri);
assert.deepEqual(leftovers(),[]);

// The photo itself carries the pattern of its gain map, so both have to match wherever the edit moves them.
const settings={format:'JPEG',keepHdr:true};
assert.equal(keepsHdr({...defaults,...settings}),true);
assert.equal(keepsHdr({...defaults,...settings,format:'PNG'}),false);
assert.equal(await run(settings),false,'a photo without a gain map is SDR');
gainMap=picture(27,20,corner);
const edits=[{},{rotation:90},{rotation:180,flip:true},{rotation:270},{crop:'1:1'},{crop:'9:16',rotation:90,flip:true},{straighten:8},{perspective:20},
 {exposure:-20,flip:true}];
for(const change of edits){
 assert.equal(await run(settings,{...freshEdit(),...change}),true);
 const {map,width,height,pixels}=hdrFiles.at(-1);
 let checked=0;
 for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
  const around=[-1.2,0,1.2].flatMap(dy=>[-1.2,0,1.2].map(dx=>{
   const px=Math.min(width-1,Math.max(0,Math.floor((x+.5+dx)/map.width*width)));
   const py=Math.min(height-1,Math.max(0,Math.floor((y+.5+dy)/map.height*height)));
   return pixels[(py*width+px)*4]>110;
  }));
  // Edges differ by part of a pixel of the smaller map.
  if(around.some(bright=>bright!==around[0]))continue;
  checked++;
  assert.equal(map.pixels[(y*map.width+x)*4]>110,around[0],`${JSON.stringify(change)} moved the gain map to another place at ${x},${y}`);
 }
 assert.ok(checked>map.width*map.height/2);
}
const [flat]=hdrFiles;
assert.deepEqual([flat.map.pixels[0],flat.map.pixels.at(-4)].map(value=>[240,30].some(gain=>Math.abs(gain-value)<=1)),[true,true],'gains keep their values');

const written=hdrFiles.length;
assert.equal(await run(settings,{...freshEdit(),grain:20}),false);
assert.equal(await run({...settings,signature:true}),false);
assert.equal(await run({...settings,keepHdr:false}),false);
gainMap=picture(20,27,corner);
assert.equal(await run(settings),false,'a map with another orientation');
assert.equal(hdrFiles.length,written);
gainMap=picture(27,20,corner);
hdrWorks=false;
assert.equal(await run(settings),false);
assert.match(gallery.at(-1).uri,/\.jpg$/);
assert.deepEqual([...gallery.at(-1).bytes],[0xff,0xd8],'the fallback is a regular JPEG');
assert.deepEqual(leftovers(),[]);

// A build without the module keeps exporting.
native=null;
assert.equal(await run(settings),false);
assert.match(gallery.at(-1).uri,/\.jpg$/);

// Identical sources leave only the stamp to compare across phases.
const {exportMotionGif}=await import('../../src/export/export-motion-gif.ts');
const {defaultFraming}=await import('../../src/composition/composition.ts');
const composition={kind:'wiggle',first:defaultFraming,second:defaultFraming,source:photo,blend:'Normal',opacity:100,swapped:false};
const stamp={text:'Granea',light:true,position:'Bottom right'};
const edit={...freshEdit(),composition,stamp};
const motion=(signal=new AbortController().signal,progress=()=>{})=>exportMotionGif({...photo,edit},defaults,'GIF',signal,progress);
await run({format:'PNG'},edit);
const reference=gallery.at(-1).bytes;
assert.deepEqual([reads,parses,releases],[1,1,1]);
native={async encode(frames,uri){
 assert.equal(frames.length,12);
 for(const frame of frames)assert.deepEqual(disk.get(frame),reference);
 return uri;
}};
await motion();
assert.deepEqual([reads,parses,releases],[2,2,2]);
assert.equal(shared.at(-1).mimeType,'image/gif');
const cancel=new AbortController();
await assert.rejects(motion(cancel.signal,()=>cancel.abort()),/cancelada/);
assert.deepEqual([reads,parses,releases],[3,3,3]);
failsAfter=0;
await assert.rejects(motion(),/No se pudo codificar la foto/);
assert.deepEqual([reads,parses,releases],[4,4,4]);
assert.deepEqual(leftovers(),[]);

// The same caption must be placed again if the output or film border changes.
const {FrameResources}=await import('../../src/render/frame-resources.ts');
const resources=new FrameResources();
const firstStamp=await resources.prepareStamp(stamp,640,480,1);
assert.equal(await resources.prepareStamp(stamp,640,480,1),firstStamp);
await resources.prepareStamp(stamp,640,400,1);
await resources.prepareStamp(stamp,600,400,1);
await resources.prepareStamp(stamp,600,400,.8);
assert.deepEqual([reads,parses,releases],[8,8,7]);
resources.dispose();
assert.equal(releases,8);

// Failure before a prepared caption reaches its owner must also release the face.
Skia.Font=()=>{throw new Error('font allocation');};
await assert.rejects(motion(),/font allocation/);
assert.deepEqual([reads,parses,releases],[9,9,9]);
process.exit(0);
