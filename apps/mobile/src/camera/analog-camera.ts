import type {EffectId} from '../layers/layers';
import {addStep,clamp,freshEdit,type Edit,type Photo} from '../editor/model';
import {bounded,isObject} from '../lib/validate';

type CameraProfile = {
 id:string;
 name:string;
 format:string;
 crop:string;
 exposure:number;
 temperature:number;
 effects:readonly (readonly [EffectId,number])[];
};

export const cameras = [
 {id:'field',name:'Campo 35',format:'35 mm · 3:2',crop:'3:2',exposure:3,temperature:7,effects:[['contrast',12],['fade',8],['grain',22]]},
 {id:'square',name:'Patio 120',format:'120 · 1:1',crop:'1:1',exposure:4,temperature:4,effects:[['highlights',-14],['vibrance',12],['grain',9]]},
 {id:'wide',name:'Valle 120',format:'120 · 4:3',crop:'4:3',exposure:2,temperature:-6,effects:[['shadows',11],['contrast',8],['grain',12]]},
 {id:'disposable',name:'Noche de bolsillo',format:'Desechable · 3:2',crop:'3:2',exposure:-4,temperature:10,effects:[['contrast',24],['saturation',13],['vignette',38],['grain',32]]},
 {id:'instant',name:'Postal inmediata',format:'Instantánea · 1:1',crop:'1:1',exposure:6,temperature:13,effects:[['highlights',-18],['fade',19],['saturation',-12],['grain',13],['instant-frame',6]]},
 {id:'slide',name:'Luz proyectada',format:'Diapositiva · 3:2',crop:'3:2',exposure:-3,temperature:-3,effects:[['contrast',24],['vibrance',23],['blacks',-12],['grain',8]]},
 {id:'toy',name:'Caja de luz',format:'Cámara de juguete · 1:1',crop:'1:1',exposure:0,temperature:15,effects:[['tint',13],['vignette',58],['contrast',16],['grain',20]]},
 {id:'ccd',name:'Píxel de bolsillo',format:'CCD · 4:3',crop:'4:3',exposure:2,temperature:-9,effects:[['contrast',17],['highlights',15],['saturation',14],['posterize',30]]},
] as const satisfies readonly CameraProfile[];

export type CameraId = typeof cameras[number]['id'];
export const captureFormats = ['1:1','4:5','9:16','3:4','16:9','3:2','4:3'] as const;
export type CaptureFormat = typeof captureFormats[number];
export type CameraLook = {profile:CameraId;signature?:boolean;seed:number;exposure:number;temperature:number;crop?:CaptureFormat};

export const isCaptureFormat = (value:unknown):value is CaptureFormat => captureFormats.some(format=>format===value);

export function cameraSeed(value:string){
 let hash=2166136261;
 for(const char of value)hash=Math.imul(hash^char.charCodeAt(0),16777619);
 return hash>>>0;
}

export function cameraEdit(look:CameraLook):Edit{
 const profile=cameras.find(camera=>camera.id===look.profile)??cameras[0];
 const variation=(look.seed%101-50)/50;
 return {
  ...freshEdit(),
  crop:isCaptureFormat(look.crop)?look.crop:profile.crop,
  exposure:clamp(profile.exposure+look.exposure+variation*3,-100,100),
  temperature:clamp(profile.temperature+look.temperature+variation*4,-100,100),
  layers:profile.effects.map(([type,amount],index)=>({
   id:profile.id+'-'+index,type,amount:amount+(type==='grain'?variation*3:0),
   intensity:type==='posterize'?25:100,enabled:true,
  })),
 };
}

export function makeNegative(photo:Photo,look:Omit<CameraLook,'seed'>&{seed?:number}):Photo{
 const cameraLook:CameraLook={...look,seed:look.seed??cameraSeed(photo.id)};
 const camera=cameras.find(item=>item.id===look.profile);
 return {...addStep(photo,cameraEdit(cameraLook),camera?.name??'Cámara analógica'),cameraLook};
}

export type CameraPreferences={profile:CameraId;signature?:boolean;favorites:CameraId[];exposure:number;temperature:number;timer:number;format?:CaptureFormat};
export const defaultCameraPreferences:CameraPreferences={profile:'field',favorites:[],exposure:0,temperature:0,timer:0};
const timers=[0,3,10];

export function decodeCameraPreferences(value:unknown):CameraPreferences{
 if(!isObject(value))return defaultCameraPreferences;
 const id=(item:unknown)=>cameras.find(camera=>camera.id===item)?.id;
 return {
  signature:value.signature===true,
  profile:id(value.profile)??defaultCameraPreferences.profile,
  favorites:Array.isArray(value.favorites)?value.favorites.flatMap((item:unknown)=>id(item)??[]):[],
  exposure:bounded(value.exposure,-50,50,0),
  temperature:bounded(value.temperature,-50,50,0),
  timer:timers.find(timer=>timer===value.timer)??0,
  format:isCaptureFormat(value.format)?value.format:undefined,
 };
}
