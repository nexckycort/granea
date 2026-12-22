import {Skia,type SkImage} from '@shopify/react-native-skia';
import {useEffect,useState} from 'react';

type DecodeState={kind:'loading'|'failed'}|{kind:'ready';image:SkImage};
type Entry={state:DecodeState;listeners:Set<(image:SkImage|null)=>void>};
const entries=new Map<string,Entry>();

async function decode(uri:string){
 const data=await Skia.Data.fromURI(uri);
 try{return Skia.Image.MakeImageFromEncoded(data);}
 finally{data.dispose();}
}

function acquire(uri:string){
 let entry=entries.get(uri);
 if(!entry){
  const created:Entry={state:{kind:'loading'},listeners:new Set()};
  entries.set(uri,created);
  decode(uri).then(image=>{
   created.state=image?{kind:'ready',image}:{kind:'failed'};
   if(!image&&entries.get(uri)===created)entries.delete(uri);
   for(const listener of created.listeners)listener(image);
  },()=>{
   created.state={kind:'failed'};
   if(entries.get(uri)===created)entries.delete(uri);
   for(const listener of created.listeners)listener(null);
  });
  entry=created;
 }
 return entry;
}

function release(uri:string,entry:Entry){
 // Images are released to the garbage collector rather than disposed, because a canvas that is
 // unmounting in the same commit may still draw them once.
 if(entry.listeners.size===0&&entries.get(uri)===entry)entries.delete(uri);
}

/**
 * Decodes each image once while any component shows it. Library tiles, history steps, preset
 * thumbnails and the compare view share a single decoded preview instead of one copy each.
 */
export function useSharedImage(uri:string|null|undefined){
 const [state,setState]=useState<{uri:string;image:SkImage|null}|null>(null);
 useEffect(()=>{
  if(!uri)return;
  const entry=acquire(uri);
  const listener=(image:SkImage|null)=>setState({uri,image});
  entry.listeners.add(listener);
  if(entry.state.kind==='ready')listener(entry.state.image);
  return()=>{entry.listeners.delete(listener);release(uri,entry);};
 },[uri]);
 return state&&state.uri===uri?state.image:null;
}
