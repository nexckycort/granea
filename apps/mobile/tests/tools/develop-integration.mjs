// The queue of the camera with its real files, import and library changes. Only decoding and the gallery are simulated.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {freshEdit} from '../../src/editor/model';
import {failure,folders,home,inFolder,pixels,realFileSystem,shoot,until} from '../fixtures/real-files.mjs';

mock.module('expo-file-system',()=>realFileSystem);
let imports=0,decoding=0,most=0,broken,during;
mock.module('../../src/library/storage',()=>({
 load:()=>assert.fail('the queue never reads the library file'),
 importOne:async asset=>{
  most=Math.max(most,++decoding);
  try{
   await during?.(asset);
   if(broken?.(asset))throw new Error('cannot decode');
   const id='photo-'+imports++,uri=path.join(home,id+'.jpg');
   fs.copyFileSync(asset.uri,uri);
   return {...asset,id,uri,preview:uri,created:999,edit:freshEdit(),history:[]};
  }finally{decoding--;}
 },
}));
const copies=[],messages=[];
let gallery;
mock.module('../../src/components/ui/dialog',()=>({showDialog:(...args)=>messages.push(args)}));
mock.module('../../src/lib/gallery',()=>({addToGallery:async uri=>{await gallery?.();copies.push('original '+pixels(uri));}}));
mock.module('../../src/lib/permissions',()=>({requireGallery:async()=>{},failureActions:()=>[]}));
mock.module('../../src/export/export-batch',()=>({exportBatch:async({photos:[photo]})=>{await gallery?.();copies.push('developed '+pixels(photo.uri));}}));
mock.module('../../src/export/export-plan',()=>({photoExportPlan(){}}));

const {createDeveloper}=await import('../../src/camera/develop-runner.ts');
const {createDarkroom}=await import('../../src/camera/darkroom-queue.ts');
const {queueNegative}=await import('../../src/camera/pending-rolls.ts');
const {savedPhotos}=await import('../../src/library/saved-photos.ts');
const {decodeCameraPreferences}=await import('../../src/camera/analog-camera.ts');
const {developing,undeveloped}=await import('../../src/camera/develop-queue.ts');

const blank=()=>({photos:[],albums:[],settings:{size:'Original'}});
let db=blank(),developer;
/** What the provider does, with a library that reaches the disk only through `save`. */
function launch(){
 let current;
 const setDB=update=>{db=update(db);queueMicrotask(()=>current===developer&&current.check());};
 current=createDeveloper(createDarkroom(()=>({db,setDB,t:(key,values)=>key+(values?.error??'')})));
 developer=current;
 savedPhotos.subscribe(()=>current===developer&&current.check());
 current.wake();
 return current.find();
}
const save=()=>savedPhotos.publish(db.photos);
const press=(name,prefs={},created=Date.now(),frames=1)=>developer.keep(async()=>({
 id:await queueNegative(Array.from({length:frames},(_,index)=>shoot(frames>1?name+index:name)),{prefs:decodeCameraPreferences(prefs),seed:7,created}),frames,
}));
const idle=()=>until(()=>!developing(developer.queue()));
const taken=()=>db.photos.map(photo=>pixels(photo.uri));
await launch();

// Every press keeps its own moment, look and roll, whatever is chosen before it is developed.
const roll={id:'roll-1',size:24,used:3};
await Promise.all([press('a',{profile:'silver',roll},1000),press('b',{profile:'toy',exposure:20},2000),press('c',{drive:'Ráfaga ×3'},3000,3)]);
assert.equal(folders().length,3);
await idle();
assert.equal(most,1);
assert.deepEqual(taken(),['c0','c1','c2','b','a']);
const [,,,b,a]=db.photos;
assert.deepEqual([a.created,a.takenAt,a.cameraLook.profile,a.albumId],[1000,1000,'silver','roll-1']);
assert.deepEqual([b.created,b.cameraLook.profile,b.cameraLook.exposure,b.albumId],[2000,'toy',20,undefined]);
assert.deepEqual(db.albums.map(album=>album.id),['roll-1']);
// The negatives stay until the library is saved, and a deleted photo does not come back.
assert.equal(folders().length,3);
db={...db,photos:db.photos.filter(photo=>photo.id!==b.id)};
developer.check();
assert.equal(folders().length,2);
save();
assert.equal(folders().length,0);

// The app closes at each step of a photo. The next launch ends with exactly one of each.
async function kill(prepare){
 db=blank();save();
 const saved=db;
 await prepare();
 db=saved;
}
const never=new Promise(()=>{});
await kill(async()=>{during=()=>never;await press('d',{},4000);await press('e',{},5000);});
during=undefined;decoding=0;
await launch();
await idle();
assert.deepEqual(taken(),['e','d']);
save();
assert.equal(folders().length,0);
await kill(async()=>{await press('f',{},6000);await idle();});
assert.equal(folders().length,1);
await launch();
await idle();
assert.deepEqual(taken(),['f']);
save();
// Saved, but closed before the negative was deleted.
await kill(async()=>{await press('g',{},7000);await idle();});
const [left]=folders();
const [photoId]=JSON.parse(fs.readFileSync(inFolder(left,'developed.json'),'utf8'));
db={...blank(),photos:[{id:photoId,created:7000,uri:path.join(home,photoId+'.jpg')}]};
await launch();
await idle();
assert.deepEqual([db.photos.length,folders().length],[1,1]);
save();
assert.equal(folders().length,0);

// Copies for the gallery go on where they stopped.
await kill(async()=>{});
const both={keepOriginal:true,keepDeveloped:true};
let turns=0;
gallery=()=>++turns===2?never:undefined;
await press('h',both,8000);
await until(()=>turns===2);
save();
assert.deepEqual([copies,folders().length],[['original h'],1]);
gallery=undefined;
await launch();
await idle();
assert.deepEqual([copies,taken(),folders().length],[['original h','developed h'],['h'],0]);
// A copy that fails is told once for the whole queue, and never tried again.
gallery=()=>{throw new Error('no space');};
await press('i',both,9000);
await press('j',both,9001);
await idle();
await until(()=>messages.length);
assert.equal(messages.length,1);
save();
assert.equal(folders().length,0);
gallery=undefined;

// A photo that cannot be read keeps its negative and its place among the others.
broken=asset=>pixels(asset.uri)==='bad';
await press('bad',{},10000);
await press('k',{},11000);
await idle();
save();
assert.deepEqual([undeveloped(developer.queue()),folders().length,taken()[0]],[1,1,'k']);
broken=undefined;
developer.retry();
await idle();
save();
assert.deepEqual([taken().slice(0,2),folders().length],[['k','bad'],0]);

// After closing the app three times, a photo waits for the user instead of doing it again.
await kill(async()=>{during=()=>never;await press('heavy',{},12000);await until(()=>decoding);});
for(let launches=0;launches<2;launches++){decoding=0;await launch();await until(()=>decoding);}
decoding=0;
during=undefined;
await launch();
assert.deepEqual([undeveloped(developer.queue()),developing(developer.queue())],[1,0]);
developer.retry();
await idle();
save();
assert.deepEqual([taken(),folders().length],[['heavy'],0]);

// A backup made before a photo was developed, and merged later, does not add it twice.
const again=await queueNegative([shoot('heavy')],{prefs:decodeCameraPreferences(both),seed:7,created:12000});
const before=copies.length;
await developer.find();
await idle();
assert.deepEqual([db.photos.length,copies.length,folders().includes(again)],[1,before,false]);

// Damaged settings lose the look and never the photo. A folder without photos is only cleaned.
const damaged=await queueNegative([shoot('damaged')],{prefs:decodeCameraPreferences({profile:'toy'}),seed:7,created:13000});
fs.writeFileSync(inFolder(damaged,'shot.json'),'{broken');
fs.mkdirSync(inFolder('queue.empty',''));
fs.writeFileSync(inFolder('queue.empty','shot.json'),'{}');
await developer.find();
await idle();
save();
assert.deepEqual([taken()[0],folders().length],['damaged',0]);

// A full disk while storing keeps the frames that made it.
failure.move=target=>target.name.startsWith('1.');
await assert.rejects(press('pair',{drive:'Medio fotograma ×2'},Date.now(),2));
failure.move=undefined;
await until(()=>taken()[0]==='pair0');
assert.equal(db.photos[0].edit.composition,undefined);
process.exit(0);
