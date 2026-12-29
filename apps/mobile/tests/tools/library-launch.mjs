import {mock} from 'bun:test';
import assert from 'node:assert/strict';
import {changes,disk,documents,fakeFileSystem,put} from '../fixtures/fake-files.ts';

// Runs the hook that owns the library with the real storage and writer, on a disk in memory.
let slots=[],cursor=0,pending=[],dirty=false;
function effect(run,deps){
 const slot=slots[cursor++]??={};
 if(slot.deps?.every((value,index)=>Object.is(value,deps[index])))return;
 slot.deps=deps;
 pending.push(()=>{slot.clean?.();slot.clean=run();});
}
mock.module('react',()=>({
 useState(initial){
  const index=cursor++;
  if(!(index in slots))slots[index]=typeof initial==='function'?initial():initial;
  return [slots[index],next=>{slots[index]=typeof next==='function'?next(slots[index]):next;dirty=true;}];
 },
 useRef(initial){const index=cursor++;return slots[index]??={current:initial};},
 useEffect:effect,
}));
mock.module('../../src/lib/use-latest',()=>({useLatest(value){const index=cursor++;const ref=slots[index]??={current:value};ref.current=value;return ref;}}));
const states=new Set();
mock.module('react-native',()=>({Image:{},AppState:{currentState:'active',addEventListener:(_,run)=>{states.add(run);return {remove:()=>states.delete(run)};}}}));
mock.module('@react-native-async-storage/async-storage',()=>({default:{getItem:()=>Promise.resolve(null),removeItem:()=>Promise.resolve()}}));
mock.module('expo',()=>({requireOptionalNativeModule:()=>null}));
mock.module('expo-file-system',()=>fakeFileSystem);
mock.module('expo-image-manipulator',()=>({ImageManipulator:{},SaveFormat:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>Promise.reject(new Error('no samples here'))}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/image-cache',()=>({onImageFailure:()=>()=>{}}));
const dialogs=[],widget=[];
mock.module('../../src/components/ui/dialog',()=>({showDialog:title=>dialogs.push(title)}));
mock.module('../../src/widget/photo-widget',()=>({photoWidget:{saved:photos=>widget.push(photos.map(({id})=>id))}}));
const {useLibrary}=await import('../../src/library/use-library.ts');
const {savedPhotos}=await import('../../src/library/saved-photos.ts');
const {blank,decodeLibrary,encodeLibrary,libraryVersion,referencedFiles}=await import('../../src/library/library-codec.ts');
const {freshEdit}=await import('../../src/editor/model.ts');

const folder=documents+'granea-library/',main=folder+'library.json',backup=folder+'backup.json';
const text=uri=>disk.get(uri)?.text;
const published=[];
savedPhotos.subscribe(photos=>published.push(photos.map(({id})=>id)));
const wait=ms=>new Promise(resolve=>{setTimeout(resolve,ms);});
let view;
function render(){
 do{
  dirty=false;cursor=0;
  view=useLibrary(key=>key);
  for(const run of pending.splice(0))run();
 }while(dirty);
}
/** Lets the app run for a while, drawing it again whenever its state changed. */
async function run(ms){
 for(const end=Date.now()+ms;Date.now()<end;){await wait(5);if(dirty)render();}
}
function close(){for(const slot of slots)slot?.clean?.();slots=[];}
/** Opens the app and leaves it alone until its first automatic save has had its turn. */
async function launch(ms=600){
 close();
 changes.length=published.length=widget.length=dialogs.length=0;
 render();
 await run(ms);
 return changes.map(({kind,name})=>kind+' '+name);
}
const written=()=>changes.reduce((sum,{bytes})=>sum+bytes,0);

const photo=id=>({id,uri:documents+'granea-photos/'+id+'.jpg',preview:documents+'granea-photos/'+id+'-preview.jpg',thumb:documents+'granea-photos/'+id+'-thumb.jpg',
 name:id,width:4,height:3,created:1,takenAt:null,favorite:false,edit:freshEdit(),history:[{name:'Original',edit:freshEdit(),time:1}]});
const library={...blank,onboarded:true,photos:[photo('a'),photo('b')]};
const store=(value,previous)=>{
 close();
 disk.clear();
 for(const {uri,preview,thumb} of value.photos)for(const file of [uri,preview,thumb])put(file,'',0);
 put(main,encodeLibrary(value));
 if(previous)put(backup,encodeLibrary(previous));
};
const saves=['write next.json','copy backup.json','move library.json'];

// Nothing changed: the backup is copied once and no byte is written, but the rest of the app hears about the photos.
const older={...library,photos:[photo('a'),photo('b'),photo('gone')]};
store(library,older);
put(documents+'granea-photos/gone.jpg','',0);
const before=text(main);
assert.deepEqual(await launch(),['copy backup.json']);
assert.equal(written(),0);
assert.deepEqual([text(main),text(backup)],[before,before]);
assert.deepEqual([published,widget],[[['a','b']],[['a','b']]]);
assert.equal(disk.has(documents+'granea-photos/gone.jpg'),false,'the sweep still runs');
assert.equal(dialogs.length,0);

// Leaving the app does not write either, and a change is still saved.
for(const tell of states)tell('background');
await run(20);
assert.equal(changes.length,1);
for(const tell of states)tell('active');
view.setDB(db=>({...db,albums:[{id:'x',name:'Viaje'}]}));
await run(600);
assert.deepEqual(changes.slice(1).map(({kind,name})=>kind+' '+name),saves);
assert.equal(decodeLibrary(text(main),documents).library.albums.length,1);
assert.equal(text(backup),before);

// A library of an older version is written in the new one, once, and then copied over the backup.
store(library);
put(main,JSON.stringify({...JSON.parse(encodeLibrary(library)),version:libraryVersion-1}));
assert.deepEqual(await launch(),[...saves,'copy backup.json']);
assert.deepEqual([main,backup].map(uri=>JSON.parse(text(uri)).version),[libraryVersion,libraryVersion]);

// A recovered library is written without touching the only good copy first.
store(library,library);
put(main,'{damaged');
assert.deepEqual((await launch()).slice(0,2),['write next.json','move library.json']);
assert.deepEqual(dialogs,['Biblioteca recuperada']);
assert.deepEqual([main,backup].map(uri=>decodeLibrary(text(uri),documents).library.photos.length),[2,2]);

// Damaged records keep their own copy, and the good backup is left alone.
store(library,library);
const damaged=JSON.parse(encodeLibrary(library));
damaged.photos[1].uri=4;
put(main,JSON.stringify(damaged));
assert.deepEqual((await launch()).slice(0,2),['write next.json','move library.json']);
assert.equal([...disk.keys()].filter(uri=>uri.includes('/dropped-')).length,1);
assert.equal(decodeLibrary(text(backup),documents).library.photos.length,2);

assert.ok(disk.has(documents+'granea-photos/b.jpg'),'nothing is swept with damaged records');

// A backup newer than the main file never happens in a normal save. The main file still wins, as it always has.
store(library,older);
assert.deepEqual(await launch(),['copy backup.json']);
assert.deepEqual([view.db.photos.length,text(backup)],[2,text(main)]);

// The process can die after any change to the disk, or halfway through writing a file. The disk is kept at each of
// those moments: opening with a sweep, deleting a photo, saving, and copying the backup when the app is left.
store(library,older);
for(const name of referencedFiles(older))put(documents+name,'',0);
const kills=[],set=disk.set.bind(disk),remove=disk.delete.bind(disk);
disk.set=(uri,entry)=>{
 // The main file is never written in parts, only replaced by moving a complete one.
 if(uri===backup||uri===folder+'next.json')kills.push(new Map(disk).set(uri,{...entry,text:entry.text.slice(0,entry.text.length/2)}));
 set(uri,entry);
 kills.push(new Map(disk));
 return disk;
};
disk.delete=uri=>{const had=remove(uri);kills.push(new Map(disk));return had;};
await launch(50);
view.setDB(db=>({...db,photos:db.photos.slice(0,1)}));
await run(500);
for(const tell of states)tell('background');
await run(50);
close();
disk.set=set;disk.delete=remove;
assert.equal(text(main),text(backup));
assert.ok(kills.length>=10,'kills '+kills.length);
const complete=({photos})=>[...referencedFiles({...blank,photos})].every(name=>disk.has(documents+name));
const read=uri=>{try{return decodeLibrary(text(uri),documents).library;}catch{return null;}};
for(const [index,kill] of kills.entries()){
 disk.clear();
 for(const [uri,entry] of kill)set(uri,entry);
 // If the main file were lost right now, the backup would still find all its photos.
 const spare=read(backup);
 if(spare)assert.ok(complete(spare),'backup without its files after change '+index);
 await launch(50);
 assert.deepEqual(dialogs,[],'change '+index);
 assert.ok(['a','a,b'].includes(view.db.photos.map(({id})=>id).join()),'change '+index);
 assert.ok(complete(view.db),'photo files lost after change '+index);
 assert.equal(text(main),text(backup),'backup not repaired after change '+index);
}

// A first launch has no file to trust.
disk.clear();
assert.deepEqual((await launch()).slice(0,1),['write next.json']);
close();

store(library,older);
put(main,'{broken main');
put(backup,'{broken backup');
put(folder+'next.json',encodeLibrary(library));
await launch();
assert.deepEqual(dialogs,['Biblioteca recuperada']);
assert.deepEqual(view.db.photos.map(item=>item.id),['a','b']);
assert.equal(decodeLibrary(text(main),documents).library.photos.length,2);
assert.equal([...disk.keys()].filter(uri=>uri.includes('/corrupt-')).length,2);

store(library,older);
put(main,'{broken main');
put(folder+'next.json',encodeLibrary(library));
await launch();
assert.deepEqual(view.db.photos.map(item=>item.id),older.photos.map(item=>item.id));

store(library);
put(main,'{broken main');
put(folder+'next.json','{interrupted');
await launch();
assert.deepEqual(dialogs,['No se pudo leer la biblioteca']);
assert.equal(text(main),'{broken main');
assert.equal(text(folder+'next.json'),'{interrupted');
close();
