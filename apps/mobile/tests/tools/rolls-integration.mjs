import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {freshEdit} from '../../src/editor/model';

const home=fs.mkdtempSync(path.join(os.tmpdir(),'granea-rolls-'));
process.on('exit',()=>fs.rmSync(home,{recursive:true,force:true}));
const join=parts=>path.join(...parts.map(part=>typeof part==='string'?part:part.uri));
class Entry{
 constructor(...parts){this.uri=join(parts);}
 get name(){return path.basename(this.uri);}
 get exists(){return fs.existsSync(this.uri);}
 delete(){fs.rmSync(this.uri,{recursive:true});}
}
let failMove;
class File extends Entry{
 async text(){return fs.readFileSync(this.uri,'utf8');}
 async write(value){fs.writeFileSync(this.uri,value);}
 async move(target){
  if(failMove?.(target))throw new Error('disk full');
  fs.renameSync(this.uri,target.uri);this.uri=target.uri;
 }
}
class Directory extends Entry{
 create(){fs.mkdirSync(this.uri,{recursive:true});}
 list(){return fs.readdirSync(this.uri,{withFileTypes:true}).map(item=>new (item.isDirectory()?Directory:File)(this.uri,item.name));}
}
mock.module('expo-file-system',()=>({File,Directory,Paths:{document:home}}));

let disk={library:{photos:[]},recovered:false};
let imports=0;
let broken;
mock.module('../../src/library/storage',()=>({
 load:async()=>disk,
 importOne:async asset=>{
  if(broken?.(asset))throw new Error('cannot decode');
  const id='photo-'+imports++;
  const uri=path.join(home,id+'.jpg');
  fs.copyFileSync(asset.uri,uri);
  return {...asset,id,uri,preview:uri,created:999,edit:freshEdit(),history:[]};
 },
}));
// A one-component hook host: state persists between renders and effects run once.
let slots=[],cursor=0;
mock.module('react',()=>({
 useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],value=>{slots[i]=value;}];},
 useRef:initial=>{const i=cursor++;return slots[i]??={current:initial};},
 useCallback:fn=>fn,
 useEffect:fn=>{const i=cursor++;if(!slots[i]){slots[i]=true;fn();}},
}));
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:()=>null}));
mock.module('react/jsx-runtime',()=>({jsx:()=>null,jsxs:()=>null}));
const alerts=[];
mock.module('../../src/components/ui/dialog',()=>({showDialog:(...args)=>alerts.push(args)}));
mock.module('react-native',()=>({BackHandler:{},StyleSheet:{create:x=>x},View:'view',ActivityIndicator:'spinner'}));
mock.module('lucide-react-native',()=>({Film:'film'}));
mock.module('../../src/components/ui/ui',()=>({Button:'button',Txt:'txt'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
mock.module('../../src/lib/use-latest',()=>({useLatest:value=>({get current(){return db.photos??value;}})}));
let db={photos:[],albums:[]};
mock.module('../../src/library/catalog-provider',()=>({useCatalog:()=>({db,setDB:update=>{db=update(db);},importBlocked:()=>false})}));

const {keepNegative,pendingRolls,markDeveloped,sweepDeveloped}=await import('../../src/camera/pending-rolls.ts');
const {useRollLab}=await import('../../src/camera/roll-lab.tsx');
const {decodeCameraPreferences}=await import('../../src/camera/analog-camera.ts');

const store=path.join(home,'granea-rolls');
const shots=()=>fs.existsSync(store)?fs.readdirSync(store):[];
const shoot=name=>{const uri=path.join(home,name+'.jpg');fs.writeFileSync(uri,name);return {uri,width:40,height:30};};
const none=new Set();
const roll={id:'roll-1',size:24,used:0,deferred:true};
const prefs=decodeCameraPreferences({profile:'silver',dateStamp:true,roll});

assert.deepEqual(await pendingRolls(none),[]);
await sweepDeveloped();

// A failed move leaves the camera file where it was and no empty shot behind.
const lost=shoot('lost');
failMove=()=>true;
await assert.rejects(keepNegative([lost],prefs,roll,5));
failMove=undefined;
assert.ok(fs.existsSync(lost.uri));
assert.equal(shots().length,0);

await keepNegative([shoot('one')],prefs,roll,5);
// Shots are ordered by capture time.
await new Promise(resolve=>setTimeout(resolve,5));
await keepNegative([shoot('two'),shoot('three')],{...prefs,drive:'Movimiento ×2'},roll,5);
let [pending]=await pendingRolls(none);
assert.equal(pending.count,3);
assert.equal(pending.negatives[0].prefs.profile,'silver');
assert.equal(pending.negatives[0].frames[0].width,40);

// Damaged settings never hide a photo, and the folder name still tells which roll it belongs to.
fs.writeFileSync(path.join(pending.negatives[0].directory.uri,'shot.json'),'{broken');
[pending]=await pendingRolls(none);
assert.equal(pending.roll.id,'roll-1');
assert.equal(pending.count,3);

// A crash after marking but before the library was written shows the photo as undeveloped again.
await markDeveloped(pending.negatives[0],['never-saved']);
await sweepDeveloped();
assert.equal((await pendingRolls(none))[0].count,3);

const finished=[];
const render=()=>{cursor=0;return useRollLab({},id=>finished.push(id));};
async function until(ready){
 for(let tries=0;!ready();tries++){
  assert.ok(tries<2000,'timed out waiting for '+ready);
  await new Promise(resolve=>setTimeout(resolve,5));
 }
}
render();
await until(()=>render().rolls.length);
let lab=render();
assert.equal(lab.rolls[0].count,3);
const press=()=>{const [,,buttons]=alerts.pop();alerts.length=0;buttons.at(-1).onPress();};

// One unreadable photo does not stop the rest of the roll and stays stored.
broken=asset=>fs.readFileSync(asset.uri,'utf8')==='one';
lab.ask(lab.rolls[0]);
press();
await until(()=>alerts.length);
assert.equal(db.photos.length,2);
assert.equal(db.photos[0].edit.composition.kind,'wiggle');
assert.equal(db.albums.length,1);
assert.deepEqual(finished,['roll-1']);
lab=render();
assert.equal(lab.rolls[0].count,1);

broken=undefined;
lab.ask(lab.rolls[0]);
press();
await until(()=>alerts.length);
assert.equal(db.photos.length,3);
assert.equal(db.albums.length,1);
lab=render();
assert.equal(lab.rolls.length,0);

// The captures stay on disk until the saved library lists their photos.
await sweepDeveloped();
assert.equal(shots().length,2);
disk={library:db,recovered:true};
await sweepDeveloped();
assert.equal(shots().length,2);
disk={library:db,recovered:false};
await sweepDeveloped();
assert.equal(shots().length,0);

// Filling the roll offers to develop it.
alerts.length=0;
const last={...roll,id:'roll-2',used:23};
await render().keep([shoot('last')],{...prefs,roll:last},last,5);
assert.equal(alerts[0]?.[0],'Revelar rollo');
process.exit(0);
