import {expect,test} from 'bun:test';
import {createAreaCache} from '../src/masks/area-cache';
import {foundArea,maxStrokes,newArea,type RasterArea} from '../src/masks/mask-model';
import {applyStroke,emptyArea,invertArea,type Distances} from '../src/masks/mask-raster';

const width=64,height=48;
const painted=(row:number,count:number)=>({...newArea('Pintada'),strokes:Array.from({length:count},(_,i)=>({path:[i/maxStrokes,row/20],size:.06,add:i%5!==4}))}) as RasterArea;
const first=(area:RasterArea,count:number)=>({...area,strokes:area.strokes.slice(0,count)});
/** Fails instead of hanging when a preparation never ends. */
function pauses(limit=500){
 let count=0;
 return ()=>++count>limit?Promise.reject(new Error('It never ends')):Promise.resolve();
}
const empty=()=>createAreaCache(()=>Promise.resolve(emptyArea(width,height)));

test('the preview shows several painted masks, and sliders replay no strokes',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/mask-texture-integration.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
},30000);

test('preparing a long mask keeps the finished areas of the others',async()=>{
 const cache=empty(),pause=pauses();
 const areas=Array.from({length:6},(_,i)=>painted(i,maxStrokes)),ready:Distances[]=[];
 for(const area of areas)ready.push(await cache.prepare(area,width,height,pause));
 expect(areas.map(area=>cache.now(area,width,height))).toEqual(ready);
 areas.forEach((area,i)=>expect(cache.now(area,width,height)).toBe(ready[i]));
});

test('a finished area stays finished when a longer one starts from it',async()=>{
 const cache=empty(),pause=pauses();
 const long=painted(1,maxStrokes),short=first(long,9);
 const ready=await cache.prepare(short,width,height,pause);
 await cache.prepare(long,width,height,pause);
 await cache.prepare(painted(2,maxStrokes),width,height,pause);
 expect(cache.now(short,width,height)).toBe(ready);
});

test('a step on the way becomes finished once the preview uses it',async()=>{
 const cache=empty(),pause=pauses();
 const long=painted(1,30);
 await cache.prepare(long,width,height,pause);
 // Undo reaches it without replaying the whole mask.
 const undone=cache.now(first(long,28),width,height);
 expect(undone).toBeDefined();
 await cache.prepare(painted(2,maxStrokes),width,height,pause);
 expect(cache.now(first(long,28),width,height)).toBe(undone);
});

test('a cache full of finished areas still prepares the next one and drops only the oldest',async()=>{
 const cache=empty(),pause=pauses();
 const areas=Array.from({length:12},(_,i)=>painted(i,10)),next=painted(12,maxStrokes);
 for(const area of areas)await cache.prepare(area,width,height,pause);
 const ready=await cache.prepare(next,width,height,pause);
 expect(cache.now(next,width,height)).toBe(ready);
 expect(areas.map(area=>!!cache.now(area,width,height))).toEqual([false,...Array<boolean>(11).fill(true)]);
});

test('two photos with every mask stay ready when they are opened in turn',async()=>{
 const cache=empty(),pause=pauses(1000);
 const photos=[0,6].map(start=>Array.from({length:6},(_,i)=>painted(start+i,maxStrokes)));
 await Promise.all(photos.map(async areas=>{for(const area of areas)await cache.prepare(area,width,height,pause);}));
 for(let turn=0;turn<3;turn++)for(const area of photos.flat())expect(cache.now(area,width,height)).toBeDefined();
});

test('overlapping requests build one area at a time and share it',async()=>{
 const cache=empty(),area=painted(3,30);
 let waiting=0,most=0,count=0;
 const pause=async()=>{count++;most=Math.max(most,++waiting);await Promise.resolve();waiting--;};
 const [one,two,other]=await Promise.all([cache.prepare(area,width,height,pause),cache.prepare({...area,soft:3},width,height,pause),cache.prepare(painted(4,30),width,height,pause)]);
 expect(two).toBe(one);
 expect(other).not.toBe(one);
 expect(most).toBe(1);
 expect(count).toBe(28);
});

test('a failed or interrupted request does not block the ones behind it',async()=>{
 const cache=createAreaCache(()=>Promise.reject(new Error('gone')));
 const results=await Promise.allSettled([
  cache.prepare(foundArea('Cielo','gone') as RasterArea,width,height,pauses()),
  cache.prepare(painted(1,30),width,height,()=>Promise.reject(new Error('stopped'))),
  cache.prepare(painted(2,30),width,height,pauses()),
 ]);
 expect(results.map(result=>result.status)).toEqual(['rejected','rejected','fulfilled']);
});

test('the pixels are the ones of applying every stroke in order',async()=>{
 const file=applyStroke(emptyArea(width,height),{path:[.2,.2,.8,.8],size:.3,add:true});
 for(const kind of ['Sujeto','Fondo'] as const)for(const count of [0,1,2,3,29,maxStrokes]){
  const cache=createAreaCache(()=>Promise.resolve(file));
  const area={...foundArea(kind,'file'),strokes:painted(6,count).strokes} as RasterArea;
  const expected=area.strokes.reduce((result,stroke)=>applyStroke(result,stroke),kind==='Fondo'?invertArea(file):file);
  expect(await cache.prepare(area,width,height,pauses())).toEqual(expected);
 }
});
