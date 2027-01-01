import {createDialogs} from '../../src/components/ui/dialog-store';
import {mock} from 'bun:test';
import './jsx.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {freshEdit} from '../../src/editor/model';
import {folders,home,pixels,realFileSystem,shoot,until} from '../fixtures/real-files.mjs';
// A small hook host. Changing its state is seen by the next render.
let slots=[],cursor=0,cleanups=[];
mock.module('react',()=>({
 useState:initial=>{const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],value=>{slots[i]=value;}];},
 memo:fn=>fn,useCallback:fn=>fn,useMemo:fn=>fn(),
 useRef:initial=>{const i=cursor++;return slots[i]??={current:initial};},
 useEffect:fn=>{const i=cursor++;if(!slots[i]){slots[i]=true;cleanups.push(fn());}},
}));
let focused=true,modal=false;
const routes=[];
mock.module('expo-router',()=>({router:{push:path=>routes.push(path)},useIsFocused:()=>focused}));
const dialogs=createDialogs();
mock.module('../../src/components/ui/dialog',()=>({useModalOpen:()=>modal,showDialog:dialogs.show}));
mock.module('../../src/lib/use-latest',()=>({useLatest:value=>{const i=cursor++;const ref=slots[i]??={};ref.current=value;return ref;}}));
mock.module('expo-file-system',()=>realFileSystem);
mock.module('../../src/camera/analog-camera-screen',()=>({AnalogCameraScreen:'analog'}));
mock.module('../../src/camera/develop-print',()=>({DevelopPrint:'print'}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>s=>s}));
let db={photos:[],albums:[],settings:{}};
let blocked=false,opened=[],developer;
const setDB=update=>{db=update(db);};
mock.module('../../src/library/catalog-provider',()=>({useCatalog:()=>({db,setDB,importBlocked:()=>blocked})}));
mock.module('../../src/editor/editing-provider',()=>({useEditing:()=>({openPhoto:(...args)=>{opened.push(args);}})}));
mock.module('../../src/camera/develop-provider',()=>({useDeveloper:()=>developer}));
let gate;
mock.module('../../src/library/storage',()=>({importOne:async asset=>{
 await gate;
 const id=pixels(asset.uri),uri=path.join(home,'library-'+id+'.jpg');
 fs.copyFileSync(asset.uri,uri);
 return {...asset,id,uri,preview:uri,created:1000,edit:freshEdit(),history:[]};
}}));
const {createDeveloper}=await import('../../src/camera/develop-runner.ts');
const {createDarkroom}=await import('../../src/camera/darkroom-queue.ts');
const {decodeShotPreferences}=await import('../../src/camera/analog-camera.ts');
const {developing}=await import('../../src/camera/develop-queue.ts');
const {CameraScreen}=await import('../../src/camera/camera-screen.tsx');
developer=createDeveloper(createDarkroom(()=>({db,setDB,t:s=>s})));
developer.wake();

function render(){
 cursor=0;
 const [camera,print]=CameraScreen({back:()=>assert.fail('capture must keep the camera open')}).props.children;
 return {...camera.props,print:print?.props};
}
let clock=5000;
/** What the camera does for one press: it announces it, and hands over the frames. */
async function press(names,prefs={}){
 render().onUse();
 return await render().onCapture(names.map(name=>shoot(name,800,600)),{prefs:decodeShotPreferences(prefs),seed:1,created:clock++});
}
async function developed(){await until(()=>!developing(developer.queue()));const seen=opened;opened=[];return seen;}
const roll={id:'roll-1',size:24,used:0};

// Ordinary photos and bursts leave the viewfinder alone and update the thumbnail.
assert.equal(render().openLast,undefined);
assert.equal(render().latest,undefined);
assert.equal(await press(['a','b','c'],{roll,drive:'Ráfaga ×3',dateStamp:true}),true);
assert.deepEqual(await developed(),[]);
assert.ok(db.photos.every(photo=>photo.albumId===roll.id&&photo.edit.stamp));
assert.equal(render().latest.id,'a');
render().openCaptures();
assert.deepEqual(routes,['/captures']);
assert.equal(render().openLast,undefined);
assert.deepEqual(await developed(),[]);

// A pair opens where its halves are placed.
await press(['d','e'],{roll,drive:'Movimiento ×2'});
assert.deepEqual(await developed(),[['d','Composición']]);
assert.equal(db.albums.length,1);
assert.equal(pixels(db.photos[0].edit.composition.source.uri),'e');
await press(['g','h'],{roll,drive:'Medio fotograma ×2'});
assert.deepEqual(await developed(),[['g','Composición']]);
assert.equal(db.photos[0].edit.composition.kind,'half-frame');

// Nobody is thrown out of the viewfinder: not by the next press, a change of settings, an open sheet or another screen.
const pair={drive:'Medio fotograma ×2'};
await press(['i','j'],pair);
await press(['k']);
assert.deepEqual(await developed(),[]);
let open=()=>{};
const pause=()=>{gate=new Promise(resolve=>{open=resolve;});};
pause();
await press(['l','m'],pair);
render().onUse();
open();
assert.deepEqual(await developed(),[]);
for(const [name,leave,back] of [['n',()=>{modal=true;},()=>{modal=false;}],['o',()=>{focused=false;},()=>{focused=true;}]]){
 pause();
 await press([name,name+'2'],pair);
 leave();render();
 open();
 assert.deepEqual(await developed(),[]);
 back();render();
}

// Instant film comes out of the camera, unless another photo is taken first.
await press(['p'],{profile:'instant'});
assert.deepEqual(await developed(),[]);
assert.equal(render().print.photo.id,'p');
assert.equal(render().developing,true);
render().print.done();
assert.deepEqual(await developed(),[['p']]);
assert.equal(render().print,undefined);
pause();
await press(['q'],{profile:'instant'});
await press(['r'],{profile:'field'});
open();
await developed();
assert.equal(render().print,undefined);

// A library that cannot be read takes no photos and does not advance the roll.
blocked=true;
const before=folders().length;
assert.equal(await press(['s']),false);
assert.equal(folders().length,before);
blocked=false;

assert.equal(render().onPick,undefined);

// Each photo gets the light where it was found in it. A photo that cannot be read keeps the fixed place.
const light={kind:'prism',amount:40,variant:1};
mock.module('../../src/camera/capture-light',()=>({placeLight:async(photo,_look,value)=>{
 if(photo.id==='broken')throw new Error('cannot decode');
 return {...value,x:photo.id==='u'?.2:.7,y:.5};
}}));
const shown=name=>db.photos.find(photo=>photo.id===name);
await press(['u','v','broken'],{light,drive:'Ráfaga ×3'});
await developed();
assert.deepEqual(['u','v','broken'].map(name=>shown(name).cameraLook.light.x),[.2,.7,undefined]);
assert.deepEqual(['u','v','broken'].map(name=>shown(name).edit.layers[0].x),[.2,.7,undefined]);
await press(['w','x'],{light,drive:'Medio fotograma ×2'});
await developed();
assert.equal(shown('w').edit.layers[0].type,'light-prism');
assert.equal(shown('w').edit.layers[0].x,undefined);

// Closing the camera does not stop the queue.
pause();
await press(['y']);
cleanups.forEach(clean=>clean());
open();
await developed();
assert.ok(shown('y'));
// Exercise the viewer with the actual developed captures and a late insertion.
slots=[];
const exportsSeen=[];
let undo;
mock.module('../../src/components/ui/haptics',()=>({haptic(){}}));
mock.module('../../src/components/ui/toast',()=>({showToast:(_,action)=>{undo=action.onPress;}}));
mock.module('expo-image-manipulator',()=>({SaveFormat:{PNG:'png'}}));
mock.module('react-native',()=>({View:'view',FlatList:'list',StyleSheet:{create:s=>s},useWindowDimensions:()=>({width:360,scale:3})}));
mock.module('lucide-react-native',()=>({Camera:1,Download:2,LayoutGrid:3,Pencil:4,Share2:5,Trash2:6}));
mock.module('../../src/camera/capture-grid',()=>({CaptureGrid:'grid'}));
mock.module('../../src/components/ui/empty-state',()=>({EmptyState:'empty'}));
mock.module('../../src/components/ui/press',()=>({Press:'press'}));
mock.module('../../src/components/ui/ui',()=>({Header:'header',IconButton:'button',Txt:'text',s:{}}));
mock.module('../../src/export/export-result',()=>({ExportPreview:'preview',ExportResultDialog:'dialog'}));
mock.module('../../src/export/use-photo-export',()=>({usePhotoExport:()=>({exportPhotos:([photo],share=false)=>exportsSeen.push([photo.id,share])})}));
mock.module('../../src/library/photo-cells',()=>({photoKey:p=>p.id}));
mock.module('../../src/render/engine',()=>({PhotoRender:'photo'}));
mock.module('../../src/theme/theme',()=>({C:{}}));
const {default:Viewer}=await import('../../src/app/captures');
function viewer(){
 cursor=0;
 const [page,actions]=Viewer().props.children[1].props.children;
 return {page:page.props,press:label=>actions.props.children.find(a=>a.props.accessibilityLabel===label).props.onPress()};
}
viewer().page.onLayout({nativeEvent:{layout:{height:600}}});
const list=viewer().page.children.props;
assert.equal(list.data[0].id,'y');
const pageSource=(list,index)=>{
 const item={...list.data[index],preview:'preview.jpg'};
 const page=list.renderItem({item,index});
 return page.type(page.props).props.children.props;
};
assert.equal(pageSource(list,0).uri,list.data[0].uri);
assert.equal(pageSource(list,0).fallback,'preview.jpg');
assert.equal(pageSource(list,1).uri,'preview.jpg');
const second=list.data[1].id;
list.onMomentumScrollEnd({nativeEvent:{contentOffset:{x:360}}});
assert.equal(pageSource(viewer().page.children.props,1).uri,list.data[1].uri);
db={...db,photos:[{...db.photos[0],id:'late'},...db.photos]};
viewer().press('Compartir…');
viewer().press('Guardar');
viewer().press('Editar');
assert.deepEqual(exportsSeen,[[second,true],[second,false]]);
assert.deepEqual(opened.at(-1),[second]);
function confirmDelete(){
 const photos=db.photos;
 viewer().press('Eliminar');
 assert.equal(db.photos,photos);
 const dialog=dialogs.current();
 assert.equal(dialog.title,'¿Eliminar esta foto?');
 const action=dialog.actions.find(item=>item.style==='destructive');
 assert.equal(action.text,'Eliminar');
 dialogs.finish(dialog,action);
}
const beforeDelete=db.photos;
viewer().press('Eliminar');
dialogs.cancel(dialogs.current());
assert.equal(db.photos,beforeDelete);
assert.equal(undo,undefined);
assert.equal(viewer().page.children.props.initialScrollIndex,1);
confirmDelete();
assert.ok(!shown(second));
assert.ok(shown('late'));
assert.equal(viewer().page.children.props.data[1].id,list.data[2].id);
undo();
assert.deepEqual(db.photos,beforeDelete);
const last=list.data.length-1;
list.onMomentumScrollEnd({nativeEvent:{contentOffset:{x:360*last}}});
confirmDelete();
assert.equal(viewer().page.children.props.initialScrollIndex,last-1);
undo();
assert.equal(viewer().page.children.props.initialScrollIndex,last);
slots=[];
db={...db,photos:[list.data[0]]};
confirmDelete();
cursor=0;
assert.equal(Viewer().props.children[1].type,'empty');
undo();
assert.deepEqual(db.photos,[list.data[0]]);
process.exit(0);
