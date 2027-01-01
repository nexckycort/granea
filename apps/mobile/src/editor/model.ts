import type {CropFrame} from './crop-frame';
import type {Point} from '../selective/points';
import type {PhotoStamp} from '../stamp/photo-stamp';
import type {Composition} from '../composition/composition';
import type {CameraLook} from '../camera/analog-camera';
import {layerPresets} from '../layers/layer-presets';
import type {EffectLayer} from '../layers/layers';
import {scaleDevelop,type Develop} from './develop';
import {scaleCleanup,type Cleanup} from './cleanup';
import {scaleEyes,type EyeEdit} from '../makeup/eye-tools';
import {scaleMakeup,type Makeup} from '../makeup/makeup';
import type {PhotoFace} from '../makeup/face';
import {lensOnto,scaleLens,type Lens} from '../lens/lens';
import type {PhotoDepth} from '../lens/depth';
import type {LocalMask} from '../masks/mask-model';
import {shareableEdit,type PersonRetouch} from '../makeup/person-edit';
import {presetById} from './presets';

export {categories,presets,type Preset} from './presets';

export type Channel = 'RGB'|'R'|'G'|'B';
export type ColorBand = 'Rojo'|'Naranja'|'Amarillo'|'Verde'|'Cian'|'Azul'|'Violeta'|'Magenta';
export type Edit = {
  points?:Point[];
  layers?: EffectLayer[];
  develop?: Develop;
  cleanup?: Cleanup;
  lens?: Lens;
  composition?: Composition;
  stamp?: PhotoStamp;
  eyes?: EyeEdit;
  makeup?: Makeup;
  people?: PersonRetouch[];
  filter:string; intensity:number; exposure:number;contrast:number;highlights:number;shadows:number;whites:number;blacks:number;
  temperature:number;tint:number;vibrance:number;saturation:number;clarity:number;sharpness:number;fade:number;grain:number;vignette:number;blur:number;
  luminanceCurve?:number[];
  curves:Record<Channel,number[]>; hsl:Record<ColorBand,[number,number,number]>;
  crop:string; cropFrame?:CropFrame; rotation:number; flip:boolean; straighten:number; perspective:number; masks?:LocalMask[];
};
export const bands:ColorBand[]=['Rojo','Naranja','Amarillo','Verde','Cian','Azul','Violeta','Magenta'];
export const bandColors=['#CE5141','#DD9154','#E5C653','#79AD62','#58A398','#568DC5','#805FC4','#C04F88'];
export const line=[0,.25,.5,.75,1];
export const freshEdit=():Edit=>({filter:'Original',intensity:80,exposure:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0,temperature:0,tint:0,vibrance:0,saturation:0,clarity:0,sharpness:0,fade:0,grain:0,vignette:0,blur:0,curves:{RGB:[...line],R:[...line],G:[...line],B:[...line]},hsl:Object.fromEntries(bands.map(b=>[b,[0,0,0]])) as Edit['hsl'],crop:'Libre',rotation:0,flip:false,straighten:0,perspective:0});
export type Step={name:string;edit:Edit;time:number};
export type Photo={id:string;uri:string;preview:string;thumb?:string;name:string;width:number;height:number;created:number;takenAt?:number|null;favorite:boolean;/** Came with the app instead of being added by the user. */sample?:true;albumId?:string;cameraLook?:CameraLook;face?:PhotoFace|null;depth?:PhotoDepth;edit:Edit;history:Step[]};
export type Album={id:string;name:string};
export type Recipe={id:string;name:string;description:string;edit:Edit;image?:string;category?:string;favorite?:boolean;strength?:number};
export type Settings={signature?:boolean;keepHdr?:boolean;format:'JPEG'|'PNG'|'HEIF';quality:number;size:'Original'|'4K'|'Alta'|'Media'|'1080 px';info:boolean;haptics:boolean};
export const defaults:Settings={format:'JPEG',quality:95,size:'Original',info:false,haptics:true};
export const builtInRecipes:Recipe[]=[
 {id:'r1',name:'Verano analógico',description:'Película · Curvas · Grano',edit:{...freshEdit(),filter:'F400',intensity:85,temperature:8,curves:{...freshEdit().curves,RGB:[.04,.22,.53,.8,.98]}}},
 {id:'r2',name:'Costa fría',description:'Cine · Color · Contraste',edit:{...freshEdit(),filter:'N200',contrast:8}},
 {id:'r3',name:'Urbano suave',description:'F100 · Tonos apagados',edit:{...freshEdit(),filter:'F100',saturation:-10}},
 {id:'r4',name:'B&N clásico',description:'B&N · Curvas · Grano',edit:{...freshEdit(),filter:'BW1',intensity:100,grain:16}},
 ...layerPresets.map(([name,...settings],index)=>({
  id:'granea-layers-'+(index+1),name,description:'Capas de Granea',
  edit:{...freshEdit(),layers:settings.map(([type,amount],layer)=>({id:'preset-'+layer,type,amount,intensity:100,enabled:true}))},
 })),
];
export const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
/** The points of the look read through the curve of the user, as if the user had bent the photo that already has the look. */
function curveOver(look:number[],curve:number[],scale:number){
 return look.map((point,index)=>{
  const position=clamp(line[index]+(point-line[index])*scale,0,1)*4;
  const from=Math.min(3,Math.floor(position));
  return curve[from]+(curve[from+1]-curve[from])*(position-from);
 });
}
/** The settings to render: those of the edit with its preset added at the chosen intensity. */
export function effective(edit:Edit):Edit{
 const values=presetById.get(edit.filter)?.values;
 const result={...edit};
 if(!values)return result;
 const scale=edit.intensity/100;
 for(const key of recipeNumericKeys){
  const value=values[key];
  if(value!==undefined)result[key]=clamp(result[key]+value*edit.intensity/100,-100,100);
 }
 if(scale===0)return result;
 const {curves,hsl,luminanceCurve}=values;
 if(curves){
  result.curves={...edit.curves};
  for(const channel of ['RGB','R','G','B'] as const){
   const look=curves[channel];
   if(look)result.curves[channel]=curveOver(look,edit.curves[channel],scale);
  }
 }
 if(luminanceCurve)result.luminanceCurve=curveOver(luminanceCurve,edit.luminanceCurve??line,scale);
 if(hsl){
  result.hsl={...edit.hsl};
  for(const band of bands){
   const look=hsl[band];
   if(!look)continue;
   const [h,s,l]=edit.hsl[band];
   result.hsl[band]=[clamp(h+look[0]*scale,-100,100),clamp(s+look[1]*scale,-100,100),clamp(l+look[2]*scale,-100,100)];
  }
 }
 return result;
}
export function cropSize(width:number,height:number, edit:Edit){
 if(edit.composition?.kind==='half-frame'){
  const area=width*height;
  width=Math.sqrt(area*1.5);height=width/1.5;
 }
 const rotated=Math.abs(Math.round(edit.rotation/90))%2===1;
 const w=rotated?height:width,h=rotated?width:height;
 if(edit.cropFrame)return {w:w*edit.cropFrame.w,h:h*edit.cropFrame.h,sourceW:w,sourceH:h};
 const [a,b]=edit.crop.split(':').map(Number); const ratio=a/b;
 if(!Number.isFinite(ratio)||ratio<=0)return {w,h,sourceW:w,sourceH:h};
 return {w:Math.min(w,h*ratio),h:Math.min(h,w/ratio),sourceW:w,sourceH:h};
}
export const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
export function addStep(photo:Photo,edit:Edit,name:string):Photo{
 if(JSON.stringify(photo.edit)===JSON.stringify(edit))return photo;
 return {...photo,edit,history:[photo.history[0]??{name:'Original',edit:freshEdit(),time:Date.now()},...[...photo.history.slice(1),{name,edit,time:Date.now()}].slice(-79)]};
}

/** Framing and the second photo stay, so both sides of a comparison line up. */
export function framedEdit({crop,cropFrame,rotation,flip,straighten,perspective,composition}:Edit):Edit{
 return {...freshEdit(),crop,cropFrame,rotation,flip,straighten,perspective,composition};
}

export function presetEdit(edit:Edit):Edit{
 return {...shareableEdit(edit),composition:undefined,stamp:undefined,points:undefined};
}

export function photoRecipeEdit(current:Edit,recipe:Recipe):Edit{
 if(recipe.strength===0)return current;
 const {crop,cropFrame,rotation,flip,straighten,perspective,composition,stamp,masks}=current;
 const look=scaleRecipe(recipe.edit,recipe.strength??100);
 return {...look,lens:lensOnto(look.lens,current.lens),points:current.points,people:current.people,crop,cropFrame,rotation,flip,straighten,perspective,composition,stamp,masks};
}

export function applyPhotoRecipe(photo:Photo,recipe:Recipe):Photo{
 if(recipe.strength===0)return photo;
 return addStep(photo,photoRecipeEdit(photo.edit,recipe),'Preset · '+recipe.name);
}

/**
 * Pasting carries the look of another photo. Geometry, masks and other content tied to one photo stay with the target.
 * Makeup settings are part of the look and are pasted on the main face. The faces, and the retouching of other people, never leave their photo.
 */
export function pastedEdit(current:Edit,copied:Edit):Edit{
 const {crop,cropFrame,rotation,flip,straighten,perspective,composition,stamp,masks}=current;
 return {...shareableEdit(copied),lens:lensOnto(copied.lens,current.lens),points:current.points,people:current.people,crop,cropFrame,rotation,flip,straighten,perspective,composition,stamp,masks};
}

export function pastePhotoEdit(photo:Photo,copied:Edit):Photo{
 return addStep(photo,pastedEdit(photo.edit,copied),'Pegar edición');
}

export const recipeNumericKeys=['exposure','contrast','highlights','shadows','whites','blacks','temperature','tint',
 'vibrance','saturation','clarity','sharpness','fade','grain','vignette','blur'] as const;
export function scaleRecipe(edit:Edit,strength:number):Edit{
 const scale=clamp(strength,0,100)/100;
 if(scale===1)return edit;
 const output={...edit,intensity:edit.intensity*scale,curves:{...edit.curves},hsl:{...edit.hsl}};
 for(const key of recipeNumericKeys)output[key]=edit[key]*scale;
 if(edit.luminanceCurve)output.luminanceCurve=edit.luminanceCurve.map((value,index)=>line[index]+(value-line[index])*scale);
 for(const channel of ['RGB','R','G','B'] as const)output.curves[channel]=edit.curves[channel].map((point,index)=>index/4+(point-index/4)*scale);
 for(const band of bands){
  const [h,s,l]=edit.hsl[band];
  output.hsl[band]=[h*scale,s*scale,l*scale];
 }
 output.layers=edit.layers?.map(layer=>({...layer,intensity:layer.intensity*scale}));
 output.develop=scaleDevelop(edit.develop,scale);
 output.cleanup=scaleCleanup(edit.cleanup,scale);
 output.lens=scaleLens(edit.lens,scale);
 output.eyes=scaleEyes(edit.eyes,scale);
 output.makeup=scaleMakeup(edit.makeup,scale);
 return output;
}
