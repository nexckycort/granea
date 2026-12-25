import {expect,test} from 'bun:test';
import {depthQueue,ScanCancelled,type Measured} from '../src/lens/depth-queue';

const map={width:1,height:1,data:new Uint8Array(1)};
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function bench(){
 const runs:{uri:string;signal:AbortSignal;finish:(value:Measured)=>void;fail:(error:Error)=>void}[]=[];
 const measure=depthQueue<{uri:string}>(({uri},signal)=>new Promise((finish,fail)=>{runs.push({uri,signal,finish,fail});}));
 return {runs,measure};
}

test('versions and exports of one photo share a scan, and photos are measured one at a time',async()=>{
 const {runs,measure}=bench();
 const first=measure({uri:'a'}),second=measure({uri:'a'}),other=measure({uri:'b'});
 await tick();
 expect(runs.map(run=>run.uri)).toEqual(['a']);
 runs[0]!.finish({map,focus:.4});
 expect((await first).focus).toBe(.4);
 expect(await second).toBe(await first);
 await tick();
 expect(runs.map(run=>run.uri)).toEqual(['a','b']);
 runs[1]!.finish({map,focus:1});
 await other;
});

test('leaving stops a scan only when nobody else waits for it',async()=>{
 const {runs,measure}=bench();
 const editor=new AbortController();
 const cancelled=measure({uri:'a'},editor.signal),exported=measure({uri:'a'});
 cancelled.catch(()=>{});
 await tick();
 editor.abort();
 await expect(cancelled).rejects.toBeInstanceOf(ScanCancelled);
 expect(runs[0]!.signal.aborted).toBe(false);
 runs[0]!.finish({map,focus:.2});
 expect((await exported).focus).toBe(.2);
});

test('a cancelled scan reaches nobody, and asking again starts a new one',async()=>{
 const {runs,measure}=bench();
 const editor=new AbortController(),queued=new AbortController();
 const cancelled=measure({uri:'a'},editor.signal),waiting=measure({uri:'b'},queued.signal);
 cancelled.catch(()=>{});waiting.catch(()=>{});
 await tick();
 editor.abort();queued.abort();
 expect(runs[0]!.signal.aborted).toBe(true);
 const again=measure({uri:'a'});
 runs[0]!.finish({map,focus:0});
 await tick();
 expect(runs.map(run=>run.uri)).toEqual(['a','a']);
 runs[1]!.fail(new Error('busy'));
 await expect(again).rejects.toThrow('busy');
 const retried=measure({uri:'a'});
 await tick();
 runs[2]!.finish({map,focus:.9});
 expect((await retried).focus).toBe(.9);
 await expect(waiting).rejects.toBeInstanceOf(ScanCancelled);
});
