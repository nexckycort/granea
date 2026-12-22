import {shareableEdit} from '../makeup/person-edit';
import {bands,freshEdit,type Channel,type Edit,type Recipe} from '../editor/model';
import {fitsSpatialBudget} from '../layers/layers';
import {isObject} from '../lib/validate';
import {decodeRecipe} from './recipe-file';

const prefix='GRANEA1:';
/** Denser codes stop scanning once a messaging app has recompressed the card. */
export const maxQrBytes=1800;
export const authorLimit=40;
const authorMark='© ';
const channels:Channel[]=['RGB','R','G','B'];
/** Belongs to one photo, so it never travels with a preset. */
const photoKeys=new Set<string>(['points','composition','stamp','mask','crop','rotation','flip','straighten','perspective']);

const controlRanges=[[0,31],[127,159],[0x200e,0x200f],[0x202a,0x202e],[0x2066,0x2069]] as const;
/** Removes control characters and the bidirectional marks that could disguise a name from a stranger's code. */
function plainText(value:string,limit:number){
 const characters=Array.from(value).filter(character=>{
  const code=character.codePointAt(0)??0;
  return !controlRanges.some(([from,to])=>code>=from&&code<=to);
 });
 return characters.join('').trim().slice(0,limit).trim();
}

export const recipeAuthor=(recipe:Pick<Recipe,'description'>)=>
 recipe.description.startsWith(authorMark)?recipe.description.slice(authorMark.length):'';

const compact=(value:unknown)=>JSON.stringify(value,(_,item:unknown)=>typeof item==='number'?Math.round(item*1e4)/1e4:item);
const changed=(value:unknown,neutral:unknown)=>value!==undefined&&compact(value)!==compact(neutral);

/** Keeps only the settings that differ from an untouched photo; decodeEdit restores the rest. */
function changes(edit:Edit){
 const neutral=freshEdit();
 const output:Record<string,unknown>={};
 for(const key of Object.keys(edit) as (keyof Edit)[]){
  if(!photoKeys.has(key)&&changed(edit[key],neutral[key]))output[key]=edit[key];
 }
 if(output.curves)output.curves=Object.fromEntries(channels.filter(key=>changed(edit.curves[key],neutral.curves[key])).map(key=>[key,edit.curves[key]]));
 if(output.hsl)output.hsl=Object.fromEntries(bands.filter(key=>changed(edit.hsl[key],neutral.hsl[key])).map(key=>[key,edit.hsl[key]]));
 if(edit.layers?.length)output.layers=edit.layers.map((layer,index)=>({...layer,id:String(index)}));
 else delete output.layers;
 return output;
}

export function encodePresetQr(recipe:Recipe,author:string){
 if(recipe.edit.layers?.some(layer=>layer.lut))throw new Error('Los presets con LUT 3D no caben en un código QR. Usa Exportar preset JSON.');
 const json=compact({
  n:plainText(recipe.name,80),a:plainText(author,authorLimit)||undefined,c:recipe.category,s:recipe.strength,e:changes(shareableEdit(recipe.edit)),
 });
 // QR readers disagree on the charset of byte segments, so the code carries only ASCII.
 const code=prefix+json.replace(/[\u0080-\uffff]/g,unit=>'\\u'+unit.charCodeAt(0).toString(16).padStart(4,'0'));
 if(code.length>maxQrBytes)throw new Error('Este preset tiene demasiados ajustes para un código QR. Usa Exportar preset JSON.');
 return code;
}

function parse(raw:string):unknown{
 try{return JSON.parse(raw);}catch{return;}
}

export function decodePresetQr(code:string):Recipe{
 const value=code.startsWith(prefix)&&code.length<=maxQrBytes?parse(code.slice(prefix.length)):undefined;
 const name=isObject(value)&&typeof value.n==='string'?plainText(value.n,80):'';
 if(!isObject(value)||!isObject(value.e)||!name)throw new Error('Este código QR no contiene un preset de Granea.');
 const author=typeof value.a==='string'?plainText(value.a,authorLimit):'';
 const recipe=decodeRecipe(JSON.stringify({
  format:'granea-preset',version:1,name,strength:value.s,edit:value.e,
  category:typeof value.c==='string'?plainText(value.c,40):undefined,
  description:author?authorMark+author:undefined,
 }));
 if(!fitsSpatialBudget(recipe.edit.layers??[],recipe.edit.eyes?.sharpness))throw new Error('Este preset combina demasiados efectos para este dispositivo.');
 return recipe;
}
