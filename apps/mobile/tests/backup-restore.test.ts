import {afterEach,beforeEach,expect,spyOn,test} from 'bun:test';
import {readFileSync,rmSync} from 'node:fs';
import {draft} from '../src/creative/project-codec.ts';
import {freshEdit,type Photo} from '../src/editor/model.ts';
import {blank,encodeLibrary,referencedFiles,type Library} from '../src/library/library-codec.ts';
import {depthOf} from '../src/lens/depth.ts';
import {newLens} from '../src/lens/lens.ts';
import {foundArea,newMask} from '../src/masks/mask-model.ts';
import {encodeNegative} from '../src/raw/raw-model.ts';
import {Cancelled} from '../src/backup/errors.ts';
import {Crash,Phone,type Archive} from './fixtures/backup-device.ts';

const phones:Phone[]=[];
const newPhone=()=>{const phone=new Phone();phones.push(phone);return phone;};
let quiet:ReturnType<typeof spyOn>;
beforeEach(()=>{quiet=spyOn(console,'warn').mockImplementation(()=>{});});
afterEach(()=>{quiet.mockRestore();for(const phone of phones.splice(0))phone.dispose();});

const project=(phone:Phone,id:string,photo:Photo,name='Cartel')=>phone.put('granea-projects/'+id+'.json',JSON.stringify({
 ...draft({photo,format:'4:5',horizontal:8,vertical:12,paper:'#ffffff',layers:[]} as Parameters<typeof draft>[0],name),updated:5}));
function negative(phone:Phone,id:string){
 phone.put('granea-raw/files/granea-raw-'+id+'.dng','sensor '+id);
 phone.put('granea-raw/photos/'+id+'.json',encodeNegative({file:'granea-raw-'+id+'.dng',name:'IMG.DNG',settings:{exposure:1}}));
}
/** A phone that uses every kind of data Granea keeps. */
async function full(){
 const phone=newPhone();
 const second=phone.photo('second');
 rmSync(phone.path('granea-photos/second-thumb.jpg'));
 phone.put('granea-photos/masks/face.png','face area');
 const subject=newMask('subject',foundArea('Sujeto',phone.root+'granea-photos/masks/face.png'));
 const a=phone.photo('a',[{exposure:5,masks:[subject]}],{albumId:'trip',favorite:true,created:30});
 const {uri,preview}=second;
 const framing={x:0,y:0,zoom:1,rotation:0};
 const b=phone.photo('b',[{composition:{kind:'double-exposure',source:{uri,preview,width:40,height:30},first:framing,second:framing,blend:'Screen',opacity:50,swapped:false}}],{created:20});
 phone.put('granea-photos/recipes/r.jpg','recipe');
 negative(phone,'a');
 project(phone,'cartel',a);
 phone.put('granea-rolls/roll-1.x/shot.json','{}');
 phone.put('granea-rolls/roll-1.x/0.jpg','undeveloped');
 phone.put('granea-collages/one/data.json',JSON.stringify({photos:['a','b'],background:'granea-collages/one/paper.jpg'}));
 phone.put('granea-collages/one/paper.jpg','paper');
 await phone.save({...blank,onboarded:true,photos:[a,b],albums:[{id:'trip',name:'Viaje'}],settings:{...blank.settings,quality:80},
  recipes:[{id:'r',name:'Mío',description:'',edit:{...freshEdit(),exposure:3},image:phone.root+'granea-photos/recipes/r.jpg'}]});
 return phone;
}
function complete(phone:Phone,library:Library=phone.library){
 for(const path of referencedFiles(library))expect(path+' '+phone.has(path)).toBe(path+' true');
 expect(phone.has('granea-restore')).toBe(false);
}
/** The library as plain data with relative paths, because the order of the properties does not matter. */
const data=(library:Library):unknown=>JSON.parse(encodeLibrary(library));

test('a new phone gets back every kind of data',async()=>{
 const old=await full(),archive=await old.backup();
 for(const mode of ['merge','replace'] as const){
  const phone=newPhone();
  await phone.save({...blank,onboarded:true});
  expect(await phone.restore(archive,mode)).toMatchObject({added:2,lost:0,conflicts:0,dropped:0});
  expect(data(phone.library)).toEqual(data(old.library));
  expect(phone.tree()).toEqual(old.tree());
  expect(phone.preferences).toContain('F400');
  complete(phone,phone.load());
 }
});

test('restoring the same backup twice, or over the library it came from, adds nothing',async()=>{
 const phone=await full(),archive=await phone.backup();
 const before=phone.tree(),library=data(phone.library);
 expect(await phone.restore(archive)).toMatchObject({added:0,updated:0,kept:2,conflicts:0});
 expect(await phone.restore(archive)).toMatchObject({added:0,kept:2});
 expect(data(phone.library)).toEqual(library);
 expect(phone.tree()).toEqual(before);
});

test('merging keeps later edits, catches up older ones and keeps both when they diverge',async()=>{
 const old=newPhone();
 await old.save({...blank,photos:[old.photo('later',[{exposure:1}]),old.photo('older',[{exposure:1},{exposure:2}]),old.photo('apart',[{exposure:3}]),old.photo('deleted',[{exposure:4}])]});
 project(old,'p',old.library.photos[2]);
 const archive=await old.backup();
 const phone=newPhone();
 await phone.save({...blank,photos:[phone.photo('later',[{exposure:1},{exposure:9}]),phone.photo('older',[{exposure:1}],{favorite:true}),phone.photo('apart',[{exposure:8}]),phone.photo('mine')]});
 for(const added of [2,0]){
  expect(await phone.restore(archive)).toMatchObject({added,updated:added?1:0,kept:added?1:4,lost:0});
  const exposures=Object.fromEntries(phone.library.photos.map(photo=>[photo.id,photo.edit.exposure]));
  expect(exposures).toEqual({later:9,older:2,apart:8,apartr1:3,deleted:4,mine:0});
  expect(phone.library.photos.find(photo=>photo.id==='older')?.favorite).toBe(true);
  expect(JSON.parse(phone.text('granea-projects/p.json')).photo).toBe('apartr1');
  complete(phone);
 }
});

test('different files with the same name get a new one, also in negatives, projects and collages',async()=>{
 const old=await full(),archive=await old.backup();
 const phone=newPhone();
 await phone.save({...blank,photos:[phone.photo('a',[],{pixels:'other picture'})]});
 phone.put('granea-raw/files/granea-raw-a.dng','other sensor');
 phone.put('granea-raw/photos/a.json',encodeNegative({file:'granea-raw-a.dng',name:'OTHER.DNG',settings:{exposure:0}}));
 const mine=phone.tree();
 for(let round=0;round<2;round++){
  expect(await phone.restore(archive)).toMatchObject({added:round?0:2,conflicts:0});
  expect(phone.tree()).toMatchObject(mine);
  expect(phone.library.photos.map(photo=>photo.id).sort()).toEqual(['a','ar1','b']);
  expect(phone.text('granea-photos/a-1.jpg')).toBe('a');
  expect(JSON.parse(phone.text('granea-raw/photos/a-1.json'))).toMatchObject({file:'granea-raw-a-1.dng',settings:{exposure:1}});
  expect(phone.text('granea-raw/files/granea-raw-a-1.dng')).toBe('sensor a');
  expect(JSON.parse(phone.text('granea-projects/cartel.json')).photo).toBe('ar1');
  expect(JSON.parse(phone.text('granea-collages/one/data.json')).photos).toEqual(['ar1','b']);
  complete(phone);
 }
});

test('the samples of a new installation are not duplicated',async()=>{
 const old=newPhone();
 await old.save({...blank,photos:[old.photo('sample1',[{exposure:7}],{pixels:'coast'}),old.photo('version',[{exposure:2}],{pixels:'coast'})]});
 negative(old,'sample1');
 const archive=await old.backup();
 const phone=newPhone();
 await phone.save({...blank,photos:[phone.photo('sample2',[],{pixels:'coast'}),phone.photo('sample3',[],{pixels:'beach'})]});
 for(let round=0;round<2;round++){
  await phone.restore(archive);
  expect(Object.fromEntries(phone.library.photos.map(photo=>[photo.id,photo.edit.exposure]))).toEqual({sample2:7,sample3:0,version:2});
  expect(phone.has('granea-raw/photos/sample2.json')).toBe(true);
 }
});

test('a file the device lost comes back from the backup',async()=>{
 const phone=await full(),archive=await phone.backup();
 const before=phone.tree();
 for(const path of ['granea-photos/a.jpg','granea-photos/b-thumb.jpg'])await phone.disk().remove([path]);
 expect(await phone.restore(archive)).toMatchObject({added:0,kept:2});
 expect(phone.tree()).toEqual(before);
});

test('replacing removes what the backup does not have, unless damaged data is being kept',async()=>{
 const old=await full(),archive=await old.backup();
 for(const preserved of [false,true]){
  const phone=newPhone();
  await phone.save({...blank,photos:[phone.photo('mine'),phone.photo('a',[],{pixels:'other'})],albums:[{id:'x',name:'Mío'}]});
  project(phone,'mine',phone.library.photos[0]);
  phone.put('granea-collages/one/data.json','{}');
  phone.preserved=preserved;
  expect(await phone.restore(archive,'replace')).toMatchObject({added:2});
  expect(phone.library.photos.map(photo=>photo.id)).toEqual(['a','b']);
  expect(phone.library.albums.map(album=>album.name)).toEqual(['Viaje']);
  expect(phone.has('granea-photos/mine.jpg')).toBe(preserved);
  expect(phone.has('granea-projects/mine.json')).toBe(preserved);
  expect(JSON.parse(phone.text('granea-collages/one/data.json')).photos).toEqual(['a','b']);
  // The recovery copy must not name files that are gone.
  if(!preserved)expect(phone.text('granea-library/backup.json')).toBe(phone.text('granea-library/library.json'));
  complete(phone,phone.load());
 }
});

test('replacing refuses a backup with damaged records',async()=>{
 const phone=await full(),archive=await phone.backup();
 const saved=JSON.parse(archive.get('library.json')!.toString()) as {photos:unknown[]};
 saved.photos[1]={id:'b'};
 patch(archive,{'library.json':JSON.stringify(saved)});
 const before=phone.tree();
 expect(await failure(phone.restore(archive,'replace'))).toContain('Combínala');
 expect(phone.tree()).toEqual(before);
 expect(await phone.restore(archive)).toMatchObject({dropped:1,kept:1});
});

/** Edits a backup the way an attacker would, keeping the manifest consistent. */
function patch(archive:Archive,files:Record<string,string>){
 for(const [path,text] of Object.entries(files))archive.set(path,Buffer.from(text));
 const manifest=JSON.parse(archive.get('manifest.json')!.toString()) as {files:[string,number][];bytes:number};
 manifest.files=[...archive].filter(([path])=>path!=='manifest.json').map(([path,data])=>[path,data.length]);
 manifest.bytes=manifest.files.reduce((sum,[,size])=>sum+size,0);
 archive.set('manifest.json',Buffer.from(JSON.stringify(manifest)));
}
const failure=(work:Promise<unknown>)=>work.then(()=>'',(error:unknown)=>String(error));

test('a restored library can only name photo files inside its folder',async()=>{
 const phone=newPhone();
 await phone.save({...blank,photos:[phone.photo('mine')]});
 const other=newPhone();
 await other.save({...blank,photos:[other.photo('evil'),other.photo('lost')]});
 const archive=await other.backup();
 const library=JSON.parse(archive.get('library.json')!.toString()) as {photos:Record<string,unknown>[]};
 Object.assign(library.photos[0],{preview:'file:///data/data/other.app/secret.jpg',thumb:'granea-photos/../../secret.jpg'});
 Object.assign(library.photos[1],{uri:'granea-photos/../granea-library/library.json',preview:'content://contacts'});
 patch(archive,{'library.json':JSON.stringify(library),'granea-raw/photos/evil.json':'{"version":1,"file":"../../granea-library/library.json"}','granea-projects/evil.json':'{"version":1}'});
 expect(await phone.restore(archive)).toMatchObject({added:1,lost:1,conflicts:1});
 const evil=phone.library.photos.find(photo=>photo.id==='evil')!;
 expect(evil.preview).toBe(phone.root+'granea-photos/missing.jpg');
 expect(evil.thumb).toBeUndefined();
 expect(Object.keys(phone.tree()).sort()).toEqual(['granea-photos/evil.jpg','granea-photos/mine-preview.jpg','granea-photos/mine-thumb.jpg','granea-photos/mine.jpg']);
});

test('a library that cannot be saved leaves the phone as it was, and nothing saves it later',async()=>{
 for(const mode of ['merge','replace'] as const){
  const old=await full(),archive=await old.backup();
  const phone=newPhone();
  await phone.save({...blank,onboarded:true,photos:[phone.photo('mine')]});
  const before=phone.tree(),library=phone.library;
  phone.storeFails=true;
  expect(await failure(phone.restore(archive,mode))).toContain('No se pudieron guardar');
  expect(phone.library).toBe(library);
  expect(phone.tree()).toEqual(before);
  expect(data(phone.load())).toEqual(data(library));
 }
});

test('presses that were still developing come back once, and know their photos under the ids of this phone',async()=>{
 const old=newPhone();
 const developed=old.photo('a');
 old.put('granea-rolls/queue.new/shot.json','{}');
 old.put('granea-rolls/queue.new/0.jpg','negative');
 old.put('granea-rolls/queue.done/shot.json','{}');
 old.put('granea-rolls/queue.done/0.jpg','negative a');
 old.put('granea-rolls/queue.done/developed.json','["a"]');
 old.put('granea-rolls/queue.done/copies.json','{"original":["a"],"developed":[],"finished":false}');
 await old.save({...blank,onboarded:true,photos:[developed]});
 const archive=await old.backup();
 for(const mode of ['merge','replace'] as const){
  const phone=newPhone();
  // This phone already has another photo with the same id.
  await phone.save({...blank,onboarded:true,photos:[phone.photo('a',[{exposure:9}],{pixels:'other'})]});
  phone.put('granea-rolls/queue.mine/0.jpg','mine');
  for(let times=0;times<2;times++)await phone.restore(archive,mode);
  expect(phone.has('granea-rolls/queue.new/0.jpg')).toBe(true);
  expect(phone.has('granea-rolls/queue.mine/0.jpg')).toBe(mode==='merge');
  const ids=new Set(phone.library.photos.map(photo=>photo.id));
  expect(ids.size).toBe(mode==='merge'?2:1);
  const [id]=JSON.parse(readFileSync(phone.path('granea-rolls/queue.done/developed.json'),'utf8')) as string[];
  expect(ids.has(id!)).toBe(true);
  if(mode==='merge')expect(id).not.toBe('a');
  expect(JSON.parse(readFileSync(phone.path('granea-rolls/queue.done/copies.json'),'utf8'))).toMatchObject({original:[id]});
 }
});

test('cancelling before the files move leaves nothing behind',async()=>{
 const archive=await (await full()).backup();
 const phone=newPhone();
 await phone.save({...blank,photos:[phone.photo('mine')]});
 const before=phone.tree();
 for(let limit=1;limit<4;limit++){
  let checks=0;
  expect(await failure(phone.restore(archive,'merge',()=>{if(++checks===limit)throw new Cancelled();}))).not.toBe('');
  expect(phone.tree()).toEqual(before);
 }
});

/** The phone before a restore, with data that collides with the backup in every folder. */
async function used(){
 const phone=newPhone();
 const mine=phone.photo('mine',[{exposure:1}]),a=phone.photo('a',[{exposure:6}],{pixels:'other'});
 await phone.save({...blank,onboarded:true,photos:[mine,a]});
 negative(phone,'mine');
 project(phone,'cartel',mine,'Otro');
 phone.put('granea-rolls/roll-2.y/0.jpg','mine undeveloped');
 phone.put('granea-collages/one/data.json','{"photos":["mine"]}');
 return phone;
}

for(const mode of ['merge','replace'] as const)test(`a process killed at any point of a ${mode} leaves a complete library`,async()=>{
 const archive=await (await full()).backup();
 const reference=await used();
 const untouched=reference.tree(),oldLibrary=data(reference.library);
 const writes=reference.changes;
 await reference.restore(archive,mode);
 const restored=reference.tree(),newLibrary=data(reference.library),total=reference.changes-writes;
 expect(total).toBeGreaterThan(30);
 const outcomes=new Set<string>();
 for(let point=0;point<total;point++){
  const phone=await used();
  phone.crashAfter=phone.changes+point;
  const error=await phone.restore(archive,mode).then(()=>null,(reason:unknown)=>reason instanceof Error?reason:new Error('unknown'));
  // Once the library is saved, a restore succeeds even if its cleanup is cut short.
  if(error)expect(error instanceof Crash||error.message.includes('No se pudieron guardar')).toBe(true);
  // The next launch can be killed as well.
  for(const limit of [0,1,3])await phone.restart(limit).then(relaunch=>{outcomes.add(relaunch.outcome);},()=>{});
  const {phone:next,outcome}=await phone.restart();
  outcomes.add(outcome);
  const saved=Bun.deepEquals(data(next.library),newLibrary);
  if(!saved)expect(data(next.library)).toEqual(oldLibrary);
  expect(next.tree()).toEqual(saved?restored:untouched);
  complete(next);
  phone.dispose();
 }
 expect([...outcomes].sort()).toEqual(['finished','nothing','undone']);
},60_000);

test('a detected mask keeps its area when another file already has its name',async()=>{
 const archive=await (await full()).backup();
 const phone=newPhone();
 phone.put('granea-photos/masks/face.png','another area');
 await phone.save({...blank,onboarded:true});
 await phone.restore(archive);
 const area=phone.library.photos.find(photo=>photo.id==='a')?.edit.masks?.[0]?.area;
 const raster=area&&'raster' in area?area.raster:'';
 expect(raster).toEndWith('granea-photos/masks/face-1.png');
 complete(phone,phone.load());
 // Reading it back goes through the codec, which drops masks whose file is somewhere unexpected.
 expect(phone.load().photos.find(photo=>photo.id==='a')?.edit.masks).toHaveLength(1);
});

test('a measured depth follows its photo to a new phone, even when its name is taken',async()=>{
 const old=newPhone();
 const a=old.photo('a',[{lens:newLens()}]),lost=old.photo('lost',[{lens:newLens()}]);
 old.put('granea-photos/depth/map.png','depth of a');
 const measured=(photo:Photo,name:string)=>({...photo,depth:{map:old.root+'granea-photos/depth/'+name,source:photo.uri,focus:.6}});
 await old.save({...blank,onboarded:true,photos:[measured(a,'map.png'),measured(lost,'gone.png')]});
 const archive=await old.backup();
 const phone=newPhone();
 phone.put('granea-photos/depth/map.png','another depth');
 phone.put('granea-photos/a.jpg','another photo');
 await phone.save({...blank,onboarded:true});
 await phone.restore(archive);
 const photos=phone.load().photos,found=photos.find(photo=>photo.id==='a')!;
 expect(found.uri).toEndWith('granea-photos/a-1.jpg');
 expect(depthOf(found)?.map).toEndWith('granea-photos/depth/map-1.png');
 expect(depthOf(found)?.focus).toBe(.6);
 // A map the backup lacks is measured again instead of pointing nowhere.
 expect(photos.find(photo=>photo.id==='lost')?.depth).toBeUndefined();
 expect(phone.has('granea-photos/depth/map-1.png')).toBe(true);
});
