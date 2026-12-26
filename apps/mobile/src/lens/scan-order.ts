import type {Photo} from '../editor/model';
import {depthOf} from './depth';
import {lensActive} from './lens';

/** The photo the editor waits for goes first, then any whose saved edit has a lens. */
export function nextScan(photos:readonly Photo[],requested:string|null,failed:ReadonlySet<string>){
 const missing=(photo:Photo)=>!depthOf(photo)&&!failed.has(photo.uri);
 let fallback:Photo|undefined;
 for(const photo of photos){
  if(photo.id===requested){
   if(missing(photo))return photo;
  }else if(!fallback&&lensActive(photo.edit)&&missing(photo)){
   if(requested===null)return photo;
   fallback=photo;
  }
 }
 return fallback;
}
