import {expect,test} from 'bun:test';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {translators} from '../src/i18n/copy';
import {retouchCopy} from '../src/i18n/retouch-copy';
import {hexLab,oklab} from '../src/retouch/color';
import {decodeOffset,encodeOffset} from '../src/retouch/membrane';
import {defaults,emptyHistory,hairNames,push,redo,retune,tools,undo,type Operation,type Stroke,type Tool} from '../src/retouch/model';
import {asset,build,decode,paint,pixels,raster} from './fixtures/retouch-skia';

const dot=(x:number,y:number,radius:number):Stroke=>({points:[x,y],radius});
const grain=(x:number,y:number)=>((Math.imul(x*374761393+y*668265263,1274126177)>>>16)%17)-8;
async function mark(image:ReturnType<typeof paint>,tool:Tool,strokes:Stroke[],amount=100,offset?:{dx:number;dy:number}){
 const renderer=raster.createRenderer(image);
 const operations=await build.addStrokes({operations:[],strokes,tool,settings:{...defaults[tool],amount},offset,open:false,render:renderer.render,cancelled:()=>false});
 if(!operations)throw new Error('nothing applied');
 return {operations,before:pixels(renderer.base),after:pixels(renderer.render(operations))};
}
const at=(data:Uint8Array,width:number,x:number,y:number)=>[...data.subarray((y*width+x)*4,(y*width+x)*4+3)];
const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;
function region(data:Uint8Array,width:number,x:number,y:number,size:number,channel=1){
 const values:number[]=[];
 for(let j=y;j<y+size;j++)for(let i=x;i<x+size;i++)values.push(data[(j*width+i)*4+channel]!);
 const middle=mean(values);
 return {mean:middle,spread:Math.sqrt(mean(values.map(v=>(v-middle)**2)))};
}

test('healing removes a spot, follows the light and keeps the texture',async()=>{
 const size=160,center=80;
 const {before,after}=await mark(paint(size,size,(_u,_v,x,y)=>{
  const spot=Math.hypot(x-center,y-center)<5?-90:0,base=120+x*.4+grain(x,y)+spot;
  return [base+40,base,base-20];
 }),'Corrector',[dot(.503,.503,8/size)]);
 const spot=region(before,size,78,78,5),healed=region(after,size,76,76,9),skin=region(before,size,40,76,9);
 expect(spot.mean).toBeLessThan(80);
 expect(Math.abs(healed.mean-152)).toBeLessThan(5);
 expect(healed.spread).toBeGreaterThan(skin.spread*.6);
 // Nothing outside the brush changes.
 expect(at(after,size,20,20)).toEqual(at(before,size,20,20));
 expect(at(after,size,100,80)).toEqual(at(before,size,100,80));
});

test('erasing an object continues the line behind it',async()=>{
 const size=128;
 const {before,after}=await mark(paint(size,size,(_u,v,x,y)=>
  Math.hypot(x-64,y-64)<8?[220,30,30]:v<.5?[90,140,200]:[70+grain(x,y),90+grain(x,y),60]),'Borrar',[dot(.5,.5,11/size)]);
 expect(at(before,size,64,60)).toEqual([220,30,30]);
 const above=at(after,size,64,57),below=at(after,size,64,71);
 expect(Math.abs(above[2]!-200)).toBeLessThan(25);
 expect(Math.abs(below[2]!-60)).toBeLessThan(25);
 expect(above[0]!).toBeLessThan(130);
},30000);

test('cloning copies whole pixels and never reads outside the photo',async()=>{
 const size=96,image=paint(size,size,(_u,_v,x,y)=>[x*2,y*2,(x*y)%251]);
 const {before,after}=await mark(image,'Clonar',[dot(.25,.25,8/size)],100,{dx:.5,dy:.5});
 expect(at(after,size,24,24)).toEqual(at(before,size,72,72));
 const outside=await mark(image,'Clonar',[dot(.25,.25,8/size)],100,{dx:-.9,dy:0});
 expect(outside.after).toEqual(outside.before);
});

test('smoothing evens out blotches and keeps pores and edges',async()=>{
 const size=240;
 const {before,after}=await mark(paint(size,size,(_u,_v,x,y)=>{
  if(x>150)return [30,30,40];
  const base=165+10*Math.sin(x/7)*Math.sin(y/7)+(x+y)%2*8-4;
  return [base+30,base,base-20];
 }),'Suavizar',[{points:[.25,.5,.6,.5],radius:.2}]);
 const blotches=(data:Uint8Array)=>{
  const values:number[]=[];
  for(let y=100;y<140;y+=2)for(let x=60;x<120;x+=2)values.push(region(data,size,x,y,2).mean);
  const middle=mean(values);
  return Math.sqrt(mean(values.map(v=>(v-middle)**2)));
 };
 expect(blotches(after)).toBeLessThan(blotches(before)*.6);
 const pore=(data:Uint8Array)=>Math.abs(at(data,size,90,120)[1]!-at(data,size,91,120)[1]!);
 expect(Math.abs(pore(after)-pore(before))).toBeLessThan(4);
 expect(Math.abs(at(after,size,154,120)[1]!-30)).toBeLessThan(6);
},30000);

test('dark circles move towards the skin around them and never past it',async()=>{
 const size=160;
 const {before,after}=await mark(paint(size,size,(_u,_v,x,y)=>{
  const dark=1-.3*Math.exp(-(((x-80)/26)**2+((y-80)/10)**2));
  return [200*dark,150*dark,125*dark+4*(1-dark)];
 }),'Ojeras',[{points:[.36,.5,.64,.5],radius:.09}]);
 const [from,to]=[at(before,size,80,80)[1]!,at(after,size,80,80)[1]!];
 expect(to).toBeGreaterThan(from+15);
 expect(to).toBeLessThanOrEqual(154);
});

test('whitening clears yellow from teeth and leaves lips alone',async()=>{
 const size=120;
 const {before,after}=await mark(paint(size,size,(_u,v)=>v<.5?[205,185,140]:[175,75,80]),'Dientes',[dot(.5,.45,.2)]);
 const yellow=(color:number[])=>color[0]!-color[2]!;
 expect(yellow(at(after,size,60,48))).toBeLessThan(yellow(at(before,size,60,48))*.4);
 expect(at(after,size,60,48)[2]!).toBeGreaterThan(at(before,size,60,48)[2]!);
 at(after,size,60,66).forEach((value,i)=>expect(Math.abs(value-at(before,size,60,66)[i]!)).toBeLessThan(6));
});

test('hair dye keeps strands in order and stays off the skin',async()=>{
 const size=120;
 const image=paint(size,size,(_u,_v,x)=>x<70?[60+x%4*14,42+x%4*10,32+x%4*7]:[225,180,155]);
 const renderer=raster.createRenderer(image);
 const settings={...defaults.Cabello,amount:100,color:'Azul' as const};
 const add=(operations:Operation[],stroke:Stroke)=>build.addStrokes({operations,strokes:[stroke],tool:'Cabello',settings,open:true,render:renderer.render,cancelled:()=>false});
 const once=(await add([],dot(.45,.5,.3)))!;
 const before=pixels(renderer.base),after=pixels(renderer.render(once));
 const color=at(after,size,50,60);
 expect(color[2]!).toBeGreaterThan(color[0]!+20);
 expect(at(after,size,51,60)[1]!).toBeGreaterThan(at(after,size,49,60)[1]!);
 at(after,size,78,60).forEach((value,i)=>expect(Math.abs(value-at(before,size,78,60)[i]!)).toBeLessThan(6));
 // A second pass over the same hair extends the mark instead of dyeing it again.
 const twice=(await add(once,dot(.45,.5,.3)))!;
 expect(twice).toHaveLength(1);
 at(pixels(renderer.render(twice)),size,54,60).forEach((value,i)=>expect(Math.abs(value-at(after,size,54,60)[i]!)).toBeLessThan(8));
});

test('operations made on the preview give the same result on a larger original',async()=>{
 const scene=(size:number)=>paint(size,size,(u,v)=>{
  const spot=Math.hypot(u-.5,v-.5)<.04?-80:0,base=130+40*u+12*Math.sin(u*50)*Math.sin(v*50)+spot;
  return [base+40,base,base-20];
 });
 const {operations}=await mark(scene(128),'Corrector',[dot(.5,.5,.06)]);
 const all:Operation[]=[...operations,{kind:'hair',strokes:[dot(.2,.2,.1)],reference:oklab(180,140,120),amount:.7,color:'Rojo',reach:.5}];
 const small=raster.createRenderer(scene(128)),large=raster.createRenderer(scene(384));
 const a=pixels(small.render(all)),b=pixels(large.render(all));
 let worst=0;
 for(let y=1;y<127;y+=3)for(let x=1;x<127;x+=3)for(let c=0;c<3;c++)
  worst=Math.max(worst,Math.abs(region(a,128,x,y,1,c).mean-region(b,384,x*3,y*3,3,c).mean));
 expect(worst).toBeLessThan(14);
});

test('areas wider than one GPU tile have no seams',async()=>{
 const width=1100,image=paint(width,64,()=>[90,60,45]);
 const target=raster.createRenderer(image);
 const after=pixels(target.render([{kind:'hair',strokes:[{points:[0,.5,1,.5],radius:.45}],reference:oklab(90,60,45),amount:1,color:'Cobrizo',reach:.5}]));
 for(let x=300;x<800;x+=50)expect(at(after,width,x,32)).toEqual(at(after,width,1060,32));
 expect(at(after,width,1023,32)).toEqual(at(after,width,1024,32));
},30000);

test('the copy keeps the size of the original and can be cancelled',async()=>{
 const image=asset('flowers.jpg');
 const bytes=await raster.renderCopy(image,[{kind:'clone',strokes:[dot(.5,.5,.03)],dx:.1,dy:0,amount:1}],4,()=>false);
 // The CanvasKit build encodes PNG. Decode the copy to verify both dimensions.
 if(!bytes)throw new Error('Missing rendered copy');
 const copy=decode(bytes);
 // renderCopy disposes the photo it receives.
 expect([copy.width(),copy.height()]).toEqual([1080,1350]);
 copy.dispose();
 expect(await raster.renderCopy(asset('flowers.jpg'),[],4,()=>true)).toBeUndefined();
 expect(raster.outputSize(4000,3000)).toEqual({width:4000,height:3000});
 const large=raster.outputSize(12000,9000);
 expect(large.width*large.height).toBeLessThanOrEqual(36_000_000);
});

test('an area too large to rebuild is refused with a clear message',async()=>{
 await expect(mark(paint(64,64,()=>[120,120,120]),'Borrar',[dot(.5,.5,.4)])).rejects.toThrow('demasiado grande');
});

test('history and slider changes never alter earlier steps',()=>{
 const operation:Operation={kind:'teeth',strokes:[dot(.5,.5,.1)],reference:[.8,0,.05],amount:.5};
 const added=push(emptyHistory,[operation]);
 expect(undo(added).current).toEqual([]);
 expect(redo(undo(added)).current).toEqual([operation]);
 expect(retune(operation,'Dientes',{...defaults.Dientes,amount:80})).toMatchObject({amount:.8});
 expect(operation.amount).toBe(.5);
 expect(retune(operation,'Cabello',defaults.Cabello)).toBe(operation);
});

test('whole and quarter-cell offsets survive packing into color bytes',()=>{
 const data=new Uint8Array(4);
 for(const [x,y] of [[0,0],[-511,511],[37,-202],[3,-3],[.25,-.75],[-511.5,511.75],[37,-202.25]] as const){
  encodeOffset(data,0,x,y);
  expect(decodeOffset(data,0)).toEqual([x,y]);
 }
 expect(hexLab('#ffffff')[0]).toBeCloseTo(1,3);
});

test('every text of the retouch screen has an English version',()=>{
 const dir=join(import.meta.dir,'../src/retouch');
 const known=(key:string)=>Object.hasOwn(retouchCopy,key)||translators.en(key)!==key;
 const missing:string[]=([...tools,...hairNames] as string[]).filter(key=>!known(key));
 for(const file of readdirSync(dir)){
  const source=readFileSync(join(dir,file),'utf8');
  for(const [,key] of source.matchAll(/(?:\bt\(|new Error\(|^ \w+:|[?:])'([^'\n]{6,})'/gm))if(/[A-Za-zÁ-ú] [a-zá-ú]/.test(key!)&&!known(key!))missing.push(key!);
 }
 expect(missing).toEqual([]);
});
