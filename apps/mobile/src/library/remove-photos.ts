import type {Photo} from '../editor/model';

export type Removed={photo:Photo;index:number}[];

export function takePhotos(photos:Photo[],ids:ReadonlySet<string>):Removed{
 return photos.flatMap((photo,index)=>ids.has(photo.id)?[{photo,index}]:[]);
}

/**
 * Puts removed photos back where they were. The library may have changed since, so a photo that is
 * already there stays untouched and a position past the end means the end.
 */
export function restorePhotos(photos:Photo[],removed:Removed):Photo[]{
 const present=new Set(photos.map(photo=>photo.id));
 const next=[...photos];
 for(const {photo,index} of removed)if(!present.has(photo.id))next.splice(index,0,photo);
 return next;
}
