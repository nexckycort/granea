import {oneOf} from '../lib/validate';
import type {EffectId} from '../layers/layers';

export const stocks=['Original','Sol 100','Cine 800','Plata 320','Digi 2003','Digi 2007'] as const;
export const flashes=['Natural','Flash cálido','Flash vintage'] as const;
export const drives=['Una foto','Ráfaga ×3','Ráfaga ×6','Movimiento ×2','Medio fotograma ×2'] as const;
export type Optics={film?:typeof stocks[number];flashTone?:typeof flashes[number];fish?:boolean};
/** Photos on a deferred roll stay out of the library until the roll is developed. */
export type Roll={id:string;size:24|36;used:number;deferred?:boolean};
export type Gear=Optics&{grid?:boolean;level?:boolean;drive?:typeof drives[number];roll?:Roll;keepOriginal?:boolean;keepDeveloped?:boolean};
export function optics(v:Record<string,unknown>):Optics{
 const film=oneOf(stocks,v.film,'Original');
 const flashTone=oneOf(flashes,v.flashTone,'Natural');
 return {...(film!=='Original'?{film}:{}),...(flashTone!=='Natural'?{flashTone}:{}),...(v.fish===true?{fish:true}:{})};
}
export type Recipe=readonly (readonly [EffectId,number])[];
const emulsions:Record<typeof stocks[number],Recipe>={
 Original:[],
 'Sol 100':[['temperature',12],['vibrance',16],['grain',10]],
 'Cine 800':[['temperature',-18],['tint',12],['fade',9],['grain',38]],
 'Plata 320':[['monochrome',100],['contrast',19],['grain',28]],
 'Digi 2003':[['posterize',18],['contrast',24],['temperature',-12],['saturation',19]],
 'Digi 2007':[['vibrance',28],['highlights',17],['tint',-8],['blacks',-17]],
};
const tones:Record<typeof flashes[number],Recipe>={
 Natural:[],
 'Flash cálido':[['exposure',9],['temperature',22],['highlights',-10]],
 'Flash vintage':[['exposure',15],['contrast',20],['vignette',45],['fade',8]],
};
export function filmLayers(look:Optics):Recipe{
 return [...emulsions[look.film??'Original'],...tones[look.flashTone??'Natural'],...(look.fish?[['fisheye',65] as const]:[])];
}
export function shots(gear:Gear){
 const count=gear.drive==='Ráfaga ×6'?6:gear.drive==='Ráfaga ×3'?3:(gear.drive==='Movimiento ×2'||gear.drive==='Medio fotograma ×2')?2:1;
 return gear.roll&&gear.roll.size-gear.roll.used<count?0:count;
}
