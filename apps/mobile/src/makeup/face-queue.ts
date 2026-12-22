import type {Photo} from '../editor/model';
import {createQueue} from '../lib/serial';
import {eyesActive} from './eye-tools';
import type {Face} from './face';
import {makeupActive} from './makeup';

/** Other people keep their landmarks from when they were picked, so only the main face can be missing. */
export const needsFace=(photo:Photo)=>makeupActive(photo.edit.makeup)||eyesActive(photo.edit.eyes);

/** Scans run one at a time, and callers asking for the same photo share one scan. */
export function faceQueue(detect:(uri:string)=>Promise<Face|null>,apply:(id:string,face:Face|null)=>void){
 const enqueue=createQueue();
 const pending=new Map<string,Promise<Face|null>>();
 return (photo:Photo)=>{
  if(photo.face!==undefined)return Promise.resolve(photo.face);
  const existing=pending.get(photo.id);
  if(existing)return existing;
  const task=enqueue(()=>detect(photo.preview)).then(face=>{
   apply(photo.id,face);
   return face;
  }).finally(()=>pending.delete(photo.id));
  pending.set(photo.id,task);
  return task;
 };
}
