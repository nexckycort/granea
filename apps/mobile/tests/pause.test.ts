import {afterEach,expect,spyOn,test} from 'bun:test';
import {pause,timerPause} from '../src/lib/pause';
import {createAreaCache} from '../src/masks/area-cache';
import {emptyArea} from '../src/masks/mask-raster';
import {findHair} from '../src/retouch/hair-mask';
import {rebuildHole} from '../src/retouch/rebuild';
import {frontalFace} from './fixtures/face';

type Idle=(callback:()=>void,options?:{timeout?:number})=>number;
const scope=globalThis as {requestIdleCallback?:Idle};
const spies:{mockRestore():void}[]=[];
afterEach(()=>{delete scope.requestIdleCallback;for(const spy of spies.splice(0))spy.mockRestore();});

/** The search pauses by the clock, so each part of it has to take longer than a turn. */
function slowClock(){
 let now=0;
 spies.push(spyOn(Date,'now').mockImplementation(()=>now+=20));
}
/** Idle work of React Native: it runs when no other task waits, and never inside the call that asks for it. */
function phone(){
 const timeouts:(number|undefined)[]=[];
 scope.requestIdleCallback=(callback,options)=>{timeouts.push(options?.timeout);setImmediate(callback);return timeouts.length;};
 const timers=spyOn(globalThis,'setTimeout');
 spies.push(timers);
 return {timeouts,timers};
}

test('a pause waits for idle time and not for a timer, which Android ties to the next frame',async()=>{
 const {timeouts,timers}=phone();
 let resumed=false;
 const waiting=pause().then(()=>{resumed=true;});
 await Promise.resolve();
 expect(resumed).toBe(false);
 await waiting;
 expect(timers).not.toHaveBeenCalled();
 // Without a timeout, idle work may be put off for five minutes.
 expect(timeouts).toEqual([expect.any(Number)]);
 expect(timeouts[0]).toBeGreaterThan(0);
});

test('a pause uses a timer where there is no idle time',async()=>{
 const timers=spyOn(globalThis,'setTimeout');
 spies.push(timers);
 await pause();
 expect(timers).toHaveBeenCalledTimes(1);
});

test('steps on the GPU keep their timer, which stops in the background on Android',async()=>{
 const {timeouts,timers}=phone();
 await timerPause();
 expect(timers).toHaveBeenCalledTimes(1);
 expect(timeouts).toHaveLength(0);
});

function hole(){
 const cols=60,rows=60,rgb=Float32Array.from({length:cols*rows*3},(_,i)=>(i*7)%50+(i%cols));
 const field={cols,rows,rgb,hole:Uint8Array.from({length:cols*rows},(_,p)=>Math.hypot(p%cols-30,Math.floor(p/cols)-30)<9?1:0)};
 return {field,detail:{pixels:new Uint8Array(cols*rows*4).fill(90),cols,rows,scale:1}};
}

test('what is waiting runs between the steps of a search, with the same result',async()=>{
 const {field,detail}=hole(),expected=await rebuildHole(field,detail,()=>false);
 const {timeouts,timers}=phone();
 slowClock();
 let touches=0,done=false;
 const touch=()=>{touches++;if(!done)setImmediate(touch);};
 setImmediate(touch);
 const result=await rebuildHole(field,detail,()=>false);
 done=true;
 expect(result).toEqual(expected!);
 expect(timeouts.length).toBeGreaterThan(3);
 expect(touches).toBeGreaterThanOrEqual(timeouts.length);
 expect(timers).not.toHaveBeenCalled();
});

test('a search stops at the pause in which the screen was closed',async()=>{
 const {field,detail}=hole(),{timeouts}=phone();
 slowClock();
 expect(await rebuildHole(field,detail,()=>timeouts.length===3)).toBeUndefined();
 expect(timeouts).toHaveLength(3);
});

test('the selection of hair stops at the pause in which the screen was closed',async()=>{
 const {timeouts,timers}=phone();
 const read=(_box:unknown,cols:number,rows:number)=>Uint8Array.from({length:cols*rows*4},(_,i)=>(i*7)%200);
 expect(await findHair({face:frontalFace,width:400,height:400,read,cancelled:()=>timeouts.length===2})).toBeUndefined();
 expect(timeouts).toHaveLength(2);
 expect(timers).not.toHaveBeenCalled();
});

test('a mask with many strokes gives way with the same pause',async()=>{
 const {timeouts,timers}=phone();
 const cache=createAreaCache(()=>Promise.resolve(emptyArea(8,8)));
 const strokes=Array.from({length:6},(_,i)=>({path:[.1*i,.2,.1*i+.1,.8],size:.1,add:true}));
 await cache.prepare({kind:'Pintada',strokes,shift:0,soft:.5},16,16,pause);
 expect(timeouts.length).toBeGreaterThan(0);
 expect(timers).not.toHaveBeenCalled();
});
