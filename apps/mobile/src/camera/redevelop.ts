import {framedEdit,scaleRecipe,type Edit,type Photo} from '../editor/model';
import {cameraEdit,cameraSeed,type CameraId,type CameraLook} from './analog-camera';
import type {Optics,Stock} from './film';

/** How the film is developed. It replaces what the photo was taken with, because it belongs to that other film. */
export type Development=Pick<Optics,'push'|'halation'>;

/** The look a photo was taken with, or a neutral one for imported photos. The seed is stable, so grain does not change between openings. */
export function startingLook(photo:Photo):CameraLook{
 return photo.cameraLook??{profile:'field',seed:cameraSeed(photo.id),exposure:0,temperature:0};
}

export {framedEdit as undevelopedEdit} from '../editor/model';

/** Replaces the color look of a photo. Work tied to its content, such as framing, noise and haze correction, retouching, masks and captions, stays. */
export function redevelop(current:Edit,look:CameraLook,camera:CameraId,film:Stock,strength:number,{push,halation}:Development=look):Edit{
 const {stamp,masks,makeup,eyes,cleanup}=current;
 const {exposure,temperature,layers,curves,hsl,contrast,saturation,vibrance,highlights}=scaleRecipe(cameraEdit({...look,profile:camera,film,push,halation}),strength);
 return {...framedEdit(current),points:current.points,people:current.people,stamp,masks,makeup,eyes,cleanup,exposure,temperature,layers,curves,hsl,contrast,saturation,vibrance,highlights};
}

/** Only share the camera choice. Each negative retains its own seed, optics and local edits. */
export function redevelopAlbum(photos:readonly Photo[],camera:CameraId,film:Stock,strength:number,development:Development={}){
 const results=new Map<Photo,Edit>();
 for(const photo of photos){
  results.set(photo,redevelop(photo.edit,startingLook(photo),camera,film,strength,development));
 }
 return results;
}
