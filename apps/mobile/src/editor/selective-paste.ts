import {lensOnto} from '../lens/lens';
import {addStep,type Edit,type Photo} from './model';

export const pasteGroups={
 'Filtro e intensidad':['filter','intensity'],
 'Luz':['exposure','contrast','highlights','shadows','whites','blacks'],
 'Color y HSL':['temperature','tint','vibrance','saturation','hsl'],
 'Curvas':['curves','luminanceCurve'],
 'Detalle y textura':['clarity','sharpness','fade','grain','vignette','blur','cleanup'],
 'Desenfoque de lente':['lens'],
 'Capas de efectos':['layers'],
 'Revelado importado':['develop'],
 'Maquillaje':['makeup'],
 'Ojos':['eyes'],
 'Recorte y orientación':['crop','cropFrame','rotation','flip','straighten','perspective'],
} as const satisfies Record<string,readonly (keyof Edit)[]>;
export type PasteGroup=keyof typeof pasteGroups;
export const groupNames=Object.keys(pasteGroups) as PasteGroup[];

export function pasteSelected(photo:Photo,source:Edit,groups:readonly PasteGroup[]){
 const edit={...photo.edit};
 function copy<K extends keyof Edit>(key:K){
  if(source[key]===undefined)delete edit[key];
  else edit[key]=source[key];
 }
 for(const group of groups)for(const key of pasteGroups[group])copy(key);
 // The place in focus belongs to each photo.
 if(edit.lens)edit.lens=lensOnto(edit.lens,photo.edit.lens);
 return addStep(photo,edit,'Pegar ajustes');
}
