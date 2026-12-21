import {bounded,isObject} from '../lib/validate';

export const makeupParts=['lips','blush','contour','highlight','brows','shadow','liner'] as const;
export type MakeupPart=typeof makeupParts[number];
export type MakeupTone={color:string;amount:number};
/**
 * Makeup settings are part of the look: they travel with copied edits and presets. The face they are
 * drawn on belongs to each photo and is stored on the photo, not here.
 */
export type Makeup={look?:string;strength:number}&Partial<Record<MakeupPart,MakeupTone>>;

export const makeupPartNames:Record<MakeupPart,string>={lips:'Labial',blush:'Rubor',contour:'Contorno',highlight:'Iluminador',brows:'Cejas',shadow:'Sombra de ojos',liner:'Delineador'};

export const makeupPalettes:Record<MakeupPart,readonly string[]>={
 lips:['#B8323F','#C9506B','#D8705F','#A8483C','#8C2740','#C77A72','#7A2E3A','#E08A8F'],
 blush:['#E88A92','#F0A183','#E57F6C','#D9818F','#C96F7A','#F2A6A0'],
 contour:['#8A6248','#7A5544','#9C7257','#6B4A3C'],
 highlight:['#FFF2DC','#FFE6D0','#F6E7F0','#FFF8EE'],
 brows:['#4A3426','#33261F','#6B4A32','#8A6A4A','#2A2624'],
 shadow:['#B58A7A','#8C6A5A','#C99AA6','#6B4F5E','#9A7B4F','#4A4A5E'],
 liner:['#16120F','#3A2618','#1E2440'],
};

export type MakeupLook={id:string;name:string;parts:Partial<Record<MakeupPart,MakeupTone>>};
export const makeupLooks:readonly MakeupLook[]=[
 {id:'natural',name:'Natural',parts:{lips:{color:'#C77A72',amount:45},blush:{color:'#F2A6A0',amount:35},highlight:{color:'#FFF8EE',amount:25}}},
 {id:'rosa',name:'Rosa suave',parts:{lips:{color:'#C9506B',amount:60},blush:{color:'#E88A92',amount:55},highlight:{color:'#F6E7F0',amount:30}}},
 {id:'durazno',name:'Durazno',parts:{lips:{color:'#D8705F',amount:55},blush:{color:'#F0A183',amount:60},contour:{color:'#9C7257',amount:20},highlight:{color:'#FFE6D0',amount:35},shadow:{color:'#B58A7A',amount:35}}},
 {id:'coral',name:'Coral',parts:{lips:{color:'#D8705F',amount:75},blush:{color:'#E57F6C',amount:50},contour:{color:'#8A6248',amount:25},highlight:{color:'#FFF2DC',amount:30}}},
 {id:'terracota',name:'Terracota',parts:{lips:{color:'#A8483C',amount:70},blush:{color:'#E57F6C',amount:40},contour:{color:'#7A5544',amount:45},highlight:{color:'#FFF2DC',amount:40},brows:{color:'#4A3426',amount:35},shadow:{color:'#9A7B4F',amount:50}}},
 {id:'frambuesa',name:'Frambuesa',parts:{lips:{color:'#8C2740',amount:80},blush:{color:'#D9818F',amount:45},contour:{color:'#7A5544',amount:30},highlight:{color:'#F6E7F0',amount:35},shadow:{color:'#C99AA6',amount:50},liner:{color:'#3A2618',amount:50}}},
 {id:'noche',name:'Noche',parts:{lips:{color:'#B8323F',amount:90},blush:{color:'#C96F7A',amount:40},contour:{color:'#6B4A3C',amount:55},highlight:{color:'#FFF8EE',amount:50},brows:{color:'#33261F',amount:45},shadow:{color:'#6B4F5E',amount:65},liner:{color:'#16120F',amount:80}}},
];

export const defaultMakeupStrength=70;
const colorPattern=/^#[0-9a-f]{6}$/i;

export function applyMakeupLook(current:Makeup|undefined,look:MakeupLook):Makeup{
 return {look:look.id,strength:current?.strength||defaultMakeupStrength,...look.parts};
}

/** Changing one part by hand leaves the full-face look, so the look is no longer shown as selected. */
export function setMakeupPart(current:Makeup|undefined,part:MakeupPart,tone:MakeupTone):Makeup{
 const {look:_look,...rest}=current??{strength:100};
 return {...rest,strength:rest.strength||100,[part]:tone};
}

export function makeupActive(makeup:Makeup|undefined):makeup is Makeup{
 return !!makeup&&makeup.strength>0&&makeupParts.some(part=>(makeup[part]?.amount??0)>0);
}

export function scaleMakeup(makeup:Makeup|undefined,scale:number):Makeup|undefined{
 return makeup&&{...makeup,strength:makeup.strength*scale};
}

export function validateMakeup(value:unknown):Makeup|undefined{
 if(!isObject(value))return;
 const makeup:Makeup={strength:bounded(value.strength,0,100,defaultMakeupStrength)};
 const look=makeupLooks.find(item=>item.id===value.look);
 if(look)makeup.look=look.id;
 for(const part of makeupParts){
  const tone=value[part];
  if(!isObject(tone)||typeof tone.color!=='string'||!colorPattern.test(tone.color))continue;
  makeup[part]={color:tone.color.toUpperCase(),amount:bounded(tone.amount,0,100,0)};
 }
 return makeupParts.some(part=>makeup[part])?makeup:undefined;
}

export function colorChannels(hex:string):[number,number,number]{
 const value=Number.parseInt(hex.slice(1),16);
 return [(value>>16&255)/255,(value>>8&255)/255,(value&255)/255];
}
