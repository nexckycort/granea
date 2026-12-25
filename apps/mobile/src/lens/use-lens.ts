import {useEffect} from 'react';
import type {Edit,Photo} from '../editor/model';
import {haptic} from '../components/ui/haptics';
import {photoMapper} from '../masks/mask-geometry';
import {uniforms} from '../render/shader';
import {lensActive,type Lens} from './lens';
import {depthState,type DepthScans} from './use-depth-scans';

/** Asks for the depth of the open photo while its edit has a lens, even before the edit is saved, and places its focus. */
export function useLens({photo,edit,scans,change}:{photo:Photo;edit:Edit;scans:DepthScans;change:(delta:{lens:Lens|undefined})=>void}){
 const wanted=lensActive(edit),{request,retry}=scans;
 useEffect(()=>{
  if(!wanted)return;
  request(photo.id);
  return()=>request(null);
 },[wanted,photo.id,request]);
 const depth=depthState(photo,scans);
 return {
  depth,supported:scans.supported,
  retry:()=>retry(photo.uri),
  /** `u` and `v` are a place of the frame, 0 to 1. */
  focus(u:number,v:number,width:number,height:number){
   if(!lensActive(edit)||depth!=='ready')return;
   const [x,y]=photoMapper(uniforms(edit,width,height,photo.width,photo.height))(u,v);
   if(x<0||x>1||y<0||y>1)return;
   haptic('tick');
   change({lens:{...edit.lens,focus:{x,y}}});
  },
 };
}
