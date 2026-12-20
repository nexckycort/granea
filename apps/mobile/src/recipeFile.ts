import {validateLayers} from './layers';
import {recipeNumericKeys,bands,clamp,freshEdit,presets,uid,type Recipe} from './model';

const channels=['RGB','R','G','B'] as const;

const isObject=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const number=(value:unknown,low:number,high:number,fallback:number)=>typeof value==='number'&&Number.isFinite(value)?clamp(value,low,high):fallback;

export function portableRecipe(recipe:Recipe){
 return JSON.stringify({
  format:'granea-preset',version:1,name:recipe.name,category:recipe.category,
  description:recipe.description,strength:recipe.strength,
  edit:{...recipe.edit,composition:undefined,stamp:undefined,mask:null,crop:'Libre',rotation:0,flip:false,straighten:0,perspective:0},
 },null,2);
}

export function decodeRecipe(raw:string):Recipe{
 const value:unknown=JSON.parse(raw);
 if(!isObject(value)||value.format!=='granea-preset'||value.version!==1||!isObject(value.edit)||
  typeof value.name!=='string'||!value.name.trim())throw new Error('Invalid or unsupported Granea preset file.');
 const data=value.edit;
 const edit=freshEdit();
 edit.filter=presets.find(preset=>preset.id===data.filter)?.id??edit.filter;
 edit.intensity=number(data.intensity,0,100,edit.intensity);
 for(const key of recipeNumericKeys)edit[key]=number(data[key],-100,100,0);
 edit.layers=validateLayers(data.layers);
 if(isObject(data.curves)){
  for(const channel of channels){
   const curve=data.curves[channel];
   if(Array.isArray(curve)&&curve.length===5)edit.curves[channel]=curve.map((point,index)=>number(point,0,1,index/4));
  }
 }
 if(isObject(data.hsl)){
  for(const band of bands){
   const hsl=data.hsl[band];
   if(Array.isArray(hsl)&&hsl.length===3)edit.hsl[band]=[number(hsl[0],-100,100,0),number(hsl[1],-100,100,0),number(hsl[2],-100,100,0)];
  }
 }
 return {id:uid(),name:value.name.trim().slice(0,80),description:typeof value.description==='string'?value.description.slice(0,160):'Imported preset',
  category:typeof value.category==='string'?value.category.trim().slice(0,40)||undefined:undefined,
  strength:number(value.strength,0,100,100),edit};
}
