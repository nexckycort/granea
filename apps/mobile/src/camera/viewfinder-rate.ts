import type {CameraDevice,Constraint,CameraPhotoOutput} from 'react-native-vision-camera';

/** What every phone gets, and what a faster viewfinder goes back to. */
export const steadyRate=30;
const smoothRate=60;

/**
 * Asks for 60 only from cameras that stream at 60 and can also reprocess frames for zero shutter lag, which entry-level
 * cameras cannot. The measured frames have the last word. See `noteFrame`.
 */
export const viewfinderRate=(device?:Pick<CameraDevice,'supportsFPS'|'supportsSpeedQualityPrioritization'>)=>
 device?.supportsSpeedQualityPrioritization&&device.supportsFPS(smoothRate)?smoothRate:steadyRate;

const steady:Constraint[]=[{fps:steadyRate}];
/** At 60 the photo goes first, because some cameras stream that fast only next to a smaller photo. */
export const viewfinderConstraints=(rate:number,photoOutput:CameraPhotoOutput):Constraint[]=>
 rate===steadyRate?steady:[{resolutionBias:photoOutput},{fps:rate}];

let slow=false;
export const isSlow=()=>slow;
export function rememberSlow(){slow=true;}

/** Frames counted since the last window, how many of them were late, and how many windows in a row were slow. */
export type Pace={mode:string;frames:number;late:number;slow:number};
export const newPace=(mode:string):Pace=>{'worklet';return {mode,frames:0,late:0,slow:0};};
const paceWindow=45;
/** Leaves a little of the 16.7 ms of a frame for the rest of the pipeline. */
const frameBudget=15;

/**
 * Counts how long one frame took to draw, in ms. Returns true once, after two windows in a row where most frames were
 * late. A single slow frame, such as the one that compiles a new filter, is not enough.
 */
export function noteFrame(pace:Pace,took:number){
 'worklet';
 pace.frames++;
 if(took>frameBudget)pace.late++;
 if(pace.frames<paceWindow)return false;
 pace.slow=pace.late*2>paceWindow?pace.slow+1:0;
 pace.frames=pace.late=0;
 return pace.slow===2;
}
