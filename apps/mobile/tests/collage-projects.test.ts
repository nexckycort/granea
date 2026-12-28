import {afterAll,beforeEach,expect,mock,test} from 'bun:test';
import {cache,disk,documents,failure,fakeFileSystem,put} from './fixtures/fake-files';
import {Skia,decode,paint,pixels} from './fixtures/retouch-skia';
import type {SkImage} from '@shopify/react-native-skia';
import {freshEdit,type Photo} from '../src/editor/model';
import {annual,recap,templates,templateBoard,type Board} from '../src/collage/composition';
import type {Picture} from '../src/collage/layout';
import {foundArea,newMask} from '../src/masks/mask-model';
import type {CollageProject} from '../src/collage/project-codec';

// The real storage and export code, with the disk, the gallery and the photo renderer replaced.
const gallery:SkImage[]=[],edges:number[]=[];
await mock.module('expo-file-system',()=>fakeFileSystem);
await mock.module('../src/lib/gallery',()=>({addToGallery:(uri:string)=>{gallery.push(decode(disk.get(uri)!.bytes!));return Promise.resolve();}}));
const decoded:unknown[][]=[],resized:unknown[]=[];
let rendered={width:960,height:720};
await mock.module('expo-image-manipulator',()=>({SaveFormat:{JPEG:'jpeg'},ImageManipulator:{manipulate:(...request:unknown[])=>{
 decoded.push(request);
 return {release(){},resize:(size:unknown)=>{resized.push(size);},renderAsync:()=>Promise.resolve({...rendered,release(){},saveAsync:()=>Promise.resolve({uri:cache+'small.jpg'})})};
}}}));
await mock.module('expo-image-picker',()=>({}));
await mock.module('../src/lib/permissions',()=>({requireGallery:()=>Promise.resolve()}));
await mock.module('../src/render/engine',()=>({
 renderFile:()=>Promise.reject(new Error('unused')),
 withRenderedImage:(photo:Photo,edge:number,consume:(image:SkImage)=>void)=>{
  if(!disk.has(photo.uri))return Promise.reject(new Error('missing original'));
  edges.push(edge);
  const image=paint(edge,Math.round(edge*photo.height/photo.width),u=>u<.5?[200,40,40]:[40,40,200]);
  try{consume(image);}finally{image.dispose();}
  return Promise.resolve();
 },
}));
// CanvasKit cannot write JPEG. A lossless format also makes the comparisons exact.
const encoder=Object.getPrototypeOf(paint(1,1,()=>[0,0,0])) as {encodeToBytes:()=>Uint8Array};
const encode=encoder.encodeToBytes;
encoder.encodeToBytes=function(){return encode.call(this);};
afterAll(()=>{encoder.encodeToBytes=encode;});
const fontData=Skia.Data.fromBytes(await Bun.file(import.meta.dir+'/../node_modules/@expo-google-fonts/instrument-serif/400Regular/InstrumentSerif_400Regular.ttf').bytes());
const serif=Skia.Typeface.MakeFreeTypeFaceFromData(fontData);
fontData.dispose();
await mock.module('../src/collage/caption-font',()=>({captionFace:()=>Promise.resolve(serif)}));
const files=await import('../src/collage/project-files');
const {jpeg,saveCollage}=await import('../src/collage/save');

const folder=documents+'granea-collages/files/';
const stored=()=>[...disk.keys()].filter(uri=>uri.startsWith(folder)).map(uri=>uri.slice(folder.length)).sort();
const libraryPhoto=(id:string):Photo=>({id,uri:documents+'granea-photos/'+id+'.jpg',preview:documents+'granea-photos/'+id+'-preview.jpg',name:id,width:1200,height:900,created:0,favorite:false,edit:freshEdit(),history:[{name:'Original',edit:freshEdit(),time:0}]});
let renders=0;
function fromLibrary(id:string):Picture{
 const source=libraryPhoto(id),preview=cache+'granea-render'+renders+++'.png';
 for(const uri of [source.uri,source.preview,preview])put(uri,'pixels of '+uri);
 return {source,uri:source.uri,preview,sourceWidth:1200,sourceHeight:900,zoom:1,horizontal:0,vertical:0};
}
function fromDevice(name:string):Picture{
 const uri=cache+'ImagePicker/'+name+'.png',preview=cache+'ImageManipulator/'+name+'.jpg';
 put(uri,'device '+name);put(preview,'small '+name);
 return {uri,preview,sourceWidth:900,sourceHeight:1200,zoom:1,horizontal:0,vertical:0};
}
const fill=(board:Board,photos:Picture[]):Board=>({...board,items:board.items.map((item,i)=>({...item,photo:photos[i%photos.length]}))});
const project=(board:Board,change:Partial<CollageProject>={}):CollageProject=>({kind:'free',name:'Viaje',updated:10,scale:2,board,...change});
beforeEach(async()=>{await files.releaseFiles();disk.clear();gallery.length=0;edges.length=0;failure.write=false;});

test('a collage left halfway reopens complete after its library photo was deleted and the cache was cleared',async()=>{
 const photos=[await files.adoptPicture(fromLibrary('beach')),await files.adoptPicture(fromDevice('shot'))];
 const board=fill(templateBoard(1,'3:4'),photos);
 await files.writeCollage({id:'one',project:project(board)});
 await files.releaseFiles();
 for(const uri of disk.keys())if(uri.startsWith(cache)||uri.startsWith(documents+'granea-photos/'))disk.delete(uri);
 const {entries,unreadable}=await files.listCollages('free');
 expect(unreadable).toBe(0);
 expect(entries).toHaveLength(1);
 const opened=files.withoutMissing(entries[0].project.board);
 expect(opened.missing).toBe(0);
 expect(opened.board.items.map(({x,y,angle})=>({x,y,angle}))).toEqual(board.items.map(({x,y,angle})=>({x,y,angle})));
 expect(disk.get(opened.board.items[1].photo!.uri)?.text).toBe('device shot');
 expect(opened.board.items[0].photo?.source?.uri).toBe(folder+'beach.jpg');
 expect((await files.listCollages('layout')).entries).toEqual([]);
 await saveCollage({...opened.board,items:[opened.board.items[0]]},{onPage:()=>{}});
 expect(gallery).toHaveLength(1);
});

test('photos are copied once, picker files are moved, and copies last until the final project is deleted',async()=>{
 const library=fromLibrary('beach'),device=fromDevice('shot');
 const first=await files.adoptPicture(library);
 expect(disk.has(library.uri)).toBe(true);
 const second=await files.adoptPicture({...library,preview:fromLibrary('beach').preview});
 expect(second.uri).toBe(first.uri);
 const shot=await files.adoptPicture(device);
 expect(disk.has(device.uri)).toBe(false);
 expect(await files.adoptPicture(shot)).toEqual(shot);
 const one={id:'one',project:project(fill(templateBoard(1,'3:4'),[first,shot]))};
 await files.writeCollage(one);
 await files.writeCollage({id:'copy',project:{...one.project,name:'Viaje · Copia',updated:20}});
 // The second render was never saved, but a board that is still open may use it.
 await files.listCollages('free');
 expect(disk.has(second.preview)).toBe(true);
 await files.releaseFiles();
 expect((await files.listCollages('free')).entries.map(({id})=>id)).toEqual(['copy','one']);
 expect(disk.has(second.preview)).toBe(false);
 const used=stored();
 expect(used).toHaveLength(5);
 await files.removeCollage('one');
 expect(stored()).toEqual(used);
 await files.removeCollage('copy');
 expect(stored()).toEqual([]);
 expect([...disk.keys()].filter(uri=>uri.includes('granea-collages'))).toEqual([]);
 expect(disk.has(library.uri)).toBe(true);
});

test('a sweep keeps the previous photo until the backup is replaced',async()=>{
 const save=async(name:string)=>{
  const photo=await files.adoptPicture(fromLibrary(name));
  await files.writeCollage({id:'one',project:project(fill(templateBoard(0,'3:4'),[photo]))});
  await files.releaseFiles();
 };
 await save('first');
 await save('second');
 await files.listCollages();
 const main=documents+'granea-collages/one.json';
 const latest=disk.get(main)!.text;
 put(main,'{');
 const recovered=await files.readCollage('one');
 expect(recovered.project.board.items[0].photo?.uri).toBe(folder+'first.jpg');
 expect(files.withoutMissing(recovered.project.board).missing).toBe(0);
 put(main,latest);
 await save('third');
 await files.listCollages();
 expect(disk.has(folder+'first.jpg')).toBe(false);
 expect(disk.has(folder+'second.jpg')).toBe(true);
});

test('a full disk keeps the previous version, and a cut write falls back to the backup',async()=>{
 const board=fill(templateBoard(0,'3:4'),[await files.adoptPicture(fromLibrary('beach'))]);
 const main=documents+'granea-collages/one.json';
 await files.writeCollage({id:'one',project:project(board)});
 failure.write=true;
 await expect(files.writeCollage({id:'one',project:project(board,{updated:20})})).rejects.toThrow('disk full');
 failure.write=false;
 const read=async()=>(await files.listCollages('free')).entries[0]?.project.updated;
 expect(await read()).toBe(10);
 await files.writeCollage({id:'one',project:project(board,{updated:20})});
 put(main,disk.get(main)!.text.slice(0,50));
 expect(await read()).toBe(10);
 // Saving again must not replace the good backup with the damaged file.
 await files.writeCollage({id:'one',project:project(board,{updated:30})});
 expect(await read()).toBe(30);
 disk.delete(main);
 expect(await read()).toBe(10);
});

test('an unreadable or newer project is reported, never replaced by its backup, and stops the cleanup',async()=>{
 const board=fill(templateBoard(0,'3:4'),[await files.adoptPicture(fromLibrary('beach'))]);
 await files.writeCollage({id:'one',project:project(board)});
 await files.writeCollage({id:'one',project:project(board,{updated:20})});
 await files.releaseFiles();
 const main=documents+'granea-collages/one.json';
 put(main,disk.get(main)!.text.replace('"version":1','"version":2'));
 const before=stored();
 expect(await files.listCollages('free')).toEqual({entries:[],unreadable:1});
 expect(stored()).toEqual(before);
 expect(disk.get(main)?.text).toContain('"version":2');
});

test('a missing copy leaves an empty frame instead of failing',async()=>{
 const photos=[await files.adoptPicture(fromLibrary('beach')),await files.adoptPicture(fromDevice('shot'))];
 const board={...fill(templateBoard(1,'3:4'),photos),background:{color:'#ffffff',photo:photos[1]}};
 disk.delete(photos[1].uri);
 const result=files.withoutMissing(board);
 expect(result.missing).toBe(2);
 expect(result.board.items.map(item=>!!item.photo)).toEqual([true,false]);
 expect(result.board.background).toEqual({color:'#ffffff',photo:undefined});
});

test('a cover is kept only for the version it was drawn from',async()=>{
 const board=fill(templateBoard(0,'3:4'),[await files.adoptPicture(fromLibrary('beach'))]);
 const entry={id:'one',project:project(board)};
 await files.writeCollage(entry);
 put(cache+'granea-cover-a.jpg','cover');
 const covered=await files.saveCover(entry,cache+'granea-cover-a.jpg');
 expect(disk.get(covered!.project.cover!)?.text).toBe('cover');
 await files.writeCollage({id:'one',project:project(board,{updated:20})});
 put(cache+'granea-cover-b.jpg','late');
 expect(await files.saveCover(entry,cache+'granea-cover-b.jpg')).toBeUndefined();
 expect(disk.has(cache+'granea-cover-b.jpg')).toBe(false);
 const current=(await files.listCollages('free')).entries[0].project;
 expect(current.updated).toBe(20);
 expect(current.cover).toBeUndefined();
});

test('larger exports scale frames, gaps and cuts with the photos and render more of the original',async()=>{
 const photo=await files.adoptPicture(fromLibrary('beach'));
 // One framed photo exactly on the cut, so both pages must meet inside it.
 const board:Board={...templateBoard(0,'1:1'),pages:2};
 board.items=[{x:680,y:200,width:800,height:600,angle:0,frame:1,photo}];
 const used:number[]=[];
 for(const scale of [1,2] as const)used.push(await saveCollage(board,{scale,onPage:()=>{}}));
 expect(used).toEqual([1,2]);
 expect(gallery.map(image=>[image.width(),image.height()])).toEqual([[1080,1080],[1080,1080],[2160,2160],[2160,2160]]);
 expect(edges[2]).toBeGreaterThan(edges[0]*1.9);
 for(const page of [0,1]){
  const small=pixels(gallery[page]),large=pixels(gallery[page+2]);
  let worst=0;
  // Sampled away from edges, where antialiasing differs by design.
  for(const [x,y] of page?[[5,300],[200,300],[340,300],[375,300],[395,300],[415,300],[200,215],[200,740],[200,820]]:[[660,300],[690,300],[705,300],[730,300],[1000,300],[1074,300],[900,215],[900,740],[900,820]])
   for(let c=0;c<3;c++)worst=Math.max(worst,Math.abs(small[(y*1080+x)*4+c]-large[(y*2*2160+x*2)*4+c]));
  expect(worst).toBeLessThan(14);
 }
 // The photo changes from red to blue at its centre, which is the cut.
 const at=(image:SkImage,x:number)=>pixels(image).slice((600*2160+x)*4,(600*2160+x)*4+3);
 expect(at(gallery[2],2150)[0]).toBeGreaterThan(150);
 expect(at(gallery[3],9)[2]).toBeGreaterThan(150);
},30000);

test('an export that runs out of memory goes down a scale, and a retry only saves the missing pages',async()=>{
 const photo=await files.adoptPicture(fromLibrary('beach'));
 const board=fill({...templateBoard(12,'1:1')},[photo]);
 const make=Skia.Surface.Make.bind(Skia.Surface);
 Skia.Surface.Make=(width,height)=>width>1080?null:make(width,height);
 try{expect(await saveCollage(board,{scale:3,onPage:()=>{}})).toBe(1);}
 finally{Skia.Surface.Make=make;}
 expect(gallery.map(image=>image.width())).toEqual([1080,1080]);
 gallery.length=0;
 const saved:number[]=[];
 await saveCollage(board,{scale:3,resume:{saved:1,scale:1},onPage:page=>saved.push(page)});
 expect(saved).toEqual([2]);
 expect(gallery.map(image=>image.width())).toEqual([1080]);
});

test('a collage photo keeps its detected mask after the library file is gone',async()=>{
 const picture=fromLibrary('portrait'),raster=documents+'granea-photos/masks/area.png';
 put(raster,'area');
 const mask=newMask('subject',foundArea('Sujeto',raster));
 picture.source={...picture.source!,edit:{...freshEdit(),masks:[{...mask,exposure:30}]}};
 const board=fill(templateBoard(0,'3:4'),[await files.adoptPicture(picture)]);
 await files.writeCollage({id:'masked',project:project(board)});
 await files.releaseFiles();
 disk.delete(raster);
 const {entries}=await files.listCollages('free');
 const area=entries[0].project.board.items[0].photo?.source?.edit.masks?.[0].area;
 expect(area?.kind).toBe('Sujeto');
 const saved=area&&'raster' in area?area.raster:'';
 expect(saved.startsWith(folder)).toBe(true);
 expect(disk.get(saved)?.text).toBe('area');
});

test('incomplete Recap exports all month labels and no plus controls',async()=>{
 const board=templateBoard(recap,'4:5');
 board.items[0].photo=await files.adoptPicture(fromLibrary('january'));
 await saveCollage(board,{scale:1,onPage:()=>{}});
 expect(gallery).toHaveLength(3);
 for(const [page,image] of gallery.entries()){
  const data=pixels(image);
  for(const item of board.items.filter(p=>Math.floor(p.x/1080)===page)){
   const x=Math.round(item.x%1080+item.width/2),y=Math.round(item.y+item.height/2);
   if(!item.photo)expect(data[(1080*y+x)*4]).toBe(170);
   let ink=0;
   for(let j=y+210;j<y+254;j++)for(let i=x-90;i<x+90;i++)if(data[(1080*j+i)*4]<70)ink++;
   expect(ink).toBeGreaterThan(50);
  }
  image.dispose();
 }
});

test('the monthly cover and January export centered serif lettering over paper and photos',async()=>{
 const original=templateBoard(annual,'1:1');
 const photo=await files.adoptPicture(fromLibrary('winter'));
 const items=original.items.filter(p=>p.x<2160).map(p=>p.text?p:{...p,photo});
 await saveCollage({...original,pages:2,items},{scale:1,onPage:()=>{}});
 expect(gallery).toHaveLength(2);
 for(const image of gallery){
  const data=pixels(image);
  let dark=0,paper=0;
  for(let y=500;y<580;y++)for(let x=470;x<610;x++){
   const i=(y*1080+x)*4;
   if(data[i]<80&&data[i+2]<80)dark++;
   if(data[i]>220&&data[i+2]>180)paper++;
  }
  expect(dark).toBeGreaterThan(50);
  expect(paper).toBeGreaterThan(100);
  image.dispose();
 }
});

test('a failed panorama resumes at the cut without repeating a page or leaving a blank seam',async()=>{
 const picture=await files.adoptPicture(fromLibrary('panorama'));
 const board=fill(templateBoard(templates.indexOf('Horizonte doble'),'1:1'),[picture]);
 const progress:number[]=[];
 try{
  await saveCollage(board,{scale:1,onPage:n=>{progress.push(n);failure.write=true;}});
  throw new Error('Expected the second write to fail');
 }catch(error){expect(String(error)).toContain('disk full');}
 finally{failure.write=false;}
 expect(progress).toEqual([1]);
 await saveCollage(board,{scale:1,resume:{saved:progress[0],scale:1},onPage:n=>progress.push(n)});
 expect(progress).toEqual([1,2]);
 expect(gallery).toHaveLength(2);
 for(const [i,image] of gallery.entries()){
  const data=pixels(image);
  let green=0;
  for(let y=0;y<1080;y++)green=Math.max(green,data[(y*1080+(i?0:1079))*4+1]);
  expect(green).toBeLessThan(60);
  image.dispose();
 }
});

test('a device photo is reduced while it is decoded, and one that already fits is left whole',async()=>{
 decoded.length=0;
 await jpeg('large',960,3000,4000);
 await jpeg('small',960,900,600);
 await jpeg('unknown',960);
 expect(decoded).toEqual([['large',{maxWidth:960,maxHeight:960}],['small',undefined],['unknown',undefined]]);
 expect(resized).toEqual([]);
 // A decoder that ignores the bounds.
 rendered={width:3000,height:4000};
 await jpeg('large',960,3000,4000);
 expect(resized).toEqual([{height:960}]);
});
