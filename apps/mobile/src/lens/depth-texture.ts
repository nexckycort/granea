import {useEffect,useState} from 'react';
import type {PhotoDepth} from './depth';
import {makeDepthTexture,type DepthTexture} from './depth-image';
import {readDepth} from './depth-files';

/** A map takes about 1.5 MB. Mounted canvases may still draw evicted ones, so garbage collection releases them. */
const limit=8;
const textures=new Map<string,Promise<DepthTexture>|DepthTexture>();
function load({map,focus}:PhotoDepth){
 const known=textures.get(map);
 if(known)return known;
 const loading=readDepth(map).then(data=>{
  const texture=makeDepthTexture(data,focus);
  if(textures.has(map))textures.set(map,texture);
  return texture;
 });
 textures.set(map,loading);
 loading.catch(()=>textures.delete(map));
 if(textures.size>limit)for(const oldest of textures.keys()){textures.delete(oldest);break;}
 return loading;
}

/** For exports, which fail rather than leave the blur out. */
export const loadDepthTexture=async(depth:PhotoDepth)=>load(depth);

/** Undefined while the map loads and when it cannot be read; the preview then shows the photo without blur. */
export function useDepthTexture(depth:PhotoDepth|undefined,enabled:boolean){
 const [state,setState]=useState<{map:string;texture:DepthTexture}>();
 const known=enabled&&depth?textures.get(depth.map):undefined;
 const ready=known instanceof Promise?undefined:known;
 const current=ready??(enabled&&state&&state.map===depth?.map?state.texture:undefined);
 useEffect(()=>{
  if(!enabled||!depth||current)return;
  let active=true;
  loadDepthTexture(depth).then(texture=>{if(active)setState({map:depth.map,texture});},(error:unknown)=>{
   if(active)console.warn('Granea: depth map unavailable',error instanceof Error?error.message:error);
  });
  return()=>{active=false;};
 },[enabled,depth,current]);
 return current;
}
