import type {EffectLayer} from '../layers/layers';
import {bounded,isObject,oneOf} from '../lib/validate';
import {lightKinds,type ViewfinderLook} from './viewfinder-look';
import type {Optics} from './film';

export const effectNames=['Ninguno','Luces','Grano','Destellos','Resplandor','Polvo','Ojo de pez','Kira','Prisma'] as const;
export type EffectName=typeof effectNames[number];
export const shapes=['Cruz','Estrella','Diamante'] as const;
export type CameraEffect={name:EffectName;amount:number;size:number;count:number;angle:number;shape:typeof shapes[number];kind:typeof lightKinds[number];position:number};

export function initialEffect(name:EffectName):CameraEffect{
 return {name,amount:name==='Ojo de pez'?100:name==='Grano'?35:50,size:name==='Ojo de pez'?65:name==='Grano'?20:35,count:40,angle:0,shape:'Cruz',kind:'orange-glow',position:0};
}

export function decodeEffect(raw:unknown):CameraEffect|undefined{
 if(!isObject(raw))return;
 const name=effectNames.find(item=>item===raw.name);
 if(!name)return;
 const d=initialEffect(name);
 return {name,amount:bounded(raw.amount,0,100,d.amount),size:bounded(raw.size,1,100,d.size),count:bounded(raw.count,0,100,d.count),
  angle:bounded(raw.angle,-180,180,0),shape:oneOf(shapes,raw.shape,d.shape),kind:oneOf(lightKinds,raw.kind,d.kind),position:Math.round(bounded(raw.position,0,3,0))};
}

export function effectOptics<T extends ViewfinderLook&Optics>(look:T){
 const e=look.effect;
 if(!e)return look;
 return {...look,fish:false,grain:e.name==='Grano'?e.amount:undefined,
  halation:e.name==='Resplandor'?e.amount:undefined,
  light:e.name==='Luces'?{kind:e.kind,amount:e.amount,variant:e.position,x:look.light?.x,y:look.light?.y}:undefined};
}

export function applyEffect(layers:EffectLayer[],effect?:CameraEffect){
 if(!effect)return layers;
 const {name,size,angle,amount,count,shape}=effect;
 const extra={id:'camera-effect',enabled:true,intensity:100,amount,radius:size};
 switch(name){
  case 'Ninguno':case 'Luces':return layers;
  case 'Grano':case 'Resplandor':
   return layers.map(layer=>layer.type===(name==='Grano'?'organic-grain':'film-halation')?{...layer,radius:size}:layer);
  case 'Ojo de pez':layers.push({...extra,type:'round-lens'});break;
  case 'Prisma':layers.push({...extra,type:'prism',angle});break;
  case 'Polvo':layers.push({...extra,type:'camera-dust'});break;
  case 'Destellos':layers.push({...extra,type:'glints',amount:count,intensity:amount});break;
  case 'Kira':layers.push({...extra,type:shape==='Cruz'?'kira-cross':shape==='Estrella'?'kira-star':'kira-diamond'});break;
 }
 return layers;
}

/** Surface controls from cameras saved before the strip existed, without rewriting old shots. */
export function selectedEffect(look:ViewfinderLook&Optics){
 if(look.effect)return look.effect;
 if(look.fish)return initialEffect('Ojo de pez');
 if(look.light?.amount)return {...initialEffect('Luces'),amount:look.light.amount,kind:look.light.kind,position:look.light.variant%4};
 if(look.grain!==undefined)return {...initialEffect('Grano'),amount:look.grain,size:30};
 if(look.halation)return {...initialEffect('Resplandor'),amount:look.halation,size:30};
 return initialEffect('Ninguno');
}
