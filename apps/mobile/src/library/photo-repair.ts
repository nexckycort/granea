import type {Photo} from '../editor/model';
import {createQueue} from '../lib/serial';

export type DerivedFiles={preview:string;thumb:string};

/**
 * Rebuilds the preview and thumbnail of a photo when one of them cannot be opened. Each original is
 * tried once per session, so a photo whose original is also damaged does not start a loop.
 */
export function createPhotoRepair(photos:()=>Photo[],rebuild:(photo:Photo)=>Promise<DerivedFiles>,apply:(broken:Photo,files:DerivedFiles)=>void){
 const enqueue=createQueue();
 const attempted=new Set<string>();
 let active=true;
 return {
  report(file:string){
   const broken=photos().find(photo=>photo.thumb===file||photo.preview===file);
   if(!active||!broken||attempted.has(broken.uri))return Promise.resolve();
   attempted.add(broken.uri);
   return enqueue(async()=>{
    if(!active)return;
    const files=await rebuild(broken);
    if(active)apply(broken,files);
   }).catch(()=>{});
  },
  dispose(){active=false;},
 };
}

/** Versions of a photo share its files, so all of them move to the rebuilt ones. */
export function withDerivedFiles(photos:Photo[],broken:Photo,files:DerivedFiles){
 return photos.map(photo=>photo.uri===broken.uri&&photo.preview===broken.preview?{...photo,...files}:photo);
}
