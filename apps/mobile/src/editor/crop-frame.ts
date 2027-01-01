import {finite,isObject} from '../lib/validate';

// Fractions of the full, rotated photo, before any aspect crop.
export type CropFrame={x:number;y:number;w:number;h:number};
export function readFrame(value:unknown):CropFrame|undefined{
 if(!isObject(value))return;
 const {x,y,w,h}=value;
 if(finite(x)&&finite(y)&&finite(w)&&finite(h)&&x>=0&&y>=0&&w>=.01&&h>=.01&&x+w<=1.000001&&y+h<=1.000001)return {x,y,w,h};
}

export function centeredFrame(size:{w:number;h:number;sourceW:number;sourceH:number}){
 const w=size.w/size.sourceW,h=size.h/size.sourceH;
 return {x:(1-w)/2,y:(1-h)/2,w,h};
}

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
function edge(at:number,start:number,length:number,pad:number){
 if(Math.min(Math.abs(at-start),Math.abs(at-start-length))>Math.min(length*.33,pad))return 0;
 return at<start+length/2?-1:1;
}

export function cropDrag(frame:CropFrame,width:number,height:number,u:number,v:number,locked:boolean){
 const {x,y,w,h}=frame;
 const horizontal=edge(u,x,w,26/width),vertical=edge(v,y,h,26/height);
 const anchorX=x+(horizontal<0?w:horizontal?0:w/2);
 const anchorY=y+(vertical<0?h:vertical?0:h/2);
 const maxW=horizontal<0?anchorX:horizontal?1-anchorX:2*Math.min(anchorX,1-anchorX);
 const maxH=vertical<0?anchorY:vertical?1-anchorY:2*Math.min(anchorY,1-anchorY);
 const minW=Math.min(w,Math.max(.01,48/width)),minH=Math.min(h,Math.max(.01,48/height));
 return (dx:number,dy:number):CropFrame=>{
  if(!horizontal&&!vertical)return {x:clamp(x+dx,0,1-w),y:clamp(y+dy,0,1-h),w,h};
  let nextW=clamp(w+horizontal*dx,minW,maxW),nextH=clamp(h+vertical*dy,minH,maxH);
  if(locked){
   const sx=horizontal*dx/w,sy=vertical*dy/h;
   const scale=clamp(1+(Math.abs(sx)>Math.abs(sy)?sx:sy),Math.max(minW/w,minH/h),Math.min(maxW/w,maxH/h));
   nextW=w*scale;
   nextH=h*scale;
  }
  return {x:Math.max(0,anchorX-(1-horizontal)*nextW/2),y:Math.max(0,anchorY-(1-vertical)*nextH/2),w:nextW,h:nextH};
 };
}
