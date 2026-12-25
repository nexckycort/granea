import {bounded,finite} from '../lib/validate';

/**
 * Film simulations from GlassMeter by Glass Works (glass-works.ai), CC BY 4.0, adapted. See NOTICE.md in this folder.
 * Saved photos store only the id, so changing a released value changes them. The id is also the Spanish name.
 */
export type FilmStock={
 id:string;kind:'negative'|'slide'|'tungsten'|'mono';
 /** Rows of the channel crosstalk on encoded values. Black and white films have one row, applied in linear light. */
 mixer?:readonly number[];
 /** Curve positions and values from 0 to 255. One curve serves the three channels unless there are three. */
 knots?:readonly number[];curves:readonly (readonly number[])[];
 saturation?:number;contrast:number;
 toe:number;shoulder:number;slope:number;
 /** How many stops the film can be pulled and pushed in development. */
 pull:number;push:number;
 grain:number;
 /** Strength of the glow of films without an anti-halation layer. */
 halation?:number;
};

export const filmStocks=[
 {id:'Piel 400',kind:'negative',mixer:[.971,.029,0,.01,.98,.01,0,.02,.98],curves:[[15,74,133,194,246],[14,73,132,194,246],[15,72,131,192,246]],saturation:-.1,contrast:.1,toe:.04,shoulder:.08,slope:.9,pull:1,push:2,grain:.25},
 {id:'Bruma 400',kind:'negative',mixer:[.98,.02,0,0,.981,.019,0,.03,.97],curves:[[18,76,134,193,246],[19,78,136,195,247],[18,76,133,193,246]],saturation:-.14,contrast:.12,toe:.04,shoulder:.07,slope:.88,pull:2,push:1,grain:.25},
 {id:'Miel 200',kind:'negative',mixer:[.963,.037,0,0,1,0,0,.01,.99],curves:[[10,72,135,196,248],[9,70,132,194,246],[10,68,129,191,243]],saturation:.1,contrast:.15,toe:.025,shoulder:.12,slope:1,pull:1,push:1,grain:.34},
 {id:'Selva 400',kind:'negative',mixer:[1,0,0,0,.99,.01,0,.01,.99],curves:[[5,65,129,194,249],[5,68,132,197,250],[6,67,131,196,250]],saturation:.1,contrast:.2,toe:.025,shoulder:.08,slope:1,pull:1,push:1,grain:.25},
 {id:'Carnaval 100',kind:'negative',curves:[[3,65,129,194,250]],saturation:.22,contrast:.17,toe:.02,shoulder:.07,slope:1.05,pull:1,push:1,grain:.08},
 {id:'Ocaso 400',kind:'negative',mixer:[.99,.01,0,0,1,0,0,0,1],curves:[[11,71,131,193,245],[10,69,129,191,244],[11,67,126,189,243]],saturation:0,contrast:.15,toe:.03,shoulder:.09,slope:.95,pull:1,push:3,grain:.25,halation:35},
 {id:'Guacamaya 50',kind:'slide',curves:[[0,61,129,197,253]],saturation:.3,contrast:.24,toe:0,shoulder:.02,slope:1.15,pull:0,push:1,grain:.06},
 {id:'Rocío 100',kind:'slide',curves:[[2,62,128,195,252],[2,62,128,195,252],[3,63,128,194,251]],saturation:.12,contrast:.22,toe:.008,shoulder:.035,slope:1.05,pull:0,push:2,grain:.05},
 {id:'Neón 800',kind:'tungsten',mixer:[.96,.03,.01,0,1,.02,0,.02,1.02],curves:[[18,64,120,184,238],[16,71,131,194,246],[20,80,142,201,250]],saturation:-.05,contrast:.18,toe:.035,shoulder:.1,slope:.9,pull:1,push:2,grain:.3,halation:60},
 {id:'Carbón 400',kind:'mono',mixer:[.22,.37,.41],knots:[0,48,128,208,255],curves:[[0,40,134,212,250]],contrast:.21,toe:.015,shoulder:.005,slope:1,pull:1,push:3,grain:.24},
 {id:'Vela 3200',kind:'mono',mixer:[.19,.38,.43],knots:[0,48,128,208,255],curves:[[12,52,132,200,240]],contrast:.22,toe:.035,shoulder:.1,slope:.9,pull:3,push:3,grain:.6},
 {id:'Ceniza 100',kind:'mono',mixer:[.26,.46,.28],curves:[[2,62,129,196,251]],contrast:.19,toe:.01,shoulder:.005,slope:1.05,pull:1,push:1,grain:.04},
] as const satisfies readonly FilmStock[];

export type FilmId=typeof filmStocks[number]['id'];
export const filmIds:readonly FilmId[]=filmStocks.map(film=>film.id);
export const isFilmId=(value:unknown):value is FilmId=>filmIds.some(id=>id===value);
export const stockOf=(id:FilmId):FilmStock=>filmStocks.find(film=>film.id===id)??filmStocks[0];

/** Whole stops of development, positive when pushed. */
export const pushLimits={min:-2,max:3};
export function pushRange(id:FilmId){
 const {pull,push}=stockOf(id);
 return {min:Math.max(pushLimits.min,-pull)||0,max:Math.min(pushLimits.max,push)};
}
export function filmPush(id:FilmId,push:unknown){
 const {min,max}=pushRange(id);
 return finite(push)?Math.round(bounded(push,min,max,0))||0:0;
}

/** Amount of the organic grain layer. Pushing a film makes its grain coarser. */
export const stockGrain=(id:FilmId,push=0)=>Math.min(100,Math.round(stockOf(id).grain*85*1.3**push));
export const stockHalation=(id:FilmId)=>stockOf(id).halation??0;
