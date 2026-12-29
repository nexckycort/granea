import {getSurface} from 'react-native-vision-camera-skia/src/SurfacesCache';
import {BlendMode,FilterMode,MipmapMode,Skia,TileMode,type SkImage,type SkShader} from '@shopify/react-native-skia';
import {blurSource,glowReads,glowSource,halationFloor,halationMap,halationSource,halationUniforms,halationWeights,mapSide,type HalationSettings} from '../film/halation';
import {liveEffect,pack,type liveEffects,type programList} from './live-effects';

type Effects=ReturnType<typeof liveEffects>;
type Disposable={dispose():void};

/** Everything about the glow that does not depend on the frame. Frames only fill in the size of a cell. */
export function prepareGlow(settings:HalationSettings,neutral:boolean,list:ReturnType<typeof programList>){
 const cellSize=[1,1] as const,weights=halationWeights(settings.radius);
 const measure=pack(glowSource(1),{cellSize,threshold:halationFloor(settings.threshold)}),finish=pack(halationSource,halationUniforms(settings,cellSize,neutral));
 return {
  short:mapSide(settings.radius),
  measure:[list.add(glowSource(1)),list.add(glowSource(2)),list.add(glowSource(4))] as const,measured:measure.values,measuredCell:measure.slots.cellSize!,
  blur:list.add(blurSource),across:pack(blurSource,{direction:[1,0],weights}).values,down:pack(blurSource,{direction:[0,1],weights}).values,
  finish:list.add(halationSource),finished:finish.values,finishedCell:finish.slots.cellSize!,
 };
}
type Glow=ReturnType<typeof prepareGlow>;

export function drawn(shader:SkShader,width:number,height:number,owned:Disposable[]){
 'worklet';
 // The camera view keeps one surface per thread and size, and frees them when it closes.
 const surface=getSurface(width,height);
 const paint=Skia.Paint();
 paint.setShader(shader);
 paint.setBlendMode(BlendMode.Src);
 surface.getCanvas().drawRect(Skia.XYWHRect(0,0,width,height),paint);
 paint.dispose();
 const image=surface.makeImageSnapshot();
 owned.push(image);
 return image;
}
export function sampled(image:SkImage,filter:FilterMode,owned:Disposable[]){
 'worklet';
 const shader=image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,filter,MipmapMode.None);
 owned.push(shader);
 return shader;
}

/**
 * Draws the frame so far once, measures its highlights on a small map, and returns the frame with its glow. `unit` is the
 * short side of the cropped photo. Whatever it creates goes to `owned`, which the caller frees after drawing.
 */
export function liveGlow(photo:SkShader,width:number,height:number,unit:number,glow:Glow,effects:Effects,owned:Disposable[]){
 'worklet';
 const map=halationMap(width,height,unit,glow.short);
 const reads=glowReads(width,map.width);
 const measure=liveEffect(effects,glow.measure[reads===1?0:reads===2?1:2]),blur=liveEffect(effects,glow.blur),finish=liveEffect(effects,glow.finish);
 if(!measure||!blur||!finish)return photo;
 // Surfaces are shared by size. An extra row or column keeps these apart from each other and from the one on screen.
 const base=sampled(drawn(photo,width+2,height,owned),FilterMode.Linear,owned);
 const measured=glow.measured.slice(),finished=glow.finished.slice();
 measured[glow.measuredCell]=finished[glow.finishedCell]=width/map.width;
 measured[glow.measuredCell+1]=finished[glow.finishedCell+1]=height/map.height;
 const highlights=measure.makeShaderWithChildren(measured,[base]);
 owned.push(highlights);
 const across=blur.makeShaderWithChildren(glow.across,[sampled(drawn(highlights,map.width,map.height,owned),FilterMode.Nearest,owned)]);
 owned.push(across);
 const down=blur.makeShaderWithChildren(glow.down,[sampled(drawn(across,map.width,map.height+1,owned),FilterMode.Nearest,owned)]);
 owned.push(down);
 const result=finish.makeShaderWithChildren(finished,[base,sampled(drawn(down,map.width+1,map.height,owned),FilterMode.Linear,owned)]);
 owned.push(result);
 return result;
}
