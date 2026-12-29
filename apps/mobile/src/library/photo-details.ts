import {formatBytes} from '../backup/errors';
import {sameValue} from '../backup/same';
import {cameras} from '../camera/analog-camera';
import {filmName} from '../camera/film';
import {presetById} from '../editor/presets';
import {builtInRecipes,cropSize,freshEdit,photoRecipeEdit,recipeNumericKeys,type Edit,type Photo,type Recipe} from '../editor/model';
import type {Language,Translate} from '../i18n/copy';
import {captureDate} from './capture-date';

export type Detail={name:string;value:string};

function cameraName({cameraLook}:Photo,t:Translate){
 const camera=cameras.find(item=>item.id===cameraLook?.profile);
 if(!camera)return;
 return [t(camera.name),...(cameraLook?.film?[filmName(cameraLook,t)]:[])].join(' · ');
}

const blank:Recipe={id:'',name:'',description:'',edit:freshEdit()};
/** Whether the photo still has the exact look of the recipe. The numbers go first because looks can hold large tables. */
function matches(edit:Edit,recipe:Recipe){
 const result=photoRecipeEdit(edit,recipe);
 return result.filter===edit.filter&&recipeNumericKeys.every(key=>result[key]===edit[key])&&sameValue(result,edit);
}

const builtInNames=new Set(builtInRecipes.map(recipe=>recipe.name));
const recipeStep=/^(?:Preset|Receta) · (.+)$/s;
/** Steps that replace the whole look, so a preset applied before them no longer counts. */
const replaced=/^(?:Original|Filtros|Restablecer|Pegar edición|Restaurar · .*)$/s;
/** The last preset the history names, unless the look was replaced after it. */
function namedPreset({history}:Photo){
 const cameraNames=new Set<string>(cameras.map(camera=>camera.name));
 for(let index=history.length-1;index>=0;index--){
  const {name}=history[index];
  const preset=recipeStep.exec(name)?.[1];
  if(preset!==undefined)return preset;
  if(replaced.test(name)||cameraNames.has(name))return;
 }
 return;
}

/** Undefined when the photo has no preset, or was adjusted so much that nothing names it any more. */
export function presetName(photo:Photo,recipes:readonly Recipe[],t:Translate){
 const {edit}=photo;
 if(matches(edit,blank))return;
 const own=recipes.find(recipe=>recipe.strength!==0&&matches(edit,recipe));
 if(own)return own.name;
 const builtIn=builtInRecipes.find(recipe=>matches(edit,recipe))?.name;
 if(builtIn)return t(builtIn);
 const named=namedPreset(photo);
 if(named!==undefined)return builtInNames.has(named)&&!recipes.some(recipe=>recipe.name===named)?t(named):named;
 const filter=edit.filter==='Original'?undefined:presetById.get(edit.filter);
 return filter&&t(filter.name);
}

export function formatResolution(width:number,height:number,language:Language){
 const w=Math.max(1,Math.round(width)),h=Math.max(1,Math.round(height)),megapixels=w*h/1e6;
 const digits=megapixels<1?2:1;
 // Rounding would call a tiny photo zero megapixels.
 const shown=Math.max(.01,megapixels).toFixed(digits).replace(/\.?0+$/,'').replace('.',language==='es'?',':'.');
 return `${w} × ${h} px (${shown} MP)`;
}

/** Undefined when the crop keeps the whole photo. Turning it only swaps the sides. */
function croppedSize({width,height,edit}:Photo){
 const {w,h,sourceW,sourceH}=cropSize(width,height,edit);
 if(Math.round(w)===Math.round(sourceW)&&Math.round(h)===Math.round(sourceH))return;
 return {width:w,height:h};
}

const formatDate=(time:number,language:Language)=>new Date(time).toLocaleString(language,{dateStyle:'long',timeStyle:'short'});

/** Everything Granea knows without opening the file. */
export function photoDetails(photo:Photo,recipes:readonly Recipe[],language:Language,t:Translate):Detail[]{
 const camera=cameraName(photo,t),preset=presetName(photo,recipes,t),cropped=croppedSize(photo);
 return [
  ...(camera?[{name:t('Cámara de Granea'),value:camera}]:[]),
  ...(preset?[{name:t('Preset usado'),value:preset}]:[]),
  // Without a date in the file, `captureDate` gives the day the photo was added, which is not when it was taken.
  {name:t(typeof photo.takenAt==='number'?'Fecha de captura':'Añadida a Granea'),value:formatDate(captureDate(photo),language)},
  {name:t('Resolución original'),value:formatResolution(photo.width,photo.height,language)},
  ...(cropped?[{name:t('Tamaño con el recorte'),value:formatResolution(cropped.width,cropped.height,language)}]:[]),
 ];
}

export type FileSize={kind:'loading'}|{kind:'failed'}|{kind:'ready';value:number|null};
/** `null` is a file that is gone. */
export function fileSizeLabel(size:FileSize,language:Language,t:Translate){
 if(size.kind==='loading')return t('Calculando…');
 if(size.kind==='failed')return t('No se pudo leer el archivo de la foto.');
 if(size.value===null)return t('No se encontró el archivo de la foto.');
 return formatBytes(size.value,language);
}
