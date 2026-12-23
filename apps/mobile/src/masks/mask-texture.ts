import type {SkImage} from '@shopify/react-native-skia';
import {useEffect,useMemo,useState} from 'react';
import {createAreaCache} from './area-cache';
import {dataImage,readArea} from './mask-files';
import {rasterAreas,type LocalMask} from './mask-model';
import {packAreas,type Distances} from './mask-raster';
import {areaSize} from './mask-shader';

const areas=createAreaCache(readArea);
// Evicted images may still be used by a mounted canvas. Leave their lifetime to Skia and GC.
const textures:{parts:Distances[];image:SkImage}[]=[];
const pause=()=>new Promise<void>(resolve=>setTimeout(resolve,0));

function pack(parts:Distances[],width:number,height:number){
 const index=textures.findIndex(item=>item.parts.length===parts.length&&item.parts.every((part,i)=>part===parts[i]));
 const cached=index<0?undefined:textures.splice(index,1)[0];
 const packed=cached?undefined:packAreas(parts,width,height);
 const entry=cached??{parts,image:dataImage(packed!.pixels,packed!.width,packed!.height)};
 textures.push(entry);
 if(textures.length>8)textures.shift();
 return entry.image;
}

/** The texture when everything it needs is in memory. Sliders get the same image back on every step. */
function textureNow(masks:readonly LocalMask[]|undefined,sourceW:number,sourceH:number){
 const {width,height}=areaSize(sourceW,sourceH),parts:Distances[]=[];
 for(const area of rasterAreas(masks)){
  const part=areas.now(area,width,height);
  if(!part)return null;
  parts.push(part);
 }
 return parts.length?pack(parts,width,height):null;
}

/** For exports, which fail rather than leave a mask out. Resolves to undefined when the edit has no areas. */
export async function loadMaskTexture(masks:readonly LocalMask[]|undefined,sourceW:number,sourceH:number,retry=true){
 const {width,height}=areaSize(sourceW,sourceH),parts:Distances[]=[];
 for(const area of rasterAreas(masks))parts.push(await areas.prepare(area,width,height,pause,retry));
 return parts.length?pack(parts,width,height):undefined;
}

/** Null while the areas load or when one cannot be read; the preview then leaves them out. */
export function useMaskTexture(masks:readonly LocalMask[]|undefined,sourceW:number,sourceH:number){
 const [loads,setLoads]=useState(0);
 // `loads` runs this again once the files it lacked are in memory.
 const image=useMemo(()=>loads>=0?textureNow(masks,sourceW,sourceH):null,[masks,sourceW,sourceH,loads]);
 const missing=!image&&rasterAreas(masks).length>0;
 useEffect(()=>{
  if(!missing)return;
  let active=true;
  loadMaskTexture(masks,sourceW,sourceH,false).then(()=>{if(active)setLoads(count=>count+1);},(error:unknown)=>{
   if(active)console.warn('Granea: local masks unavailable',error instanceof Error?error.message:error);
  });
  return()=>{active=false;};
 },[missing,masks,sourceW,sourceH]);
 return image;
}
