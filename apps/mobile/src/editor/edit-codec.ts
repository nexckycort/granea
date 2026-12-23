import {readPoints} from '../selective/points';
import {validateComposition} from '../composition/composition';
import {validateLayers} from '../layers/layers';
import {validateDevelop} from './develop';
import {decodeCleanup} from './cleanup';
import {bands,freshEdit,line,presets,recipeNumericKeys,type Channel,type Edit,type Mask} from './model';
import {validateStamp} from '../stamp/photo-stamp';
import {decodeEyes} from '../makeup/eye-tools';
import {validateMakeup} from '../makeup/makeup';
import {validatePeople} from '../makeup/person-edit';
import {bounded,isObject,oneOf} from '../lib/validate';

const channels:Channel[]=['RGB','R','G','B'];
const maskTypes:Mask['type'][]=['Radial','Degradado','Pincel'];
const cropPattern=/^\d{1,3}(\.\d{1,3})?:\d{1,3}(\.\d{1,3})?$/;

function curve(value:unknown):number[]|undefined{
 if(!Array.isArray(value)||value.length!==line.length)return;
 return value.map((point,index)=>bounded(point,0,1,line[index]??0));
}

function mask(value:unknown):Mask|null{
 if(!isObject(value))return null;
 return {
  type:oneOf(maskTypes,value.type,'Radial'),
  x:bounded(value.x,0,1,.5),y:bounded(value.y,0,1,.5),radius:bounded(value.radius,.05,1,.35),
  exposure:bounded(value.exposure,-100,100,0),contrast:bounded(value.contrast,-100,100,0),
  saturation:bounded(value.saturation,-100,100,0),invert:value.invert===true,
 };
}

/** Rebuilds an edit from untrusted data, replacing missing or invalid fields with neutral defaults. */
export function decodeEdit(value:unknown):Edit|undefined{
 if(!isObject(value))return;
 const edit=freshEdit();
 edit.filter=presets.find(preset=>preset.id===value.filter)?.id??edit.filter;
 edit.intensity=bounded(value.intensity,0,100,edit.intensity);
 for(const key of recipeNumericKeys)edit[key]=bounded(value[key],-100,100,0);
 if(isObject(value.curves)){
  for(const channel of channels)edit.curves[channel]=curve(value.curves[channel])??edit.curves[channel];
 }
 if(isObject(value.hsl)){
  for(const band of bands){
   const hsl=value.hsl[band];
   if(Array.isArray(hsl)&&hsl.length===3)edit.hsl[band]=[bounded(hsl[0],-100,100,0),bounded(hsl[1],-100,100,0),bounded(hsl[2],-100,100,0)];
  }
 }
 const luminance=curve(value.luminanceCurve);
 if(luminance)edit.luminanceCurve=luminance;
 if(typeof value.crop==='string'&&(value.crop==='Libre'||cropPattern.test(value.crop)))edit.crop=value.crop;
 edit.rotation=(Math.round(bounded(value.rotation,-3600,3600,0)/90)*90%360+360)%360;
 edit.flip=value.flip===true;
 edit.straighten=bounded(value.straighten,-45,45,0);
 edit.perspective=bounded(value.perspective,-45,45,0);
 const points=readPoints(value.points);
 if(points)edit.points=points;
 edit.mask=mask(value.mask);
 if(value.layers!==undefined)edit.layers=validateLayers(value.layers);
 const develop=validateDevelop(value.develop);
 if(develop)edit.develop=develop;
 const cleanup=decodeCleanup(value.cleanup);
 if(cleanup)edit.cleanup=cleanup;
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
