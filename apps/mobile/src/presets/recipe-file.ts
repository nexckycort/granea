import {shareableEdit} from '../makeup/person-edit';
import {decodeEdit} from '../editor/edit-codec';
import {freshEdit,uid,type Recipe} from '../editor/model';
import {bounded as number,isObject} from '../lib/validate';

export function portableRecipe(recipe:Recipe){
 return JSON.stringify({
  format:'granea-preset',version:1,name:recipe.name,category:recipe.category,
  description:recipe.description,strength:recipe.strength,
  edit:{...shareableEdit(recipe.edit),points:undefined,composition:undefined,stamp:undefined,mask:null,crop:'Libre',rotation:0,flip:false,straighten:0,perspective:0},
 },null,2);
}

export function decodeRecipe(raw:string):Recipe{
 const value:unknown=JSON.parse(raw);
 if(!isObject(value)||value.format!=='granea-preset'||value.version!==1||!isObject(value.edit)||
  typeof value.name!=='string'||!value.name.trim())throw new Error('Archivo de preset de Granea no válido o no admitido.');
 const {crop,rotation,flip,straighten,perspective,mask}=freshEdit();
 const edit={...shareableEdit(decodeEdit(value.edit)??freshEdit()),points:undefined,composition:undefined,stamp:undefined,crop,rotation,flip,straighten,perspective,mask};
 return {id:uid(),name:value.name.trim().slice(0,80),description:typeof value.description==='string'?value.description.slice(0,160):'Imported preset',
  category:typeof value.category==='string'?value.category.trim().slice(0,40)||undefined:undefined,
  strength:number(value.strength,0,100,100),edit};
}
