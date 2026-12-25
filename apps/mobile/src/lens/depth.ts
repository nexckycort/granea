import {bounded,isObject} from '../lib/validate';

/**
 * Depth of one photo. `map` is a small picture of nearness: the inverse of the distance, 0 for the farthest and 255 for
 * the closest place. `source` is the photo file it was measured on, so a photo with new pixels never uses an old map.
 */
export type PhotoDepth={map:string;source:string;
 /** Nearness of what the photo is about, 0 to 1. */
 focus:number};

/** Below the photo folder, where the orphan sweep and backups already look. */
export const depthFolder='depth';
/** Collage projects keep their own copy beside their photos. */
const mapPath=/(^|\/)(granea-photos\/depth|granea-collages\/files)\/[\w-]+\.png$/;

export function decodeDepth(value:unknown):PhotoDepth|undefined{
 if(!isObject(value)||typeof value.map!=='string'||!mapPath.test(value.map)||typeof value.source!=='string'||!value.source)return;
 return {map:value.map,source:value.source,focus:bounded(value.focus,0,1,.5)};
}

type Measured={uri:string;depth?:PhotoDepth};
export const depthOf=(photo:Measured)=>photo.depth?.source===photo.uri?photo.depth:undefined;

/** The photo drawn from its 1280 px preview, for small renders. The depth was measured there, so it still fits. */
export function fromPreview<T extends Measured&{preview:string}>(photo:T):T{
 const depth=depthOf(photo);
 return {...photo,uri:photo.preview,depth:depth&&{...depth,source:photo.preview}};
}

/** Applies `path` to both files of a photo's depth. The source is one of the photo's own files, so it moves with it. */
export const mapDepth=(depth:PhotoDepth,path:(uri:string)=>string):PhotoDepth=>({...depth,map:path(depth.map),source:path(depth.source)});

/** Nearness of a photo, one byte per place. */
export type DepthMap={width:number;height:number;data:Uint8Array};

/** Long edge of a stored map. */
export const depthEdge=640;
export function depthSize(width:number,height:number){
 const scale=Math.min(1,depthEdge/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}

function median(counts:Float64Array){
 const half=counts.reduce((sum,count)=>sum+count,0)/2;
 let sum=0;
 for(let value=0;value<counts.length;value++){sum+=counts[value];if(sum>=half)return value/255;}
 return 0;
}

/** Nearness of a touched place. The median ignores the few pixels of a finger-sized spot that fall behind an edge. */
export function nearnessAt({width,height,data}:DepthMap,x:number,y:number){
 const radius=Math.max(1,Math.round(Math.max(width,height)*.012)),counts=new Float64Array(256);
 const cx=Math.min(width-1,Math.floor(x*width)),cy=Math.min(height-1,Math.floor(y*height));
 for(let row=Math.max(0,cy-radius);row<=Math.min(height-1,cy+radius);row++)
  for(let column=Math.max(0,cx-radius);column<=Math.min(width-1,cx+radius);column++)counts[data[row*width+column]]++;
 return median(counts);
}

/** What the photo is about: the face when there is one, or else what is close and near the middle. */
export function subjectNearness(map:DepthMap,face?:{x:number;y:number}){
 if(face)return nearnessAt(map,face.x,face.y);
 const {width,height,data}=map,counts=new Float64Array(256);
 for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i++){
  const u=((x+.5)/width-.5)/.2,v=((y+.5)/height-.5)/.24;
  counts[data[i]]+=Math.exp(-(u*u+v*v)/2)*(.02+data[i]/255);
 }
 return median(counts);
}
