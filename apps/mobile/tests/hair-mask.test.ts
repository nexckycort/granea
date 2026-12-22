import {expect,setDefaultTimeout,test} from 'bun:test';
import {findHair,type HairSelector} from '../src/retouch/hair-mask';
import {defaults,operationBounds,type HairMask,type Operation,type Stroke} from '../src/retouch/model';
import type {Face} from '../src/makeup/face';
import {frontalFace} from './fixtures/face';
import {asset,build,paint,pixels,raster} from './fixtures/retouch-skia';

setDefaultTimeout(60_000);
const ring=(cx:number,cy:number,rx:number,ry:number)=>Array.from({length:16},(_,i)=>[cx+Math.cos(i*Math.PI/8)*rx,cy+Math.sin(i*Math.PI/8)*ry]).flat();
/** Landmarks of `portrait.jpg`, placed by hand. */
const portraitFace:Face={
 outline:[.56,.15,.65,.15,.73,.2,.775,.3,.775,.42,.76,.52,.72,.59,.65,.58,.5,.54,.36,.49,.33,.42,.37,.3,.45,.2],
 lipsOuter:ring(.705,.487,.06,.02),lipsInner:ring(.705,.487,.05,.005),
 eyes:[ring(.545,.333,.035,.012),ring(.723,.325,.03,.012)],brows:[ring(.55,.29,.05,.008),ring(.73,.285,.04,.008)],
 noseBridge:[.65,.33,.7,.42],noseBase:[.67,.43,.71,.435],
};
type Image=ReturnType<typeof paint>;
const select=(image:Image,face:Face,cancelled=()=>false)=>{
 const width=image.width(),height=image.height();
 return findHair({face,width,height,cancelled,read:(box,cols,rows)=>raster.readArea(image,{x:box.x*width,y:box.y*height,width:box.width*width,height:box.height*height},cols,rows)});
};
/** Strength of the selection at a place of the photo, from 0 to 1. */
function at({box,cols,rows,alpha}:HairMask,x:number,y:number){
 const column=Math.floor((x-box.x)/box.width*cols),row=Math.floor((y-box.y)/box.height*rows);
 return column<0||row<0||column>=cols||row>=rows?0:alpha[row*cols+column]!/255;
}
const noise=(x:number,y:number)=>((Math.imul(x*374761393+y*668265263,1274126177)>>>16)%17)-8;
/** Head of `frontalFace` with hair down to `length` on both sides, in front of a plain wall. */
const person=(size:number,length:number,hair:number[],wall=[150,165,170])=>paint(size,size,(u,v,x,y)=>{
 const g=noise(x,y)*.4;
 if(Math.hypot((u-.5)/.215,(v-.5)/.29)<1)return [212+g,166+g,142+g];
 if(length&&(Math.hypot((u-.5)/.3,(v-.42)/.36)<1&&v<.5||Math.abs(u-.5)<.3&&v>=.42&&v<length)){
  const strand=Math.sin(x*1.3+Math.sin(y/19)*3)*12+g;
  return hair.map(value=>value+strand);
 }
 if(v>.86)return [60+g,80+g,140+g];
 return wall.map(value=>value+g);
});

test('hair of a real portrait is selected without the face, the sky or the clothes',async()=>{
 const mask=(await select(asset('portrait.jpg'),portraitFace))!;
 for(const [x,y] of [[.45,.1],[.35,.2],[.25,.3],[.6,.08],[.25,.52],[.8,.25]] as const)expect(at(mask,x,y)).toBeGreaterThan(.6);
 for(const [x,y] of [[.6,.22],[.55,.42],[.68,.38],[.7,.49],[.1,.1],[.95,.4],[.4,.85],[.6,.75]] as const)expect(at(mask,x,y)).toBeLessThan(.1);
});

for(const [name,hair] of Object.entries({dark:[45,34,30],fair:[196,160,104],red:[150,72,38]}))test(`long ${name} hair is followed below the chin`,async()=>{
 const mask=(await select(person(480,.8,hair),frontalFace))!;
 for(const [x,y] of [[.5,.12],[.24,.4],[.76,.4],[.24,.7],[.76,.7]] as const)expect(at(mask,x,y)).toBeGreaterThan(.6);
 for(const [x,y] of [[.5,.5],[.5,.3],[.42,.65],[.08,.4],[.92,.7],[.5,.93]] as const)expect(at(mask,x,y)).toBeLessThan(.1);
});

test('short hair leaves the wall and the shoulders out',async()=>{
 const mask=(await select(person(480,.5,[60,45,38]),frontalFace))!;
 expect(at(mask,.5,.12)).toBeGreaterThan(.6);
 for(const [x,y] of [[.24,.7],[.76,.7],[.5,.93]] as const)expect(at(mask,x,y)).toBeLessThan(.1);
});

test('a head without hair selects nothing',async()=>{
 expect(await select(person(480,0,[0,0,0]),frontalFace)).toBeUndefined();
});

test('the selection stops when the screen is closed',async()=>{
 expect(await select(person(200,.7,[45,34,30]),frontalFace,()=>true)).toBeUndefined();
});

const settings={...defaults.Cabello,amount:100,color:'Azul' as const};
function session(image:Image){
 const renderer=raster.createRenderer(image),{render}=renderer;
 return {
  render,
  select:(operations:Operation[],selector:HairSelector=findHair)=>build.addHairSelection({operations,face:frontalFace,settings,open:false,select:selector,render,cancelled:()=>false}),
  paint:(operations:Operation[],stroke:Stroke)=>build.addStrokes({operations,strokes:[stroke],tool:'Cabello',settings,open:false,render,cancelled:()=>false}),
  color:(operations:Operation[],x:number,y:number)=>{
   const width=image.width(),i=(Math.round(y*image.height())*width+Math.round(x*width))*4;
   return [...pixels(render(operations)).subarray(i,i+3)];
  },
 };
}
const blue=([r,,b]:number[])=>b!-r!;

test('the brush takes away from the selection and gives back without dyeing twice',async()=>{
 const {color,...edit}=session(person(480,.8,[90,66,56]));
 const all=(await edit.select([]))!;
 expect(blue(color(all,.24,.65))).toBeGreaterThan(20);
 expect(blue(color(all,.5,.55))).toBeLessThan(-40);
 const less=(await edit.paint(all,{points:[.24,.65],radius:.06,erase:true}))!;
 expect(less).toHaveLength(1);
 expect(color(less,.24,.65)).toEqual(color([],.24,.65));
 expect(color(less,.76,.65)).toEqual(color(all,.76,.65));
 const back=(await edit.paint(less,{points:[.24,.65],radius:.06}))!;
 expect(back).toHaveLength(1);
 color(back,.24,.65).forEach((value,i)=>expect(Math.abs(value-color(all,.24,.65)[i]!)).toBeLessThan(6));
 // Selecting again keeps what was corrected by hand.
 expect((await edit.select(less))![0]!.strokes).toEqual(less[0]!.strokes);
 expect(await edit.paint([],{points:[.2,.2],radius:.05,erase:true})).toBeUndefined();
});

test('any selector can replace the built-in one',async()=>{
 const {color,select:run}=session(person(240,.8,[90,66,56]));
 const model:HairSelector=async input=>{
  expect(input.face).toBe(frontalFace);
  expect(input.read({x:0,y:0,width:1,height:1},32,32)).toHaveLength(32*32*4);
  // Only the left half of the photo.
  return {box:{x:0,y:0,width:.5,height:1},cols:2,rows:2,alpha:new Uint8Array(4).fill(255)};
 };
 const operations=(await run([],model))!;
 expect(blue(color(operations,.24,.65))).toBeGreaterThan(20);
 expect(color(operations,.76,.65)).toEqual(color([],.76,.65));
 await expect(run([],async()=>undefined)).rejects.toThrow('No se distinguió el cabello');
});

test('a selection made on the preview covers the same hair on a larger original',async()=>{
 const small=session(person(240,.8,[90,66,56])),large=session(person(720,.8,[90,66,56]));
 const operations=(await small.select([]))!;
 for(const [x,y] of [[.5,.12],[.24,.65],[.76,.65]] as const)expect(blue(large.color(operations,x,y))).toBeGreaterThan(15);
 for(const [x,y] of [[.5,.5],[.08,.4],[.5,.93]] as const)expect(large.color(operations,x,y)).toEqual(large.color([],x,y));
 expect(operationBounds({...operations[0]!,strokes:[]},100,100).width).toBeGreaterThan(50);
});
