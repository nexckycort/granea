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
 const recovered=addStep(draft.face&&current.face===base.face?{...current,face:draft.face}:current,edit,'Edición recuperada');
 if(recovered===current)return db;
 const photos=db.photos.slice();
 photos[index]=recovered;
 return {...db,photos};
}

export function createRecovery(){
 let draft:Draft|undefined;
 return {
  register(base:Photo,edit:Edit,face?:Photo['face']){
   const entry={base,edit,face};
   draft=entry;
   return ()=>{if(draft===entry)draft=undefined;};
  },
  snapshot(db:Library){return recoverySnapshot(db,draft);},
 };
}

export const recovery=createRecovery();
