import {layerLimit,type EffectId,type EffectLayer} from '../layers/layers';
import {filmPush,stockGrain,stockHalation,type FilmId} from './stocks';

export type LoadedFilm={film:FilmId;push?:number;/** Replaces the glow that comes with the film. */halation?:number};
type StockLayer={type:EffectId;amount:number;film?:FilmId};

/** Light bounces inside the film before it is developed, so the glow goes under the film and takes its colors. */
export function stockLayers({film,push=0,halation=stockHalation(film)}:LoadedFilm):StockLayer[]{
 return [...(halation>0?[{type:'film-halation' as const,amount:halation}]:[]),{type:'film-stock',film,amount:filmPush(film,push)}];
}

/** The film with its glow and grain, for photos that were not taken with it. */
export function filmForPhoto(film:FilmId,id:()=>string):EffectLayer[]{
 return [...stockLayers({film}),{type:'organic-grain' as const,amount:stockGrain(film)}].map(layer=>({...layer,id:id(),intensity:100,enabled:true}));
}

/** Changes a film that is already in a photo. The glow and the grain around it follow unless the user adjusted them. */
export function changeFilm(layers:readonly EffectLayer[],target:string,next:{film?:FilmId;push?:number},id:()=>string):EffectLayer[]{
 const at=layers.findIndex(layer=>layer.id===target),current=layers[at];
 if(!current?.film)return [...layers];
 const film=next.film??current.film,push=filmPush(film,next.push??current.amount);
 const result=[...layers];
 result[at]={...current,film,amount:push};
 const grain=result[at+1];
 if(grain?.type==='organic-grain'&&grain.amount===stockGrain(current.film,current.amount))result[at+1]={...grain,amount:stockGrain(film,push)};
 if(film===current.film)return result;
 const own=stockHalation(current.film),glow=stockHalation(film),below=result[at-1];
 if(below?.type==='film-halation'){
  if(own>0&&below.amount===own)result.splice(at-1,1,...(glow>0?[{...below,amount:glow}]:[]));
 }else if(glow>0&&result.length<layerLimit)result.splice(at,0,{id:id(),type:'film-halation',amount:glow,intensity:100,enabled:true});
 return result;
}
