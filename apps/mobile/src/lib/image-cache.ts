import {Skia,type SkImage} from '@shopify/react-native-skia';
import {File} from 'expo-file-system';
import {useEffect,useState} from 'react';

const failures=new Set<(uri:string)=>void>();
/** Tells the library which files cannot be opened, so it can rebuild the ones it derived. */
export function onImageFailure(listener:(uri:string)=>void){
 failures.add(listener);
 return ()=>{failures.delete(listener);};
}
export function reportImageFailure(uri:string){
 for(const listener of failures)listener(uri);
}

type DecodeState={kind:'loading'|'failed'}|{kind:'ready';image:SkImage};
type Entry={state:DecodeState;listeners:Set<(image:SkImage|null)=>void>};
const entries=new Map<string,Entry>();

async function decode(uri:string){
 // On Android, Skia never settles this promise when the file is missing.
 if(uri.startsWith('file:')&&!new File(uri).exists)return null;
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
   if(!image)reportImageFailure(uri);
  },()=>{
   created.state={kind:'failed'};
   if(entries.get(uri)===created)entries.delete(uri);
   for(const listener of created.listeners)listener(null);
   reportImageFailure(uri);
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
 * The result is undefined while loading and null when the file cannot be opened.
 */
export function useImageResult(uri:string|null|undefined){
 const [state,setState]=useState<{uri:string;image:SkImage|null}|null>(null);
 useEffect(()=>{
  if(!uri)return;
  const entry=acquire(uri);
  const listener=(image:SkImage|null)=>setState({uri,image});
  entry.listeners.add(listener);
  if(entry.state.kind==='ready')listener(entry.state.image);
  return()=>{entry.listeners.delete(listener);release(uri,entry);};
 },[uri]);
 if(state&&state.uri===uri)return state.image;
 // An image another view already decoded is ready on the first frame.
 const entry=uri?entries.get(uri):undefined;
 return entry?.state.kind==='ready'?entry.state.image:undefined;
}

export function useSharedImage(uri:string|null|undefined){
 return useImageResult(uri)??null;
}
