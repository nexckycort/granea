import {isFileLink} from '../import/incoming';
import {decodeWidgetLink} from '../widget/widget-plan';

/** Photos from other apps arrive as links to a file. `IncomingPhotos` opens them, so the router must not look for a screen. */
export function redirectSystemPath({path,initial}:{path:string;initial:boolean}){
 // `WidgetBridge` opens the photos tapped on the widget, for the same reason.
 if(!isFileLink(path)&&!decodeWidgetLink(path))return path;
 return initial?'/':null;
}
