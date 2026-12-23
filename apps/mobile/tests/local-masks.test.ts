import {readFileSync,readdirSync} from 'node:fs';
import {expect,test} from 'bun:test';
import {decodeEdit} from '../src/editor/edit-codec';
import {addStep,freshEdit,pastedEdit,photoRecipeEdit,type Edit,type Photo} from '../src/editor/model';
import {groupNames,pasteSelected} from '../src/editor/selective-paste';
import {version} from '../src/editor/versions';
import {hasTranslation} from '../src/i18n/copy';
import {masksCopy} from '../src/i18n/masks-copy';
import {blank,decodeLibrary,encodeLibrary,libraryVersion,orphanFiles,referencedFiles,type Library} from '../src/library/library-codec';
import {shareableEdit} from '../src/makeup/person-edit';
import {createAreaCache} from '../src/masks/area-cache';
import {addMask,addStroke,compactStroke,duplicateMask,editMasks,foundArea,maskLabels,maskLimit,maxPathPoints,maxStrokes,moveMask,newArea,newMask,patchMask,rasterAreas,removeMask,type LocalMask,type RasterArea} from '../src/masks/mask-model';
import {applyStroke,emptyArea,invertArea,packAreas,refineEdges,resize} from '../src/masks/mask-raster';
import {signedDistance,type Raster} from '../src/cutout/mask-math';
import {portableRecipe,decodeRecipe} from '../src/presets/recipe-file';

const root='file:///docs/';
const raster=root+'granea-photos/masks/sky1.png';
const subject:LocalMask={...newMask('s',{...foundArea('Sujeto',raster),strokes:[{path:[.1,.2,.3,.4],size:.05,add:false}],soft:2,shift:-1} as RasterArea),name:'Ana',exposure:20,temperature:-30,highlights:-40,shadows:15};
const all:LocalMask[]=[subject,{...newMask('g',newArea('Degradado')),invert:true,enabled:false},newMask('p',newArea('Pintada'))];
const photo=(edit:Edit,id='a'):Photo=>({id,uri:root+'granea-photos/'+id+'.jpg',preview:root+'granea-photos/'+id+'-preview.jpg',name:id,width:400,height:300,created:1,favorite:false,edit,history:[{name:'Original',edit:freshEdit(),time:1},{name:'Máscaras',edit,time:2}]});
const step=(id:string)=>newMask(id,newArea('Radial'));

test('versions 10 and 11 turn the single mask into the same one-item list in every step',()=>{
 const legacy={type:'Pincel',x:.2,y:.7,radius:.3,exposure:35,contrast:-10,saturation:25,invert:true};
 const old=(mask:unknown)=>({...freshEdit(),mask});
 for(const saved of [10,11]){
  const item={...photo(freshEdit()),takenAt:5,edit:old(legacy),history:[{name:'Original',edit:old(null),time:1},{name:'Máscaras',edit:old(legacy),time:2}]};
  const {library,dropped}=decodeLibrary(JSON.stringify({...blank,version:saved,photos:[item]}),root);
  expect(dropped).toBe(0);
  const {edit,history}=library.photos[0];
  expect(edit.masks).toEqual([{...newMask('mask-1',{kind:'Pincel',x:.2,y:.7,radius:.3}),exposure:35,contrast:-10,saturation:25,invert:true}]);
  expect(history[0].edit).toEqual(freshEdit());
  expect(edit).not.toHaveProperty('mask');
  // Reopening the panel without changes must not add a step.
  expect(addStep(library.photos[0],history[1].edit,'Máscaras')).toBe(library.photos[0]);
  const again=decodeLibrary(encodeLibrary(library),root);
  expect(again).toEqual({library,dropped:0});
 }
 expect(libraryVersion).toBe(libraryVersion);
 expect(decodeEdit({mask:'x'})?.masks).toBeUndefined();
 expect(decodeLibrary(JSON.stringify({...blank,version:10,photos:[{...photo(freshEdit()),history:[],edit:old('x')}]}),root).dropped).toBe(1);
});

test('masks round-trip with relative files that move with the app container',()=>{
 const raw=encodeLibrary({...blank,photos:[photo({...freshEdit(),masks:all})]});
 expect(raw).not.toContain('file:');
 expect(raw).toContain('"granea-photos/masks/sky1.png"');
 const {library,dropped}=decodeLibrary(raw,'file:///moved/');
 expect(dropped).toBe(0);
 const [first,...rest]=library.photos[0].edit.masks!;
 expect(first).toEqual({...subject,area:{...subject.area,raster:'file:///moved/granea-photos/masks/sky1.png'} as RasterArea});
 expect(rest).toEqual(all.slice(1));
});

test('damaged masks are bounded or dropped one by one and counted',()=>{
 const read=(masks:unknown)=>decodeEdit({masks})?.masks;
 const area={kind:'Sujeto',raster:'granea-photos/masks/a.png'};
 for(const path of ['/etc/passwd','granea-photos/a.jpg','granea-photos/masks/../a.png',undefined])expect(read([{id:'a',area:{...area,raster:path}}])).toBeUndefined();
 expect(read([{id:'a',area},{id:'a',area},{id:'b',area:{kind:'Láser'}},null])).toHaveLength(1);
 expect(read(Array.from({length:9},(_,i)=>({id:'m'+i,area})))).toHaveLength(maskLimit);
 const [mask]=read([{id:'a',exposure:900,name:'  ',area:{...area,soft:99,shift:-9,strokes:[{path:[2,.5],size:7},{path:[.1]},{path:['x',1]},{path:[.1,.2,.3]}]}}])!;
 expect(mask).toMatchObject({exposure:100,enabled:true,area:{soft:5,shift:-3,strokes:[{path:[1,.5],size:.5,add:true}]}});
 expect(mask).not.toHaveProperty('name');
 const lost=decodeLibrary(JSON.stringify({...blank,version:12,photos:[{...photo(freshEdit()),history:[],edit:{...freshEdit(),masks:[{id:'a',area},7]}}]}),root);
 expect(lost.dropped).toBe(1);
});

test('area files stay while any edit, step or version names them, and are swept afterwards',()=>{
 const edited=photo({...freshEdit(),masks:all});
 // The mask was deleted from the photo, but undo and a version still show it.
 const undone={...edited,edit:freshEdit()};
 const copy=version(edited,'Otra');
 const files=['granea-photos/a.jpg','granea-photos/a-preview.jpg','granea-photos/masks/sky1.png','granea-photos/masks/old.png'].map(path=>({path:root+path,lastModified:0}));
 const swept=(library:Library)=>orphanFiles(library,files,1e9).map(file=>file.path);
 expect(referencedFiles({...blank,photos:[undone]}).has('granea-photos/masks/sky1.png')).toBe(true);
 for(const photos of [[edited],[undone],[{...undone,history:[]},copy]])expect(swept({...blank,photos})).toEqual([root+'granea-photos/masks/old.png']);
 expect(swept({...blank,photos:[{...undone,history:[]}]})).toEqual([root+'granea-photos/masks/sky1.png',root+'granea-photos/masks/old.png']);
});

test('masks never leave their photo through presets, copies or selective paste',()=>{
 const source:Edit={...freshEdit(),exposure:12,masks:all};
 const recipe={id:'r',name:'R',description:'',edit:source};
 const own=[step('own')];
 expect(shareableEdit(source).masks).toBeUndefined();
 expect(portableRecipe(recipe)).not.toContain('masks');
 for(const target of [{...freshEdit(),masks:own},freshEdit()]){
  expect(pastedEdit(target,source)).toMatchObject({exposure:12,masks:target.masks});
  expect(photoRecipeEdit(target,recipe).masks).toEqual(target.masks);
  expect(photoRecipeEdit(target,decodeRecipe(portableRecipe(recipe))).masks).toEqual(target.masks);
  expect(pasteSelected(photo(target),source,groupNames).edit.masks).toEqual(target.masks);
 }
 const saved=decodeLibrary(encodeLibrary({...blank,recipes:[recipe]}),root).library;
 expect(saved.recipes[0].edit.masks).toBeUndefined();
 expect([...referencedFiles(saved)]).toEqual([]);
});

test('the list is bounded, ordered and unchanged when nothing applies',()=>{
 let masks:LocalMask[]=[];
 for(let i=0;i<9;i++)masks=addMask(masks,step('m'+i));
 expect(masks).toHaveLength(maskLimit);
 expect(duplicateMask(masks,'m0','copy')).toBe(masks);
 const three=masks.slice(0,3);
 expect(duplicateMask(three,'m1','copy').map(mask=>mask.id)).toEqual(['m0','m1','copy','m2']);
 expect(moveMask(three,'m2',-1).map(mask=>mask.id)).toEqual(['m0','m2','m1']);
 expect(moveMask(three,'m0',-1)).toBe(three);
 expect(moveMask(three,'m2',1)).toBe(three);
 expect(patchMask(three,'m1',{enabled:false}).map(mask=>mask.enabled)).toEqual([true,false,true]);
 const edit={...freshEdit(),masks:[step('m')]};
 expect(editMasks(edit,list=>list)).toBe(edit);
 expect(editMasks(edit,list=>removeMask(list,'m')).masks).toBeUndefined();
 expect(rasterAreas(all).map(area=>area.kind)).toEqual(['Sujeto','Pintada']);
 expect(maskLabels([step('a'),step('b'),{...step('c'),name:'Radial 2'},subject],key=>key)).toEqual(['Radial','Radial 2','Radial 2 2','Ana']);
});

test('strokes keep both ends, stay small and stop at the limit',()=>{
 const long=compactStroke({path:Array.from({length:1001},(_,i)=>[i/1000,.123456]).flat(),size:.1,add:true});
 expect(long.path.length/2).toBeLessThanOrEqual(maxPathPoints);
 expect([long.path[0],long.path.at(-2),long.path[1]]).toEqual([0,1,.1235]);
 let masks=[newMask('p',newArea('Pintada')),step('r')];
 for(let i=0;i<maxStrokes+3;i++)masks=addStroke(masks,'p',{path:[.5,.5],size:.1,add:true});
 expect((masks[0].area as RasterArea).strokes).toHaveLength(maxStrokes);
 expect(addStroke(masks,'r',long)).toBe(masks);
});

const inside=(area:{width:number;height:number;data:Uint8Array},x:number,y:number)=>area.data[Math.floor(y*area.height)*area.width+Math.floor(x*area.width)]>128;
test('painting adds and removes, and painting on the background is not painting on the subject',()=>{
 const area=applyStroke(emptyArea(200,100),{path:[.2,.5,.8,.5],size:.1,add:true});
 expect([inside(area,.5,.5),inside(area,.5,.58),inside(area,.5,.65),inside(area,.1,.5)]).toEqual([true,true,false,false]);
 // The brush is measured on the long edge, so it covers twice the share of the short one.
 const cut=applyStroke(area,{path:[.5,.5],size:.04,add:false});
 expect([inside(cut,.5,.5),inside(cut,.4,.5)]).toEqual([false,true]);
 expect(inside(area,.5,.5)).toBe(true);
 const background=invertArea(area);
 expect([inside(background,.5,.5),inside(background,.1,.1)]).toEqual([false,true]);
 expect(inside(applyStroke(background,{path:[.5,.5],size:.04,add:true}),.5,.5)).toBe(true);
});

test('areas share the channels of one texture and resize without moving',()=>{
 const areas=Array.from({length:4},(_,i)=>({width:2,height:1,data:Uint8Array.of(i*10,i*10+1)}));
 const packed=packAreas(areas,2,1);
 expect([packed.width,packed.height,[...packed.pixels]]).toEqual([2,2,[0,10,20,255,1,11,21,255,30,0,0,255,31,0,0,255]]);
 const half={width:64,height:32,data:signedDistance(Uint8Array.from({length:64*32},(_,i)=>Number(i%64>=32)),64)};
 const large=resize(half,256,128);
 expect([inside(large,.49,.5),inside(large,.51,.5)]).toEqual([false,true]);
});

test('enlarging follows the edge of the photo rather than the coarse mask',()=>{
 // The photo changes colour at 51.5 of 128, which falls inside a texel of the coarse mask.
 const edge=51.5/128;
 const colors=(width:number,height:number):Raster=>({width,height,pixels:Uint8Array.from({length:width*height*4},(_,i)=>i%4===3?255:(Math.floor(i/4)%width+.5)/width<edge?30:220)});
 const coarse={width:32,height:16,data:signedDistance(Uint8Array.from({length:32*16},(_,i)=>Number(i%32>=13)),32)};
 const steps=refineEdges(coarse,colors(32,16),colors(128,64));
 let next=steps.next();
 while(!next.done)next=steps.next();
 const row=Array.from({length:128},(_,x)=>inside(next.value!,(x+.5)/128,.5));
 expect(row.indexOf(true)).toBeGreaterThanOrEqual(51);
 expect(row.indexOf(true)).toBeLessThanOrEqual(52);
 expect(row.lastIndexOf(false)).toBeLessThanOrEqual(51);
});

test('sliders reuse finished areas, a stroke costs one stroke and a missing file is read once',async()=>{
 let reads=0;
 const cache=createAreaCache(async uri=>{reads++;if(uri==='gone')throw new Error('gone');return emptyArea(64,32);});
 const pause=()=>Promise.resolve();
 const area=foundArea('Sujeto',raster) as RasterArea;
 expect(cache.now(area,64,32)).toBeUndefined();
 const ready=await cache.prepare(area,64,32,pause);
 expect(cache.now({...area,soft:4},64,32)).toBe(ready);
 const stroke={path:[.5,.5],size:.2,add:true};
 const painted=cache.now({...area,strokes:[stroke]},64,32)!;
 expect(inside(painted,.5,.5)).toBe(true);
 expect(cache.now(area,64,32)).toBe(ready);
 expect(inside(cache.now({...area,kind:'Fondo'} as RasterArea,64,32)!,.5,.5)).toBe(true);
 const many={...area,strokes:Array.from({length:21},(_,i)=>({...stroke,path:[i/20,.1]}))};
 expect(cache.now(many,64,32)).toBeUndefined();
 expect(inside(await cache.prepare(many,64,32,pause),.98,.1)).toBe(true);
 expect(reads).toBe(1);
 const gone=foundArea('Cielo','gone') as RasterArea;
 for(let i=0;i<3;i++)await expect(cache.prepare(gone,64,32,pause)).rejects.toThrow();
 expect(reads).toBe(2);
 await expect(cache.prepare(gone,64,32,pause,true)).rejects.toThrow();
 expect(reads).toBe(3);
});

test('every text of the panel is translated and used',()=>{
 const source=readdirSync('src/masks').map(name=>readFileSync('src/masks/'+name,'utf8')).join('\n');
 for(const key of Object.keys(masksCopy)){
  if(key!=='Pintada')expect(source).toContain(`'${key}'`);
 }
 for(const name of ['Sujeto','Cielo','Fondo','Pintada','Pincel circular','Degradado','Ver','Añadir','Quitar'])expect(hasTranslation(name)).toBe(true);
});
