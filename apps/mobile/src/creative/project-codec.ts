import type {Photo} from '../editor/model';
import {finite,isObject} from '../lib/validate';
import {fonts} from '../stamp/photo-stamp';
import {effects,formats,type Caption,type Layer,type Project,type Sticker} from './layout';

type SavedLayer=Caption|(Omit<Sticker,'photo'>&{photo:string});
export type Draft=Omit<Project,'photo'|'pair'|'layers'>&{
 version:1;name:string;updated:number;photo:string;pair?:string;layers:SavedLayer[];
};
export function draft(project:Project,name:string):Draft{
 const {photo,pair,layers,format,horizontal,vertical,paper}=project;
 return {version:1,name:name.trim(),updated:Date.now(),photo:photo.id,pair:pair?.id,format,horizontal,vertical,paper,
  layers:layers.map(item=>item.kind==='text'?item:{...item,photo:item.photo.id})};
}

const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=256;
const color=(v:unknown):v is string=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const range=(v:unknown,min:number,max:number):v is number=>finite(v)&&v>=min&&v<=max;
function readLayer(value:unknown):SavedLayer|undefined{
 if(!isObject(value))return undefined;
 const {kind,x,y,size,rotation,text,ink,round,photo}=value;
 if(!range(x,0,100)||!range(y,0,100)||!range(rotation,-180,180))return undefined;
 if(kind==='sticker'&&range(size,2,100)&&typeof round==='boolean'&&id(photo))return {kind,x,y,size,rotation,round,photo};
 const font=fonts.find(item=>item===value.font),effect=effects.find(item=>item===value.effect);
 if(kind==='text'&&range(size,2,36)&&typeof text==='string'&&text.length<=96&&color(ink)&&font&&effect)
  return {kind,x,y,size,rotation,text,ink,font,effect};
 return undefined;
}
export function decodeDraft(raw:string):Draft{
 const value:unknown=JSON.parse(raw);
 if(!isObject(value)||value.version!==1)throw new Error('Versión de proyecto incompatible.');
 const {name,updated,photo,pair,paper,horizontal,vertical}=value;
 const format=formats.find(item=>item===value.format);
 if(typeof name!=='string'||!name.trim()||name.length>64||!range(updated,0,8640000000000000)||
  !id(photo)||(pair!==undefined&&!id(pair))||!color(paper)||!format||
  !range(horizontal,0,35)||!range(vertical,0,35)||!Array.isArray(value.layers)||value.layers.length>6)
  throw new Error('Proyecto no válido.');
 const layers:SavedLayer[]=[];
 for(const item of value.layers){
  const layer=readLayer(item);
  if(!layer)throw new Error('Capa no válida.');
  layers.push(layer);
 }
 return {version:1,name,updated,photo,pair,paper,format,horizontal,vertical,layers};
}

export function restoreDraft(saved:Draft,photos:ReadonlyMap<string,Photo>):Project|undefined{
 const {format,horizontal,vertical,paper}=saved;
 const photo=photos.get(saved.photo),pair=saved.pair?photos.get(saved.pair):undefined;
 if(!photo||(saved.pair&&!pair))return undefined;
 const layers:Layer[]=[];
 for(const item of saved.layers){
  if(item.kind==='text'){layers.push(item);continue;}
  const image=photos.get(item.photo);
  if(!image)return undefined;
  layers.push({...item,photo:image});
 }
 return {photo,pair,format,horizontal,vertical,paper,layers};
}
