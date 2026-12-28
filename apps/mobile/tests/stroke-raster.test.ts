import {expect,test} from 'bun:test';
import {compactStroke,maxPathPoints,type MaskStroke} from '../src/masks/mask-model';
import {applyStroke,emptyArea,type Distances} from '../src/masks/mask-raster';
import {releasedStroke} from './fixtures/released-stroke';

function random(seed:number){
 return ()=>{
  seed=seed+0x6D2B79F5|0;
  let value=Math.imul(seed^seed>>>15,1|seed);
  value=value+Math.imul(value^value>>>7,61|value)^value;
  return ((value^value>>>14)>>>0)/2**32;
 };
}
const share=(value:number)=>Math.max(0,Math.min(1,value));
type Next=(x:number,y:number,width:number,height:number)=>[number,number];
/** Ways a finger, a damaged file or an unlucky number can continue a path. */
const walks=(next:()=>number):Record<string,Next>=>({
 dot:(x,y)=>[x,y],
 hand:(x,y)=>[x+(next()-.4)*.06,y+(next()-.5)*.06],
 jumps:()=>[next(),next()],
 straight:(x,y)=>next()<.5?[x+(next()-.5)*.3,y]:[x,y+(next()-.5)*.3],
 // Down to segments that are only a rounding error long.
 tiny:(x,y)=>{const step=10**-(2+next()*14);return [x+(next()-.5)*step,y+(next()-.5)*step];},
 borders:(x,y)=>[next()<.6?Math.round(next()):x,next()<.6?Math.round(next()):y],
 // Whole and half texels give distances that fall exactly between two bytes.
 halves:(_x,_y,width,height)=>[Math.floor(next()*width*2)/width/2,Math.floor(next()*height*2)/height/2],
});
const sizes=[[1,1],[1,40],[37,1],[2,3],[8,8],[64,48],[48,64],[61,127],[200,33]];

function compare(area:Distances,stroke:MaskStroke){
 const before=area.data.slice(),drawn=applyStroke(area,stroke),released=releasedStroke(area,stroke);
 if(Buffer.compare(drawn.data,released.data))throw new Error(`Different bytes in ${area.width}×${area.height}: ${JSON.stringify(stroke)}`);
 expect(Buffer.compare(area.data,before)).toBe(0);
}

test('every byte of a stroke equals the released one',()=>{
 const next=random(7);
 for(const [name,step] of Object.entries(walks(next)))for(let round=0;round<700;round++){
  const [width,height]=sizes[round%sizes.length];
  let [x,y]=[next(),next()];
  if(name==='halves')[x,y]=[Math.floor(next()*width)/width,Math.floor(next()*height)/height];
  const path=[x,y],points=name==='dot'?1+round%3:2+Math.floor(next()*(round%5?6:30));
  while(path.length<points*2){
   [x,y]=step(x,y,width,height).map(share);
   // Going back over the last segment turns by half a circle.
   if(path.length>3&&next()<.1)[x,y]=path.slice(-4,-2);
   path.push(x,y);
  }
  const size=[.002,.5,.08,next()*.5,Math.ceil(next()*200)/4096][round%5];
  const data=Uint8Array.from({length:width*height},()=>round%4===0?0:round%4===1?255:next()*256);
  compare({width,height,data},{path,size,add:next()<.5});
 }
},30000);

test('long strokes keep their bytes at the size of a real area',()=>{
 let area=emptyArea(512,384);
 for(const [index,size] of [.02,.08,.3,.5].entries()){
  const stroke=compactStroke({size,add:index!==1,path:Array.from({length:maxPathPoints},(_,i)=>[.1+.8*i/maxPathPoints,.5+.35*Math.sin(i/9+index)]).flat()});
  compare(area,stroke);
  area=applyStroke(area,stroke);
 }
});

test('a long and wide stroke does not block the editor',()=>{
 // Compared in the same run, because the speed of the computer varies. The margin is about seven times.
 const area=emptyArea(512,384);
 const stroke=compactStroke({size:.3,add:true,path:Array.from({length:maxPathPoints},(_,i)=>[.1+.8*i/maxPathPoints,.5+.35*Math.sin(i/9)]).flat()});
 const fastest=(draw:typeof applyStroke)=>Math.min(...Array.from({length:3},()=>{
  const start=performance.now();
  draw(area,stroke);
  return performance.now()-start;
 }));
 fastest(applyStroke);
 expect(fastest(applyStroke)*5).toBeLessThan(fastest(releasedStroke));
});
