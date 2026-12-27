import {mock,setSystemTime} from 'bun:test';
import assert from 'node:assert/strict';

const day=24*60*60*1000;
const start=new Date('2026-03-01T10:00:00Z').getTime();
const stored=new Map();
let reads=0,writes=0,failRead=false,failWrite=false;
const native=name=>({File:class{},Directory:class{},Paths:{},name});
mock.module('@react-native-async-storage/async-storage',()=>({default:{
 getItem:async key=>{
  reads++;
  if(failRead){failRead=false;throw new Error('Read failed');}
  return stored.get(key)??null;
 },
 setItem:async(key,value)=>{
  writes++;
  if(failWrite){failWrite=false;throw new Error('Write failed');}
  stored.set(key,value);
 },
}}));
mock.module('expo',()=>({requireOptionalNativeModule:()=>null}));
mock.module('expo-file-system',()=>native('files'));
mock.module('expo-image-manipulator',()=>({ImageManipulator:{},SaveFormat:{}}));
mock.module('../../src/lib/images',()=>({images:{}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:()=>assert.fail('unused')}));
mock.module('../../src/raw/raw-files',()=>({removeUnusedNegatives:()=>assert.fail('unused')}));

const opened=[];
let refuseMarket=false;
const phone={AppState:{currentState:'active'},Platform:{OS:'android'},Linking:{openURL:async url=>{
 if(refuseMarket&&url.startsWith('market:'))throw new Error('No store');
 opened.push(url);
}},Image:{}};
mock.module('react-native',()=>phone);
const app={expoConfig:{version:'1.0.0'}};
mock.module('expo-constants',()=>({default:app}));

let requests=0,available=true,refuse=false;
mock.module('expo-store-review',()=>({
 isAvailableAsync:async()=>available,
 requestReview:async()=>{requests++;if(refuse)throw new Error('The store refused');},
}));

// Enough of React to run the export hook: its state lives here between renders.
let state;
mock.module('react',()=>({
 useReducer:(reducer,initial)=>{state??=initial;return [state,action=>{state=reducer(state,action);}];},
 useRef:current=>({current}),
}));
mock.module('../../src/components/ui/haptics',()=>({haptic:()=>{}}));
mock.module('../../src/i18n/language-provider',()=>({useTranslation:()=>text=>text}));
mock.module('../../src/lib/permission-error',()=>({PermissionError:class extends Error{}}));
mock.module('../../src/editor/editing-provider',()=>({useEditing:()=>({faces:{prepare:photo=>photo}})}));
mock.module('../../src/library/catalog-provider',()=>({useCatalog:()=>({db:{settings:{}}})}));
let failing=false;
mock.module('../../src/export/export-batch',()=>({exportBatch:async({photos})=>{
 if(failing)throw new Error('No space');
 return photos.length;
}}));
mock.module('../../src/export/export-motion-gif',()=>({exportMotionGif:async()=>{}}));

const {usePhotoExport}=await import('../../src/export/use-photo-export.ts');
const {askForReview,noteExport,openStorePage}=await import('../../src/review/review.ts');
const photo={id:'a',name:'a'};
const settle=()=>new Promise(resolve=>setTimeout(resolve,800));
const saved=()=>JSON.parse(stored.get('granea.review.1')??'null');
async function exportOnce(share=false){
 await usePhotoExport().exportPhotos([photo],share);
 const before=requests;
 await Promise.resolve();
 assert.equal(requests,before,'nothing is asked while the result is on screen');
 usePhotoExport().close();
 assert.equal(state.kind,'idle','closing the result never waits for the store');
}

setSystemTime(start);
for(let i=0;i<6;i++)await exportOnce();
await settle();
assert.deepEqual({reads,writes},{reads:6,writes:6});
assert.equal(requests,0,'one busy day is not enough');

setSystemTime(start+2*day);
await exportOnce(true);
await settle();
assert.equal(requests,0,'sharing is not a saved export');

failing=true;
await exportOnce();
await settle();
assert.equal(requests,0,'never after an error');
assert.equal(saved().exports,0);
failing=false;
await exportOnce();
await settle();
assert.equal(requests,0,'the count starts again after an error');

for(let i=0;i<3;i++)await exportOnce();
phone.AppState.currentState='background';
await exportOnce();
await settle();
assert.equal(requests,0,'never over another app');
phone.AppState.currentState='active';

available=false;
await exportOnce();
await settle();
assert.equal(requests,0);
available=true;
refuse=true;
await exportOnce();
await settle();
assert.equal(requests,1,'asks once, and a store that refuses stays silent');
assert.equal(saved().asked.version,'1.0.0');
refuse=false;

setSystemTime(start+400*day);
for(let i=0;i<6;i++)await exportOnce();
setSystemTime(start+402*day);
await exportOnce();
await settle();
assert.equal(requests,1,'one request per version, however long ago');
app.expoConfig.version='1.1.0';
await exportOnce();
await settle();
assert.equal(requests,2);

stored.set('granea.review.1','{broken');
await exportOnce();
await settle();
assert.equal(saved().exports,1,'damaged data starts over');
assert.equal(requests,2);

// These counts are below the prompt threshold, so only the serial queue needs to drain.
const drain=()=>new Promise(resolve=>setImmediate(resolve));
reads=writes=0;
askForReview();
await drain();
assert.deepEqual({reads,writes},{reads:1,writes:0},'a second check reads again');

for(const failure of ['read','write']){
 noteExport(true);
 await drain();
 const previous=saved();
 reads=writes=0;
 failRead=failure==='read';
 failWrite=failure==='write';
 await exportOnce();
 await drain();
 assert.deepEqual({reads,writes},{reads:2,writes:failure==='read'?0:1},'a failed update forces a fresh read');
 assert.deepEqual(saved(),previous);
 assert.equal(requests,2);
}

await openStorePage();
refuseMarket=true;
await openStorePage();
phone.Platform.OS='ios';
await openStorePage();
assert.deepEqual(opened,[
 'market://details?id=cc.evuo.granea',
 'https://play.google.com/store/apps/details?id=cc.evuo.granea',
 'https://apps.apple.com/app/id6849862372?action=write-review',
]);
