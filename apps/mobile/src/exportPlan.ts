import {cropSize,type Edit,type Settings} from './model';

const maximumPixels=36_000_000;
const tileEdge=2048;

export const outputLimit:Record<Exclude<Settings['size'],'Original'>,number>={
 '4K':3840,Alta:2048,Media:1280,'1080 px':1080,
};

export function photoExportPlan(width:number,height:number,edit:Edit,size:Settings['size'],maxEdge=Infinity){
 const crop=cropSize(width,height,edit);
 const max=Math.min(maxEdge,size==='Original'?Math.max(crop.w,crop.h):outputLimit[size]);
 const ratio=Math.min(1,max/Math.max(crop.w,crop.h));
 const w=Math.max(1,Math.round(crop.w*ratio));
 const h=Math.max(1,Math.round(crop.h*ratio));
 if(w*h>maximumPixels)throw new Error('This photo exceeds the full-resolution memory limit. Choose 4K or smaller.');
 return {width:w,height:h,tiled:w>4096||h>4096};
}

export function* exportTiles(width:number,height:number){
 for(let y=0;y<height;y+=tileEdge){
  for(let x=0;x<width;x+=tileEdge){
   yield {x,y,width:Math.min(tileEdge,width-x),height:Math.min(tileEdge,height-y)};
  }
 }
}

export function checkExportSignal(signal?:AbortSignal){
 if(signal?.aborted)throw new Error('Export canceled.');
}
