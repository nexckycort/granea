import {distanceScale,edgeValue,type Raster} from '../cutout/mask-math';
import type {Distances} from './mask-raster';
import {distanceEdge} from './mask-shader';

const encode=(distance:number)=>Math.max(0,Math.min(255,Math.round(edgeValue+distance*distanceScale)));
/** Texels around a pixel that take part, in each direction. */
const reach=2,side=reach*2+1;
/** Colours further apart than this, in squared levels, add less than the last digit of a sum. */
const farColors=36000;
/** Far above the rounding errors of the shorter sums. Values this close to the middle of two bytes are computed again. */
const doubt=1e-6;

/** Where the pixels of one side fall on the coarse mask: both texels they lie between, and the offset to the nearest centre. */
function axis(length:number,coarse:number){
 const from=new Int32Array(length),to=new Int32Array(length),part=new Float64Array(length),phase=new Int32Array(length);
 const phases=new Map<number,number>();
 for(let i=0;i<length;i++){
  const place=(i+.5)*coarse/length,center=Math.max(0,Math.min(coarse-1,place-.5)),offset=Math.floor(place)+.5-place;
  from[i]=Math.floor(center);to[i]=Math.min(coarse-1,from[i]+1);part[i]=center-from[i];
  const known=phases.get(offset)??phases.size;
  phases.set(offset,known);
  phase[i]=known;
 }
 return {from,to,part,phase,offsets:[...phases.keys()]};
}

/** Weights by distance around a pixel. Most sizes repeat a few hundred of them at most. */
function kernels(across:readonly number[],down:readonly number[]){
 const known=across.length*down.length<=4096?new Map<number,Float64Array>():undefined;
 return (column:number,row:number)=>{
  const key=row*across.length+column,found=known?.get(key);
  if(found)return found;
  const weights=Float64Array.from({length:side*side},(_,i)=>
   Math.max(0,1-Math.hypot(across[column]+i%side-reach,down[row]+Math.floor(i/side)-reach)/2.5)**2);
  known?.set(key,weights);
  return weights;
 };
}

/** The byte of one pixel near the edge, with the sums in the order that saved masks were made with. */
function exactByte(coarse:Distances,colors:Raster,fine:Raster,x:number,y:number,unit:number){
 const gx=(x+.5)*coarse.width/fine.width,gy=(y+.5)*coarse.height/fine.height,i=y*fine.width+x;
 let sum=0,total=0;
 for(let dy=-reach;dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
  const cx=Math.floor(gx)+dx,cy=Math.floor(gy)+dy;
  const place=Math.max(0,1-Math.hypot(cx+.5-gx,cy+.5-gy)/2.5);
  if(!place)continue;
  const at=Math.max(0,Math.min(coarse.height-1,cy))*coarse.width+Math.max(0,Math.min(coarse.width-1,cx));
  let difference=0;
  for(let channel=0;channel<3;channel++)difference+=((colors.pixels[at*4+channel]-fine.pixels[i*4+channel])/255)**2;
  const weight=place*place*(Math.exp(-70*difference)+.002);
  sum+=weight*(coarse.data[at]-edgeValue)/distanceScale;
  total+=weight;
 }
 return encode(sum/total*unit);
}

type Side=ReturnType<typeof axis>;
type Work={coarse:Distances;colors:Raster;fine:Raster;data:Uint8Array;unit:number;across:Side;down:Side;clamped:Int32Array;likeness:Float64Array;kernel:ReturnType<typeof kernels>};

/** One row. Everything it reads is a local variable, because Hermes takes much longer to read those of a closure. */
function refineRow({coarse,colors,fine,data,unit,across,down,clamped,likeness,kernel}:Work,y:number){
 const {width,height}=fine,{width:columns,height:rows,data:mask}=coarse,{from,to,part,phase}=across;
 const near=colors.pixels,sharp=fine.pixels;
 const top=down.from[y]*columns,bottom=down.to[y]*columns,fy=down.part[y],row=Math.floor((y+.5)*rows/height),rowPhase=down.phase[y];
 for(let x=0,i=y*width;x<width;){
  const left=from[x],right=to[x],a=mask[top+left],b=mask[top+right],c=mask[bottom+left],d=mask[bottom+right];
  // Far from the edge every distance is at its limit, and stays there unless the units shrink.
  const limit=unit>=1&&a===b&&a===c&&a===d&&(a===0||a===255);
  for(;x<width&&from[x]===left;x++,i++){
   if(limit){data[i]=a;continue;}
   const fx=part[x],distance=((a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy-edgeValue)/distanceScale;
   // Away from the edge the colours cannot change the side a pixel is on.
   if(Math.abs(distance)>=3.5){data[i]=encode(distance*unit);continue;}
   // Mean of the texels around the pixel, where the ones of its own colour count most.
   const p=i*4,red=sharp[p],green=sharp[p+1],blue=sharp[p+2],weights=kernel(phase[x],rowPhase),column=Math.floor((x+.5)*columns/width);
   let sum=0,total=0;
   for(let dy=0,slot=0;dy<side;dy++){
    const start=Math.max(0,Math.min(rows-1,row+dy-reach))*columns;
    for(let at=column,end=column+side;at<end;at++,slot++){
     const place=weights[slot];
     if(!place)continue;
     const texel=start+clamped[at],q=texel*4,r=near[q]-red,g=near[q+1]-green,l=near[q+2]-blue,difference=r*r+g*g+l*l;
     let weight=.002;
     if(difference<farColors){
      weight=likeness[difference];
      if(!weight)likeness[difference]=weight=Math.exp(-70*difference/65025)+.002;
     }
     weight*=place;
     sum+=weight*mask[texel];
     total+=weight;
    }
   }
   const value=edgeValue+(sum/total-edgeValue)*unit,rounded=Math.round(value);
   data[i]=Math.abs(Math.abs(value-rounded)-.5)<doubt?exactByte(coarse,colors,fine,x,y,unit):Math.max(0,Math.min(255,rounded));
  }
 }
}

/**
 * Enlarges the analysed mask following the colours of a sharper copy of the photo, as the cutout shader does for
 * every export. Doing it once keeps a local mask down to one texture read. It yields so callers stay responsive.
 */
export function* refineEdges(coarse:Distances,colors:Raster,fine:Raster):Generator<undefined,Distances>{
 const {width,height}=fine,data=new Uint8Array(width*height);
 const across=axis(width,coarse.width),down=axis(height,coarse.height);
 // Texels past the border repeat the last one.
 const clamped=Int32Array.from({length:coarse.width+reach*2},(_,i)=>Math.max(0,Math.min(coarse.width-1,i-reach)));
 const work:Work={coarse,colors,fine,data,unit:distanceEdge/Math.max(coarse.width,coarse.height),across,down,clamped,
  likeness:new Float64Array(farColors),kernel:kernels(across.offsets,down.offsets)};
 for(let y=0;y<height;y++){
  refineRow(work,y);
  if(y%32===31)yield;
 }
 return {width,height,data};
}
