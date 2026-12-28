import {distanceScale,edgeValue} from '../cutout/mask-math';
import type {MaskStroke} from './mask-model';
import {distanceEdge} from './mask-shader';

/** Signed distances to the edge of an area, one byte each: positive inside, in 1/256 of the long edge. */
export type Distances={width:number;height:number;data:Uint8Array};

const encode=(distance:number)=>Math.max(0,Math.min(255,Math.round(edgeValue+distance*distanceScale)));
/** Distances stop growing here, which bounds how far a stroke or a soft edge reaches. */
const reach=edgeValue/distanceScale;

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

export {refineEdges} from './edge-refine';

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
export function applyStroke(area:Distances,{path,size,add}:MaskStroke):Distances{
 const {width,height}=area,data=area.data.slice();
 const unit=distanceEdge/Math.max(width,height),radius=size*distanceEdge/2,range=(radius+reach)/unit;
 for(let point=0;point+1<path.length;point+=2){
  if(point===0&&path.length>2)continue;
  const from=Math.max(0,point-2);
  const ax=path[from]*width,ay=path[from+1]*height,bx=path[point]*width,by=path[point+1]*height;
  const dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy;
  const left=Math.max(0,Math.floor(Math.min(ax,bx)-range)),right=Math.min(width-1,Math.ceil(Math.max(ax,bx)+range));
  const top=Math.max(0,Math.floor(Math.min(ay,by)-range)),bottom=Math.min(height-1,Math.ceil(Math.max(ay,by)+range));
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const px=x+.5-ax,py=y+.5-ay;
   const along=length?Math.max(0,Math.min(1,(px*dx+py*dy)/length)):0;
   const ex=px-dx*along,ey=py-dy*along,squared=ex*ex+ey*ey;
   if(squared>range*range)continue;
   const value=encode(radius-Math.sqrt(squared)*unit),i=y*width+x;
   if(add){if(value>data[i])data[i]=value;}
   else if(edgeValue*2-value<data[i])data[i]=edgeValue*2-value;
  }
 }
 return {width,height,data};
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
