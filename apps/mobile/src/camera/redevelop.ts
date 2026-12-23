import {freshEdit,scaleRecipe,type Edit,type Photo} from '../editor/model';
import {cameraEdit,cameraSeed,type CameraId,type CameraLook} from './analog-camera';
import type {stocks} from './film';

export type Film=typeof stocks[number];

/** The look a photo was taken with, or a neutral one for imported photos. The seed is stable, so grain does not change between openings. */
export function startingLook(photo:Photo):CameraLook{
 return photo.cameraLook??{profile:'field',seed:cameraSeed(photo.id),exposure:0,temperature:0};
}

/** Framing and the second photo stay, so both sides of a comparison line up. */
export function undevelopedEdit({crop,rotation,flip,straighten,perspective,composition}:Edit):Edit{
 return {...freshEdit(),crop,rotation,flip,straighten,perspective,composition};
}

/** Replaces the color look of a photo. Work tied to its content, such as framing, noise and haze correction, retouching, masks and captions, stays. */
export function redevelop(current:Edit,look:CameraLook,camera:CameraId,film:Film,strength:number):Edit{
 const {stamp,masks,makeup,eyes,cleanup}=current;
 const {exposure,temperature,layers}=scaleRecipe(cameraEdit({...look,profile:camera,film}),strength);
 return {...undevelopedEdit(current),points:current.points,people:current.people,stamp,masks,makeup,eyes,cleanup,exposure,temperature,layers};
}

/** Only share the camera choice. Each negative retains its own seed, optics and local edits. */
export function redevelopAlbum(photos:readonly Photo[],camera:CameraId,film:Film,strength:number){
 const results=new Map<Photo,Edit>();
 for(const photo of photos){
  results.set(photo,redevelop(photo.edit,startingLook(photo),camera,film,strength));
 }
 return results;
}
