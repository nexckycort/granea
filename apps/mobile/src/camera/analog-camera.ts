import {applyEffect,effectOptics} from './camera-effect';
import {neutralPortrait,coast,coolPortrait,chromatic,chromaticEight,warmPortrait} from '../editor/coastal-looks';
import {tropicalLooks} from '../editor/tropical-looks';
import {originalPanela,originalCordillera,originalRecreo,travelLooks} from '../editor/travel-looks';
import {captureDate} from '../library/capture-date';
import {blankStamp,dates,inks,fonts,type PhotoStamp} from '../stamp/photo-stamp';
import type {EffectId} from '../layers/layers';
import {decodeViewfinderLook,shotLayers} from './shot-layers';
import {filmKind} from '../frames/film-geometry';
import {addStep,clamp,effective,freshEdit,type Edit,type Photo} from '../editor/model';
import {stocks,type Stock,filmLayers,loadedFilm,optics,burstModes,drives,type Gear,type Optics} from './film';
import type {ViewfinderLook} from './viewfinder-look';
import {bounded,isObject,oneOf} from '../lib/validate';
import {timers,visibleLight} from './look-controls';
import {framedFormats,isScreenFormat,type FramedFormat,type ScreenFormat} from './capture-format';

type CameraProfile = {
 id:string;
 name:string;
 tip:string;
 format:string;
 crop:string;
 exposure:number;
 temperature:number;
 preset?:string;
 effects:readonly (readonly [EffectId,number])[];
};

const sharedLooks=[...tropicalLooks,...travelLooks];
function cameraLookId(id:typeof sharedLooks[number]['id']){
 if(id==='via-panela-v2')return originalPanela.id;
 if(id==='via-recreo-v2')return originalRecreo.id;
 if(id==='via-cordillera-v2')return originalCordillera.id;
 return id;
}
const baseCameras = [
 {id:'field',tip:'Busca luz lateral para resaltar la textura de la piel.',name:'Campo 35',format:'35 mm · 3:2',crop:'3:2',exposure:3,temperature:7,effects:[['contrast',12],['fade',8],['grain',22]]},
 {id:'square',tip:'Centra el sujeto y deja aire a ambos lados.',name:'Patio 120',format:'120 · 1:1',crop:'1:1',exposure:4,temperature:4,effects:[['highlights',-14],['vibrance',12],['grain',9]]},
 {id:'wide',tip:'Incluye un primer plano para dar profundidad al paisaje.',name:'Valle 120',format:'120 · 4:3',crop:'4:3',exposure:2,temperature:-6,effects:[['shadows',11],['contrast',8],['grain',12]]},
 {id:'disposable',tip:'Usa el flash de cerca y deja el fondo oscuro.',name:'Noche de bolsillo',format:'Desechable · 3:2',crop:'3:2',exposure:-4,temperature:10,effects:[['contrast',24],['saturation',13],['vignette',38],['grain',32]]},
 {id:'instant',tip:'Prueba un retrato junto a una ventana sin sol directo.',name:'Postal inmediata',format:'Instantánea · 1:1',crop:'1:1',exposure:6,temperature:13,effects:[['highlights',-18],['fade',19],['saturation',-12],['grain',13],['instant-frame',6]]},
 {id:'slide',tip:'Encuadra un color intenso sobre un fondo neutro.',name:'Luz proyectada',format:'Diapositiva · 3:2',crop:'3:2',exposure:-3,temperature:-3,effects:[['contrast',24],['vibrance',23],['blacks',-12],['grain',8]]},
 {id:'toy',tip:'Coloca el sujeto en el centro de la viñeta.',name:'Caja de luz',format:'Cámara de juguete · 1:1',crop:'1:1',exposure:0,temperature:15,effects:[['tint',13],['vignette',58],['contrast',16],['grain',20]]},
 {id:'ccd',tip:'Prueba el flash al atardecer para separar el rostro del cielo.',name:'Píxel de bolsillo',format:'CCD · 4:3',crop:'4:3',exposure:2,temperature:-9,effects:[['contrast',17],['highlights',15],['saturation',14],['posterize',30]]},
 {id:'coast',tip:'Combina cielo azul y arena clara bajo el sol.',name:'Costa azul',format:'CCD · 4:3',crop:'4:3',exposure:4,temperature:-16,effects:[['vibrance',32],['contrast',14],['highlights',-21],['grain',7]]},
 {id:'silver',tip:'Busca sombras marcadas y líneas en la calle.',name:'Plata 400',format:'35 mm · 3:2',crop:'3:2',exposure:-2,temperature:0,effects:[['monochrome',100],['contrast',27],['blacks',-9],['grain',34]]},
 {id:'burn',tip:'Deja espacio en los bordes para la fuga de luz.',name:'Sol velado',format:'35 mm · 3:2',crop:'3:2',exposure:1,temperature:9,effects:[['fade',14],['grain',18],['light-leak',42],['dust',16]]},
 {id:'tape',tip:'Prueba letreros de neón para destacar las líneas de barrido.',name:'Cinta 94',format:'VHS · 4:3',crop:'4:3',exposure:0,temperature:-5,effects:[['saturation',-18],['tint',12],['fade',17],['scanlines',32]]},
 {id:'archive',tip:'Compón hasta el borde: la película rodea la foto sin taparla.',name:'Archivo 72',format:'35 mm · 3:2',crop:'3:2',exposure:3,temperature:18,effects:[['saturation',-36],['fade',22],['dust',31],['scratches',18],['film-135',1]]},
 {id:'dawn',tip:'Usa luz suave de mañana para un retrato en tonos pastel.',name:'Alba rosa',format:'120 · 1:1',crop:'1:1',exposure:7,temperature:5,effects:[['highlights',-28],['shadows',18],['tint',14],['fade',10],['grain',10]]},
 ...[neutralPortrait,coast,coolPortrait,chromatic,chromaticEight,warmPortrait].map(({id,name,description})=>({
  id,name,preset:id,tip:description,format:'35 mm · 3:2',crop:'3:2',exposure:0,temperature:0,effects:[],
 } as const)),
 ...sharedLooks.map(({id,name,description,values})=>({
  id:cameraLookId(id),name,preset:id,tip:description,format:'35 mm · 3:2',crop:'3:2',exposure:0,temperature:0,effects:[['grain',values.grain]],
 } as const)),
] as const satisfies readonly CameraProfile[];

const filters=[
 {id:'portrait',name:'Retrato',base:'field',stock:'Piel 400'},
 {id:'landscape',name:'Paisaje',base:'wide',stock:'Guacamaya 50'},
 {id:'night',name:'Nocturna',base:'disposable',stock:'Neón 800'},
 {id:'street',name:'Calle',base:'silver',stock:'Carbón 400'},
] as const;

export const cameras=[...baseCameras,...filters.map(({id,name,base})=>({
 ...baseCameras.find(camera=>camera.id===base)!,id,name,
}))] as const;

export type CameraId = typeof cameras[number]['id'];
/** The screen format is missing here because its proportions come from the phone. */
export const captureFormats:readonly (FramedFormat|ScreenFormat)[] = framedFormats;
export type CaptureFormat = typeof captureFormats[number];
export type CameraLook = Optics & ViewfinderLook & {profile:CameraId;signature?:boolean;seed:number;exposure:number;temperature:number;crop?:CaptureFormat};

export const isCaptureFormat = (value:unknown):value is CaptureFormat => captureFormats.some(format=>format===value)||isScreenFormat(value);

export function cameraSeed(value:string){
 let hash=2166136261;
 for(const char of value)hash=Math.imul(hash^char.charCodeAt(0),16777619);
 return hash>>>0;
}

function filterStock(profile:CameraId){
 return filters.find(filter=>filter.id===profile)?.stock;
}

// One stock supplies grain and glow, even when an extra color is applied.
export function cameraFilm(look:CameraLook){
 const color=loadedFilm(look);
 if(color)return color;
 const film=filterStock(look.profile);
 return film?{film,halation:look.halation}:undefined;
}

export function cameraEdit(input:CameraLook):Edit{
 const look=effectOptics(input);
 const profile=cameras.find(camera=>camera.id===look.profile)??cameras[0];
 const loaded=cameraFilm(look);
 const extra=loadedFilm(look)?filterStock(look.profile):undefined;
 const glow=!loaded&&look.halation?[['film-halation',look.halation] as const]:[];
 const variation=(look.seed%101-50)/50;
 const base=freshEdit();
 // Use the editor's color curves, leaving grain to the camera's adjustable film layer.
 const color='preset' in profile?effective({...base,filter:profile.preset,intensity:100}):base;
 return {
  ...color,filter:base.filter,intensity:base.intensity,grain:0,
  crop:isCaptureFormat(look.crop)?look.crop:profile.crop,
  exposure:clamp(color.exposure+profile.exposure+look.exposure+variation*3,-100,100),
  temperature:clamp(color.temperature+profile.temperature+look.temperature+variation*4,-100,100),
  layers:applyEffect(shotLayers([...glow,...profile.effects,...filmLayers(look)],look,variation*3,loaded,extra).map(({amount,...layer},index)=>({
   id:profile.id+'-'+index,...layer,amount,intensity:layer.type==='posterize'?25:100,enabled:true,
   // Each shot gets a number of a 36 exposure roll, and the edge names the camera.
   ...(filmKind(layer.type)?{amount:1+look.seed%36,label:profile.name}:{}),
  })),look.effect),
 };
}

/** The film decides where the grain ruler starts. */
export function filmGrain({grain:_grain,...look}:CameraLook){
 const amount=cameraEdit(look).layers?.reduce((sum,layer)=>layer.type==='organic-grain'?sum+layer.amount:sum,0)??0;
 return Math.min(100,Math.max(0,Math.round(amount)));
}

type StampStyle=Pick<PhotoStamp,'ink'|'font'|'format'>;
export type CaptureOptions=Omit<CameraLook,'seed'>&{seed?:number;stampStyle?:StampStyle;dateStamp?:boolean;surprise?:boolean;vary?:boolean};

const uneven=new Set<EffectId>(['fade','saturation','vignette','light-leak','dust','scratches','scanlines']);
/** Shifts exposure, color and defects the way two frames of one roll differ. The same seed gives the same result. */
export function varyShot(edit:Edit,seed:number):Edit{
 const shift=(key:string)=>cameraSeed(key+seed)%2001/1000-1;
 return {
  ...edit,
  exposure:clamp(edit.exposure+shift('exposure')*7,-100,100),
  temperature:clamp(edit.temperature+shift('temperature')*8,-100,100),
  tint:clamp(edit.tint+shift('tint')*5,-100,100),
  layers:edit.layers?.map(layer=>uneven.has(layer.type)?{...layer,amount:Math.round(layer.amount*(1+shift(layer.type)*.3))}:layer),
 };
}

export function makeNegative(photo:Photo,{dateStamp,stampStyle,surprise,vary,...look}:CaptureOptions):Photo{
 const cameraLook:CameraLook={...look,seed:look.seed??cameraSeed(photo.id)};
 const camera=cameras.find(item=>item.id===look.profile);
 const profileEdit=cameraEdit(cameraLook);
 const edit=vary?varyShot(profileEdit,cameraLook.seed):profileEdit;
 if(dateStamp){
  const day=new Date(captureDate(photo));
  if(Number.isFinite(day.getTime())){
   day.setMinutes(day.getMinutes()-day.getTimezoneOffset());
   edit.stamp={...blankStamp,...stampStyle,date:day.toISOString().slice(0,10)};
  }
 }
 if(surprise){
  const seed=cameraSeed(photo.id);
  const type=(['dust','scratches','light-leak'] as const)[seed%3];
  const layers=edit.layers??[];
  const index=look.fish||look.effect?.name==='Ojo de pez'?layers.length-1:layers.length;
  layers.splice(index,0,{id:'surprise-'+seed,type,amount:12+Math.floor(seed/3)%24,intensity:100,enabled:true});
  edit.layers=layers;
 }
 return {...addStep(photo,edit,camera?.name??'Cámara analógica'),cameraLook};
}

export type CameraPreferences=Gear&ViewfinderLook&{/** Trades some detail for a shorter wait, on cameras that can. */fast?:boolean;stampStyle?:StampStyle;dateStamp?:boolean;surprise?:boolean;vary?:boolean;profile:CameraId;signature?:boolean;favorites:CameraId[];favoriteFilms?:Stock[];exposure:number;temperature:number;timer:number;format?:CaptureFormat};
export const defaultCameraPreferences:CameraPreferences={profile:'field',format:'9:16',favorites:[],exposure:0,temperature:0,timer:0};

/** With per-shot variation the seed comes from each photo, otherwise every shot matches the viewfinder. */
export function captureOptions(prefs:CameraPreferences,seed:number):CaptureOptions{
 const {film,push,halation,fish,flashTone,profile,signature,exposure,temperature,format,stampStyle,dateStamp,surprise,vary,grain}=prefs;
 const light=visibleLight(effectOptics(prefs).light);
 return {...(prefs.effect?{effect:prefs.effect}:{}),...(grain===undefined?{}:{grain}),...(light?{light}:{}),...(push?{push}:{}),...(halation===undefined?{}:{halation}),film,fish,flashTone,profile,signature,exposure,temperature,crop:format,seed:vary?undefined:seed,stampStyle,dateStamp,surprise,vary};
}

export function decodeCameraPreferences(value:unknown):CameraPreferences{
 // Pending negatives keep the settings in effect at capture time.
 const {roll:_roll,flashTone:_flashTone,...prefs}=decodeShotPreferences(value);
 const surprise=!!(prefs.surprise||prefs.vary);
 return {...prefs,drive:oneOf(burstModes,prefs.drive,'Una foto'),keepOriginal:false,exposure:0,temperature:0,surprise,vary:surprise};
}

// Undeveloped rolls retain the two independent choices made at capture time.
export function decodeShotPreferences(value:unknown):CameraPreferences{
 if(!isObject(value))return defaultCameraPreferences;
 const favorites:unknown[]=Array.isArray(value.favoriteFilms)?value.favoriteFilms:[];
 const id=(item:unknown)=>cameras.find(camera=>camera.id===item)?.id;
 return {
  ...optics(value),...decodeViewfinderLook(value),fast:value.fast===true,grid:value.grid===true,level:value.level===true,drive:oneOf(drives,value.drive,'Una foto'),
  roll:isObject(value.roll)&&typeof value.roll.id==='string'&&value.roll.id.startsWith('roll-')&&(value.roll.size===24||value.roll.size===36)
   ?{id:value.roll.id,size:value.roll.size,used:Math.floor(bounded(value.roll.used,0,value.roll.size,0)),deferred:value.roll.deferred===true}:undefined,
  stampStyle:isObject(value.stampStyle)?{
   font:oneOf(fonts,value.stampStyle.font,'Inter'),ink:oneOf(inks,value.stampStyle.ink,'Classic'),format:oneOf(dates,value.stampStyle.format,dates[0]),
  }:undefined,
  guideOff:value.guideOff===true,
  dateStamp:value.dateStamp===true,surprise:value.surprise===true,vary:value.vary===true,
  keepOriginal:value.keepOriginal===true,keepDeveloped:value.keepDeveloped===true,
  signature:value.signature===true,
  profile:id(value.profile)??defaultCameraPreferences.profile,
  ...(favorites.length?{favoriteFilms:stocks.filter(film=>favorites.includes(film))}:{}),
  favorites:Array.isArray(value.favorites)?value.favorites.flatMap((item:unknown)=>id(item)??[]):[],
  exposure:bounded(value.exposure,-50,50,0),
  temperature:bounded(value.temperature,-50,50,0),
  timer:timers.find(timer=>timer===value.timer)??0,
  format:isCaptureFormat(value.format)?value.format:undefined,
 };
}
