import type {Photo} from '../editor/model';

type Listed=Pick<Photo,'id'>;

/**
 * Finds one photo again and again while the library changes around it, as the open editor does. An edit replaces the
 * photo in the same place, so the last position is tried first and the list is read only when the photo has moved.
 * It keeps one number, where an index of the library would be rebuilt on every edit.
 */
export function createPhotoFinder(){
 let last=-1;
 return <T extends Listed>(photos:readonly T[],id:string):T|undefined=>{
  const kept=photos[last];
  if(kept?.id===id)return kept;
  last=photos.findIndex(photo=>photo.id===id);
  return photos[last];
 };
}

/** Whether the library still holds all of a few photos, reading it once however many are asked for. */
export function hasEveryPhoto(photos:readonly Listed[],ids:readonly string[]){
 if(!ids.length)return true;
 const wanted=new Set(ids);
 for(const photo of photos)if(wanted.delete(photo.id)&&!wanted.size)return true;
 return false;
}
