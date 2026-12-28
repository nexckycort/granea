import {distanceScale,edgeValue} from '../cutout/mask-math';
import type {MaskStroke} from './mask-model';
import {distanceEdge} from './mask-shader';

/** Distances stop growing here, which bounds how far a stroke or a soft edge reaches. */
const reach=edgeValue/distanceScale;
/** Bytes this close to rounding the other way are computed again as saved masks were. Float errors stay far below. */
const tie=1e-6;

/**
 * Joins a stroke to the distances of an area or cuts it out, in place. Each segment only visits the texels it is the
 * closest to: the strip beside it, where the distance is linear along a row, and the wedge outside each corner.
 * Saved masks depend on every byte, which must equal the distance to the nearest segment as `slow` computes it.
 */
export function paintStroke(data:Uint8Array,width:number,height:number,{path,size,add}:MaskStroke){
 const unit=distanceEdge/Math.max(width,height),radius=size*distanceEdge/2,range=(radius+reach)/unit;
 const scale=unit*distanceScale;
 // In texels. Neighbouring pieces share this much, so that rounding never leaves a gap.
 const overlap=tie/10/scale;
 // The byte is the integer part of `peak` minus the scaled distance.
 const peak=edgeValue+radius*distanceScale+.5;
 const solid=(peak-255-tie)/scale;

 /** The byte from its definition, for the few texels where the shorter sums could round differently. */
 function slow(x:number,y:number,i:number){
  for(let point=path.length>2?2:0;point+1<path.length;point+=2){
   const from=Math.max(0,point-2);
   const ax=path[from]*width,ay=path[from+1]*height,dx=path[point]*width-ax,dy=path[point+1]*height-ay,length=dx*dx+dy*dy;
   const px=x+.5-ax,py=y+.5-ay;
   const along=length?Math.max(0,Math.min(1,(px*dx+py*dy)/length)):0;
   const ex=px-dx*along,ey=py-dy*along;
   const value=Math.max(0,Math.min(255,Math.round(edgeValue+(radius-Math.sqrt(ex*ex+ey*ey)*unit)*distanceScale)));
   if(add){if(value>data[i])data[i]=value;}
   else if(edgeValue*2-value<data[i])data[i]=edgeValue*2-value;
  }
 }
 function put(value:number,x:number,y:number,i:number){
  const byte=value|0,old=add?data[i]:edgeValue*2-data[i];
  if(byte<old)return;
  const rest=value-byte;
  if(rest<tie||rest>1-tie)slow(x,y,i);
  else if(byte>old)data[i]=add?byte:edgeValue*2-byte;
 }
 /** Texels of a row whose byte grows evenly from `value`, given at the column 0. */
 function ramp(y:number,from:number,to:number,value:number,step:number){
  const row=y*width;
  for(let x=from;x<=to;x++){
   const exact=value+step*x,byte=exact|0,i=row+x,old=add?data[i]:edgeValue*2-data[i];
   if(byte<old)continue;
   const rest=exact-byte;
   if(rest<tie||rest>1-tie)slow(x,y,i);
   else if(byte>old)data[i]=add?byte:edgeValue*2-byte;
  }
 }
 function fill(y:number,from:number,to:number){
  if(from>to)return;
  const row=y*width;
  if(add)data.fill(255,row+from,row+to+1);
  else for(let i=row+from;i<=row+to;i++)if(data[i]>1)data[i]=1;
 }
 function strip(ax:number,ay:number,ux:number,uy:number,length:number){
  const bx=ax+ux*length,by=ay+uy*length,tall=Math.abs(ux)*range,wide=Math.abs(uy)*range;
  const top=Math.max(0,Math.floor(Math.min(ay,by)-tall-.5)),bottom=Math.min(height-1,Math.ceil(Math.max(ay,by)+tall-.5));
  const left=Math.max(0,Math.floor(Math.min(ax,bx)-wide-.5)),right=Math.min(width-1,Math.ceil(Math.max(ax,bx)+wide-.5));
  for(let y=top;y<=bottom;y++){
   const py=y+.5-ay,px=.5-ax;
   // Along the segment and away from it, both at column 0. They change by `ux` and `uy` per column.
   const along=px*ux+py*uy,away=px*uy-py*ux;
   let from=left,to=right;
   if(ux){
    const start=(-overlap-along)/ux,end=(length+overlap-along)/ux;
    from=Math.max(from,Math.ceil(ux>0?start:end));to=Math.min(to,Math.floor(ux>0?end:start));
   }else if(along<-overlap||along>length+overlap)continue;
   if(!uy){
    const distance=Math.abs(away);
    if(distance<=solid)fill(y,from,to);
    else if(distance<range)ramp(y,from,to,peak-distance*scale,0);
    continue;
   }
   const middle=-away/uy,half=1/Math.abs(uy);
   from=Math.max(from,Math.ceil(middle-range*half));to=Math.min(to,Math.floor(middle+range*half));
   if(from>to)continue;
   const slope=Math.abs(uy)*scale;
   // Without a solid core both sides meet in the middle.
   const core=solid>0?solid*half:0,first=Math.max(from,Math.ceil(middle-core)),last=Math.min(to,Math.floor(middle+core));
   ramp(y,from,Math.min(to,first-1),peak-middle*slope,slope);
   if(solid>0)fill(y,first,last);
   ramp(y,Math.max(from,solid>0?last+1:first),to,peak+middle*slope,-slope);
  }
 }
 /** The part of a disc past the end of one segment and before the start of the next. A zero direction sets no limit. */
 function corner(cx:number,cy:number,ux:number,uy:number,vx:number,vy:number){
  let up=range,down=range;
  if(ux*vx+uy*vy>0){
   const turn=ux*vy-uy*vx;
   if(!turn)return;
   // The wedge lies between the outer normals. It bulges past them only when it holds the vertical.
   const side=turn>0?1:-1,a=-side*ux*range,b=-side*vx*range;
   if((uy>0)===(vy>0)||uy*vy===0){up=Math.max(0,-a,-b);down=Math.max(0,a,b);}
  }
  const top=Math.max(0,Math.floor(cy-up-.5)),bottom=Math.min(height-1,Math.ceil(cy+down-.5));
  for(let y=top;y<=bottom;y++){
   const py=y+.5-cy,room=range*range-py*py;
   if(room<0)continue;
   const half=Math.sqrt(room);
   let from=cx-half-.5,to=cx+half-.5;
   const past=py*uy+(.5-cx)*ux,before=py*vy+(.5-cx)*vx;
   if(ux>0)from=Math.max(from,(-overlap-past)/ux);
   else if(ux<0)to=Math.min(to,(-overlap-past)/ux);
   else if(past<-overlap)continue;
   if(vx>0)to=Math.min(to,(overlap-before)/vx);
   else if(vx<0)from=Math.max(from,(overlap-before)/vx);
   else if(before>overlap)continue;
   from=Math.max(0,Math.ceil(from));to=Math.min(width-1,Math.floor(to));
   for(let x=from,i=y*width+from;x<=to;x++,i++){
    const px=x+.5-cx,distance=Math.sqrt(px*px+py*py);
    put(distance<=solid?255.5:peak-distance*scale,x,y,i);
   }
  }
 }

 let ax=path[0]*width,ay=path[1]*height,ux=0,uy=0;
 for(let point=2;point+1<path.length;point+=2){
  const bx=path[point]*width,by=path[point+1]*height,dx=bx-ax,dy=by-ay,length=Math.sqrt(dx*dx+dy*dy);
  if(!length)continue;
  const vx=dx/length,vy=dy/length;
  corner(ax,ay,ux,uy,vx,vy);
  strip(ax,ay,vx,vy,length);
  ax=bx;ay=by;ux=vx;uy=vy;
 }
 corner(ax,ay,ux,uy,0,0);
}
