import {bounded,finite,isObject,oneOf,text} from '../lib/validate';
import {defaultSoft,foundKinds,maskLimit,maxNameLength,maxPathPoints,maxStrokes,newMask,shapeKinds,shiftRange,softRange,toneKeys,type LocalMask,type MaskArea,type MaskStroke,type ShapeKind} from './mask-model';

/** Below the photo folder, where the orphan sweep and backups already look. */
export const maskFolder='masks';
/** Collage projects keep their own copy of the area beside their photos. */
const rasterPath=/(^|\/)(granea-photos\/masks|granea-collages\/files)\/[\w-]+\.png$/;

function shape(kind:ShapeKind,value:Record<string,unknown>):MaskArea{
 return {kind,x:bounded(value.x,0,1,.5),y:bounded(value.y,0,1,.5),radius:bounded(value.radius,.05,1,.35)};
}

function strokes(value:unknown){
 const output:MaskStroke[]=[];
 if(!Array.isArray(value))return output;
 for(const item of value.slice(0,maxStrokes) as unknown[]){
  if(!isObject(item)||!Array.isArray(item.path))continue;
  const path=item.path.slice(0,maxPathPoints*2) as unknown[];
  if(path.length<2||path.length%2||!path.every(finite))continue;
  output.push({path:path.map(point=>bounded(point,0,1,0)),size:bounded(item.size,.002,.5,.06),add:item.add!==false});
 }
 return output;
}

function area(value:unknown):MaskArea|undefined{
 if(!isObject(value))return;
 const shapeKind=shapeKinds.find(kind=>kind===value.kind);
 if(shapeKind)return shape(shapeKind,value);
 const painted={strokes:strokes(value.strokes),shift:bounded(value.shift,...shiftRange,0),soft:bounded(value.soft,...softRange,defaultSoft)};
 if(value.kind==='Pintada')return {kind:value.kind,...painted};
 const kind=foundKinds.find(item=>item===value.kind);
 if(kind&&typeof value.raster==='string'&&rasterPath.test(value.raster))return {kind,raster:value.raster,...painted};
 return;
}

function mask(id:string,value:Record<string,unknown>,region:MaskArea):LocalMask{
 const output=newMask(id,region);
 for(const key of toneKeys)output[key]=bounded(value[key],-100,100,0);
 output.invert=value.invert===true;
 output.enabled=value.enabled!==false;
 const name=text(value.name,maxNameLength).trim();
 return name?{...output,name}:output;
}

/**
 * Reads the masks of an edit. Before library version 12 an edit had one optional `mask`. Its id is fixed so that
 * every step of a history decodes to the same mask.
 */
export function decodeMasks(value:Record<string,unknown>):LocalMask[]|undefined{
 if(value.masks===undefined&&isObject(value.mask))
  return [mask('mask-1',value.mask,shape(oneOf(shapeKinds,value.mask.type,'Radial'),value.mask))];
 if(!Array.isArray(value.masks))return;
 const masks=new Map<string,LocalMask>();
 for(const item of value.masks as unknown[]){
  if(masks.size>=maskLimit)break;
  if(!isObject(item)||typeof item.id!=='string'||!item.id||item.id.length>40||masks.has(item.id))continue;
  const region=area(item.area);
  if(region)masks.set(item.id,mask(item.id,item,region));
 }
 return masks.size?[...masks.values()]:undefined;
}
