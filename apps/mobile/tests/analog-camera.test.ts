import assert from 'node:assert/strict';
import {expect,test} from 'bun:test';
import {cameraEdit,cameras,decodeCameraPreferences,decodeShotPreferences,makeNegative} from '../src/camera/analog-camera';
import {tropicalLooks} from '../src/editor/tropical-looks';
import {travelLooks} from '../src/editor/travel-looks';
import {effective,freshEdit,type Photo} from '../src/editor/model';

test('virtual camera profiles produce distinct edits and deterministic variations',()=>{
 const looks=cameras.map(({id:profile})=>cameraEdit({profile,seed:100,exposure:0,temperature:0}));
 assert.equal(new Set(looks.map(look=>JSON.stringify(look))).size,cameras.length);
 const dial={profile:'field',seed:100,exposure:5,temperature:10} as const;
 assert.deepEqual(cameraEdit(dial),cameraEdit({...dial}));
 assert.notDeepEqual(cameraEdit(dial),cameraEdit({...dial,seed:99}));
});

test('a saved negative retains the source and can reconstruct the camera edit',()=>{
 const edit=freshEdit();
 const photo:Photo={id:'capture-1',uri:'original.jpg',preview:'preview.jpg',name:'Capture',width:4032,height:3024,created:0,favorite:false,edit,history:[{name:'Original',edit,time:0}]};
 const negative=makeNegative(photo,{profile:'instant',exposure:4,temperature:-8,seed:1742});
 const restored:Photo=JSON.parse(JSON.stringify(negative));
 assert.equal(restored.uri,photo.uri);
 assert.deepEqual(restored.history[0].edit,edit);
 assert.ok(restored.cameraLook);
 assert.equal(restored.cameraLook.seed,1742);
 assert.deepEqual(cameraEdit(restored.cameraLook),restored.edit);
});

test('a capture format overrides the profile crop and survives reopening',()=>{
 const edit=freshEdit();
 const photo:Photo={id:'capture-2',uri:'original.jpg',preview:'preview.jpg',name:'Capture',width:3024,height:4032,created:0,favorite:false,edit,history:[{name:'Original',edit,time:0}]};
 const story=makeNegative(photo,{profile:'field',exposure:0,temperature:0,crop:'9:16'});
 assert.equal(story.edit.crop,'9:16');
 const restored:Photo=JSON.parse(JSON.stringify(story));
 assert.ok(restored.cameraLook);
 assert.equal(cameraEdit(restored.cameraLook).crop,'9:16');
 assert.equal(makeNegative(photo,{profile:'field',exposure:0,temperature:0}).edit.crop,'3:2');
 assert.equal(cameraEdit({profile:'square',seed:1,exposure:0,temperature:0,crop:'2:1' as never}).crop,'1:1');
});

test('each camera survives selection and favorites with a distinct recipe',()=>{
 const recipes=new Set<string>();
 for(const {id,tip} of cameras){
  const saved=decodeCameraPreferences({profile:id,favorites:[id]});
  assert.equal(saved.profile,id);
  assert.deepEqual(saved.favorites,[id]);
  assert.ok(tip.trim());
  const edit=cameraEdit({profile:id,seed:50,exposure:0,temperature:0});
  if(id==='G8'||id==='C8'||id==='C7'||id==='G4'||id==='G6'||id==='L9'){
   const full=effective({...freshEdit(),filter:id,intensity:100});
   assert.deepEqual(edit,{...full,filter:'Original',intensity:80,crop:'3:2',layers:[]});
   recipes.add(JSON.stringify(edit.curves));
   continue;
  }
  assert.ok(edit.layers && edit.layers.length>0);
  recipes.add(JSON.stringify(edit.layers.map(({type,amount})=>[type,amount])));
 }
 assert.equal(recipes.size,cameras.length);
});

test('optional film texture and local date are editable and leave the source unchanged',()=>{
 const edit=freshEdit();
 const photo:Photo={id:'night',uri:'night.jpg',preview:'small.jpg',name:'Night',width:800,height:600,created:new Date(2026,11,22,23,59).getTime(),favorite:false,edit,history:[]};
 const look={profile:'field',exposure:0,temperature:0} as const;
 const options={...look,dateStamp:true,surprise:true};
 const result=makeNegative(photo,options);
 assert.equal(result.edit.stamp?.date,'2026-12-22');
 assert.deepEqual(result.edit,makeNegative(photo,options).edit);
 assert.equal(result.edit.layers?.length,4);
 assert.equal(makeNegative(photo,look).edit.stamp,undefined);
 assert.equal(photo.edit.stamp,undefined);
 assert.equal(result.cameraLook&&'surprise' in result.cameraLook,false);
});

test('each camera has a unique finder and hiding guides stays out of the edit',async()=>{
 const {finders}=await import('../src/camera/finder');
 assert.equal(new Set(cameras.map(camera=>finders[camera.id].code)).size,cameras.length);
 const visible=decodeCameraPreferences({profile:'tape',guideOff:'true'});
 const hidden=decodeCameraPreferences({profile:'tape',guideOff:true});
 assert.equal(visible.guideOff,false);
 assert.equal(hidden.guideOff,true);
 assert.deepEqual(cameraEdit({...visible,seed:1}),cameraEdit({...hidden,seed:1}));
});

test('roll limits reject partial bursts and invalid preferences fall back safely',async()=>{
 const {shots}=await import('../src/camera/film');
 const prefs=decodeShotPreferences({drive:'Ráfaga ×6',roll:{id:'roll-1',size:24,used:18}});
 assert.equal(shots(prefs),6);
 assert.equal(shots({...prefs,roll:{id:'roll-2',size:36,used:31}}),0);
 assert.equal(shots({drive:'Movimiento ×2'}),2);
 assert.equal(shots({drive:'Medio fotograma ×2'}),2);
 assert.equal(shots({drive:'Medio fotograma ×2',roll:{id:'roll',size:24,used:23}}),0);
 assert.equal(shots({drive:'Ráfaga ×3'}),3);
 assert.equal(shots(decodeCameraPreferences({drive:77,roll:{size:2}})),1);
});

test('film combinations are deterministic on every body and leave the lens last',async()=>{
 const {stocks,flashes}=await import('../src/camera/film');
 for(const {id:profile} of cameras)for(const film of stocks)for(const flashTone of flashes){
  const look={profile,film,flashTone,fish:true,seed:42,exposure:0,temperature:0};
  const edit=cameraEdit(look);
  assert.equal(edit.layers?.at(-1)?.type,'fisheye');
  assert.deepEqual(cameraEdit(look),edit);
 }
});

test('the date stamp uses the day the photo was taken, not the day it was imported',()=>{
 const imported=new Date(2026,11,23,12).getTime(),taken=new Date(2026,6,4,12).getTime();
 const base={id:'old',uri:'a.jpg',preview:'p.jpg',name:'a',width:10,height:10,created:imported,favorite:false,edit:freshEdit(),history:[]};
 const look={profile:'instant' as const,exposure:0,temperature:0,seed:1,dateStamp:true};
 expect(makeNegative({...base,takenAt:taken},look).edit.stamp?.date).toBe('2026-07-04');
 expect(makeNegative({...base,takenAt:null},look).edit.stamp?.date).toBe('2026-12-23');
});

test('camera preferences keep valid film favorites separately from camera profiles',()=>{
 const saved=decodeCameraPreferences({favoriteFilms:['Piel 400','Piel 400',null,42,'field','Sol 100'],favorites:['field']});
 assert.deepEqual(saved.favoriteFilms,['Sol 100','Piel 400']);
 assert.deepEqual(saved.favorites,['field']);
 assert.deepEqual(decodeCameraPreferences(JSON.parse(JSON.stringify(saved))).favoriteFilms,saved.favoriteFilms);
 assert.equal(decodeCameraPreferences({favoriteFilms:'Piel 400'}).favoriteFilms,undefined);
});

test('built-in filters reproduce the original camera and film combinations',()=>{
 for(const [profile,base,film] of [['portrait','field','Piel 400'],['landscape','wide','Guacamaya 50'],['night','disposable','Neón 800'],['street','silver','Carbón 400']] as const){
  const look={seed:81,exposure:0,temperature:0};
  const original=cameraEdit({...look,profile:base,film});
  const current=cameraEdit({...look,profile});
  expect(current).toEqual({...original,layers:original.layers?.map(layer=>({...layer,id:layer.id.replace(base,profile)}))});
  expect(cameraEdit({...look,profile,film:'Bruma 400'}).layers?.filter(layer=>layer.type==='film-stock').map(layer=>layer.film)).toEqual(['Bruma 400',film]);
 }
});

test('glow survives reopening even without a simulated film',()=>{
 for(const film of ['Original','Sol 100','Neón 800']){
  const prefs=decodeCameraPreferences({profile:'field',film,halation:39});
  expect(cameraEdit({...prefs,seed:50}).layers?.filter(layer=>layer.type==='film-halation')).toMatchObject([{amount:39}]);
 }
});

test('Tropical and travel cameras keep editor colors and use the adjustable camera grain',()=>{
 for(const {id,values} of [...tropicalLooks,...travelLooks]){
  const profile=cameras.find(camera=>'preset' in camera&&camera.preset===id)!.id;
  const look={profile,seed:50,exposure:0,temperature:0};
  const edit=cameraEdit(look);
  const preset=effective({...freshEdit(),filter:id,intensity:100});
  expect(edit).toEqual({...preset,filter:'Original',intensity:80,grain:0,crop:'3:2',layers:edit.layers});
  expect(edit.layers).toMatchObject([{type:'organic-grain',amount:values.grain}]);
  expect(cameraEdit({...look,grain:0}).layers).toEqual([]);
 }
});

test('quick shooting cycles through burst sizes and restores single shot',async()=>{
 const {nextDrive,shots}=await import('../src/camera/film');
 let prefs=decodeCameraPreferences({drive:'Ráfaga ×6'});
 assert.equal(shots(prefs),1);
 for(const count of [5,10,20,1]){
  prefs=decodeCameraPreferences({...prefs,drive:nextDrive(prefs.drive)});
  assert.equal(shots(prefs),count);
  assert.equal(shots(decodeShotPreferences(prefs)),count);
 }
});
