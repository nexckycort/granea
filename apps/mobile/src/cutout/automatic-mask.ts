import type {Face} from '../makeup/face';
import type {ConfidenceMask} from './confidence';
import type {Base,Point} from './cutout-model';
import type {Raster} from './mask-math';
import {segmentation,type Segmentation} from './segment';

type Completed={confidence:Uint8Array;result:Segmentation};
// Keep only finished byte masks for the lifetime of the editor's raster. Never retain
// the palette, neighbour links, or the generator that owns those working arrays.
const completed=new WeakMap<Raster,Partial<Record<Base,Completed>>>();

/** A detected, unmarked mask depends only on the raster, the target and the detector bytes. */
export function* refineMask(raster:Raster,base:Base,points:readonly Point[],face?:Face|null,detected?:ConfidenceMask){
 // Object uses the subject algorithm without a face bias, but has a separate cache slot.
 const compute=()=>base==='object'?segmentation(raster,'subject',points,null,detected):segmentation(raster,base,points,face,detected);
 if(!detected||points.length)return yield* compute();
 const previous=completed.get(raster)?.[base];
 const {confidence}=detected;
 // Object confidence is normalized into a new array on each opening.
 if(previous&&(previous.confidence===confidence||(
  previous.confidence.length===confidence.length&&confidence.every((value,i)=>value===previous.confidence[i])
 )))return previous.result;
 const result=yield* compute();
 const masks=completed.get(raster)??{};
 masks[base]={confidence,result};
 completed.set(raster,masks);
 return result;
}
