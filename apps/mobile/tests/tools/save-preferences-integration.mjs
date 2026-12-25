import {mock} from 'bun:test';
import assert from 'node:assert/strict';

// A hook host that runs an effect again only when its dependencies change.
let slots=[],cursor=0;
mock.module('react',()=>({
 useRef:initial=>slots[cursor++]??=({current:initial}),
 useEffect:(fn,deps)=>{
  const i=cursor++,last=slots[i];
  if(last?.deps.every((value,index)=>Object.is(value,deps[index])))return;
  last?.cleanup?.();
  slots[i]={deps,cleanup:fn()};
 },
}));
const listeners=new Set();
mock.module('react-native',()=>({AppState:{addEventListener:(_,listener)=>{listeners.add(listener);return {remove:()=>listeners.delete(listener)};}}}));
const saved=[];
mock.module('../../src/library/storage',()=>({saveCameraPreferences:async value=>{saved.push(value);}}));
const {useSavePreferences}=await import('../../src/camera/use-save-preferences.ts');
const render=(prefs,ready=true)=>{cursor=0;useSavePreferences(prefs,ready);};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const roll={id:'roll-1',size:24,used:0};

render({roll},false);
assert.deepEqual(saved,[]);
render({roll});
saved.length=0;

// Nothing may wait here: shots follow each other faster than a slider settles, and the app can be closed at any time.
for(let used=1;used<=3;used++){
 render({roll:{...roll,used}});
 assert.equal(saved.at(-1)?.roll.used,used);
}
// Loading another roll starts the count again.
render({roll:{...roll,id:'roll-2'}});
assert.equal(saved.at(-1).roll.id,'roll-2');

// A drag is stored once, with its last value.
saved.length=0;
for(const exposure of [1,2,3])render({roll,exposure});
assert.deepEqual(saved,[]);
await wait(600);
assert.deepEqual(saved.map(({exposure})=>exposure),[3]);

// Leaving the app does not wait for the drag to settle.
render({roll,exposure:4});
for(const listener of listeners)listener('background');
assert.equal(saved.at(-1).exposure,4);
process.exit(0);
