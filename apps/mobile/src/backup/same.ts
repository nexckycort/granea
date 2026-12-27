import {isObject} from '../lib/validate';

/** Compares plain data by value. A property set to undefined equals a missing one, as in saved JSON. */
export function sameValue(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((item,index)=>sameValue(item,b[index]));
 if(!isObject(a)||!isObject(b))return false;
 for(const key of new Set([...Object.keys(a),...Object.keys(b)]))if(!sameValue(a[key],b[key]))return false;
 return true;
}

/** Only these lists refer to library ids. Current collage boards have their own local photo ids. */
export function renamePhotoIds(path:string,value:unknown,rename:(id:string)=>string):unknown{
 const ids=(list:unknown):unknown=>Array.isArray(list)?list.map((id:unknown)=>typeof id==='string'?rename(id):id):list;
 if(path.startsWith('granea-rolls/')&&path.endsWith('/developed.json'))return ids(value);
 if(!isObject(value))return value;
 if(path.startsWith('granea-rolls/')&&path.endsWith('/copies.json'))return {...value,original:ids(value.original),developed:ids(value.developed)};
 if(path.startsWith('granea-collages/')&&path.endsWith('/data.json'))return {...value,photos:ids(value.photos)};
 return value;
}
