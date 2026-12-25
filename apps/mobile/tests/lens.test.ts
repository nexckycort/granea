import {expect,test} from 'bun:test';
import {freshEdit,pastePhotoEdit,scaleRecipe,type Photo} from '../src/editor/model';
import {decodeEdit} from '../src/editor/edit-codec';
import {pasteSelected} from '../src/editor/selective-paste';
import {retouchedVersion,version} from '../src/editor/versions';
import {translators} from '../src/i18n/copy';
import {fitsSpatialBudget} from '../src/layers/layers';
import {decodeDepth,depthOf,depthSize,fromPreview,nearnessAt,subjectNearness,type DepthMap} from '../src/lens/depth';
import {apertureLabel,characterOf,characters,decodeLens,lensActive,newLens,stops} from '../src/lens/lens';
import {nextScan} from '../src/lens/scan-order';
import {blank,decodeLibrary,encodeLibrary,mapEdit,orphanFiles,referencedFiles} from '../src/library/library-codec';
import {mapPhotoFiles,photoFiles} from '../src/collage/project-codec';
import {frameMapper,photoMapper} from '../src/masks/mask-geometry';
import {shareableEdit} from '../src/makeup/person-edit';
import {catchUp} from '../src/backup/merge-library';
import {uniforms} from '../src/render/shader';
import {planWidget,widgetFile,widgetSource} from '../src/widget/widget-plan';

const root='file:///docs/',folder=root+'granea-photos/';
const lens={...newLens(),aperture:1.4,focus:{x:.3,y:.6},swirl:40};
const edit={...freshEdit(),lens};
const depth={map:folder+'depth/m1.png',source:folder+'a.jpg',focus:.7};
const photo:Photo={id:'a',name:'A',created:1,favorite:false,uri:folder+'a.jpg',preview:folder+'a-preview.jpg',width:800,height:600,depth,edit,
 history:[{name:'Original',edit:freshEdit(),time:1},{name:'Lente',edit,time:2}]};

test('version 15 libraries load whole without a lens, which version 16 stores with its depth',()=>{
 const {depth:_depth,...old}={...photo,edit:freshEdit(),history:[{name:'Original',edit:freshEdit(),time:1}]};
 const before=decodeLibrary(JSON.stringify({...blank,version:15,photos:[old]}),root);
 expect(before.dropped).toBe(0);
 expect(before.library.photos[0]!.edit).toEqual(freshEdit());
 expect('depth' in before.library.photos[0]!).toBe(false);
 const raw=encodeLibrary({...blank,photos:[photo]});
 expect(raw).not.toContain(root);
 const saved=decodeLibrary(raw,'file:///moved/');
 expect(saved.dropped).toBe(0);
 expect(saved.library.photos[0]!.edit.lens).toEqual(lens);
 expect(saved.library.photos[0]!.history[1]!.edit.lens).toEqual(lens);
 expect(saved.library.photos[0]!.depth).toEqual({map:'file:///moved/granea-photos/depth/m1.png',source:'file:///moved/granea-photos/a.jpg',focus:.7});
});

test('damaged lenses and depths never cost the photo',()=>{
 expect(decodeLens({aperture:'2'})).toBeUndefined();
 expect(decodeLens({aperture:.1,blades:40,roundness:-5,catEye:500,swirl:NaN,focus:{x:4,y:.5}})).toEqual({...newLens(),aperture:1.2,blades:11,roundness:0,catEye:100,focus:{x:1,y:.5}});
 expect(decodeEdit({...freshEdit(),lens:'yes'})?.lens).toBeUndefined();
 const damaged=decodeLibrary(JSON.stringify({...blank,version:16,photos:[{...photo,edit:{...freshEdit(),lens:'yes'},history:[]}]}),root);
 expect(damaged.library.photos).toHaveLength(1);
 expect(damaged.dropped).toBeGreaterThan(0);
 for(const map of ['../../secret.png','file:///docs/granea-photos/a.jpg',4])expect(decodeDepth({...depth,map})).toBeUndefined();
});

test('a map is never used on other pixels, and is dropped when the library loads',()=>{
 const copy=retouchedVersion(photo,{...photo,id:'b',uri:folder+'b.png',depth:undefined});
 expect(copy.edit.lens).toEqual(lens);
 expect(depthOf(copy)).toBeUndefined();
 const replaced={...photo,uri:folder+'replaced.jpg'};
 expect(depthOf(replaced)).toBeUndefined();
 expect(decodeLibrary(encodeLibrary({...blank,photos:[replaced]}),root).library.photos[0]!.depth).toBeUndefined();
 expect(referencedFiles({...blank,photos:[replaced]}).has('granea-photos/depth/m1.png')).toBe(false);
 expect(depthOf(version(photo,'Otra'))).toEqual(depth);
 expect(depthOf(fromPreview(photo))?.map).toBe(depth.map);
 expect(depthOf(fromPreview(replaced))).toBeUndefined();
});

test('the sweep keeps the map of a photo and removes a lost one',()=>{
 const files=['a.jpg','a-preview.jpg','depth/m1.png','depth/lost.png'].map(name=>({path:folder+name,lastModified:0}));
 expect(orphanFiles({...blank,photos:[photo]},files,1e9).map(file=>file.path)).toEqual([folder+'depth/lost.png']);
});

test('collages copy the map with the photo it was measured on',()=>{
 expect([...photoFiles(photo)]).toContain(depth.map);
 const copy=mapPhotoFiles(photo,uri=>root+'granea-collages/files/'+uri.split('/').at(-1));
 expect(depthOf(copy)?.map).toBe(root+'granea-collages/files/m1.png');
 expect(decodeDepth(copy.depth)).toEqual(copy.depth);
});

test('copied looks carry the lens and leave the focused place and the map behind',()=>{
 const shared=shareableEdit(edit);
 expect(shared.lens).toEqual({...lens,focus:undefined});
 expect('focus' in shared.lens!).toBe(false);
 const target:Photo={...photo,id:'t',depth:undefined,edit:{...freshEdit(),lens:{...newLens(),focus:{x:.9,y:.1}}}};
 for(const next of [pastePhotoEdit(target,shared),pastePhotoEdit(target,edit),pasteSelected(target,edit,['Desenfoque de lente'])]){
  expect(next.edit.lens).toEqual({...lens,focus:{x:.9,y:.1}});
  expect(next.depth).toBeUndefined();
 }
 expect(pasteSelected(target,edit,['Luz']).edit.lens).toEqual(target.edit.lens);
 expect(pasteSelected(target,freshEdit(),['Desenfoque de lente']).edit.lens).toBeUndefined();
 expect(scaleRecipe(edit,50).lens!.aperture).toBeCloseTo(2.8);
 expect(scaleRecipe(edit,0).lens).toBeUndefined();
});

test('a backup that catches up a photo ties the restored map to the file on the device',()=>{
 const device={...photo,uri:folder+'here.jpg',depth:undefined};
 expect(depthOf(catchUp(device,photo,undefined))).toEqual({...depth,source:device.uri});
 const own={...depth,map:folder+'depth/own.png',source:device.uri};
 expect(catchUp({...device,depth:own},photo,undefined).depth).toEqual(own);
});

test('the widget waits for the map without failing and draws the photo again when it arrives',()=>{
 const waiting={...photo,depth:undefined};
 expect(widgetSource(waiting).edit.lens).toBeUndefined();
 expect(widgetSource(photo).edit.lens).toEqual(lens);
 expect(widgetFile(waiting)).not.toBe(widgetFile(photo));
 expect(planWidget([photo],[{id:'a',file:widgetFile(waiting)}]).missing).toHaveLength(1);
});

test('the open photo is measured first, then saved lenses, and failures are not repeated',()=>{
 const plain={...photo,id:'plain',uri:'p',edit:freshEdit()},waiting={...photo,id:'waiting',uri:'w'},double={...photo,id:'double',uri:'d',edit:{...edit,composition:{} as Photo['edit']['composition']}};
 expect(nextScan([photo,plain,double,waiting],null,new Set())?.id).toBe('waiting');
 expect(nextScan([photo,waiting,plain],'plain',new Set())?.id).toBe('plain');
 expect(nextScan([photo,waiting,plain],null,new Set(['w']))).toBeUndefined();
 expect(lensActive(double.edit)).toBe(false);
});

test('the focus follows the subject, and a touch reads the place under the finger',()=>{
 const width=40,height=30,data=new Uint8Array(width*height).fill(20);
 for(let y=8;y<30;y++)for(let x=14;x<26;x++)data[y*width+x]=200;
 const map:DepthMap={width,height,data};
 expect(subjectNearness(map)).toBeCloseTo(200/255);
 expect(subjectNearness(map,{x:.05,y:.1})).toBeCloseTo(20/255);
 expect(nearnessAt(map,1,1)).toBeCloseTo(20/255);
 expect(depthSize(4000,3000)).toEqual({width:640,height:480});
 expect(depthSize(3,1)).toEqual({width:3,height:1});
});

test('a touch on a turned, flipped and cropped photo lands on the same place of the photo',()=>{
 for(const change of [{},{rotation:90,flip:true},{rotation:180,crop:'1:1',straighten:12,perspective:20}]){
  const values=uniforms({...freshEdit(),...change},300,300,800,600),there=photoMapper(values),back=frameMapper(values);
  for(const [u,v] of [[.5,.5],[.2,.7],[.9,.1]]as const){
   const [x,y]=back(...there(u,v));
   expect(x).toBeCloseTo(u);expect(y).toBeCloseTo(v);
  }
 }
});

test('the lens counts towards the spatial budget, and its names are translated',()=>{
 const blur=(id:string)=>({id,type:'gaussian-blur' as const,amount:50,intensity:100,enabled:true});
 const blurs=Array.from({length:4},(_,i)=>blur(String(i)));
 expect(fitsSpatialBudget(blurs)).toBe(true);
 expect(fitsSpatialBudget(blurs,0,0,lens)).toBe(false);
 expect(fitsSpatialBudget(blurs.slice(1),0,0,lens)).toBe(true);
 for(const {name,look} of characters){
  expect(translators.en(name)).not.toBe(name);
  expect(characterOf({...lens,...look})).toBe(name);
 }
 expect(stops.map(apertureLabel)).toContain('f/2.8');
 expect(mapEdit(edit,uri=>uri,data=>data).lens).toEqual(lens);
});
