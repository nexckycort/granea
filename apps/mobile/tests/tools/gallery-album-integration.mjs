// The real helper, permissions, preference storage and settings row, over a stand-in for the system photo library.
import {mock} from 'bun:test';
import assert from 'node:assert/strict';

const stored=new Map(),key='granea.galleryAlbum';
let storageFails=false,albumReads=0,waitForWrite;
mock.module('@react-native-async-storage/async-storage',()=>({default:{
 multiGet:async names=>{if(storageFails)throw new Error('disk');return names.map(name=>[name,stored.get(name)??null]);},
 getItem:async name=>{if(name===key)albumReads++;if(storageFails)throw new Error('disk');return stored.get(name)??null;},
 setItem:async(name,value)=>{if(waitForWrite)await waitForWrite;stored.set(name,value);},
}}));
const platform={OS:'ios'};
mock.module('react-native',()=>({Platform:platform,Image:{},Linking:{openSettings:async()=>{}}}));
mock.module('expo-file-system',()=>({File:class{delete(){}},Directory:class{create(){} list(){return [];}},Paths:{document:{uri:'file:///docs/'}}}));
mock.module('expo-image-manipulator',()=>({ImageManipulator:{},SaveFormat:{}}));
mock.module('expo-image-picker',()=>({}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('unused')}));
mock.module('../../src/raw/raw-files',()=>({removeUnusedNegatives:()=>assert.fail('unused')}));
const dialogs=[];
mock.module('../../src/components/ui/dialog',()=>({showDialog:(...dialog)=>{dialogs.push(dialog);}}));
mock.module('../../src/components/ui/ui',()=>({Group:'Group',ToggleRow:'ToggleRow'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>translators.en}));
const state=[],effects=[];
let cursor=0;
const useState=initial=>{const i=cursor++;if(!(i in state))state[i]=initial;return [state[i],next=>{state[i]=next;}];};
const jsx=(type,props)=>({type,props});
mock.module('react/jsx-runtime',()=>({jsx,jsxs:jsx}));
mock.module('react/jsx-dev-runtime',()=>({jsxDEV:jsx}));
mock.module('react',()=>({useState,useRef:current=>useState({current})[0],useEffect:run=>{effects.push(run);}}));

const tick=()=>new Promise(resolve=>setTimeout(resolve,1));
/** `access` is what iOS grants to read, and `answer` what the user picks when asked. */
const library={photos:[],albums:[],access:'none',answer:'all',asked:0,next:0,failAdd:false,failSave:false};
const permission=()=>({granted:library.access!=='none',accessPrivileges:library.access});
const allowed=()=>{if(platform.OS==='ios'&&library.access!=='all')throw new Error('Failed to grant permissions');};
class Album{
 constructor(title){this.title=title;this.photos=[];}
 static async get(title){allowed();const found=library.albums.find(album=>album.title===title);await tick();return found??null;}
 static async create(title,assets,move){
  allowed();
  await tick();
  // Android albums are folders, so there is never a second one with the same name.
  let album=platform.OS==='android'?library.albums.find(item=>item.title===title):undefined;
  if(!album){album=new Album(title);library.albums.push(album);}
  if(platform.OS==='android')assert.equal(move,true,'a copy would leave the photo twice');
  await album.add(assets);
  return album;
 }
 async add(assets){
  assert.ok(Array.isArray(assets));
  await tick();
  if(library.failAdd)throw new Error('album failed');
  this.photos.push(...assets.map(asset=>asset.id));
 }
}
mock.module('expo-media-library',()=>({
 Album,
 Asset:{async create(uri){await tick();if(library.failSave)throw new Error('full');const id=uri+'#'+library.next++;library.photos.push(id);return {id};}},
 getPermissionsAsync:async writeOnly=>{assert.equal(writeOnly,false);assert.equal(platform.OS,'ios','Android must never look at the read permission');return permission();},
 requestPermissionsAsync:async writeOnly=>{
  if(writeOnly)return {granted:true};
  assert.equal(platform.OS,'ios','Android must never ask to read photos');
  assert.equal(writeOnly,false);
  library.asked++;
  library.access=library.answer;
  return permission();
 },
}));

const {translators}=await import('../../src/i18n/copy.ts');
const {sendErrorsTo}=await import('../../src/lib/report-error.ts');
const {PermissionError}=await import('../../src/lib/permission-error.ts');
const {addToGallery,galleryAlbumState,setGalleryAlbum}=await import('../../src/lib/gallery.ts');
const {applyPreferences,loadGalleryAlbum,readPreferences,saveGalleryAlbum}=await import('../../src/library/storage.ts');
const reported=[];
const reset=(os,change={})=>{
 platform.OS=os;stored.clear();reported.length=dialogs.length=0;storageFails=false;
 sendErrorsTo((error,area)=>{reported.push(area+': '+error.message);});
 Object.assign(library,{photos:[],albums:[],access:'none',answer:'all',asked:0,failAdd:false,failSave:false},change);
};
const inAlbum=()=>library.albums.map(album=>album.photos.length);

for(const os of ['ios','android']){
 // Off by default. An ordinary save touches neither albums nor permissions.
 reset(os);
 assert.equal(await galleryAlbumState(),'off');
 await addToGallery('a');
 assert.deepEqual([library.photos.length,library.albums.length,library.asked],[1,0,0]);

 // Saves at the same time share one album.
 await setGalleryAlbum(true);
 assert.equal(await galleryAlbumState(),'on');
 assert.equal(library.asked,os==='ios'?1:0);
 await Promise.all(['b','c','d','e'].map(uri=>addToGallery(uri)));
 assert.deepEqual([library.photos.length,inAlbum()],[5,[4]]);

 // An album the user deleted comes back with the next photo.
 library.albums=[];
 await addToGallery('f');
 assert.deepEqual([library.photos.length,inAlbum()],[6,[1]]);

 // A failure in the album is reported, and the photo counts as saved once.
 library.failAdd=true;
 await addToGallery('g');
 assert.deepEqual([library.photos.length,inAlbum(),reported],[7,[1],['gallery-album: album failed']]);
 library.failAdd=false;
 await addToGallery('h');
 assert.deepEqual([library.photos.length,inAlbum()],[8,[2]]);

 // A photo that was not saved is still an error, and never reaches the album.
 library.failSave=true;
 await assert.rejects(addToGallery('i'),/full/);
 assert.deepEqual([library.photos.length,inAlbum()],[8,[2]]);
 library.failSave=false;

 // Not being able to read the preference does not fail the save either.
 storageFails=true;
 await addToGallery('j');
 storageFails=false;
 assert.deepEqual([library.photos.length,inAlbum()],[9,[2]]);

 await setGalleryAlbum(false);
 await addToGallery('k');
 assert.deepEqual([library.photos.length,inAlbum(),library.asked],[10,[2],os==='ios'?1:0]);
}

// Refusing, or sharing only some photos, leaves the option off, and saving goes on without asking again.
for(const answer of ['none','limited']){
 reset('ios',{answer});
 await assert.rejects(setGalleryAlbum(true),PermissionError);
 assert.equal(await galleryAlbumState(),'off');
 await addToGallery('a');
 assert.deepEqual([library.photos.length,library.albums.length,library.asked,reported.length],[1,0,1,0]);
}

// Access taken back later: photos are saved outside the album, without questions, until it returns.
for(const access of ['none','limited']){
 reset('ios');
 await setGalleryAlbum(true);
 library.access=access;
 assert.equal(await galleryAlbumState(),'blocked');
 await addToGallery('a');
 assert.deepEqual([library.photos.length,library.albums.length,library.asked,reported.length],[1,0,1,0]);
 library.access='all';
 await addToGallery('b');
 assert.deepEqual([library.photos.length,inAlbum()],[2,[1]]);
}

// Backups carry the choice. Merging keeps the one of this device.
reset('ios');
assert.equal(JSON.parse(await readPreferences()).galleryAlbum,undefined);
await setGalleryAlbum(true);
const backup=await readPreferences();
assert.equal(JSON.parse(backup).galleryAlbum,true);
await setGalleryAlbum(false);
assert.equal(JSON.parse(await readPreferences()).galleryAlbum,false);
await applyPreferences(backup,false);
assert.equal(await loadGalleryAlbum(),false);
await applyPreferences(backup,true);
assert.equal(await loadGalleryAlbum(),true);
stored.delete(key);
await applyPreferences('{"version":1,"galleryAlbum":"yes","presetFavorites":[]}',true);
assert.equal(await loadGalleryAlbum(),false);

// The row in Settings.
const {GalleryAlbum}=await import('../../src/settings/gallery-album.tsx');
const draw=()=>{cursor=0;effects.length=0;return GalleryAlbum()?.props.children.props;};
async function open(){
 state.length=0;
 assert.equal(draw(),undefined);
 effects.forEach(run=>run());
 await new Promise(resolve=>setTimeout(resolve,5));
 return draw();
}
const settle=async()=>{await new Promise(resolve=>setTimeout(resolve,5));return draw();};
reset('ios',{answer:'none'});
let row=await open();
assert.equal(row.value,false);
row.onChange(true);
row=await settle();
assert.equal(row.value,false);
const [[title,message,actions]]=dialogs;
assert.equal(title,'Granea album');
assert.match(message,/^iOS only lets apps use albums with full access/);
assert.deepEqual(actions.map(action=>action.text),['Cancel','Open settings']);
library.answer='all';
row.onChange(true);
row=await settle();
assert.deepEqual([row.value,dialogs.length],[true,1]);
library.access='limited';
row=await open();
assert.equal(row.value,false);
assert.match(row.subtitle,/saved outside the album/);


// Batch exports reuse only the preference. Access and the album can change between saves.
mock.module('expo-sharing',()=>({}));
mock.module('../../src/render/engine',()=>({exportFile:async photo=>({uri:photo.uri,hdr:false})}));
mock.module('../../src/export/photo-encoder',()=>({heifSupported:()=>false}));
const {exportBatch}=await import('../../src/export/export-batch.ts');
const batch=(count,onProgress=()=>{},prepare)=>exportBatch({
 photos:Array.from({length:count},(_,i)=>({uri:String(i)})),settings:{format:'jpeg'},
 share:false,shareTitle:'',signal:new AbortController().signal,onProgress,prepare,
});
reset('ios');
albumReads=0;
await batch(20);
assert.equal(albumReads,1);
await setGalleryAlbum(true);
albumReads=0;
await batch(20,i=>{if(i===5)library.access='none';if(i===10)library.access='all';});
assert.equal(albumReads,1);
assert.deepEqual([library.photos.length,inAlbum()],[40,[15]]);

reset('android');
await setGalleryAlbum(true);
storageFails=true;
albumReads=0;
await batch(4,i=>{if(i===1)storageFails=false;});
assert.deepEqual([albumReads,inAlbum()],[2,[3]]);

let finishWrite,writing;
albumReads=0;
await batch(5,()=>{},async photo=>{
 if(photo.uri==='1'){
  waitForWrite=new Promise(resolve=>{finishWrite=resolve;});
  writing=saveGalleryAlbum(false);
 }
 if(photo.uri==='2'){finishWrite();await writing;waitForWrite=undefined;}
 if(photo.uri==='3')await applyPreferences(backup,true);
 return photo;
});
assert.deepEqual([albumReads,inAlbum()],[4,[7]]);
