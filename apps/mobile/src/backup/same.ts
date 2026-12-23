import {isObject} from '../lib/validate';

/** Compares plain data by value. A property set to undefined equals a missing one, as in saved JSON. */
export function sameValue(a:unknown,b:unknown):boolean{
 if(a===b)return true;
 if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((item,index)=>sameValue(item,b[index]));
 if(!isObject(a)||!isObject(b))return false;
 for(const key of new Set([...Object.keys(a),...Object.keys(b)]))if(!sameValue(a[key],b[key]))return false;
 return true;
}

/** Replaces strings that are exactly a renamed id or path, wherever they are in the data. */
export function renameStrings(value:unknown,names:ReadonlyMap<string,string>):unknown{
 if(typeof value==='string')return names.get(value)??value;
 if(Array.isArray(value))return value.map((item:unknown)=>renameStrings(item,names));
 if(isObject(value))return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,renameStrings(item,names)]));
 return value;
}
