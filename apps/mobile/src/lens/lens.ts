import {bounded,finite,isObject} from '../lib/validate';

/**
 * Settings of the lens blur. They belong to the edit and say nothing about one photo except `focus`, so copied edits
 * and presets carry the lens and each photo brings its own depth, see `depth.ts`.
 */
export type Lens={
 /** f-number. */
 aperture:number;
 /** Touched place on the uncropped photo, 0 to 1. Without one the lens focuses on what the photo is about. */
 focus?:{x:number;y:number};
 blades:number;
 /** 0 to 100, like the settings below. 0 is a polygon and 100 a circle. */
 roundness:number;
 catEye:number;
 swirl:number;
 glow:number;
 /** -100 to 100. Where a disc of light is brighter: in the middle or at its edge. */
 rim:number;
};
export type Look=Omit<Lens,'aperture'|'focus'>;

/** Third stops, from the smallest blur to the largest. */
export const stops=[16,14,13,11,10,9,8,7.1,6.3,5.6,5,4.5,4,3.5,3.2,2.8,2.5,2.2,2,1.8,1.6,1.4,1.2] as const;
export const apertureLabel=(value:number)=>'f/'+(value<10?value.toFixed(1).replace('.0',''):value.toFixed(0));
export const stopIndex=(aperture:number)=>stops.reduce((best,stop,index)=>
 Math.abs(Math.log(stop/aperture))<Math.abs(Math.log(stops[best]/aperture))?index:best,0);

export const bladeRange=[5,11] as const;
const widest=1.2,narrowest=64;

/** Edits store the numbers, not the name, so a character can change without changing saved photos. */
export const characters=[
 {name:'Nítido',look:{blades:9,roundness:100,catEye:20,swirl:0,glow:0,rim:0}},
 {name:'Crema',look:{blades:9,roundness:100,catEye:35,swirl:0,glow:15,rim:-70}},
 {name:'Burbuja',look:{blades:9,roundness:100,catEye:25,swirl:0,glow:20,rim:80}},
 {name:'Remolino',look:{blades:9,roundness:90,catEye:85,swirl:80,glow:10,rim:15}},
 {name:'Hexágono',look:{blades:6,roundness:0,catEye:15,swirl:0,glow:0,rim:10}},
 {name:'Velo',look:{blades:8,roundness:80,catEye:30,swirl:0,glow:75,rim:-30}},
] as const satisfies readonly {name:string;look:Look}[];
export type CharacterName=typeof characters[number]['name'];

export const newLens=():Lens=>({aperture:2,...characters[0].look});
export const characterOf=(lens:Lens)=>characters.find(({look})=>
 (Object.keys(look) as (keyof Look)[]).every(key=>look[key]===lens[key]))?.name;

export function decodeLens(value:unknown):Lens|undefined{
 if(!isObject(value)||!finite(value.aperture))return;
 const base=characters[0].look,{focus}=value;
 return {
  aperture:bounded(value.aperture,widest,narrowest,2),
  ...(isObject(focus)&&finite(focus.x)&&finite(focus.y)?{focus:{x:bounded(focus.x,0,1,.5),y:bounded(focus.y,0,1,.5)}}:{}),
  blades:Math.round(bounded(value.blades,...bladeRange,base.blades)),
  roundness:bounded(value.roundness,0,100,base.roundness),
  catEye:bounded(value.catEye,0,100,base.catEye),
  swirl:bounded(value.swirl,0,100,base.swirl),
  glow:bounded(value.glow,0,100,base.glow),
  rim:bounded(value.rim,-100,100,base.rim),
 };
}

/** A weaker preset closes the aperture, which shrinks every disc by the same share. */
export function scaleLens(lens:Lens|undefined,scale:number):Lens|undefined{
 if(!lens||scale<=0)return;
 return {...lens,aperture:Math.min(narrowest,lens.aperture/scale),glow:lens.glow*scale};
}

/** The lens without the place it was focused on, which is a place of one photo. */
export function looseLens({focus:_focus,...lens}:Lens):Lens{return lens;}

/** Copied lenses keep the focus the target already had. */
export function lensOnto(copied:Lens|undefined,current:Lens|undefined):Lens|undefined{
 return copied&&{...looseLens(copied),...(current?.focus?{focus:current.focus}:{})};
}

/** The blur needs the depth of one photo, and a composition has two. */
export const lensActive=(edit:{lens?:Lens;composition?:unknown}):edit is {lens:Lens}=>!!edit.lens&&!edit.composition;
