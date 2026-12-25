import {BlendMode,FilterMode,MipmapMode,Skia,TileMode,processUniforms,type SkImage,type SkRuntimeEffect,type SkShader} from '@shopify/react-native-skia';
import {offscreen} from '../render/offscreen';
import {blurSource,glowReads,glowSource,halationFloor,halationMap,halationSource,halationUniforms,halationWeights,mapSide,type HalationSettings} from './halation';

type Own=<T extends {dispose():void}>(resource:T)=>T;
const effects=new Map<string,SkRuntimeEffect>();
function effect(source:string){
 let runtime=effects.get(source);
 if(!runtime){
  runtime=Skia.RuntimeEffect.Make(source)??undefined;
  if(!runtime)throw new Error('No se pudieron iniciar los efectos espaciales.');
  effects.set(source,runtime);
 }
 return runtime;
}
const sampled=(own:Own,image:SkImage,filter=FilterMode.Linear)=>own(image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,filter,MipmapMode.None));

function draw(own:Own,source:string,values:Parameters<typeof processUniforms>[1],child:SkShader,width:number,height:number){
 const target=offscreen(width,height);
 if(!target)throw new Error('Memoria insuficiente para la vista previa.');
 const runtime=effect(source),paint=own(Skia.Paint()),bounds=Skia.XYWHRect(0,0,width,height);
 paint.setShader(own(runtime.makeShaderWithChildren(processUniforms(runtime,values),[child])));
 paint.setBlendMode(BlendMode.Src);
 target.canvas.drawRect(bounds,paint);
 target.surface.flush();
 return own(target.surface.makeImageSnapshot(bounds));
}

/** Adds the glow of the film to a finished image. The whole image is measured once, so the tiles of an export agree. */
export function halationShader(own:Own,image:SkImage,settings:HalationSettings,neutral:boolean){
 const width=image.width(),height=image.height();
 const map=halationMap(width,height,Math.min(width,height),mapSide(settings.radius));
 const cellSize=[width/map.width,height/map.height] as const;
 const weights=halationWeights(settings.radius);
 const highlights=draw(own,glowSource(glowReads(width,map.width)),{cellSize,threshold:halationFloor(settings.threshold)},sampled(own,image),map.width,map.height);
 const across=draw(own,blurSource,{direction:[1,0],weights},sampled(own,highlights,FilterMode.Nearest),map.width,map.height);
 const down=draw(own,blurSource,{direction:[0,1],weights},sampled(own,across,FilterMode.Nearest),map.width,map.height);
 // Another thread may draw the result, and offscreen GPU images belong to this one.
 const glow=down.makeNonTextureImage();
 if(!glow)throw new Error('Memoria insuficiente para la vista previa.');
 const runtime=effect(halationSource);
 return own(runtime.makeShaderWithChildren(processUniforms(runtime,halationUniforms(settings,cellSize,neutral)),[sampled(own,image),sampled(own,own(glow))]));
}
