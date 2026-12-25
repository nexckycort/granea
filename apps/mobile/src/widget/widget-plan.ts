import {storedPath,contentKey,mapEdit} from '../library/library-codec';
import type {Photo} from '../editor/model';
import type {Language} from '../i18n/copy';
import {depthOf,fromPreview} from '../lens/depth';
import {lensActive} from '../lens/lens';
import {isObject} from '../lib/validate';

export const widgetLimit=12;
export type WidgetPhoto={id:string;file:string};
/** What the widget shows, as the native module stores it. */
export type WidgetState={language:Language;photos:WidgetPhoto[]};

/** Raise it when the same edit should be drawn again, for example after changing the size. */
const renderVersion=1;
const files=new WeakMap<Photo,string>();

/**
 * Names the copy of a photo after everything that changes how it looks, so a new edit gets a new file and
 * renaming or favoriting a photo does not. Edits never change in place, so each one is read only once.
 */
export function widgetFile(photo:Photo){
 const known=files.get(photo);
 if(known)return known;
 const {id,preview,edit,face}=photo,map=lensActive(edit)&&depthOf(photo)?.map;
 const retouched=edit.makeup||edit.eyes||edit.people?.length;
 const file=contentKey(JSON.stringify([renderVersion,id,storedPath(preview),mapEdit(edit,storedPath,contentKey),retouched?face:null,...(map?[storedPath(map)]:[])]))+'.jpg';
 files.set(photo,file);
 return file;
}

/** The newest photos by when they entered Granea. The ones that came with the app do not count. */
export const newestPhotos=(photos:readonly Photo[])=>
 photos.filter(photo=>!photo.sample).sort((a,b)=>b.created-a.created).slice(0,widgetLimit);

/** Renders with the edit but from the 1280 px previews, because decoding originals would slow down the app. */
export function widgetSource(photo:Photo):Photo{
 const {composition}=photo.edit;
 if(!composition){
  const small=fromPreview(photo);
  // Until the depth is measured the copy goes without the blur. The map then gives the copy a new name.
  return small.depth?small:{...small,edit:{...photo.edit,lens:undefined}};
 }
 const {source}=composition;
 return {...photo,uri:photo.preview,edit:{...photo.edit,composition:{...composition,source:{...source,uri:source.preview}}}};
}

/** `missing` are the copies still to render, newest first. */
export function planWidget(photos:readonly Photo[],stored:readonly WidgetPhoto[]){
 const wanted=newestPhotos(photos).map(photo=>({photo,file:widgetFile(photo)}));
 const present=new Set(stored.map(({file})=>file)),previous=new Map(stored.map(({id,file})=>[id,file]));
 return {
  missing:wanted.filter(({file})=>!present.has(file)),
  /** Until the new copy of an edited photo is ready, the widget keeps the one it had. */
  entries:(rendered:{has:(file:string)=>boolean})=>wanted.flatMap(({photo:{id},file}):WidgetPhoto[]=>{
   const shown=present.has(file)||rendered.has(file)?file:previous.get(id);
   return shown?[{id,file:shown}]:[];
  }),
 };
}

export const sameWidget=(a:WidgetState,b:WidgetState)=>a.language===b.language&&a.photos.length===b.photos.length&&
 a.photos.every(({id,file},index)=>id===b.photos[index]!.id&&file===b.photos[index]!.file);

/** Null when nothing has been written yet, or when it cannot be read and has to be written again. */
export function decodeWidgetState(raw:string|null):WidgetState|null{
 let value:unknown;
 try{value=JSON.parse(raw??'null');}catch{return null;}
 if(!isObject(value)||!Array.isArray(value.photos))return null;
 return {
  language:value.language==='es'?'es':'en',
  photos:value.photos.filter(isObject).flatMap(({id,file})=>typeof id==='string'&&typeof file==='string'?[{id,file}]:[]),
 };
}

export type WidgetLink={photo:string|null};
/** Reads a tap on the widget. Any app can open these links, so the id only means something if the library has it. */
export function decodeWidgetLink(url:string|null):WidgetLink|null{
 const path=url?.match(/^(?:granea:\/\/)?\/?widget(?:\/([^?#]*))?(?:[?#].*)?$/);
 if(!path)return null;
 const encoded=path[1]?.match(/^photo\/([^/]{1,300})$/)?.[1];
 if(!encoded)return {photo:null};
 try{return {photo:decodeURIComponent(encoded)};}catch{return {photo:null};}
}
