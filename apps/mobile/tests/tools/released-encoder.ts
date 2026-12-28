import {contentKey,libraryVersion,mapEdit,storedPath,type Library} from '../../src/library/library-codec';
import {mapDepth} from '../../src/lens/depth';
import type {Edit} from '../../src/editor/model';

/** The encoder as it was released, which copied every edit and every step on each save. */
export function releasedEncoder(library:Library){
 const luts:Record<string,string>={};
 const references=new Map<string,string>();
 const lut=(data:string)=>{
  const existing=references.get(data);
  if(existing!==undefined)return existing;
  let key=contentKey(data);
  while(luts[key]!==undefined&&luts[key]!==data)key+='_';
  luts[key]=data;
  const reference='@lut:'+key;
  references.set(data,reference);
  return reference;
 };
 const edit=(value:Edit)=>mapEdit(value,storedPath,lut);
 const photos=library.photos.map(photo=>({
  ...photo,uri:storedPath(photo.uri),preview:storedPath(photo.preview),...(photo.thumb?{thumb:storedPath(photo.thumb)}:{}),edit:edit(photo.edit),
  depth:photo.depth&&mapDepth(photo.depth,storedPath),
  history:photo.history.map(step=>({...step,edit:edit(step.edit)})),
 }));
 const recipes=library.recipes.map(recipe=>({
  ...recipe,edit:edit(recipe.edit),...(recipe.image?{image:storedPath(recipe.image)}:{}),
 }));
 return JSON.stringify({version:libraryVersion,...library,photos,recipes,luts});
}
