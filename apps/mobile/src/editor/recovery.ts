import {addStep,type Edit,type Photo} from './model';
import type {Library} from '../library/library-codec';

type Draft={base:Photo;edit:Edit;face?:Photo['face']};

export function recoverySnapshot(db:Library,draft:Draft|undefined){
 if(!draft)return db;
 const {base,edit}=draft;
 const index=db.photos.findIndex(photo=>photo.id===base.id);
 const current=db.photos[index];
 // Changes like a new thumbnail or favorite can coexist with an open panel.
 // Never replay a stale panel on a replacement source or another edit.
 if(!current||current.uri!==base.uri||current.edit!==base.edit||current.history!==base.history)return db;
 const recovered=addStep(current,edit,'Edición recuperada');
 if(recovered===current)return db;
 const photos=db.photos.slice();
 photos[index]=draft.face&&current.face===base.face?{...recovered,face:draft.face}:recovered;
 return {...db,photos};
}

export function createRecovery(){
 let draft:Draft|undefined;
 const listeners=new Set<(cleared:boolean)=>void>();
 function notify(){for(const listener of listeners)listener(!draft);}
 return {
  register(base:Photo,edit:Edit,face?:Photo['face']){
   const entry={base,edit,face};
   draft=entry;
   notify();
   return ()=>{
    if(draft!==entry)return;
    draft=undefined;
    // React replaces the registration on each slider movement. Wait for
    // layout effects (including the latest library ref) before cancelling.
    queueMicrotask(()=>{if(!draft)notify();});
   };
  },
  subscribe(listener:(cleared:boolean)=>void){
   listeners.add(listener);
   return ()=>{listeners.delete(listener);};
  },
  snapshot(db:Library){return recoverySnapshot(db,draft);},
 };
}

export const recovery=createRecovery();
