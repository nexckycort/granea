import {filmIds,filmPush,isFilmId,type FilmId} from '../film/stocks';
import type {LoadedFilm} from '../film/stock-layers';
import type {EffectId} from '../layers/layers';
import {bounded,finite,oneOf} from '../lib/validate';

/** The first stocks are recipes of simple layers, which saved photos and preferences still name. */
const classicStocks=['Original','Sol 100','Cine 800','Plata 320','Digi 2003','Digi 2007'] as const;
export type Stock=typeof classicStocks[number]|FilmId;
export const stocks:readonly Stock[]=[...classicStocks,...filmIds];
export const flashes=['Natural','Flash cálido','Flash vintage'] as const;
export const burstModes=['Una foto','Ráfaga ×5','Ráfaga ×10','Ráfaga ×20'] as const;
export const drives=[...burstModes,'Ráfaga ×3','Ráfaga ×6','Movimiento ×2','Medio fotograma ×2'] as const;
/** `push` and `halation` belong to the simulated films. Without `halation`, the film keeps its own glow. */
export type Optics={film?:Stock;push?:number;halation?:number;flashTone?:typeof flashes[number];fish?:boolean};
/** Photos on a deferred roll stay out of the library until the roll is developed. */
export type Roll={id:string;size:24|36;used:number;deferred?:boolean};
export type Gear=Optics&{grid?:boolean;level?:boolean;guideOff?:boolean;drive?:typeof drives[number];roll?:Roll;keepOriginal?:boolean;keepDeveloped?:boolean};
export function optics(v:Record<string,unknown>):Optics{
 const film=oneOf(stocks,v.film,'Original');
 const flashTone=oneOf(flashes,v.flashTone,'Natural');
 const push=isFilmId(film)?filmPush(film,v.push):0;
 return {...(film!=='Original'?{film}:{}),...(push?{push}:{}),...(finite(v.halation)?{halation:bounded(v.halation,0,100,0)}:{}),...(flashTone!=='Natural'?{flashTone}:{}),...(v.fish===true?{fish:true}:{})};
}
export type Recipe=readonly (readonly [EffectId,number])[];
const emulsions:Record<typeof classicStocks[number],Recipe>={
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
 const film=look.film??'Original';
 return [...(isFilmId(film)?[]:emulsions[film]),...tones[look.flashTone??'Natural'],...(look.fish?[['fisheye',65] as const]:[])];
}
/** Another film starts with its normal development and its own glow. */
export const loadFilm=(film:Stock):Pick<Optics,'film'|'push'|'halation'>=>({film,push:undefined,halation:undefined});
export function filmName({film='Original',push}:Optics,t:(name:string)=>string){
 return t(film)+(isFilmId(film)&&push?` ${push>0?'+':'−'}${Math.abs(push)}`:'');
}
/** The film a camera holds, when it is one of the simulated ones. */
export function loadedFilm({film,push,halation}:Optics):LoadedFilm|undefined{
 return isFilmId(film)?{film,push,...(halation===undefined?{}:{halation})}:undefined;
}
export function nextDrive(drive:Gear['drive']='Una foto'){
 const index=burstModes.findIndex(mode=>mode===drive);
 return burstModes[index+1]??burstModes[0];
}

const counts:Record<typeof drives[number],number>={
 'Una foto':1,'Ráfaga ×5':5,'Ráfaga ×10':10,'Ráfaga ×20':20,
 'Ráfaga ×3':3,'Ráfaga ×6':6,'Movimiento ×2':2,'Medio fotograma ×2':2,
};
export function shots(gear:Gear){
 const count=counts[gear.drive??'Una foto'];
 return gear.roll&&gear.roll.size-gear.roll.used<count?0:count;
}
