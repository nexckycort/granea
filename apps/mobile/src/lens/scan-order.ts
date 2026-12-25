import type {Photo} from '../editor/model';
import {depthOf} from './depth';
import {lensActive} from './lens';

/** The photo the editor waits for goes first, then any whose saved edit has a lens. */
export function nextScan(photos:readonly Photo[],requested:string|null,failed:ReadonlySet<string>){
 const missing=(photo:Photo)=>!depthOf(photo)&&!failed.has(photo.uri);
 return photos.find(photo=>photo.id===requested&&missing(photo))??photos.find(photo=>lensActive(photo.edit)&&missing(photo));
}
