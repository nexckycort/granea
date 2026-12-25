import {freshEdit,scaleRecipe,type Edit,type Photo} from '../editor/model';
import {cameraEdit,cameraSeed,type CameraId,type CameraLook} from './analog-camera';
import type {Optics,Stock} from './film';

export type Film=Stock;
/** How the film is developed. It replaces what the photo was taken with, because it belongs to that other film. */
export type Development=Pick<Optics,'push'|'halation'>;

/** The look a photo was taken with, or a neutral one for imported photos. The seed is stable, so grain does not change between openings. */
export function startingLook(photo:Photo):CameraLook{
 return photo.cameraLook??{profile:'field',seed:cameraSeed(photo.id),exposure:0,temperature:0};
}

/** Framing and the second photo stay, so both sides of a comparison line up. */
export function undevelopedEdit({crop,rotation,flip,straighten,perspective,composition}:Edit):Edit{
 return {...freshEdit(),crop,rotation,flip,straighten,perspective,composition};
}

/** Replaces the color look of a photo. Work tied to its content, such as framing, noise and haze correction, retouching, masks and captions, stays. */
export function redevelop(current:Edit,look:CameraLook,camera:CameraId,film:Film,strength:number,{push,halation}:Development=look):Edit{
 const {stamp,masks,makeup,eyes,cleanup}=current;
 const {exposure,temperature,layers}=scaleRecipe(cameraEdit({...look,profile:camera,film,push,halation}),strength);
 return {...undevelopedEdit(current),points:current.points,people:current.people,stamp,masks,makeup,eyes,cleanup,exposure,temperature,layers};
}

/** Only share the camera choice. Each negative retains its own seed, optics and local edits. */
export function redevelopAlbum(photos:readonly Photo[],camera:CameraId,film:Film,strength:number,development:Development={}){
 const results=new Map<Photo,Edit>();
 for(const photo of photos){
  results.set(photo,redevelop(photo.edit,startingLook(photo),camera,film,strength,development));
 }
 return results;
}
