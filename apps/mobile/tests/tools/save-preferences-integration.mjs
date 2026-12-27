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
let nextWrite;
mock.module('../../src/library/storage',()=>({saveCameraPreferences:async value=>{saved.push(value);const result=nextWrite;nextWrite=undefined;return result;}}));
const {useSavePreferences}=await import('../../src/camera/use-save-preferences.ts');
const render=(prefs,ready=true)=>{cursor=0;useSavePreferences(prefs,ready);};
const timers=new Set();
globalThis.setTimeout=(fn,ms)=>{assert.equal(ms,500);timers.add(fn);return fn;};
globalThis.clearTimeout=fn=>timers.delete(fn);
const settle=async()=>{
 await Bun.sleep(0);
 for(const fn of timers){timers.delete(fn);fn();}
};
const leave=()=>{for(const listener of listeners)listener('background');};
const exposures=()=>saved.map(({exposure})=>exposure);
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
await settle();
assert.deepEqual(exposures(),[3]);

// Leaving the app does not wait for the drag to settle.
render({roll,exposure:4});
leave();
assert.deepEqual(exposures(),[3,4]);
await settle();
assert.deepEqual(exposures(),[3,4]);

// The timer still retries an unsuccessful or outstanding write.
saved.length=0;
nextWrite=Promise.reject(new Error('write failed'));
render({roll,exposure:5});
leave();
await settle();
assert.deepEqual(exposures(),[5,5]);

saved.length=0;
nextWrite=new Promise(()=>{});
render({roll,exposure:6});
leave();
await settle();
assert.deepEqual(exposures(),[6,6]);

// A late confirmation must not suppress the next drag.
saved.length=0;
render({roll,exposure:7});
leave();
render({roll,exposure:8});
await settle();
assert.deepEqual(exposures(),[7,8]);
