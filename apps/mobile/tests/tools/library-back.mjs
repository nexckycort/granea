import {mock} from 'bun:test';
import assert from 'node:assert/strict';

let back,cleanup;
let cursor=0;
const slots=[];
mock.module('react',()=>({
 useCallback:fn=>fn,
 useReducer(reducer,initial){
  const i=cursor++;
  if(!(i in slots))slots[i]=initial;
  return [slots[i],action=>{slots[i]=reducer(slots[i],action);}];
 },
 useMemo:fn=>fn(),
 useState(initial){
  const i=cursor++;
  if(!(i in slots))slots[i]=initial;
  return [slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next;}];
 },
}));
mock.module('expo-router',()=>({useFocusEffect:effect=>{cleanup=effect();}}));
mock.module('react-native',()=>({BackHandler:{addEventListener(event,handler){
 assert.equal(event,'hardwareBackPress');
 assert.equal(back,undefined);
 back=handler;
 return {remove(){back=undefined;}};
}}}));
const {useLibraryBrowser}=await import('../../src/library/use-library-browser');
const {useLibraryBack}=await import('../../src/library/use-library-back');
function render(){
 cleanup?.();
 cursor=0;
 const library=useLibraryBrowser();
 useLibraryBack(library);
 return library;
}
function press(){
 render();
 assert.equal(back(),true);
 return render();
}
for(const section of ['Álbumes','Favoritas']){
 render().setSection(section);
 assert.equal(press().section,'Recientes');
 assert.equal(back(),false);
}
const library=render();
library.setSection('Álbumes');
library.setAlbum('roll');
library.startSelection();
library.selectionToggle('photo');
assert.deepEqual(render().selectedIds,new Set(['photo']));
const after=press();
assert.equal(after.album,'roll');
assert.deepEqual(after.selected,[]);
assert.equal(after.selectedIds.size,0);
assert.equal(after.selection,false);
assert.equal(press().album,null);
assert.equal(render().section,'Álbumes');
assert.equal(press().section,'Recientes');
render().choosePhotosForRecipe({id:'example'});
assert.equal(press().tab,'Presets');
assert.equal(press().tab,'Fotos');
render().setTab('Cámara');
assert.equal(render().tab,'Cámara');
assert.equal(press().tab,'Fotos');
assert.equal(back(),false);
render().choosePhotoForTool('Filtros');
assert.equal(press().tab,'Presets');
assert.equal(press().tab,'Fotos');
assert.equal(back(),false);
// A second camera shortcut must keep the original return tab.
for(const tab of ['Fotos','Presets','Collages']){
 render().setTab(tab);
 render().setTab('Cámara');
 render().setTab('Cámara');
 assert.equal(press().tab,tab);
 render().setTab('Cámara');
 render().leaveCamera();
 assert.equal(render().tab,tab);
}
cleanup();
assert.equal(back,undefined);
