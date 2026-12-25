import type {Edit} from '../editor/model';
import {looseLens} from '../lens/lens';
import {isObject} from '../lib/validate';
import {decodeEyes,eyesActive,type EyeEdit} from './eye-tools';
import {maxOtherFaces,type Face,type PhotoFace} from './face';
import {makeupActive,validateMakeup,type Makeup} from './makeup';

export type Retouch={makeup?:Makeup;eyes?:EyeEdit};
/**
 * Retouching of someone other than the main face, whose settings are `Edit.makeup` and `Edit.eyes`.
 * `id` names landmarks in `PhotoFace.others`, so history steps hold settings only.
 */
export type PersonRetouch={id:string}&Retouch;

/** `id` is `undefined` for the main face. */
export function personRetouch(edit:Edit,id:string|undefined):Retouch{
 return id===undefined?edit:edit.people?.find(person=>person.id===id)??{};
}

export function setPersonRetouch(edit:Edit,id:string|undefined,patch:Retouch):Edit{
 if(id===undefined)return {...edit,...patch};
 const people=edit.people??[];
 const next={id,...personRetouch(edit,id),...patch};
 const kept=next.makeup||next.eyes?[next]:[];
 const index=people.findIndex(person=>person.id===id);
 const updated=index<0?[...people,...kept]:[...people.slice(0,index),...kept,...people.slice(index+1)];
 return {...edit,people:updated.length?updated:undefined};
}

/** Every face that has something to draw. Settings whose landmarks are missing are skipped. */
export function retouchedFaces(edit:Edit,face:PhotoFace|null|undefined):(Retouch&{face:Face})[]{
 if(!face)return [];
 const faces=[{face:face as Face,makeup:edit.makeup,eyes:edit.eyes}];
 for(const {id,makeup,eyes} of edit.people??[]){
  const other=face.others?.find(item=>item.id===id);
  if(other)faces.push({face:other,makeup,eyes});
 }
 return faces.filter(item=>makeupActive(item.makeup)||eyesActive(item.eyes));
}

/** The strongest eye sharpening on any face, which decides how many samples the layers multiply. */
export function eyeSharpness(edit:Edit){
 return Math.max(edit.eyes?.sharpness??0,...(edit.people??[]).map(person=>person.eyes?.sharpness??0));
}

/**
 * An edit that can leave its photo, as a preset or a copied look. The people belong to the photo; when
 * only they were retouched, the first one lends their settings so the look is not lost. Local masks stay behind:
 * they mark places, and files, of one photo. So does the place a lens was focused on.
 */
export function shareableEdit(edit:Edit):Edit{
 if(!edit.people&&!edit.masks&&!edit.lens?.focus)return edit;
 const {people,masks:_masks,...shared}=edit;
 const rest=shared.lens?{...shared,lens:looseLens(shared.lens)}:shared;
 if(!people||rest.makeup||rest.eyes)return rest;
 const {id:_id,...look}=people[0]??{id:''};
 return {...rest,...look};
}

export function validatePeople(value:unknown):PersonRetouch[]|undefined{
 if(!Array.isArray(value))return;
 const people=new Map<string,PersonRetouch>();
 for(const item of value as unknown[]){
  if(people.size>=maxOtherFaces)break;
  if(!isObject(item)||typeof item.id!=='string'||!item.id||item.id.length>40||people.has(item.id))continue;
  const makeup=validateMakeup(item.makeup),eyes=decodeEyes(item.eyes);
  if(makeup||eyes)people.set(item.id,{id:item.id,...(makeup?{makeup}:{}),...(eyes?{eyes}:{})});
 }
 return people.size?[...people.values()]:undefined;
}
