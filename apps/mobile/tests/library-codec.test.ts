import {neutralEyes,decodeEyes,lenses} from '../src/makeup/eye-tools';
import {fitsSpatialBudget} from '../src/layers/layers';
import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {neutralDevelop} from '../src/editor/develop';
import {decodeEdit} from '../src/editor/edit-codec';
import {libraryVersion,NewerLibraryError,blank,decodeLibrary,encodeLibrary,orphanFiles,referencedFiles,resolvePath,type Library} from '../src/library/library-codec';
import type {CubeLut} from '../src/presets/cube-lut';
import {freshEdit,scaleRecipe,pastePhotoEdit,type Edit,type Photo} from '../src/editor/model';
import {applyMakeupLook,makeupLooks} from '../src/makeup/makeup';
import {decodeFace} from '../src/makeup/face';
import {frontalFace,iris} from './fixtures/face';

const oldRoot='file:///var/mobile/Containers/Data/Application/OLD-UUID/Documents/';
const newRoot='file:///var/mobile/Containers/Data/Application/NEW-UUID/Documents/';
const lut:CubeLut={edge:33,data:Buffer.from(new Uint8Array(33**3*4).map((_,index)=>index%251)).toString('base64'),domainMin:[0,0,0],domainMax:[1,1,1]};

function photo(id:string,edit:Edit=freshEdit()):Photo{
 return {id,uri:oldRoot+'granea-photos/'+id+'.jpg',preview:oldRoot+'granea-photos/'+id+'-preview.jpg',name:id,
  width:4000,height:3000,created:1,favorite:false,edit,history:[{name:'Original',edit:freshEdit(),time:1},{name:'Exposure',edit,time:2}]};
}

test('legacy absolute paths are rebased onto the current app container',()=>{
 const legacy=JSON.stringify({...blank,onboarded:true,photos:[photo('a')],recipes:[{id:'r',name:'Mine',description:'',edit:freshEdit(),image:oldRoot+'granea-photos/a-preview.jpg'}]});
 const {library,dropped}=decodeLibrary(legacy,newRoot);
 assert.equal(dropped,0);
 assert.equal(library.photos[0]?.uri,newRoot+'granea-photos/a.jpg');
 assert.equal(library.recipes[0]?.image,newRoot+'granea-photos/a-preview.jpg');
 assert.equal(resolvePath('file:///elsewhere/picked.jpg',newRoot),'file:///elsewhere/picked.jpg');
});

test('the library stores relative paths and round-trips through a container move',()=>{
 const library:Library={...blank,photos:[photo('a')],onboarded:true};
 const raw=encodeLibrary(library);
 assert.ok(!raw.includes('OLD-UUID'));
 const decoded=decodeLibrary(raw,newRoot).library;
 assert.equal(decoded.photos[0]?.preview,newRoot+'granea-photos/a-preview.jpg');
 assert.deepEqual(decoded.photos[0]?.edit,library.photos[0]?.edit);
});

test('a 3D LUT is stored once however many history steps use it',()=>{
 const edit={...freshEdit(),layers:[{id:'l',type:'cube-lut' as const,amount:100,intensity:100,enabled:true,lut}]};
 const base=photo('a',edit);
 const history=Array.from({length:40},(_,index)=>({name:'Step '+index,edit:{...edit,exposure:index},time:index}));
 const library:Library={...blank,photos:[{...base,history}]};
 const raw=encodeLibrary(library);
 assert.ok(raw.length<lut.data.length*1.5,`library serialized to ${raw.length} bytes`);
 const decoded=decodeLibrary(raw,newRoot).library;
 assert.equal(decoded.photos[0]?.history.length,40);
 assert.deepEqual(decoded.photos[0]?.history[39]?.edit.layers?.[0]?.lut,lut);
});

test('invalid records are dropped one by one and settings are normalized',()=>{
 const raw=JSON.stringify({
  photos:[photo('good'),{id:'no-edit',uri:'x',preview:'y',width:1,height:1},{...photo('nan'),width:Number.NaN},photo('good'),null],
  albums:'not an array',recipes:[{id:'r',name:'No edit'}],
  settings:{format:'TIFF',quality:400,size:'8K',haptics:'yes'},
 });
 const {library,dropped}=decodeLibrary(raw,newRoot);
 assert.deepEqual(library.photos.map(item=>item.id),['good','no-edit']);
 assert.deepEqual(library.photos[1]?.edit,freshEdit());
 assert.equal(dropped,4);
 assert.deepEqual(library.albums,[]);
 assert.deepEqual(library.settings,{format:'JPEG',quality:100,size:'Original',info:false,haptics:true});
 assert.ok(library.onboarded);
});

test('unreadable or newer library files are rejected instead of being replaced',()=>{
 assert.throws(()=>decodeLibrary('{"photos":[',newRoot));
 assert.throws(()=>decodeLibrary('null',newRoot));
 assert.throws(()=>decodeLibrary('{"version":99}',newRoot),NewerLibraryError);
});

test('edits are rebuilt with safe values for every renderer input',()=>{
 const edit=decodeEdit({exposure:Number.NaN,contrast:500,curves:{RGB:[0,1]},hsl:{Rojo:[10,'x',300]},crop:'../../etc',rotation:450,
  mask:{type:'Laser',x:4,radius:0},layers:[{type:'unknown'}],composition:{kind:'wiggle'}});
 assert.ok(edit);
 assert.equal(edit.exposure,0);
 assert.equal(edit.contrast,100);
 assert.deepEqual(edit.curves.RGB,freshEdit().curves.RGB);
 assert.deepEqual(edit.hsl.Rojo,[10,0,100]);
 assert.equal(edit.crop,'Libre');
 assert.equal(edit.rotation,90);
 assert.deepEqual(edit.masks?.map(mask=>mask.area),[{kind:'Radial',x:1,y:.5,radius:.05}]);
 assert.deepEqual(edit.layers,[]);
 assert.equal(edit.composition,undefined);
 assert.equal(decodeEdit('edit'),undefined);
});

test('composition sources and recipe thumbnails are protected from orphan cleanup',()=>{
 const source={uri:newRoot+'granea-photos/a-sources/b.jpg',preview:newRoot+'granea-photos/a-sources/b-preview.jpg',width:10,height:10};
 const edit:Edit={...freshEdit(),composition:{kind:'double-exposure',source,first:{x:0,y:0,zoom:1,rotation:0},second:{x:0,y:0,zoom:1,rotation:0},blend:'Screen',opacity:65,swapped:false}};
 const library:Library={...blank,photos:[photo('a',edit)],recipes:[{id:'r',name:'R',description:'',edit:freshEdit(),image:newRoot+'granea-photos/recipes/r.jpg'}]};
 const files=referencedFiles(library);
 for(const path of ['granea-photos/a.jpg','granea-photos/a-preview.jpg','granea-photos/a-sources/b.jpg','granea-photos/a-sources/b-preview.jpg','granea-photos/recipes/r.jpg'])assert.ok(files.has(path),path);
});

test('orphan cleanup never removes most of the library at once',()=>{
 const hour=60*60*1000,now=10*hour;
 const library:Library={...blank,photos:[photo('a'),photo('b')]};
 const file=(name:string,age=2*hour)=>({path:newRoot+'granea-photos/'+name,lastModified:now-age});
 const kept=['a.jpg','a-preview.jpg','b.jpg','b-preview.jpg'].map(name=>file(name));
 assert.deepEqual(orphanFiles(library,[...kept,file('gone.jpg'),file('fresh.jpg',60_000)],now).map(item=>item.path),[newRoot+'granea-photos/gone.jpg']);
 const many=Array.from({length:6},(_,index)=>file('lost'+index+'.jpg'));
 assert.deepEqual(orphanFiles(library,[...kept,...many],now),[]);
 assert.deepEqual(orphanFiles(blank,[file('a.jpg')],now),[]);
 // On iOS a copied photo keeps its old date, but its name tells when Granea made it.
 const today=Date.now(),named=(age:number)=>({path:newRoot+'granea-photos/'+(today-age).toString(36)+'abc1234.jpg',lastModified:0});
 const [copied,left]=[named(60_000),named(2*hour)];
 assert.deepEqual(orphanFiles(library,[...kept,copied,left],today),[left]);
});

test('grid thumbnails round-trip and are protected from orphan cleanup',()=>{
 const library:Library={...blank,photos:[{...photo('a'),thumb:oldRoot+'granea-photos/a-thumb.jpg'},photo('b')]};
 const decoded=decodeLibrary(encodeLibrary(library),newRoot).library;
 assert.equal(decoded.photos[0]?.thumb,newRoot+'granea-photos/a-thumb.jpg');
 assert.equal(decoded.photos[1]?.thumb,undefined);
 assert.ok(referencedFiles(decoded).has('granea-photos/a-thumb.jpg'));
});

test('faces and makeup round-trip, and libraries written before makeup load unchanged',()=>{
 const makeup=applyMakeupLook(undefined,makeupLooks[0]!);
 const face=decodeFace(frontalFace)!;
 const library:Library={...blank,onboarded:true,photos:[{...photo('a',{...freshEdit(),makeup}),face},{...photo('b'),face:null},photo('c')],
  recipes:[{id:'r',name:'Mine',description:'',edit:{...freshEdit(),makeup}}]};
 const decoded=decodeLibrary(encodeLibrary(library),newRoot).library;
 assert.deepEqual(decoded.photos[0]?.face,face);
 assert.deepEqual(decoded.photos[0]?.edit.makeup,makeup);
 assert.deepEqual(decoded.photos[0]?.history[1]?.edit.makeup,makeup);
 assert.equal(decoded.photos[1]?.face,null);
 assert.ok(!('face' in decoded.photos[2]!));
 assert.deepEqual(decoded.recipes[0]?.edit.makeup,makeup);

 // Version 2 files from before makeup carry neither field and must decode to the same library as before.
 const before=JSON.stringify({version:2,...blank,onboarded:true,photos:[photo('a')]});
 const {library:old,dropped}=decodeLibrary(before,newRoot);
 assert.equal(dropped,0);
 assert.ok(!('face' in old.photos[0]!)&&!('makeup' in old.photos[0]!.edit));
 assert.equal(encodeLibrary(old),encodeLibrary(decodeLibrary(encodeLibrary(old),newRoot).library));

 // A damaged face is dropped so the photo is scanned again; the photo and its makeup settings survive.
 const damaged=JSON.parse(encodeLibrary(library)) as {photos:{face:unknown}[]};
 damaged.photos[0]!.face={outline:[1,2,3]};
 const repaired=decodeLibrary(JSON.stringify(damaged),newRoot);
 assert.equal(repaired.dropped,0);
 assert.ok(!('face' in repaired.library.photos[0]!));
 assert.deepEqual(repaired.library.photos[0]?.edit.makeup,makeup);
});

test('retouching of several people round-trips, and version 9 libraries load unchanged',()=>{
 const makeup=applyMakeupLook(undefined,makeupLooks[1]!),eyes={...neutralEyes,color:lenses[3]!.color,lens:70};
 const face=decodeFace(frontalFace)!,others=[{id:'second',...face},{id:'third',...face}];
 const people=[{id:'second',makeup},{id:'third',eyes}];
 const library:Library={...blank,onboarded:true,photos:[{...photo('a',{...freshEdit(),makeup:applyMakeupLook(undefined,makeupLooks[0]!),people}),face:{...face,others}}],
  recipes:[{id:'r',name:'Mine',description:'',edit:{...freshEdit(),people}}]};
 const raw=encodeLibrary(library);
 const saved=decodeLibrary(raw,newRoot).library;
 assert.deepEqual(saved.photos[0]?.face,{...face,others});
 assert.deepEqual(saved.photos[0]?.edit.people,people);
 assert.deepEqual(saved.photos[0]?.history[1]?.edit.people,people);
 // A preset never names the people of a photo.
 assert.equal(saved.recipes[0]?.edit.people,undefined);
 assert.deepEqual(saved.recipes[0]?.edit.makeup,makeup);

 const nine={...blank,version:9,onboarded:true,photos:[{...photo('old',{...freshEdit(),makeup,eyes}),face}]};
 const old=decodeLibrary(JSON.stringify(nine),newRoot).library;
 assert.deepEqual(old.photos[0]?.face,face);
 assert.deepEqual(old.photos[0]?.edit.makeup,makeup);
 assert.deepEqual(old.photos[0]?.edit.eyes,eyes);
 assert.ok(!('people' in old.photos[0]!.edit));

 // One damaged person costs neither the others nor the main face.
 const damaged=JSON.parse(raw) as {photos:{face:{others:unknown[]};edit:{people:unknown[]}}[]};
 damaged.photos[0]!.face.others=[{id:'second',outline:[1]},others[1],{...face},others[1],7];
 damaged.photos[0]!.edit.people=[{id:'second',makeup:'x'},people[1],people[1],{eyes},null];
 const repaired=decodeLibrary(JSON.stringify(damaged),newRoot).library.photos[0]!;
 assert.deepEqual(repaired.face,{...face,others:[others[1]]});
 assert.deepEqual(repaired.edit.people,[people[1]]);
});

test('iris points are optional in a stored face',()=>{
 const face=decodeFace({...frontalFace,irises:[iris(.4),iris(.6)]})!;
 assert.deepEqual(face.irises,[iris(.4),iris(.6)]);
 const library:Library={...blank,onboarded:true,photos:[{...photo('a'),face},{...photo('b'),face:decodeFace(frontalFace)!}]};
 const decoded=decodeLibrary(encodeLibrary(library),newRoot).library;
 assert.deepEqual(decoded.photos[0]?.face,face);
 // Faces stored before irises existed, or by a detector without them, gain no field.
 assert.ok(!('irises' in decoded.photos[1]!.face!));

 // Damaged irises are dropped on their own. The rest of the face stays, so the photo is not scanned again.
 const damaged=JSON.parse(encodeLibrary(library)) as {photos:{face:{irises:unknown}}[]};
 damaged.photos[0]!.face.irises=[iris(.4),[.6,'x']];
 const repaired=decodeLibrary(JSON.stringify(damaged),newRoot);
 assert.equal(repaired.dropped,0);
 assert.deepEqual(repaired.library.photos[0]?.face,decodeFace(frontalFace));
});

test('older Lightroom edits keep legacy HSL when saved alongside warm imports',()=>{
 const develop={...neutralDevelop(),hsl:Array.from({length:24},()=>-10)};
 const original=photo('old',{...freshEdit(),develop});
 for(const version of [1,2,3,4]){
  const {library}=decodeLibrary(JSON.stringify({...blank,version,photos:[original]}),newRoot);
  assert.deepEqual(library.photos[0].edit.develop,develop);
  const warm={...develop,warmHsl:true as const};
  library.photos.push(photo('new',{...freshEdit(),develop:warm}));
  const raw=encodeLibrary(library);
  assert.equal(libraryVersion,17);
  const saved=decodeLibrary(raw,newRoot).library.photos;
  assert.deepEqual(saved.map(item=>item.edit.develop),[develop,warm]);
  assert.deepEqual(saved[1].history[1].edit.develop,warm);
 }
});

test('version 4 faces need no rescan and eye settings survive history, presets and paste',()=>{
 const old={...blank,version:4,photos:[{...photo('before'),face:frontalFace}]};
 const before=decodeLibrary(JSON.stringify(old),newRoot).library.photos[0]!;
 assert.equal(before.edit.eyes,undefined);
 assert.deepEqual(before.face,decodeFace(frontalFace));
 const eyes={...neutralEyes,color:lenses[2]!.color,lens:80,whites:50,sharpness:40,brightness:35,catchlight:20};
 const edit={...freshEdit(),eyes};
 const pupils:[number[],number[]]=[[.4,.42],[.6,.42]];
 const library={...blank,photos:[{...photo('after',edit),face:{...frontalFace,pupils}}],
  recipes:[{id:'eyes',name:'Eyes',edit,description:''}]};
 const saved=decodeLibrary(encodeLibrary(library),newRoot).library;
 assert.deepEqual(saved.photos[0]?.face?.pupils,pupils);
 assert.deepEqual(saved.photos[0]?.history[1]?.edit.eyes,eyes);
 assert.deepEqual(saved.recipes[0]?.edit.eyes,eyes);
 const pasted=pastePhotoEdit(before,scaleRecipe(edit,50));
 assert.equal(pasted.face,before.face);
 assert.deepEqual(pasted.edit.eyes,{...eyes,lens:40,whites:25,sharpness:20,brightness:17.5,catchlight:10});
 assert.equal(decodeEyes({color:'invalid',lens:100}),undefined);
 assert.deepEqual(decodeEyes({brightness:150,whites:-10,sharpness:'yes'}),{...neutralEyes,brightness:100});
 assert.equal(decodeFace({...frontalFace,pupils:[[.4,.42],[1,'bad']]})?.pupils,undefined);
 const blur={id:'a',type:'gaussian-blur' as const,amount:50,intensity:100,enabled:true};
 assert.ok(fitsSpatialBudget([blur],40));
 const blurs=Array.from({length:6},(_,i)=>({...blur,id:String(i)}));
 assert.ok(fitsSpatialBudget(blurs));
 assert.ok(!fitsSpatialBudget(blurs,40));
});

test('version 5 captures stay unsigned and version 6 keeps signature choice separate from edits',()=>{
 const cameraLook={profile:'field',seed:123,exposure:0,temperature:0} as const;
 const p={...photo('signed'),cameraLook};
 const legacy=JSON.stringify({...blank,version:5,photos:[p]});
 const previous=decodeLibrary(legacy,newRoot).library.photos[0];
 assert.equal(previous.cameraLook?.signature,undefined);
 const signed={...p,cameraLook:{...cameraLook,signature:true}};
 const saved=decodeLibrary(encodeLibrary({...blank,photos:[signed]}),newRoot).library.photos[0];
 assert.equal(saved.cameraLook?.signature,true);
 assert.deepEqual(saved.edit,previous.edit);
 assert.deepEqual(saved.history,previous.history);
 const malformed=JSON.stringify({...blank,version:6,photos:[{...p,cameraLook:{...cameraLook,signature:'yes'}}]});
 assert.equal(decodeLibrary(malformed,newRoot).library.photos[0].cameraLook?.signature,undefined);
});

test('version 6 preserves per-photo signatures until a default is chosen',()=>{
 const old=decodeLibrary(JSON.stringify({...blank,version:6}),newRoot).library;
 assert.equal(old.settings.signature,undefined);
 for(const signature of [true,false,undefined,'invalid']){
  const settings={...old.settings,signature};
  const raw=typeof signature==='string'?JSON.stringify({...old,settings}):encodeLibrary({...old,settings:{...old.settings,signature}});
  assert.equal(decodeLibrary(raw,newRoot).library.settings.signature,typeof signature==='boolean'?signature:undefined);
 }
});

test('version seven photos keep their date and new film and stamp options survive a library reload',()=>{
 const old=photo('film');
 old.edit.stamp={text:'',date:'2026-12-22',position:'Bottom right',light:true};
 const db=decodeLibrary(JSON.stringify({...blank,version:7,photos:[old]}),newRoot).library;
 assert.equal(db.photos[0].edit.stamp?.date,'2026-12-22');
 db.photos[0].cameraLook={profile:'ccd',film:'Digi 2003',flashTone:'Flash vintage',fish:true,seed:1,temperature:0,exposure:0,crop:'4:5'};
 db.photos[0].edit.stamp={...old.edit.stamp,ink:'Amber',font:'Italic',format:'DD.MM.YY'};
 const saved=decodeLibrary(encodeLibrary(db),newRoot).library.photos[0];
 assert.deepEqual(saved.cameraLook,db.photos[0].cameraLook);
 assert.deepEqual(saved.edit.stamp,db.photos[0].edit.stamp);
});

test('v8 edits migrate without control points, v9 preserves them in history and never pastes locations',()=>{
 const legacy=decodeLibrary(JSON.stringify({...blank,version:8,photos:[photo('a')]}),newRoot).library;
 assert.equal(legacy.photos[0].edit.points,undefined);
 const point={x:.5,y:.3,radius:.25,temperature:40,exposure:55,saturation:-30,contrast:25};
 const edit={...freshEdit(),points:[point]};
 const saved=decodeLibrary(encodeLibrary({...blank,photos:[photo('a',edit)]}),newRoot).library.photos[0];
 assert.deepEqual(saved.edit.points,[point]);
 assert.deepEqual(saved.history[1].edit.points,[point]);
 assert.equal(pastePhotoEdit(legacy.photos[0],edit).edit.points,undefined);
 assert.deepEqual(pastePhotoEdit(saved,freshEdit()).edit.points,[point]);
 const bad=decodeEdit({...edit,points:[null,{},...Array(12).fill({...point,radius:0,x:4,exposure:450})]});
 assert.ok(bad?.points&&bad.points.length<=6);
 assert.deepEqual(bad.points[0],{...point,radius:.03,x:1,exposure:100});
});

test('version 10 libraries load whole without capture dates, which version 11 validates and keeps',()=>{
 const taken=Date.UTC(2019,6,14,16);
 const saved=JSON.parse(encodeLibrary({...blank,onboarded:true,photos:[photo('a'),photo('b')]}));
 const old=decodeLibrary(JSON.stringify({...saved,version:10}),newRoot);
 assert.equal(old.dropped,0);
 assert.deepEqual(old.library.photos.map(item=>[item.id,item.created,'takenAt' in item]),[['a',1,false],['b',1,false]]);
 const dated={...old.library,photos:[{...old.library.photos[0]!,takenAt:taken},{...old.library.photos[1]!,takenAt:null}]};
 const raw=encodeLibrary(dated);
 assert.equal(JSON.parse(raw).version,libraryVersion);
 assert.deepEqual(decodeLibrary(raw,newRoot).library.photos,dated.photos);
 for(const takenAt of ['2019',1e30,Date.UTC(2100,0,2),{}]){
  const damaged=decodeLibrary(JSON.stringify({...blank,version:11,photos:[{...photo('a'),takenAt}]}),newRoot);
  assert.equal(damaged.dropped,0);
  assert.equal('takenAt' in damaged.library.photos[0]!,false);
 }
});

test('version 12 keeps its export settings and version 13 adds HEIF and HDR',()=>{
 const settings={...blank.settings,format:'PNG',quality:80};
 const old=decodeLibrary(JSON.stringify({...blank,version:12,settings}),newRoot);
 assert.equal(old.dropped,0);
 assert.deepEqual(old.library.settings,settings);
 const saved=decodeLibrary(encodeLibrary({...blank,settings:{...blank.settings,format:'HEIF',keepHdr:true}}),newRoot).library.settings;
 assert.equal(saved.format,'HEIF');
 assert.equal(saved.keepHdr,true);
 const damaged=decodeLibrary(JSON.stringify({...blank,settings:{...settings,format:'AVIF',keepHdr:'yes'}}),newRoot).library.settings;
 assert.equal(damaged.format,'JPEG');
 assert.equal(damaged.keepHdr,undefined);
});

test('version 16 cameras keep their original lens',async()=>{
 const {cameraEdit}=await import('../src/camera/analog-camera');
 const original=cameraEdit({profile:'field',seed:50,exposure:0,temperature:0,fish:true});
 const old=decodeLibrary(JSON.stringify({...blank,version:16,photos:[photo('old',original)]}),newRoot);
 assert.deepEqual(old.library.photos[0]?.edit.layers,original.layers);
});
