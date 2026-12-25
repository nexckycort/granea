import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import {Skia,asset} from '../fixtures/retouch-skia';
import {freshEdit} from '../../src/editor/model';
import {translators} from '../../src/i18n/copy';
import {pageLayout,yearPageHeight} from '../../src/memories/year-layout';
import {monthCounts,selectYear,yearPages} from '../../src/memories/year-review';
import {yearWords} from '../../src/memories/year-words';

// Saves a real review with the web build of Skia. YEAR_REVIEW_OUTPUT=folder keeps the pages to look at them.
const files=new Map(),gallery=[];
class File{
 constructor(...parts){this.uri=parts.join('/');}
 get exists(){return files.has(this.uri);}
 create(){files.set(this.uri,null);}
 write(bytes){files.set(this.uri,bytes);return Promise.resolve();}
 delete(){files.delete(this.uri);}
}
// The web build of Skia cannot write JPEG, so the pages are encoded as PNG here.
const skia=await import('@shopify/react-native-skia');
mock.module('@shopify/react-native-skia',()=>({...skia,ImageFormat:{...skia.ImageFormat,JPEG:skia.ImageFormat.PNG}}));
let decoding=0,failGallery=Infinity,allowed=true;
mock.module('expo-file-system',()=>({File,Paths:{cache:'cache'}}));
mock.module('../../src/lib/gallery',()=>({addToGallery(uri){
 assert.ok(files.get(uri)?.length,'only complete files reach the gallery');
 if(gallery.length>=failGallery)return Promise.reject(new Error('full'));
 gallery.push(files.get(uri));
 return Promise.resolve();
}}));
mock.module('../../src/lib/permissions',()=>({requireGallery:()=>allowed?Promise.resolve():Promise.reject(new Error('denied'))}));
mock.module('../../src/render/engine',()=>({async withRenderedImage(photo,maxEdge,consume){
 assert.equal(++decoding,1,'one original at a time');
 await Promise.resolve();
 assert.ok(maxEdge<=2000);
 const image=asset(photo.uri.split('/')[1]);
 consume(image);
 image.dispose();
 decoding--;
}}));
const {saveYear}=await import('../../src/memories/year-save');

const typeface=name=>Skia.Typeface.MakeFreeTypeFaceFromData(Skia.Data.fromBytes(readFileSync(import.meta.dir+'/../../node_modules/@expo-google-fonts/'+name+'.ttf')));
const faces={serif:typeface('instrument-serif/400Regular_Italic/InstrumentSerif_400Regular_Italic'),sans:typeface('inter/400Regular/Inter_400Regular')};
const samples=['coast.jpg','portrait.jpg','city.jpg','flowers.jpg','waves.jpg','person.jpg','hills.jpg'].map(name=>{const image=asset(name);return {name,width:image.width(),height:image.height()};});
function review(count,format){
 const photos=Array.from({length:count},(_,index)=>{
  const {name,...size}=samples[index%samples.length];
  const taken=new Date(2025,index*5%12,1+index%28).getTime();
  return {id:'p'+index,uri:index+'/'+name,preview:name,name,...size,created:taken,takenAt:taken,favorite:index%9===0,edit:freshEdit(),history:[]};
 });
 const counts=monthCounts(photos),words=yearWords('2025',photos,counts,'es',translators.es,new Date(2026,0,5));
 return yearPages(photos,selectYear(photos)).map((page,index)=>pageLayout(page,index,format,words,counts));
}
const save=(pages,signal=new AbortController().signal,events={})=>saveYear(pages,faces,{signal,onProgress(){},onSaved(){},...events});

const full=process.env.YEAR_REVIEW_OUTPUT?60:4;
for(const [format,count] of [['Publicación 3:4',full],['Historia 9:16',process.env.YEAR_REVIEW_OUTPUT?full:1]]){
 const pages=review(count,format),prints=pages.reduce((sum,page)=>sum+page.photos.length,0);
 let progress=0,saved=0;
 gallery.length=0;
 await save(pages,undefined,{onProgress:value=>{progress=value;},onSaved:value=>{saved=value;}});
 assert.equal(gallery.length,pages.length);
 assert.equal(pages.length,Math.min(12,count)+2);
 assert.deepEqual([saved,progress],[pages.length,prints]);
 assert.equal(files.size,0);
 for(const [index,bytes] of gallery.entries()){
  const image=Skia.Image.MakeImageFromEncoded(Skia.Data.fromBytes(bytes));
  assert.deepEqual([image.width(),image.height()],[1440,Math.round(yearPageHeight(format)*4/3)]);
  // Pages share a surface, so a corner of each one proves the previous page is gone.
  const info={width:1,height:1,colorType:4,alphaType:1};
  const [red]=image.readPixels(12,200,info);
  assert.ok(index===0||index===pages.length-1?red<40:red>230,'page '+index+' has its own paper');
  if(process.env.YEAR_REVIEW_OUTPUT)await writeFile(process.env.YEAR_REVIEW_OUTPUT+'/'+(format.startsWith('H')?'story':'post')+'-'+String(index).padStart(2,'0')+'.png',bytes);
 }
}

// Nothing reaches the gallery when it stops while rendering, and no temporary file stays behind.
const pages=review(1,'Publicación 3:4');
const controller=new AbortController();
gallery.length=0;
await assert.rejects(save(pages,controller.signal,{onProgress:value=>{if(value===2)controller.abort();}}));
assert.deepEqual([gallery.length,files.size],[0,0]);
// A full phone reports how many pages it kept.
let kept=0;
failGallery=2;
await assert.rejects(save(pages,undefined,{onSaved:value=>{kept=value;}}),/full/);
assert.deepEqual([kept,files.size],[2,0]);
allowed=false;
await assert.rejects(save(pages),/denied/);
