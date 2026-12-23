import {FilterMode,MipmapMode,Skia,TileMode,processUniforms} from '@shopify/react-native-skia';
import type {SkiaCameraProps} from 'react-native-vision-camera-skia';
import {spatialShaderSource,spatialUniforms} from '../render/spatial-effects';
import {layerUniforms} from '../layers/layers';
import {pointKinds,specializeLayerShader} from '../layers/layer-shader';
type CameraRuntime = typeof globalThis & {fishEffect?:ReturnType<typeof Skia.RuntimeEffect.Make>;graneaLiveEffects?: {source:string;base: ReturnType<typeof Skia.RuntimeEffect.Make>;layers: ReturnType<typeof Skia.RuntimeEffect.Make>}};
import type {Edit} from '../editor/model';
import {shaderSource,uniforms} from '../render/shader';

const layouts=new Map<string,{effect:NonNullable<ReturnType<typeof Skia.RuntimeEffect.Make>>;size:number}>();

/**
 * Compiling an effect only to read its uniform layout is expensive, and camera sliders rebuild the
 * renderer on every change. Layouts are compiled once per shader source and reused.
 */
function layout(source:string,sizeName:string){
 const cached=layouts.get(source);
 if(cached)return cached;
 const effect=Skia.RuntimeEffect.Make(source);
 if(!effect)throw new Error('No se pudieron preparar los filtros de cámara.');
 let size=-1;
 // Packed SkSL uniforms use slot offsets, including array elements.
 for(let i=0;i<effect.getUniformCount();i++)if(effect.getUniformName(i)===sizeName)size=effect.getUniform(i).slot;
 if(layouts.size>=16){
  const oldest=layouts.keys().next().value;
  if(oldest!==undefined)layouts.delete(oldest);
 }
 const entry={effect,size};
 layouts.set(source,entry);
 return entry;
}

function packUniforms(source:string,layersSource:string,baseValues:Parameters<typeof processUniforms>[1],layerValues:Parameters<typeof processUniforms>[1]){
 const base=layout(source,'size');
 const layers=layout(layersSource,'layerSize');
 return {basePacked:processUniforms(base.effect,baseValues),layerPacked:processUniforms(layers.effect,layerValues),baseSize:base.size,layerSize:layers.size};
}

export function createLiveFrameRenderer(edit:Edit):SkiaCameraProps['onFrame']{
 const source=shaderSource;
 // The native viewfinder crops to its aspect ratio. Frame coordinates remain uncropped here.
 const baseValues=uniforms({...edit,crop:'Libre'},1,1,1,1);
 const fish=edit.layers?.find(layer=>layer.type==='fisheye');
 const lensSource=spatialShaderSource('fisheye');
 const lens=fish?processUniforms(layout(lensSource,'size').effect,spatialUniforms(fish,1,1)):undefined;
 const layerValues=layerUniforms(edit.layers?.filter(layer=>layer.type!=='fisheye')??[],1,1);
 const layersSource=specializeLayerShader(pointKinds(layerValues));
 const {basePacked,layerPacked,baseSize,layerSize}=packUniforms(source,layersSource,baseValues,layerValues);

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
    let warped:typeof filtered|undefined;
    try{
     if(lens){
      runtime.fishEffect??=Skia.RuntimeEffect.Make(lensSource);
      const values=lens.slice();
      values[0]=width;
      values[1]=height;
      warped=runtime.fishEffect?.makeShaderWithChildren(values,[filtered]);
     }
     paint.setShader(warped??filtered);
     canvas.drawRect(Skia.XYWHRect(0,0,width,height),paint);
    }finally{
     paint.dispose();
     warped?.dispose();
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
