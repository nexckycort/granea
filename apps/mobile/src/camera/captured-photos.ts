import type {Photo} from '../editor/model';

// importCapture stamps both dates with the shutter time, including deferred rolls.
// Gallery imports with a camera look keep their original capture date.
export function isCapture(photo:Photo){
 return !!photo.cameraLook&&photo.created===photo.takenAt;
}
