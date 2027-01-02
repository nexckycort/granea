import {Skia,type SkData,type SkImage} from '@shopify/react-native-skia';
import {File} from 'expo-file-system';
import {useEffect,useState} from 'react';
import {createDecodeCache} from './decode-cache';

const failures=new Set<(uri:string)=>void>();
/** Tells the library which files cannot be opened, so it can rebuild the ones it derived. */
export function onImageFailure(listener:(uri:string)=>void){
 failures.add(listener);
 return ()=>{failures.delete(listener);};
}
export function reportImageFailure(uri:string){
 for(const listener of failures)listener(uri);
}

// Each read holds a whole encoded file, and a fast scroll asks for a screenful at once.
const concurrentReads=4;
const cache=createDecodeCache<SkData,SkImage>({
 async read(uri){
  // On Android, Skia never settles this promise when the file is missing.
  if(uri.startsWith('file:')&&!new File(uri).exists)return null;
  return Skia.Data.fromURI(uri);
 },
 decode:data=>Skia.Image.MakeImageFromEncoded(data),
 free:data=>data.dispose(),
 failed:reportImageFailure,
 limit:concurrentReads,
});

/**
 * Decodes each image once while any component shows it. Library tiles, history steps, preset
 * thumbnails and the compare view share a single decoded preview instead of one copy each.
 * The result is undefined while loading and null when the file cannot be opened.
 */
export function useImageResult(uri:string|null|undefined){
 const [state,setState]=useState<{uri:string;image:SkImage|null}|null>(null);
 useEffect(()=>{
  if(!uri)return;
  return cache.acquire(uri,image=>setState({uri,image}));
 },[uri]);
 if(state&&state.uri===uri)return state.image;
 // An image another view already decoded is ready on the first frame.
 return uri?cache.peek(uri):undefined;
}

/** Borrow a preview already held by a mounted view. The caller must never dispose it. */
export const cachedImage=cache.peek;

export function useSharedImage(uri:string|null|undefined){
 return useImageResult(uri)??null;
}
