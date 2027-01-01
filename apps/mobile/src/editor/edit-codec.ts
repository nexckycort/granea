import {readFrame} from './crop-frame';
import {readPoints} from '../selective/points';
import {validateComposition} from '../composition/composition';
import {validateLayers} from '../layers/layers';
import {validateDevelop} from './develop';
import {decodeCleanup} from './cleanup';
import {decodeLens} from '../lens/lens';
import {decodeMasks} from '../masks/mask-codec';
import {presetById} from './presets';
import {line,type Edit} from './model';
import {validateStamp} from '../stamp/photo-stamp';
import {decodeEyes} from '../makeup/eye-tools';
import {validateMakeup} from '../makeup/makeup';
import {validatePeople} from '../makeup/person-edit';
import {bounded,isObject} from '../lib/validate';

const cropPattern=/^\d{1,3}(\.\d{1,3})?:\d{1,3}(\.\d{1,3})?$/;

const absent:Record<string,unknown>={};

// A large library holds tens of thousands of edits, read before the first screen. Valid numbers are compared here
// without a call each, valid lists are kept instead of copied, and only the rest goes through `bounded`.
const tone=(value:unknown)=>typeof value==='number'&&value>=-100&&value<=100?value:bounded(value,-100,100,0);

function curve(value:unknown):number[]|undefined{
 if(!Array.isArray(value)||value.length!==line.length)return;
 const points=value as unknown[];
 for(let index=0;index<points.length;index++){
  const point=points[index];
  // `bounded` turns -0 into 0.
  if(typeof point!=='number'||!(point>0&&point<=1||Object.is(point,0)))return points.map((item,at)=>bounded(item,0,1,line[at]??0));
 }
 return points as number[];
}

function shift(value:unknown):[number,number,number]{
 if(!Array.isArray(value)||value.length!==3)return [0,0,0];
 const hue:unknown=value[0],saturation:unknown=value[1],luminance:unknown=value[2];
 if(typeof hue==='number'&&hue>=-100&&hue<=100&&typeof saturation==='number'&&saturation>=-100&&saturation<=100&&
  typeof luminance==='number'&&luminance>=-100&&luminance<=100)return value as [number,number,number];
 return [tone(hue),tone(saturation),tone(luminance)];
}

/**
 * Rebuilds an edit from untrusted data, replacing missing or invalid fields with neutral defaults. The result may
 * hold lists of `value`, so neither may be modified in place. The fields keep the order of `freshEdit`, because
 * edits are compared by their JSON.
 */
export function decodeEdit(value:unknown):Edit|undefined{
 if(!isObject(value))return;
 const {filter,crop}=value;
 const curves=isObject(value.curves)?value.curves:absent,hsl=isObject(value.hsl)?value.hsl:absent;
 const edit:Edit={
  filter:typeof filter==='string'&&presetById.has(filter)?filter:'Original',intensity:bounded(value.intensity,0,100,80),
  exposure:tone(value.exposure),contrast:tone(value.contrast),highlights:tone(value.highlights),shadows:tone(value.shadows),
  whites:tone(value.whites),blacks:tone(value.blacks),temperature:tone(value.temperature),tint:tone(value.tint),
  vibrance:tone(value.vibrance),saturation:tone(value.saturation),clarity:tone(value.clarity),sharpness:tone(value.sharpness),
  fade:tone(value.fade),grain:tone(value.grain),vignette:tone(value.vignette),blur:tone(value.blur),
  curves:{RGB:curve(curves.RGB)??[...line],R:curve(curves.R)??[...line],G:curve(curves.G)??[...line],B:curve(curves.B)??[...line]},
  hsl:{Rojo:shift(hsl.Rojo),Naranja:shift(hsl.Naranja),Amarillo:shift(hsl.Amarillo),Verde:shift(hsl.Verde),
   Cian:shift(hsl.Cian),Azul:shift(hsl.Azul),Violeta:shift(hsl.Violeta),Magenta:shift(hsl.Magenta)},
  crop:typeof crop==='string'&&(crop==='Libre'||cropPattern.test(crop))?crop:'Libre',
  rotation:(Math.round(bounded(value.rotation,-3600,3600,0)/90)*90%360+360)%360,
  flip:value.flip===true,
  straighten:bounded(value.straighten,-45,45,0),
  perspective:bounded(value.perspective,-45,45,0),
 };
 const frame=readFrame(value.cropFrame);
 if(frame)edit.cropFrame=frame;
 const luminance=curve(value.luminanceCurve);
 if(luminance)edit.luminanceCurve=luminance;
 const points=readPoints(value.points);
 if(points)edit.points=points;
 const masks=decodeMasks(value);
 if(masks)edit.masks=masks;
 if(value.layers!==undefined)edit.layers=validateLayers(value.layers);
 const develop=validateDevelop(value.develop);
 if(develop)edit.develop=develop;
 const cleanup=decodeCleanup(value.cleanup);
 if(cleanup)edit.cleanup=cleanup;
 const lens=decodeLens(value.lens);
 if(lens)edit.lens=lens;
 const composition=validateComposition(value.composition);
 if(composition)edit.composition=composition;
 const stamp=validateStamp(value.stamp);
 if(stamp)edit.stamp=stamp;
 const eyes=decodeEyes(value.eyes);
 if(eyes)edit.eyes=eyes;
 const makeup=validateMakeup(value.makeup);
 if(makeup)edit.makeup=makeup;
 const people=validatePeople(value.people);
 if(people)edit.people=people;
 return edit;
}
