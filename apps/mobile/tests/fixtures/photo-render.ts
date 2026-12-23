import './retouch-skia';
import {Skia,paint,pixels} from './retouch-skia';
import type {SkImage} from '@shopify/react-native-skia';
import {freshEdit,type Edit} from '../../src/editor/model';

const {photoStages}=await import('../../src/render/compose');
const {makeHazeTexture}=await import('../../src/render/haze-texture');
export {makeHazeTexture,paint,pixels,photoStages};

type Window={x:number;y:number;width:number;height:number};
/**
 * Runs the app's own stages over a photo, one finished image at a time, as the preview and the export do.
 * The CPU renderer is slow, so `window` limits the pixels of the last stage.
 */
export function renderPhoto(image:SkImage,edit:Partial<Edit>,width=image.width(),height=image.height(),{second,window={x:0,y:0,width,height}}:{second?:SkImage;window?:Window}={}){
 const full={...freshEdit(),...edit};
 const haze=full.cleanup?.dehaze&&!full.composition?makeHazeTexture(image):undefined;
 const {stages}=photoStages({image,second,haze,edit:full,width,height,sourceW:image.width(),sourceH:image.height()});
 let previous:SkImage|undefined;
 for(const [index,stage] of stages.entries()){
  const {x,y,...area}=index===stages.length-1?window:{x:0,y:0,width:stage.width,height:stage.height};
  const surface=Skia.Surface.Make(area.width,area.height)!;
  const brush=Skia.Paint();
  brush.setShader(stage.build(resource=>resource,previous));
  const canvas=surface.getCanvas();
  canvas.translate(-x,-y);
  canvas.drawRect(Skia.XYWHRect(x,y,area.width,area.height),brush);
  surface.flush();
  previous=surface.makeImageSnapshot();
 }
 return {data:pixels(previous!),stages:stages.length};
}
