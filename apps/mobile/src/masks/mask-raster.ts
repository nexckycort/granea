import {distanceScale,edgeValue,type Raster} from '../cutout/mask-math';
import type {MaskStroke} from './mask-model';
import {distanceEdge} from './mask-shader';
import {paintStroke} from './stroke-raster';

/** Signed distances to the edge of an area, one byte each: positive inside, in 1/256 of the long edge. */
export type Distances={width:number;height:number;data:Uint8Array};

const encode=(distance:number)=>Math.max(0,Math.min(255,Math.round(edgeValue+distance*distanceScale)));

function sample({width,height,data}:Distances,x:number,y:number){
 const cx=Math.max(0,Math.min(width-1,x)),cy=Math.max(0,Math.min(height-1,y));
 const left=Math.floor(cx),top=Math.floor(cy),right=Math.min(width-1,left+1),bottom=Math.min(height-1,top+1);
 const fx=cx-left,fy=cy-top;
 return (data[top*width+left]*(1-fx)+data[top*width+right]*fx)*(1-fy)+(data[bottom*width+left]*(1-fx)+data[bottom*width+right]*fx)*fy;
}

export function resize(from:Distances,width:number,height:number):Distances{
 if(from.width===width&&from.height===height)return from;
 const data=new Uint8Array(width*height);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++)
  data[i]=Math.round(sample(from,(x+.5)*from.width/width-.5,(y+.5)*from.height/height-.5));
 return {width,height,data};
}

/**
 * Enlarges the analysed mask following the colours of a sharper copy of the photo, as the cutout shader does for
 * every export. Doing it once keeps a local mask down to one texture read. It yields so callers stay responsive.
 */
export function* refineEdges(coarse:Distances,colors:Raster,fine:Raster):Generator<undefined,Distances>{
 const {width,height}=fine,data=new Uint8Array(width*height);
 const unit=distanceEdge/Math.max(coarse.width,coarse.height);
 for(let y=0,i=0;y<height;y++){
  for(let x=0;x<width;x++,i++){
   const gx=(x+.5)*coarse.width/width,gy=(y+.5)*coarse.height/height;
   let distance=(sample(coarse,gx-.5,gy-.5)-edgeValue)/distanceScale;
   // Away from the edge the colours cannot change the side a pixel is on.
   if(Math.abs(distance)<3.5){
    let sum=0,total=0;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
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
    distance=sum/total;
   }
   data[i]=encode(distance*unit);
  }
  if(y%32===31)yield;
 }
 return {width,height,data};
}

/** Copies an area found on a turned photo back to the photo as stored. `map` goes from the turned photo to the stored one. */
export function turnBack({width,height,data}:Distances,size:{width:number;height:number},map:(u:number,v:number)=>[number,number]):Distances{
 const output=new Uint8Array(size.width*size.height);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  const [u,v]=map((x+.5)/width,(y+.5)/height);
  const column=Math.max(0,Math.min(size.width-1,Math.floor(u*size.width))),row=Math.max(0,Math.min(size.height-1,Math.floor(v*size.height)));
  output[row*size.width+column]=data[i];
 }
 return {...size,data:output};
}

export const emptyArea=(width:number,height:number):Distances=>({width,height,data:new Uint8Array(width*height)});
export function invertArea({width,height,data}:Distances):Distances{
 return {width,height,data:data.map(value=>Math.min(255,edgeValue*2-value))};
}

/** Joins the stroke to the area or cuts it out. Both are distances, so the soft edge covers painted borders too. */
export function applyStroke({width,height,data}:Distances,stroke:MaskStroke):Distances{
 const copy=data.slice();
 paintStroke(copy,width,height,stroke);
 return {width,height,data:copy};
}

/** Packs up to six areas into opaque pixels: three per tile, with the second tile below the first. */
export function packAreas(areas:readonly Distances[],width:number,height:number){
 const tiles=areas.length>3?2:1,pixels=new Uint8Array(width*height*tiles*4);
 for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
 areas.forEach(({data},slot)=>{
  const start=(slot>=3?width*height*4:0)+slot%3;
  for(let i=0;i<data.length;i++)pixels[start+i*4]=data[i];
 });
 return {width,height:height*tiles,pixels};
}
