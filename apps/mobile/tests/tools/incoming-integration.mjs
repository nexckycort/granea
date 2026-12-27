// Runs IncomingPhotos and ImportFlow together with a small React and router, from the native delivery to the screen it lands on.
import {jest,mock} from 'bun:test';
import assert from 'node:assert/strict';
import {cache,disk,fakeFileSystem,put} from '../fixtures/fake-files.ts';

let slots,cursor;
const effects=[];
const same=(a,b)=>a&&b&&a.length===b.length&&a.every((value,i)=>Object.is(value,b[i]));
const state=initial=>{
 const own=slots,i=cursor++;
 if(!(i in own))own[i]=typeof initial==='function'?initial():initial;
 return [own[i],next=>{own[i]=typeof next==='function'?next(own[i]):next;}];
};
mock.module('react',()=>({
 useState:state,
 useRef:value=>state({current:value})[0],
 useCallback:fn=>fn,
 useSyncExternalStore:(_,read)=>read(),
 useEffect(run,deps){const own=slots,i=cursor++;if(!same(own[i],deps)){own[i]=deps;effects.push(run);}},
}));
mock.module('../../src/lib/use-latest.ts',()=>({useLatest:value=>{const [ref]=state({current:value});ref.current=value;return ref;}}));
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));

let path='/',modal=false,native=[],changed;
const visited=[];
const go=next=>{path=next;visited.push(next);};
mock.module('expo-router',()=>({
 usePathname:()=>path,useFocusEffect:()=>{},Redirect:'redirect',
 router:{push:go,dismissTo:go,back:()=>go('/')},
}));
mock.module('expo',()=>({requireOptionalNativeModule:name=>name==='GraneaIncoming'?{
 receiving:()=>false,take:()=>native.splice(0),addListener:(_,listener)=>{changed=listener;return {remove(){}};},
}:null}));
mock.module('expo-linking',()=>({}));
mock.module('react-native',()=>({Platform:{OS:'android'},BackHandler:{}}));
mock.module('expo-file-system',()=>fakeFileSystem);
const dialogs=[];
mock.module('../../src/components/ui/dialog',()=>({showDialog:(title,message,actions=[])=>dialogs.push({title,message,actions}),useModalOpen:()=>modal}));
mock.module('../../src/components/ui/toast',()=>({showToast:()=>{}}));
mock.module('../../src/components/ui/haptics',()=>({haptic:()=>{}}));
mock.module('../../src/components/ui/motion',()=>({dur:{sheet:0}}));
mock.module('../../src/import/import-screens',()=>({ImportProgress:'progress',shownPhotos:3}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>(text,values={})=>text.replace(/\{(\w+)\}/g,(_,key)=>values[key])}));
let db={photos:[]},readOnly=false;
mock.module('../../src/library/catalog-provider',()=>({useCatalog:()=>({
 setDB:update=>{db=update(db);},update:()=>{},importBlocked:()=>readOnly,
})}));
const library={album:'viaje',selected:[]};
mock.module('../../src/library/browser-provider',()=>({useBrowser:()=>({browser:{
 ...library,setTab(){library.selected=[];},setSection(){},setAlbum(album){library.album=album;},startSelection(){},setSelected(ids){library.selected=ids;},
}})}));
let opened=[];
mock.module('../../src/editor/editing-provider',()=>({useEditing:()=>({openPhoto:id=>{opened.push(id);go('/editor');}})}));
let saved=0;
mock.module('../../src/editor/recovery',()=>({recovery:{snapshot:value=>{saved++;return value;}}}));
mock.module('../../src/library/storage',()=>({importOne:async({uri,name})=>{
 assert.ok(disk.has(uri),'the copy must exist until it is imported');
 if(name==='rota.jpg')throw new Error('java.io.IOException: decode');
 return {id:name,uri};
}}));
mock.module('../../src/raw/raw-files',()=>({discardDeveloped(){},keepNegative:async()=>false,stageNegative(){}}));
let pending=[];
mock.module('../../src/import/imports-provider',()=>({useImports:()=>({
 pending,pickerOpen:false,setPending:items=>{pending=items;},confirm:items=>{pending=items;go('/import');},
})}));

const {IncomingPhotos}=await import('../../src/import/incoming-photos.tsx');
const {ImportFlow}=await import('../../src/import/import-flow.tsx');
jest.useFakeTimers();
const watcher=[];
let flow;
const render=(component,own)=>{slots=own;cursor=0;component();for(const run of effects.splice(0))run();};
/** Renders like the app does until nothing changes. */
async function settle(){
 for(let i=0;i<8;i++){
  render(IncomingPhotos,watcher);
  if(path!=='/import')flow=undefined;
  else if(!flow){flow=[];render(ImportFlow,flow);await jest.advanceTimersByTimeAsync(620);}
  await jest.advanceTimersByTimeAsync(1);
 }
}
let count=0;
async function deliver(...files){
 native.push({files:files.map(([name,content='\xff\xd8\xff'])=>{const id='file-'+count++;put(cache+'granea-incoming/'+id,content);return {id,name};}),failures:[],skipped:0});
 changed?.();
 await settle();
}
const press=text=>{const {actions}=dialogs.shift();actions.find(action=>action.text===text).onPress();return settle();};
const names=()=>db.photos.map(({id})=>id);

// Cold start: the photo was copied before JavaScript asked for it.
await deliver(['uno.png']);
assert.deepEqual(opened,['uno.jpg']);
assert.equal(path,'/editor');
assert.equal(library.album,null);
assert.equal(db.photos[0].albumId,undefined,'an open album must not collect photos from other apps');
assert.equal(disk.size,0,'copies are deleted after the import');

// The same activity delivering again without new photos changes nothing.
changed();await settle();
assert.deepEqual(names(),['uno.jpg']);

// The editor is open: nothing moves until the user answers.
await deliver(['dos.jpg'],['tres.jpg']);
assert.equal(path,'/editor');
assert.equal(dialogs[0].title,'Recibiste 2 fotos');
await press('Al volver');
assert.equal(path,'/editor');
assert.equal(saved,0);
path='/export';await settle();
assert.equal(path,'/export');
path='/';await settle();
assert.equal(path,'/');
assert.deepEqual(library.selected,['dos.jpg','tres.jpg'],'several photos stay selected in the library');
assert.deepEqual(names(),['dos.jpg','tres.jpg','uno.jpg']);

// Opening now saves the open panel first.
path='/editor';
await deliver(['cuatro.jpg']);
await press('Abrir ahora');
assert.equal(saved,1);
assert.deepEqual(opened,['uno.jpg','cuatro.jpg']);

// A sheet over the library is not closed for the user.
path='/';modal=true;
await deliver(['cinco.jpg']);
assert.equal(dialogs.shift().message,'Se importará al cerrar esta ventana.');
assert.equal(path,'/');
modal=false;await settle();
assert.equal(opened.at(-1),'cinco.jpg');

// Photos chosen in the picker leave no copies, whether they were imported or not.
const chosen=['p1.jpg','p2.jpg','p3.jpg','p4.jpg','p5.jpg','rota.jpg'].map(name=>({uri:cache+'ImagePicker/'+name,name}));
for(const {uri} of chosen)put(uri,'photo');
const kept='file:///sdcard/DCIM/mine.jpg';
put(kept,'photo');
pending=[...chosen,{uri:kept,name:'mine.jpg'}];
path='/import';await settle();
assert.match(dialogs.shift().message,/No se pudo abrir 1 foto/);
assert.ok(names().includes('p5.jpg')&&names().includes('mine.jpg'));
assert.deepEqual([...disk.keys()],[kept],'only copies made by the picker are deleted');
disk.delete(kept);

// Unsupported and damaged files explain themselves and leave nothing behind.
path='/';
await deliver(['animado.jpg','GIF89a']);
assert.deepEqual([dialogs[0].title,dialogs.shift().message],['No se pudo abrir la foto','Granea abre fotos JPEG, PNG, WebP, HEIC y RAW.']);
assert.equal(path,'/');
await deliver(['rota.jpg']);
assert.match(dialogs.shift().message,/No se pudo abrir la imagen\./);
assert.equal(path,'/');
await deliver(['foto.dng','II*\0']);
assert.match(dialogs.shift().message,/no incluye el revelado RAW/);

// A library that could not be read imports nothing.
readOnly=true;
await deliver(['seis.jpg']);
assert.ok(!names().includes('seis.jpg'));
assert.equal(path,'/');
assert.equal(disk.size,0);
assert.equal(dialogs.length,0);
