import {shareableEdit} from '../makeup/person-edit';
import {decodeEdit} from '../editor/edit-codec';
import {freshEdit,uid,type Recipe} from '../editor/model';
import {fitsSpatialBudget} from '../layers/layers';
import {bounded as number,isObject} from '../lib/validate';

export function portableRecipe(recipe:Recipe){
 return JSON.stringify({
  format:'granea-preset',version:1,name:recipe.name,category:recipe.category,
  description:recipe.description,strength:recipe.strength,
  edit:{...shareableEdit(recipe.edit),points:undefined,composition:undefined,stamp:undefined,masks:undefined,crop:'Libre',rotation:0,flip:false,straighten:0,perspective:0},
 },null,2);
}

export function decodeRecipe(raw:string):Recipe{
 const value:unknown=JSON.parse(raw);
 const recipe=validateRecipe(value);
 const layers=isObject(value)&&isObject(value.edit)?value.edit.layers:undefined;
 // A file missing some of its layers would import as a different look.
 if(Array.isArray(layers)&&layers.length!==(recipe.edit.layers?.length??0))throw new Error('Archivo de preset de Granea no válido o no admitido.');
 return recipe;
}

/** Bounds every setting and drops layers this version does not know. */
export function validateRecipe(value:unknown):Recipe{
 if(!isObject(value)||value.format!=='granea-preset'||value.version!==1||!isObject(value.edit)||
  typeof value.name!=='string'||!value.name.trim())throw new Error('Archivo de preset de Granea no válido o no admitido.');
 const {crop,rotation,flip,straighten,perspective}=freshEdit();
 const edit={...shareableEdit(decodeEdit(value.edit)??freshEdit()),points:undefined,composition:undefined,stamp:undefined,crop,rotation,flip,straighten,perspective};
 if(!fitsSpatialBudget(edit.layers??[],edit.eyes?.sharpness,edit.cleanup?.noise,edit.lens))throw new Error('Este preset combina demasiados efectos para este dispositivo.');
 return {id:uid(),name:value.name.trim().slice(0,80),description:typeof value.description==='string'?value.description.slice(0,160):'Imported preset',
  category:typeof value.category==='string'?value.category.trim().slice(0,40)||undefined:undefined,
  strength:number(value.strength,0,100,100),edit};
}
