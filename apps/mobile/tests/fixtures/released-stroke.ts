import {distanceScale,edgeValue} from '../../src/cutout/mask-math';
import type {MaskStroke} from '../../src/masks/mask-model';
import type {Distances} from '../../src/masks/mask-raster';
import {distanceEdge} from '../../src/masks/mask-shader';

const encode=(distance:number)=>Math.max(0,Math.min(255,Math.round(edgeValue+distance*distanceScale)));
const reach=edgeValue/distanceScale;

/** How the first version with painted masks drew a stroke. Saved masks must keep these bytes, so never change it. */
export function releasedStroke(area:Distances,{path,size,add}:MaskStroke):Distances{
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
