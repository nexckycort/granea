import {newMask} from '../src/masks/mask-model';
import {neutralEyes} from '../src/makeup/eye-tools';
import {expect,test} from 'bun:test';
import {cameraEdit,cameras,cameraSeed,makeNegative} from '../src/camera/analog-camera';
import {stocks} from '../src/camera/film';
import {redevelopAlbum,redevelop,startingLook,undevelopedEdit} from '../src/camera/redevelop';
import {decodeEdit} from '../src/editor/edit-codec';
import {addStep,freshEdit,type Edit,type Photo} from '../src/editor/model';
import {translators} from '../src/i18n/copy';
import {darkroomCopy} from '../src/i18n/darkroom-copy';
import {layerPasses} from '../src/layers/layers';
import {blankStamp} from '../src/stamp/photo-stamp';

const photo:Photo={id:'a',uri:'a.jpg',preview:'p.jpg',name:'a',width:1200,height:800,created:0,favorite:false,edit:freshEdit(),history:[]};
const worked:Edit={
 ...freshEdit(),filter:'F400',contrast:40,fade:20,crop:'4:5',rotation:90,flip:true,straighten:3,perspective:4,
 stamp:{...blankStamp,text:'Cali'},masks:[{...newMask('m',{kind:'Radial',x:.2,y:.3,radius:.4}),exposure:20}],
 layers:[{id:'old',type:'invert',amount:100,intensity:100,enabled:true}],
};

test('every camera and film gives a distinct edit that survives saving',()=>{
 const look=startingLook(photo);
 const looks=new Set<string>();
 for(const {id} of cameras)for(const film of stocks){
  const edit=redevelop(photo.edit,look,id,film,100);
  const {exposure,temperature,layers}=cameraEdit({...look,profile:id,film});
  expect({exposure:edit.exposure,temperature:edit.temperature,layers:edit.layers}).toEqual({exposure,temperature,layers});
  expect(decodeEdit(JSON.parse(JSON.stringify(edit)))?.layers).toEqual(edit.layers);
  looks.add(JSON.stringify(edit));
 }
 expect(looks.size).toBe(cameras.length*stocks.length);
});

test('developing replaces the look and keeps framing, masks and captions',()=>{
 const before=structuredClone(worked);
 const edit=redevelop(worked,startingLook(photo),'silver','Original',100);
 const {crop,rotation,flip,straighten,perspective,stamp,masks}=worked;
 expect(edit).toMatchObject({crop,rotation,flip,straighten,perspective,stamp,masks,filter:'Original',contrast:0,fade:0});
 expect(edit.layers?.some(layer=>layer.id==='old')).toBe(false);
 expect(worked).toEqual(before);
});

test('intensity fades from the undeveloped photo to the full look',()=>{
 const look=startingLook(photo);
 const at=(strength:number)=>redevelop(photo.edit,look,'burn','Cine 800',strength);
 const none=at(0),half=at(50),full=at(100);
 expect(none.exposure).toBeCloseTo(0);
 expect(none.temperature).toBeCloseTo(0);
 expect(layerPasses(none.layers??[],100,100)).toEqual([]);
 expect(half.exposure).toBeCloseTo(full.exposure/2);
 expect(half.layers?.map(layer=>layer.intensity)).toEqual(full.layers?.map(layer=>layer.intensity/2));
 // A later filter must not start at zero because of the camera intensity.
 expect(none.intensity).toBe(freshEdit().intensity);
});

test('a captured photo opens with its own camera, film and grain',()=>{
 const shot=makeNegative(photo,{profile:'coast',film:'Sol 100',exposure:10,temperature:-5,fish:true});
 const look=startingLook(shot);
 expect(look).toEqual(shot.cameraLook!);
 expect(redevelop(shot.edit,look,look.profile,look.film??'Original',100)).toEqual(shot.edit);
 expect(startingLook(photo).seed).toBe(cameraSeed(photo.id));
});

test('comparison drops the look and keeps the framing',()=>{
 const {crop,rotation,flip,straighten,perspective}=worked;
 expect(undevelopedEdit(worked)).toEqual({...freshEdit(),crop,rotation,flip,straighten,perspective,composition:undefined});
});

test('saving a development keeps the source file and the previous edits',()=>{
 const edited=addStep(photo,worked,'Luz');
 const next=addStep(edited,redevelop(edited.edit,startingLook(edited),'toy','Plata 320',70),'Cuarto oscuro');
 expect(next.uri).toBe(photo.uri);
 expect(next.history.at(-2)?.edit).toEqual(worked);
 expect(next.history[0]?.edit).toEqual(freshEdit());
});

test('darkroom labels are translated',async()=>{
 const source=await Bun.file(import.meta.dir+'/../src/camera/darkroom.tsx').text();
 const keys=[...source.matchAll(/\bt\('([^']+)'\)/g)].map(match=>match[1]!);
 expect(keys.length).toBeGreaterThan(4);
 const missing=[...keys,'Revelado','Dividido','Cámara','Película'].filter(key=>!Object.hasOwn(darkroomCopy,key)&&translators.en(key)===key);
 expect(missing).toEqual([]);
});

test('album development matches individual previews without transferring the first photo’s optics, seed or crop',()=>{
 const shot=makeNegative({...photo,id:'roll1'},{profile:'ccd',seed:7,exposure:14,temperature:-8,fish:true});
 const imported={...photo,id:'roll2',edit:worked};
 const photos=[shot,imported];
 const before=structuredClone(photos);
 const result=redevelopAlbum(photos,'burn','Plata 320',61);
 expect(result.size).toBe(2);
 for(const p of photos){
  expect(result.get(p)).toEqual(redevelop(p.edit,startingLook(p),'burn','Plata 320',61));
 }
 expect(result.get(shot)?.layers?.at(-1)?.type).toBe('fisheye');
 expect(result.get(imported)?.layers?.at(-1)?.type).not.toBe('fisheye');
 expect(result.get(imported)?.crop).toBe(worked.crop);
 expect(result.get(imported)?.masks).toEqual(worked.masks);
 expect(result.get(imported)?.stamp).toEqual(worked.stamp);
 expect(photos).toEqual(before);
});

test('changing film preserves independent retouching and control points on each photo',()=>{
 const people=[{id:'other',eyes:{...neutralEyes,lens:55}}];
 const points=[{x:.3,y:.45,radius:.1,temperature:0,saturation:0,contrast:0,exposure:22}];
 const look=startingLook(photo);
 const result=redevelop({...worked,people,points},look,look.profile,'Cine 800',100);
 expect(result.people).toEqual(people);
 expect(result.points).toEqual(points);
});
