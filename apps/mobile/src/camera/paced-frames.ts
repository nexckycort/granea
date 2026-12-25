import type {SkiaCameraProps} from 'react-native-vision-camera-skia';
import {scheduleOnRN} from 'react-native-worklets';
import {newPace,noteFrame,type Pace} from './viewfinder-rate';

type OnFrame=SkiaCameraProps['onFrame'];
type CameraRuntime=typeof globalThis&{graneaPace?:Pace};

/**
 * Times every frame on the thread that draws it, and calls `slowDown` at most once per session. The count lives in that
 * runtime, so moving a slider, which replaces the renderer, does not start it again.
 */
export function pacedFrames(draw:OnFrame,mode:string,slowDown:()=>void):OnFrame{
 return (frame,render)=>{
  'worklet';
  const runtime=globalThis as CameraRuntime;
  if(runtime.graneaPace?.mode!==mode)runtime.graneaPace=newPace(mode);
  const start=performance.now();
  draw(frame,render);
  if(noteFrame(runtime.graneaPace!,performance.now()-start))scheduleOnRN(slowDown);
 };
}
