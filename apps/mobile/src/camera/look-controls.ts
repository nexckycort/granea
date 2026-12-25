import {bounded,finite,isObject,oneOf} from '../lib/validate';
import {lightKinds,type CameraLight,type LightKind,type ViewfinderLook} from './viewfinder-look';

export const rulerControls=['exposure','grain','light'] as const;
export type RulerControl=typeof rulerControls[number];
/** `jumps` counts the values set without the ruler, which has to move to them. */
export type OpenControl={kind:'menu'}|{kind:'ruler';control:RulerControl;jumps:number};
export const menu:OpenControl={kind:'menu'};
export const openRuler=(control:RulerControl):OpenControl=>({kind:'ruler',control,jumps:0});
export const jump=(open:OpenControl):OpenControl=>open.kind==='ruler'?{...open,jumps:open.jumps+1}:open;

export const rulers:Record<RulerControl,{label:string;min:number;max:number;step:number}>={
 exposure:{label:'Exposición',min:-50,max:50,step:2},
 grain:{label:'Grano',min:0,max:100,step:2},
 light:{label:'Luz',min:0,max:100,step:2},
};

export const timers=[0,3,10] as const;
export const nextTimer=(timer:number)=>timers[(timers.findIndex(item=>item===timer)+1)%timers.length]??0;

export const noLight='Sin luz';
/** Translation keys. */
export const lightLabels:Record<LightKind,string>={
 'warm-veil':'Velo cálido','soft-burn':'Quemado suave','orange-glow':'Resplandor naranja',
 'faceted-glass':'Cristal facetado',prism:'Prisma','edge-leak':'Fuga en el borde',
};
const firstLight:CameraLight={kind:'warm-veil',amount:0,variant:0};
const firstAmount=50,variants=10_000;

export const withLightAmount=(light:CameraLight|undefined,amount:number):CameraLight=>({...(light??firstLight),amount});
/** A light that is off comes on, so the choice is visible. Without a kind the light goes off and is remembered. */
export function withLightKind(light:CameraLight|undefined,kind:LightKind|undefined):CameraLight{
 const current=light??firstLight;
 return kind?{...current,kind,amount:current.amount||firstAmount}:{...current,amount:0};
}
/** The next placement, because a random one could repeat the current one and seem to do nothing. */
export function varyLight(light:CameraLight|undefined):CameraLight{
 const current=light??firstLight;
 return {...current,amount:current.amount||firstAmount,variant:(current.variant+1)%variants};
}
/** Preferences remember a light at zero. Photos and the live filter only receive one that shows. */
export const visibleLight=(light:CameraLight|undefined)=>light&&light.amount>0?light:undefined;

function decodeLight(value:unknown):CameraLight|undefined{
 if(!isObject(value)||!lightKinds.some(kind=>kind===value.kind))return;
 const {x,y}=value;
 return {
  kind:oneOf(lightKinds,value.kind,firstLight.kind),
  amount:bounded(value.amount,0,100,0),
  variant:Math.floor(bounded(value.variant,0,variants-1,0)),
  ...(finite(x)&&finite(y)?{x:bounded(x,0,1,0),y:bounded(y,0,1,0)}:{}),
 };
}
export function decodeViewfinderLook(value:Record<string,unknown>):ViewfinderLook{
 const light=decodeLight(value.light);
 return {...(finite(value.grain)?{grain:bounded(value.grain,0,100,0)}:{}),...(light?{light}:{})};
}
