import {expect,test} from 'bun:test';
import {rebuildHole} from '../src/retouch/rebuild';
import {createCut} from '../src/retouch/cut';
import {assignShifts} from '../src/retouch/shifts';
import {decodeOffset,encodeOffset} from '../src/retouch/membrane';
import {defaults,type Stroke} from '../src/retouch/model';
import {asset,build,paint,pixels,raster} from './fixtures/retouch-skia';

async function erase(image:ReturnType<typeof paint>,strokes:Stroke[],cancelled=()=>false){
 const renderer=raster.createRenderer(image);
 const operations=await build.addStrokes({operations:[],strokes,tool:'Borrar',settings:defaults.Borrar,open:false,render:renderer.render,cancelled});
 return operations&&{operations,before:pixels(renderer.base),after:pixels(renderer.render(operations))};
}
const dot=(x:number,y:number,radius:number):Stroke=>({points:[x,y],radius});
const noise=(x:number,y:number)=>((Math.imul(x*374761393+y*668265263,1274126177)>>>16)%17)-8;
/** Average of a channel over a small square. */
function level(data:Uint8Array,width:number,x:number,y:number,channel=1,size=4){
 let sum=0;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++)sum+=data[((y+j)*width+x+i)*4+channel]!;
 return sum/size/size;
}

for(const transpose of [false,true])test('rebuild reaches an isolated cell on the last '+(transpose?'row':'column'),async()=>{
 const cols=101,rows=101,count=cols*rows;
 const index=(x:number,y:number)=>transpose?x*cols+y:y*cols+x;
 const hole=new Uint8Array(count);
 for(let y=20;y<80;y++)hole[index(60,y)]=1;
 const edge=index(100,50);
 hole[edge]=1;
 const result=await rebuildHole({cols,rows,hole,rgb:new Float32Array(count*3)},
  {cols,rows,scale:1,pixels:new Uint8Array(count*4)},()=>false);
 expect(result).toBeDefined();
 expect(Math.hypot(result!.dx[edge],result!.dy[edge])).toBeGreaterThan(0);
});

test('a cut separates the two sides at the weakest link',()=>{
 const cut=createCut(4,8);
 cut.clear();
 // A chain 0-1-2-3 that wants to start with the source and end with the sink.
 cut.node(0,0,100);cut.node(3,100,0);
 cut.link(0,1,9,9);cut.link(1,2,2,2);cut.link(2,3,7,7);
 cut.solve();
 expect([0,1,2,3].map(cut.isSource)).toEqual([true,true,false,false]);
});

test('offsets keep quarters of a cell',()=>{
 const data=new Uint8Array(4);
 for(const [x,y] of [[.25,-.75],[-511.5,511.75],[37,-202.25]] as const){
  encodeOffset(data,0,x,y);
  expect(decodeOffset(data,0)).toEqual([x,y]);
 }
});

test('a slanted edge crosses a large hole without a step',async()=>{
 const size=400,edge=(x:number)=>x*.5+100;
 const result=await erase(paint(size,size,(_u,_v,x,y)=>{
  if(Math.hypot(x-200,y-200)<75)return [220,30,30];
  const g=noise(x,y)/2;
  return y>edge(x)?[90+g,110+g,60+g]:[150+g,180+g,215+g];
 }),[dot(.5,.5,.2)]);
 for(let x=130;x<=270;x+=10){
  expect(level(result!.after,size,x,Math.round(edge(x))-22,2)).toBeGreaterThan(170);
  expect(level(result!.after,size,x,Math.round(edge(x))+18,2)).toBeLessThan(105);
 }
 // Nothing of the object is left.
 for(let y=140;y<260;y+=8)for(let x=140;x<260;x+=8)expect(level(result!.after,size,x,y,0)).toBeLessThan(175);
},30000);

test('a repeated pattern stays in phase inside the hole',async()=>{
 const size=400,tile=(x:number,y:number)=>x%50<10||y%40<8;
 const result=await erase(paint(size,size,(_u,_v,x,y)=>{
  if(Math.hypot(x-200,y-200)<80)return [220,30,30];
  return tile(x,y)?[70,55,50]:[190,175,150];
 }),[dot(.5,.5,.22)]);
 let right=0,total=0;
 for(let y=130;y<270;y+=5)for(let x=130;x<270;x+=5){
  total++;
  if(level(result!.after,size,x,y,1,1)<115===tile(x,y))right++;
 }
 expect(right/total).toBeGreaterThan(.93);
},30000);

test('a person as tall as most of the photo is erased and the horizon goes on',async()=>{
 const image=asset('person.jpg'),width=image.width();
 const result=await erase(image,[
  {points:[.51,.24,.5,.3,.47,.45,.47,.55],radius:.075},{points:[.55,.35,.6,.5,.58,.6],radius:.05},{points:[.42,.38,.41,.52],radius:.04},
  {points:[.47,.6,.46,.7,.42,.85,.55,.87,.55,.7,.5,.7,.48,.85],radius:.09},{points:[.5,.9,.52,.95],radius:.06},
 ]);
 // The sky above the horizon is light and the sea below it is darker, as on the side that was not painted.
 for(const x of [480,520,560,600]){
  expect(level(result!.after,width,x,405,1,12)).toBeGreaterThan(165);
  expect(level(result!.after,width,x,500,1,12)).toBeLessThan(150);
 }
 // The white dress is gone.
 for(let y=700;y<1050;y+=50)expect(level(result!.after,width,520,y,1,12)).toBeLessThan(165);
 // Pixels away from the mark are the same.
 expect(result!.after.subarray(0,width*4*200)).toEqual(result!.before.subarray(0,width*4*200));
},60000);

test('rebuilding a large area can be cancelled halfway',async()=>{
 let checks=0;
 const image=paint(300,300,(_u,_v,x,y)=>[120+noise(x,y),110,100]);
 expect(await erase(image,[dot(.5,.5,.2)],()=>++checks>3)).toBeUndefined();
 expect(checks).toBeLessThan(8);
});

test('a hole that no copy can fill is left to the fallback',async()=>{
 const cols=20,rows=20,hole=new Uint8Array(400).fill(1);
 hole.fill(0,0,20);
 expect(await assignShifts({cols,rows,hole,rgb:new Float32Array(1200).fill(90)},()=>false)).toBeUndefined();
});
