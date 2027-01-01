import {File} from 'expo-file-system';
import {SaveFormat} from 'expo-image-manipulator';
import {useEffect,useState} from 'react';
import type {Photo} from '../editor/model';
import {decodeWithin,renderWithin} from '../lib/render-within';
import {reportError} from '../lib/report-error';
import {useDeveloper} from './develop-provider';

// Keep only the settled page at display resolution. Avoid decoding a full sensor image on a swipe.
const maxEdge=2304;
let pending=Promise.resolve();

async function prepare(uri:string,edge:number,active:()=>boolean){
 const context=decodeWithin(uri,edge);
 try{
  const image=await renderWithin(context,edge);
  try{
   if(!active())return;
   // The ordinary preview is already JPEG. Avoid another lossy encode before lifting shadows.
   const saved=await image.saveAsync({format:SaveFormat.PNG});
   return new File(saved.uri);
  }finally{image.release();}
 }finally{context.release();}
}

function discard(file?:File){
 try{if(file?.exists)file.delete();}
 catch(error){reportError('capture-preview-cleanup',error);}
}

export function useCaptureSource(photo:Photo,scale:number,selected:boolean){
 const {uri,width,height,preview}=photo;
 const developer=useDeveloper();
 const [ready,setReady]=useState<{source:string;edge:number;uri:string}>();
 // Include the area outside a crop when choosing the decode size.
 const side=Math.max(width,height);
 const edge=Math.min(maxEdge,Math.ceil(side*scale));
 const resize=selected&&side>maxEdge;
 useEffect(()=>{
  if(!resize)return;
  let active=true;
  let file:File|undefined;
  pending=pending.then(async()=>{
   if(!active)return;
   const resume=await developer.hold();
   try{
    if(!active)return;
    file=await prepare(uri,edge,()=>active);
    if(!active)discard(file);
    else if(file)setReady({source:uri,edge,uri:file.uri});
   }finally{resume();}
  }).catch((error:unknown)=>{if(active)reportError('capture-preview',error);});
  return ()=>{active=false;discard(file);setReady(undefined);};
 },[uri,resize,edge,developer]);
 if(!selected)return preview;
 if(!resize)return uri;
 return ready?.source===uri&&ready.edge===edge?ready.uri:preview;
}
