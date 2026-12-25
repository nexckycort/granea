import {bufferOrientation,orientationToDegrees} from 'react-native-vision-camera-skia/src/OrientationUtils';
import {getSurface} from 'react-native-vision-camera-skia/src/SurfacesCache';
import {FilterMode,MipmapMode,Skia,TileMode,processUniforms,type SkShader} from '@shopify/react-native-skia';
import type {SkiaCameraProps} from 'react-native-vision-camera-skia';
import {spatialShaderSource,spatialUniforms} from '../render/spatial-effects';
import {layerUniforms} from '../layers/layers';
import {pointKinds,specializeLayerShader} from '../layers/layer-shader';
import {lightKind,lightPlacement} from '../layers/layer-lights';
import {followedPlace,lightGrid,lightGridSource,moveLight,newLightTrack,noteRead,type FoundLight,type LightTrack} from './find-light';
import {frameView} from './frame-view';
import {readLight} from './light-reader';
import {cropSize,type Edit} from '../editor/model';
import {shaderSource,uniforms} from '../render/shader';

type CameraRuntime = typeof globalThis & {fishEffect?:ReturnType<typeof Skia.RuntimeEffect.Make>;graneaLight?:{track:LightTrack;effect:ReturnType<typeof Skia.RuntimeEffect.Make>;bytes:Uint8Array};graneaLiveEffects?: {source:string;base: ReturnType<typeof Skia.RuntimeEffect.Make>;layers: ReturnType<typeof Skia.RuntimeEffect.Make>}};

const layouts=new Map<string,{effect:NonNullable<ReturnType<typeof Skia.RuntimeEffect.Make>>;slots:Record<string,number>}>();

/**
 * Compiling an effect only to read its uniform layout is expensive, and camera sliders rebuild the
 * renderer on every change. Layouts are compiled once per shader source and reused.
 */
function layout(source:string){
 const cached=layouts.get(source);
 if(cached)return cached;
 const effect=Skia.RuntimeEffect.Make(source);
 if(!effect)throw new Error('No se pudieron preparar los filtros de cámara.');
 const slots:Record<string,number>={};
 // Packed SkSL uniforms use slot offsets, including array elements.
 for(let i=0;i<effect.getUniformCount();i++)slots[effect.getUniformName(i)]=effect.getUniform(i).slot;
 if(layouts.size>=16){
  const oldest=layouts.keys().next().value;
  if(oldest!==undefined)layouts.delete(oldest);
 }
 const entry={effect,slots};
 layouts.set(source,entry);
 return entry;
}

function pack(source:string,values:Parameters<typeof processUniforms>[1]){
 const {effect,slots}=layout(source);
 return {values:processUniforms(effect,values),slots};
}

/**
 * Follows the brightest part of the scene. The pixels are read a few times per second from a tiny copy, because every
 * read makes the CPU wait for the GPU. A failed read lets the light drift back to its fixed place.
 */
function followLight(photo:SkShader,width:number,height:number,turn:readonly number[]){
 'worklet';
 const runtime=globalThis as CameraRuntime;
 const light=runtime.graneaLight??={track:newLightTrack(),effect:Skia.RuntimeEffect.Make(lightGridSource),bytes:new Uint8Array(lightGrid*lightGrid*4)};
 const {track,effect,bytes}=light;
 const now=performance.now();
 if(now>=track.readAt){
  let found:FoundLight|undefined;
  try{
   // The camera view keeps one surface per thread and size, and frees them when it closes.
   if(effect)found=readLight(getSurface(lightGrid,lightGrid).getCanvas(),effect,photo,width,height,turn,bytes);
  }catch{}
  noteRead(track,found,now,performance.now());
 }
 moveLight(track,now);
 return track;
}

export function createLiveFrameRenderer(edit:Edit):SkiaCameraProps['onFrame']{
 const source=shaderSource;
 // The native viewfinder crops to its aspect ratio. Frame coordinates remain uncropped here.
 const base=pack(source,uniforms({...edit,crop:'Libre'},1,1,1,1));
 const fish=edit.layers?.find(layer=>layer.type==='fisheye');
 const lensSource=spatialShaderSource('fisheye');
 const lens=fish?pack(lensSource,spatialUniforms(fish,1,1)).values:undefined;
 const pointLayers=edit.layers?.filter(layer=>layer.type!=='fisheye'&&layer.enabled&&layer.intensity>0)??[];
 const layerValues=layerUniforms(pointLayers,1,1);
 // Layers place grain, lights, frames and vignettes on the cropped photo, so they need the way there from the frame.
 const layersSource=specializeLayerShader(pointKinds(layerValues),true);
 const layers=pack(layersSource,{...layerValues,frameSize:[1,1],frameAxes:[1,0,0,1]});
 const slots={size:base.slots.size!,layerSize:layers.slots.layerSize!,frameSize:layers.slots.frameSize!,frameAxes:layers.slots.frameAxes!};
 const basePacked=base.values,layerPacked=layers.values;
 const lights=pointLayers.flatMap((layer,index)=>{
  const kind=lightKind(layer.type);
  return kind&&layer.x===undefined?[{slot:layers.slots.lights!+index*4,...lightPlacement(kind,layer.variant)}]:[];
 });
 const {w,h}=cropSize(1,1,edit);
 const aspect=edit.crop==='Libre'?0:w/h;

 return (frame,render)=>{
  'worklet';
  try{
   render(({frameTexture,canvas})=>{
    const width=frameTexture.width();
    const height=frameTexture.height();
    const view=frameView(width,height,orientationToDegrees(bufferOrientation(frame)),frame.isMirrored,aspect);
    const baseUniforms=basePacked.slice();
    const layerUniforms=layerPacked.slice();
    baseUniforms[slots.size]=width;
    baseUniforms[slots.size+1]=height;
    layerUniforms[slots.layerSize]=view.width;
    layerUniforms[slots.layerSize+1]=view.height;
    layerUniforms[slots.frameSize]=width;
    layerUniforms[slots.frameSize+1]=height;
    for(let i=0;i<4;i++)layerUniforms[slots.frameAxes+i]=view.axes[i]!;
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
    if(lights.length){
     const found=followLight(input,width,height,view.turn);
     for(const fixed of lights){
      const {x,y}=followedPlace(fixed,found);
      layerUniforms[fixed.slot]=x;
      layerUniforms[fixed.slot+1]=y;
     }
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
