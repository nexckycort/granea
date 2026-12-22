import React,{useEffect,useState} from 'react';
import {AppState} from 'react-native';
import {PhotoRender} from '../render/engine';
import {defaultMotion} from './photo-motion';

type PreviewProps=React.ComponentProps<typeof PhotoRender>;

export function MotionPhotoPreview({playing,edit,...props}:PreviewProps&{playing:boolean}){
 const [phase,setPhase]=useState(0);
 const composition=edit.composition;
 const motion=composition?.motion??defaultMotion;
 const enabled=playing&&(composition?.kind==='wiggle'||composition?.kind==='parallax');
 useEffect(()=>{
  if(!enabled)return;
  let timer:ReturnType<typeof setInterval>|undefined;
  let elapsed=0;
  let start=Date.now();
  const update=(state:string)=>{
   if(timer!==undefined){clearInterval(timer);timer=undefined;elapsed+=Date.now()-start;}
   if(state!=='active')return;
   start=Date.now();
   timer=setInterval(()=>setPhase(((elapsed+Date.now()-start)*motion.speed/1000)%1),50);
  };
  const subscription=AppState.addEventListener('change',update);
  update(AppState.currentState??'active');
  return ()=>{subscription.remove();if(timer!==undefined)clearInterval(timer);};
 },[enabled,motion.speed]);
 const preview=enabled&&composition?{...edit,composition:{...composition,motion:{...motion,phase}}}:edit;
 return <PhotoRender edit={preview} {...props}/>;
}
