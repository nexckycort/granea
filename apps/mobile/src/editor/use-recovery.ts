import {useLayoutEffect,useRef} from 'react';
import type {Photo,Edit} from './model';
import {recovery} from './recovery';

export function useRecovery(photo:Photo,edit:Edit,active:boolean,face?:Photo['face']){
 const base=useRef(photo);
 useLayoutEffect(()=>{
  if(!active||photo.edit===edit||photo.id!==base.current.id){
   base.current=photo;
   return;
  }
  return recovery.register(base.current,edit,face);
 },[photo,edit,active,face]);
}
