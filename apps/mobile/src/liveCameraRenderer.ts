import {FilterMode,MipmapMode,Skia,TileMode,processUniforms} from '@shopify/react-native-skia';
import type {SkiaCameraProps} from 'react-native-vision-camera-skia';
import {layerUniforms} from './layers';
import {pointKinds,specializeLayerShader} from './layerShader';
type CameraRuntime = typeof globalThis & {graneaLiveEffects?: {source:string;base: ReturnType<typeof Skia.RuntimeEffect.Make>;layers: ReturnType<typeof Skia.RuntimeEffect.Make>}};
import type {Edit} from './model';
import {shaderSource,uniforms} from './shader';

export function createLiveFrameRenderer(edit:Edit):SkiaCameraProps['onFrame']{
 const source=shaderSource;
 // The native viewfinder crops to its aspect ratio. Frame coordinates remain uncropped here.
 const baseValues=uniforms({...edit,crop:'Libre'},1,1,1,1);
 const layerValues=layerUniforms(edit.layers??[],1,1);
 const layersSource=specializeLayerShader(pointKinds(layerValues));
 const baseEffect=Skia.RuntimeEffect.Make(source);
 const layerEffect=Skia.RuntimeEffect.Make(layersSource);
 if(!baseEffect||!layerEffect)throw new Error('No se pudieron preparar los filtros de cámara.');
 const basePacked=processUniforms(baseEffect,baseValues);
 const layerPacked=processUniforms(layerEffect,layerValues);
 const sizeOffset=(effect:typeof baseEffect,name:string)=>{
  for(let i=0;i<effect.getUniformCount();i++){
   if(effect.getUniformName(i)===name)return effect.getUniform(i).slot;
  }
  return -1;
 };
 // Packed SkSL uniforms use slot offsets, including array elements.
 const baseSize=sizeOffset(baseEffect,'size');
 const layerSize=sizeOffset(layerEffect,'layerSize');
 baseEffect.dispose();
 layerEffect.dispose();

 return (frame,render)=>{
  'worklet';
  try{
   render(({frameTexture,canvas})=>{
    const width=frameTexture.width();
    const height=frameTexture.height();
    const baseUniforms=basePacked.slice();
    const layerUniforms=layerPacked.slice();
    baseUniforms[baseSize]=width;
    baseUniforms[baseSize+1]=height;
    if(layerSize>=0){layerUniforms[layerSize]=width;layerUniforms[layerSize+1]=height;}
    const input=frameTexture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Nearest,MipmapMode.None);
    const runtime=globalThis as CameraRuntime;
    const previous=runtime.graneaLiveEffects;
    if(previous?.source!==layersSource){
     previous?.layers?.dispose();
     runtime.graneaLiveEffects={source:layersSource,base:previous?.base??Skia.RuntimeEffect.Make(source),layers:Skia.RuntimeEffect.Make(layersSource)};
    }
    const effects=runtime.graneaLiveEffects!;

    const {base:effect,layers:layersEffect}=effects;
    if(!effect||!layersEffect){
     input.dispose();
     canvas.drawImage(frameTexture,0,0);
     return;
    }
    const base=effect.makeShaderWithChildren(baseUniforms,[input]);
    const filtered=layersEffect.makeShaderWithChildren(layerUniforms,[base]);
    const paint=Skia.Paint();
    try{
     paint.setShader(filtered);
     canvas.drawRect(Skia.XYWHRect(0,0,width,height),paint);
    }finally{
     paint.dispose();
     filtered.dispose();
     base.dispose();
     input.dispose();
    }
   });
  }finally{
   frame.dispose();
  }
 };
}
