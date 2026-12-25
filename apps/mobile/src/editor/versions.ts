import {uid,addStep,type Photo,type Edit} from './model';
import {layerLimit} from '../layers/layers';

export function version(photo:Photo,name:string):Photo{
 return {...photo,id:uid(),name:name.trim()||photo.name,history:[...photo.history]};
}

export function negative(edit:Edit):Edit|null{
 const layers=edit.layers??[];
 if(layers.length>=layerLimit)return null;
 return {...edit,layers:[...layers,{id:uid(),type:'invert',amount:100,intensity:100,enabled:true}]};
}

export function applyBatch(photos:Photo[],results:ReadonlyMap<Photo,Edit>,name='Luz automática'){
 return photos.map(photo=>{
  const edit=results.get(photo);
  return edit?addStep(photo,edit,name):photo;
 });
}

// The brush works in original coordinates, but its pixels are new, so the depth is measured again. Color and cropping stay editable on the new source.
export function retouchedVersion(source:Photo,copy:Photo,step:'Revelado RAW'|'Retoque con pincel'='Retoque con pincel'){
 return addStep({...copy,face:source.face,albumId:source.albumId,cameraLook:source.cameraLook},source.edit,step);
}
