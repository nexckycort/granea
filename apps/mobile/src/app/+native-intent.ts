import {isFileLink} from '../import/incoming';

/** Photos from other apps arrive as links to a file. `IncomingPhotos` opens them, so the router must not look for a screen. */
export function redirectSystemPath({path,initial}:{path:string;initial:boolean}){
 if(!isFileLink(path))return path;
 return initial?'/':null;
}
