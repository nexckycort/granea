import {bufferOrientation,orientationToDegrees} from 'react-native-vision-camera-skia/src/OrientationUtils';
import {getSurface} from 'react-native-vision-camera-skia/src/SurfacesCache';
import {FilterMode,MipmapMode,Skia,TileMode,type SkShader} from '@shopify/react-native-skia';
import type {SkiaCameraProps} from 'react-native-vision-camera-skia';
import {spatialShaderSource,spatialUniforms} from '../render/spatial-effects';
import {layerPasses} from '../layers/layers';
import {filmTexture,filmUniforms} from '../film/film-texture';
import {lutShaderSource} from '../presets/cube-lut';
import {liveEffect,liveEffects,pack,programList} from './live-effects';
import {drawn,sampled,liveGlow,prepareGlow} from './live-glow';
import {pointKinds,specializeLayerShader} from '../layers/layer-shader';
import {lightKind,lightPlacement} from '../layers/layer-lights';
import {followedPlace,lightGrid,lightGridSource,moveLight,newLightTrack,noteRead,type FoundLight,type LightTrack} from './find-light';
import {frameView} from './frame-view';
import {readLight} from './light-reader';
import {cropSize,type Edit} from '../editor/model';
import {shaderSource,uniforms} from '../render/shader';

type CameraRuntime = typeof globalThis & {graneaLight?:{track:LightTrack;effect:ReturnType<typeof Skia.RuntimeEffect.Make>;bytes:Uint8Array}};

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

type Spot=ReturnType<typeof lightPlacement>&{slot:number};
type Step={kind:'point';effect:number;values:number[];lights:Spot[];layerSize:number;frameSize:number;frameAxes:number}
 |{kind:'film';effect:number;values:number[];table:SkShader}|{kind:'glow';glow:ReturnType<typeof prepareGlow>};

/** The passes of a look. Each reads the picture below it once, except the glow, which needs it finished. */
function prepareSteps(edit:Edit,list:ReturnType<typeof programList>){
 return layerPasses(edit.layers?.filter(layer=>layer.type!=='fisheye'&&layer.type!=='round-lens'&&layer.type!=='prism')??[],1,1)
 .flatMap((pass):Step[]=>{
  switch(pass.kind){
   case 'point':{
    // Layers place grain, lights, frames and vignettes on the cropped photo, so they need the way there from the frame.
    const source=specializeLayerShader(pointKinds(pass.uniforms),true);
    const {values,slots}=pack(source,{...pass.uniforms,frameSize:[1,1],frameAxes:[1,0,0,1]});
    const lights=pass.layers.flatMap((layer,index)=>{
     const kind=lightKind(layer.type);
     return kind&&layer.x===undefined?[{slot:slots.lights!+index*4,...lightPlacement(kind,layer.variant)}]:[];
    });
    return [{kind:'point',effect:list.add(source),values,lights,layerSize:slots.layerSize!,frameSize:slots.frameSize!,frameAxes:slots.frameAxes!}];
   }
   case 'film':{
    // The table stays inside this image, so the camera thread receives a reference once per look and never the pixels.
    const table=filmTexture(pass.film,pass.push)?.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None);
    return table?[{kind:'film',effect:list.add(lutShaderSource),values:pack(lutShaderSource,filmUniforms(pass.strength)).values,table}]:[];
   }
   case 'spatial':return pass.effect==='film-halation'?[{kind:'glow',glow:prepareGlow(pass.layer,pass.neutral,list)}]:[];
   // No camera uses these layers.
   case 'lut':case 'grading':return [];
  }
 });
}

export function createLiveFrameRenderer(edit:Edit):SkiaCameraProps['onFrame']{
 const list=programList();
 // The native viewfinder crops to its aspect ratio. Frame coordinates remain uncropped here.
 const base=pack(shaderSource,uniforms({...edit,crop:'Libre'},1,1,1,1));
 const baseEffect=list.add(shaderSource),basePacked=base.values,baseSize=base.slots.size!;
 const steps=prepareSteps(edit,list);
 const optical=edit.layers?.find(layer=>layer.type==='fisheye'||layer.type==='round-lens'||layer.type==='prism');
 const prism=optical?.type==='prism';
 const lensSource=spatialShaderSource(prism?'prism':optical?.type==='round-lens'?'round-lens':'fisheye',true);
 const lens=optical?{effect:list.add(lensSource),values:pack(lensSource,{...spatialUniforms(optical,1,1),shortSide:1}).values}:undefined;
 const {programs}=list,key=programs.join('\n');
 const {w,h}=cropSize(1,1,edit);
 const aspect=edit.crop==='Libre'?0:w/h;

 return (frame,render)=>{
  'worklet';
  try{
   render(({frameTexture,canvas})=>{
    const width=frameTexture.width();
    const height=frameTexture.height();
    const effects=liveEffects(programs,key);
    const effect=liveEffect(effects,baseEffect);
    if(!effect){
     canvas.drawImage(frameTexture,0,0);
     return;
    }
    const view=frameView(width,height,orientationToDegrees(bufferOrientation(frame)),frame.isMirrored,aspect);
    const owned:{dispose():void}[]=[];
    try{
     const input=frameTexture.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Nearest,MipmapMode.None);
     owned.push(input);
     const baseUniforms=basePacked.slice();
     baseUniforms[baseSize]=width;
     baseUniforms[baseSize+1]=height;
     let shader=effect.makeShaderWithChildren(baseUniforms,[input]);
     owned.push(shader);
     for(const step of steps){
      if(step.kind==='glow'){
       shader=liveGlow(shader,width,height,Math.min(view.width,view.height),step.glow,effects,owned);
       continue;
      }
      const pass=liveEffect(effects,step.effect);
      if(!pass)continue;
      if(step.kind==='film')shader=pass.makeShaderWithChildren(step.values,[shader,step.table]);
      else{
       const values=step.values.slice();
       values[step.layerSize]=view.width;
       values[step.layerSize+1]=view.height;
       values[step.frameSize]=width;
       values[step.frameSize+1]=height;
       for(let i=0;i<4;i++)values[step.frameAxes+i]=view.axes[i]!;
       if(step.lights.length){
        const found=followLight(input,width,height,view.turn);
        for(const fixed of step.lights){
         const {x,y}=followedPlace(fixed,found);
         values[fixed.slot]=x;
         values[fixed.slot+1]=y;
        }
       }
       shader=pass.makeShaderWithChildren(values,[shader]);
      }
      owned.push(shader);
     }
     const lensEffect=lens?liveEffect(effects,lens.effect):undefined;
     if(lens&&lensEffect){
      const values=lens.values.slice();
      values[0]=width;
      values[1]=height;
      values[8]=Math.min(view.width,view.height);
      if(prism){
       const a=values[5]!*Math.PI/180;
       const x=Math.cos(a)/view.width,y=Math.sin(a)/view.height;
       values[5]=Math.atan2(height*(view.turn[2]!*x+view.turn[3]!*y),width*(view.turn[0]!*x+view.turn[1]!*y))*180/Math.PI;
      }
      shader=sampled(drawn(shader,width+1,height,owned),FilterMode.Linear,owned);
      shader=lensEffect.makeShaderWithChildren(values,[shader]);
      owned.push(shader);
     }
     const paint=Skia.Paint();
     owned.push(paint);
     paint.setShader(shader);
     canvas.drawRect(Skia.XYWHRect(0,0,width,height),paint);
    }finally{
     for(let i=owned.length-1;i>=0;i--)owned[i]!.dispose();
    }
   });
  }finally{
   frame.dispose();
  }
 };
}
