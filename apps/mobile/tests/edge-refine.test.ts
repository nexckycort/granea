import {expect,test} from 'bun:test';
import type {Raster} from '../src/cutout/mask-math';
import {refineEdges,type Distances} from '../src/masks/mask-raster';
import {releasedRefineEdges} from './fixtures/released-edge-refine';

function random(seed:number){
 return ()=>{
  seed=seed+0x6D2B79F5|0;
  let value=Math.imul(seed^seed>>>15,1|seed);
  value=value+Math.imul(value^value>>>7,61|value)^value;
  return ((value^value>>>14)>>>0)/2**32;
 };
}
type Place=(u:number,v:number)=>number;
/** Bytes of a mask before clamping, over a square from 0 to 1. */
const masks:Record<string,(next:()=>number)=>Place>={
 noise:next=>()=>next()*256,
 flat:next=>{const value=[0,255,128,127,next()*255][Math.floor(next()*5)];return ()=>value;},
 edge:next=>{const turn=next()*7,at=next()-.5,steep=10**(1.5+next()*2);return (u,v)=>128+((u-.5)*Math.cos(turn)+(v-.5)*Math.sin(turn)-at)*steep;},
 disc:next=>{const x=next(),y=next(),radius=next()*.6,steep=10**(1.5+next()*2);return (u,v)=>128+(radius-Math.hypot(u-x,v-y))*steep;},
 // Two neighbouring bytes: with equal colours many means fall exactly between them.
 halves:next=>{const value=90+Math.floor(next()*76),level=next()<.5;return (u,v)=>value+((level?u:v)<.5?0:1);},
 limits:next=>()=>next()<.5?0:255,
};
const paints:((next:()=>number)=>(u:number,v:number,channel:number)=>number)[]=[
 next=>()=>next()*256,
 next=>{const color=[next()*256,next()*256,next()*256];return (_u,_v,channel)=>color[channel];},
 next=>{const color=[next()*200,next()*200,next()*200],at=next(),grain=next()*30;return (u,_v,channel)=>color[channel]+(u<at?0:50)+next()*grain;},
];
// Coarse and fine sizes. The app doubles the long edge or keeps it, and rounds the short one.
// Halving puts every pixel exactly between two texels, where equal colours give means halfway between two bytes.
const sizes=[[1,1,1,1],[1,1,7,5],[2,3,4,6],[8,6,16,12],[13,9,26,17],[17,13,33,26],[32,21,64,43],[24,32,24,32],[19,31,50,44],[30,30,20,11],[300,3,310,6],[256,24,128,12]] as const;

function finish(steps:Generator<undefined,Distances>){
 for(;;){const step=steps.next();if(step.done)return step.value;}
}
function raster(width:number,height:number,paint:(u:number,v:number,channel:number)=>number):Raster{
 const pixels=new Uint8Array(width*height*4).fill(255);
 for(let y=0,p=0;y<height;y++)for(let x=0;x<width;x++,p+=4)for(let c=0;c<3;c++)pixels[p+c]=Math.min(255,paint((x+.5)/width,(y+.5)/height,c));
 return {width,height,pixels};
}

test('every byte of an enlarged mask equals the released one',()=>{
 const next=random(5);
 for(const [name,mask] of Object.entries(masks))for(let round=0;round<500;round++){
  const [width,height,fineWidth,fineHeight]=sizes[round%sizes.length],place=mask(next),paint=paints[Math.floor(next()*paints.length)](next);
  const data=new Uint8Array(width*height);
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++)data[i]=Math.max(0,Math.min(255,Math.round(place((x+.5)/width,(y+.5)/height))));
  const coarse={width,height,data},colors=raster(width,height,paint),fine=raster(fineWidth,fineHeight,paint);
  const refined=finish(refineEdges(coarse,colors,fine)),released=finish(releasedRefineEdges(coarse,colors,fine));
  if(Buffer.compare(refined.data,released.data))throw new Error(`Different bytes: ${name}, ${width}×${height} to ${fineWidth}×${fineHeight}`);
  expect([refined.width,refined.height]).toEqual([fineWidth,fineHeight]);
 }
},30000);

test('places far from the edge are read once per texel of a row',()=>{
 const width=64,height=48,colors=raster(width,height,()=>90),fine=raster(width*2,height*2,()=>90);
 let reads=0;
 const data=new Proxy(new Uint8Array(width*height),{get(target,key){
  if(typeof key==='string'&&/^\d+$/.test(key))reads++;
  return Reflect.get(target,key,target) as unknown;
 }});
 expect(finish(refineEdges({width,height,data},colors,fine)).data).toEqual(new Uint8Array(fine.width*fine.height));
 // Four texels for each one a row crosses, and one more at the border. The released function reads four per pixel.
 expect(reads).toBeLessThanOrEqual((width+1)*4*fine.height);
});
