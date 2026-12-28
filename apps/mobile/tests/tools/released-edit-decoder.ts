import {readPoints} from '../../src/selective/points';
import {validateComposition} from '../../src/composition/composition';
import {validateLayers} from '../../src/layers/layers';
import {validateDevelop} from '../../src/editor/develop';
import {decodeCleanup} from '../../src/editor/cleanup';
import {decodeLens} from '../../src/lens/lens';
import {decodeMasks} from '../../src/masks/mask-codec';
import {bands,freshEdit,line,presets,recipeNumericKeys,type Channel,type Edit} from '../../src/editor/model';
import {validateStamp} from '../../src/stamp/photo-stamp';
import {decodeEyes} from '../../src/makeup/eye-tools';
import {validateMakeup} from '../../src/makeup/makeup';
import {validatePeople} from '../../src/makeup/person-edit';
import {bounded,isObject} from '../../src/lib/validate';

const channels:Channel[]=['RGB','R','G','B'];
const cropPattern=/^\d{1,3}(\.\d{1,3})?:\d{1,3}(\.\d{1,3})?$/;

function curve(value:unknown):number[]|undefined{
 if(!Array.isArray(value)||value.length!==line.length)return;
 return value.map((point,index)=>bounded(point,0,1,line[index]??0));
}

/** The decoder of edits as it was released, which copied every list. */
export function releasedDecodeEdit(value:unknown):Edit|undefined{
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
