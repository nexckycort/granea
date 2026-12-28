import {afterEach,expect,spyOn,test} from 'bun:test';
import {createCut} from '../src/retouch/cut';
import {makeField} from '../src/retouch/field';
import {blendPatch} from '../src/retouch/membrane';
import {defaults,type Stroke} from '../src/retouch/model';
import {rebuildHole} from '../src/retouch/rebuild';
import {assignShifts} from '../src/retouch/shifts';
import {createCut as releasedCut,assignShifts as releasedAssign} from './fixtures/released-shifts';
import {rebuildHole as releasedRebuild} from './fixtures/released-rebuild';
import {blendPatch as releasedBlend} from './fixtures/released-blend';
import {asset,build,paint,raster} from './fixtures/retouch-skia';

const going=()=>false;
function createRandom(seed:number){
 let state=seed;
 return ()=>{
  state=state+0x6d2b79f5|0;
  let t=Math.imul(state^state>>>15,1|state);
  t=t+Math.imul(t^t>>>7,61|t)^t;
  return ((t^t>>>14)>>>0)/4294967296;
 };
}

test('the faster cut leaves the same nodes beside the source',()=>{
 const random=createRandom(3);
 for(let round=0;round<3000;round++){
  const wide=1+Math.floor(random()*12),count=wide*(1+Math.floor(random()*12)),whole=random()<.5;
  // Few different costs give many equally cheap cuts. The largest ones are those of forbidden places.
  const largest=[3,200,1e5][round%3]!,value=(most:number)=>whole?Math.floor(random()*most):random()*most;
  const cuts=[releasedCut(count,count*2),createCut(count,count*2)];
  for(const cut of cuts)cut.clear();
  for(let i=0;i<count;i++)for(const j of [i%wide<wide-1?i+1:-1,i+wide<count?i+wide:-1]){
   if(j<0||random()<.1)continue;
   const forward=value(Math.min(300,largest)),back=random()<.7?0:value(Math.min(300,largest));
   for(const cut of cuts)cut.link(j,i,forward,back);
  }
  for(let i=0;i<count;i++){
   const here=value(largest),there=random()<.1?here:value(largest);
   for(const cut of cuts)cut.node(i,here,there);
  }
  const [expected,sides]=cuts.map(cut=>{cut.solve();return Array.from({length:count},(_,i)=>cut.isSource(i));});
  expect(sides).toEqual(expected!);
 }
},30000);

const scenes:Record<string,(x:number,y:number,random:()=>number)=>number[]>={
 flat:()=>[90,90,90],
 black:()=>[0,0,0],
 noise:(_x,_y,random)=>[random()*255,random()*255,random()*255],
 pattern:(x,y)=>[x%7<3?200:40,y%5<2?180:60,90],
 checks:(x,y)=>(Math.floor(x/4)+Math.floor(y/6))%2?[255,255,255]:[0,0,0],
 horizon:(x,y,random)=>y<30+x*.2?[110,150+y*.3,220]:[70+random()*40,110,50],
};
const holes:Record<string,(x:number,y:number,cols:number,rows:number)=>boolean>={
 cell:(x,y,cols,rows)=>x===cols>>1&&y===rows>>1,
 disc:(x,y,cols,rows)=>Math.hypot(x-cols/2,y-rows/2)<cols*.18,
 wide:(x,y,cols,rows)=>Math.hypot((x-cols/2)/2,y-rows/2)<cols*.15,
 thin:(x,y,cols,rows)=>Math.abs(x-cols/2)<1&&Math.abs(y-rows/2)<rows*.4,
 border:(x,y,cols,rows)=>x<cols*.2&&Math.abs(y-rows/2)<rows*.2,
 corner:(x,y,cols,rows)=>x>cols*.75&&y>rows*.75,
 two:(x,y,cols,rows)=>Math.hypot(x-cols*.3,y-rows*.3)<5||Math.hypot(x-cols*.7,y-rows*.6)<8,
 most:(x,y)=>x>2||y>2,
 everything:()=>true,
};
test('every scene and hole gets the same copies as before',async()=>{
 const random=createRandom(9);
 let rebuilt=0,refused=0;
 // The first size is searched as it is. The second one has holes that are searched at half the size.
 for(const [cols,rows,scale] of [[37,44,2],[130,118,1]] as const)for(const [scene,color] of Object.entries(scenes)){
  const width=cols*scale,pixels=new Uint8Array(width*rows*scale*4),small=new Uint8Array(cols*rows*4);
  for(let y=0;y<rows*scale;y++)for(let x=0;x<width;x++)pixels.set([...color(x/scale,y/scale,random),255],(y*width+x)*4);
  for(let p=0;p<cols*rows;p++)for(let c=0;c<4;c++)small[p*4+c]=pixels[(Math.floor(p/cols)*scale*width+p%cols*scale)*4+c]!;
  for(const [hole,covers] of Object.entries(holes)){
   const field=makeField(small,Uint8Array.from({length:cols*rows},(_,p)=>covers(p%cols,Math.floor(p/cols),cols,rows)?255:0),cols,rows);
   const detail={pixels,cols:width,rows:rows*scale,scale};
   const expected=await releasedRebuild(field,detail,going),name=[scene,hole,cols].join(' ');
   expect({name,result:await rebuildHole(field,detail,going)}).toEqual({name,result:expected});
   if(cols<50)expect({name,map:await assignShifts(field,going)}).toEqual({name,map:await releasedAssign(field,going)});
   if(!expected){refused++;continue;}
   rebuilt++;
   for(const [limit,pull] of [[48,.03],[100,0]] as const){
    expect({name,patch:await blendPatch(field,expected.dx,expected.dy,limit,pull,going)}).toEqual({name,patch:releasedBlend(field,expected.dx,expected.dy,limit,pull)});
   }
  }
 }
 expect(rebuilt).toBeGreaterThan(60);
 expect(refused).toBeGreaterThan(10);
},120000);

test('objects in a real photo get the same copies as before',async()=>{
 const image=asset('person.jpg'),cols=150,rows=150,scale=4;
 const read=(size:number)=>raster.readArea(image,{x:0,y:200,width:image.width(),height:image.width()},size,size);
 const small=read(cols),detail={pixels:read(cols*scale),cols:cols*scale,rows:rows*scale,scale};
 for(const [cx,cy,wide,high] of [[78,70,14,36],[40,60,20,20],[120,110,30,9]] as const){
  const field=makeField(small,Uint8Array.from({length:cols*rows},(_,p)=>Math.hypot((p%cols-cx)/wide,(Math.floor(p/cols)-cy)/high)<1?255:0),cols,rows);
  const expected=await releasedRebuild(field,detail,going);
  expect(expected).toBeDefined();
  expect(await rebuildHole(field,detail,going)).toEqual(expected);
 }
},60000);

const spies:{mockRestore():void}[]=[];
afterEach(()=>{for(const spy of spies.splice(0))spy.mockRestore();});
/** A phone so slow that each part of the work takes longer than a turn. */
function slowPhone(){
 let now=0;
 spies.push(spyOn(Date,'now').mockImplementation(()=>now+=20));
}
const mark:Stroke={points:[.5,.5],radius:.12};
function erase(tool:'Borrar'|'Corrector',cancelled:()=>boolean){
 const image=paint(200,200,(u,v,x,y)=>[(x*7+y*3)%50+100*u,120+60*v,90]);
 const renderer=raster.createRenderer(image);
 return build.addStrokes({operations:[],strokes:[mark],tool,settings:defaults[tool],offset:undefined,open:false,render:renderer.render,cancelled});
}

test('leaving while a slow phone searches stops the search before any copy is chosen',async()=>{
 slowPhone();
 let left=false,turns=0;
 const leaving=setInterval(()=>{turns++;left=turns>=5;},0);
 let checks=0;
 try{expect(await erase('Borrar',()=>{checks++;return left;})).toBeUndefined();}
 finally{clearInterval(leaving);}
 expect(checks).toBeLessThan(60);
});

test('a slow phone gets its turns during the whole search, with the same result',async()=>{
 const expected=await erase('Borrar',going);
 slowPhone();
 const timers=spyOn(globalThis,'setTimeout');
 spies.push(timers);
 expect(await erase('Borrar',going)).toEqual(expected!);
 // One for every small part, made with a timer because Bun has no idle time. The released search gave way at most once for each displacement and round.
 expect(timers.mock.calls.length).toBeGreaterThan(200);
});

test('healing a spot gives way, and stops when the screen closes',async()=>{
 let left=false;
 const working=erase('Corrector',()=>left);
 left=true;
 expect(await working).toBeUndefined();
});
