import {expect,test} from 'bun:test';
import type {Raster} from '../src/cutout/mask-math';
import type {DepthMap} from '../src/lens/depth';
import {refineDepth} from '../src/lens/depth-refine';
import {releasedRefineDepth} from './fixtures/released-depth-refine';

function random(seed:number){
 return ()=>{
  seed=seed+0x6D2B79F5|0;
  let value=Math.imul(seed^seed>>>15,1|seed);
  value=value+Math.imul(value^value>>>7,61|value)^value;
  return ((value^value>>>14)>>>0)/2**32;
 };
}
type Place=(x:number,y:number)=>number;
/** Nearness from 0 to 255, or a little past it. */
const scenes:Record<string,(next:()=>number)=>Place>={
 noise:next=>()=>next()*256,
 flat:next=>{const value=next()*255;return ()=>value;},
 // Around the limits from which a step counts as an edge.
 faint:next=>{const value=next()*220,range=8+next()*18;return ()=>value+next()*range;},
 slope:next=>{const value=next()*255,across=(next()-.5)*12,down=(next()-.5)*12;return (x,y)=>value+across*x+down*y;},
 ramp:next=>{
  const near=next()*255,far=next()*255,at=next()*50,width=.5+next()*12,turn=next()*7;
  return (x,y)=>far+(near-far)*Math.max(0,Math.min(1,(x*Math.cos(turn)+y*Math.sin(turn)-at)/width));
 },
 disc:next=>{
  const near=next()*255,far=next()*255,cx=next()*50,cy=next()*40,radius=1+next()*20,soft=.5+next()*6;
  return (x,y)=>far+(near-far)*Math.max(0,Math.min(1,(radius-Math.hypot(x-cx,y-cy))/soft));
 },
 specks:next=>{const value=next()*255;return ()=>next()<.02?next()*255:value;},
};
const sizes=[[1,1],[1,30],[30,1],[2,2],[3,5],[4,4],[5,9],[8,8],[13,13],[16,20],[31,18],[33,47],[50,37]] as const;

function finish(steps:Generator<undefined,DepthMap>){
 for(;;){const step=steps.next();if(step.done)return step.value;}
}
function compare(name:string,map:DepthMap,colors:Raster){
 const before=map.data.slice(),refined=finish(refineDepth(map,colors)),released=finish(releasedRefineDepth(map,colors));
 if(Buffer.compare(refined.data,released.data))throw new Error(`Different bytes: ${name}, ${map.width}×${map.height}`);
 expect(Buffer.compare(map.data,before)).toBe(0);
 return Buffer.compare(refined.data,before)!==0;
}

test('every place of a refined map equals the released one',()=>{
 const next=random(11);
 let changed=0;
 for(const [name,scene] of Object.entries(scenes)){
  for(let round=0;round<600;round++){
   const [width,height]=sizes[round%sizes.length],near=scene(next),data=new Uint8Array(width*height),pixels=new Uint8Array(width*height*4);
   // Colours follow the map, ignore it or are all alike.
   const kind=Math.floor(next()*3),tint=[next(),next(),next()],grain=next()*40;
   for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
    data[i]=Math.max(0,Math.min(255,Math.round(near(x,y))));
    for(let c=0;c<3;c++)pixels[i*4+c]=kind===2?tint[c]*255:Math.max(0,Math.min(255,(kind?next()*255:data[i]*tint[c])+(next()-.5)*grain));
    pixels[i*4+3]=255;
   }
   if(compare(name,{width,height,data},{width,height,pixels}))changed++;
  }
 }
 // Comparing means little when nothing is refined.
 expect(changed).toBeGreaterThan(1000);
},30000);

test('places far from any edge are read once',()=>{
 const width=160,height=120,data=new Uint8Array(width*height).fill(90),pixels=new Uint8Array(width*height*4);
 let reads=0;
 // Copies are counted too, because the last pass works on one.
 const counted=(values:Uint8Array):Uint8Array=>new Proxy(values,{
  get(target,key){
   if(key==='slice')return ()=>counted(target.slice());
   if(typeof key==='string'&&/^\d+$/.test(key))reads++;
   return Reflect.get(target,key,target) as unknown;
  },
 });
 finish(refineDepth({width,height,data:counted(data)},{width,height,pixels}));
 expect(reads).toBe(width*height);
});
