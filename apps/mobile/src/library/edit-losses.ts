import type {Edit} from '../editor/model';
import {isObject} from '../lib/validate';

const kept=['cropFrame','composition','develop','stamp','lens','luminanceCurve'] as const;

const activeEyes=(value:unknown)=>!isObject(value)||Object.entries(value).some(([key,amount])=>key!=='color'&&amount!==0);
const activeMakeup=(value:unknown)=>!isObject(value)||Object.keys(value).some(key=>key!=='strength'&&key!=='look');
const size=(value:unknown[]|undefined)=>value?.length??0;

/**
 * Counts the saved settings that decoding had to discard. Neutral settings are not a loss, because the
 * decoder leaves them out on purpose.
 */
export function editLosses(saved:unknown,edit:Edit){
 if(!isObject(saved))return 0;
 let lost=0;
 for(const key of kept)if(saved[key]!=null&&edit[key]==null)lost++;
 if(saved.eyes!=null&&!edit.eyes&&activeEyes(saved.eyes))lost++;
 if(saved.cleanup!=null&&!edit.cleanup&&!isObject(saved.cleanup))lost++;
 if(saved.makeup!=null&&!edit.makeup&&activeMakeup(saved.makeup))lost++;
 if(saved.masks===undefined&&saved.mask!=null&&!edit.masks)lost++;
 for(const key of ['layers','points','masks'] as const){
  const value=saved[key];
  if(value!=null&&(!Array.isArray(value)||value.length!==size(edit[key])))lost++;
 }
 if(saved.people!=null){
  const people=Array.isArray(saved.people)
   ? saved.people.filter((person:unknown)=>!isObject(person)||(person.makeup!=null&&activeMakeup(person.makeup))||(person.eyes!=null&&activeEyes(person.eyes)))
   : [saved.people];
  if(people.length>size(edit.people))lost++;
 }
 return lost;
}
