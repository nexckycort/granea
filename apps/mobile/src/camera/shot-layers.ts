import {decodeEffect} from './camera-effect';
import {decodeLight,lightId,type LightSettings} from '../layers/layer-lights';
import type {EffectId} from '../layers/layers';
import {filmKind} from '../frames/film-geometry';
import {bounded,finite,isObject} from '../lib/validate';
import {stockLayers,type LoadedFilm} from '../film/stock-layers';
import {stockGrain,type FilmId} from '../film/stocks';
import type {Recipe} from './film';
import {lightKinds,type ViewfinderLook} from './viewfinder-look';

const framing=new Set<EffectId>(['film-frame','instant-frame','frame-35','frame-120','frame-slide','frame-ccd','film-135','film-120','film-4x5','fisheye']);
type ShotLayer={type:EffectId;amount:number;film?:FilmId}&LightSettings;

/** Color, dust and fading happen to the photo. The film around it stays clean, and only the lens bends it. */
function withFilmLast(recipe:Recipe):Recipe{
 const holders=recipe.filter(([type])=>filmKind(type));
 if(!holders.length)return recipe;
 const rest=recipe.filter(([type])=>!filmKind(type));
 const lens=rest.findIndex(([type])=>type==='fisheye');
 return lens<0?[...rest,...holders]:[...rest.slice(0,lens),...holders,...rest.slice(lens)];
}

/**
 * The film recipes say `grain`, which saved edits still draw with the old noise. New photos get the organic one.
 * A light enters through the lens, before the film gives it its color and grain.
 * A simulated film brings its own grain, which takes the place of the grain of the camera, and leaves frames clean.
 */
export function shotLayers(recipe:Recipe,{grain,light}:ViewfinderLook,uneven:number,loaded?:LoadedFilm,filter?:FilmId):ShotLayer[]{
 const film=loaded?simulated(recipe,loaded,grain===undefined?uneven:undefined,filter):withFilmLast(recipe).flatMap(([type,amount]):ShotLayer[]=>{
  if(type!=='grain')return [{type,amount}];
  return grain===undefined?[{type:'organic-grain',amount:amount+uneven}]:[];
 });
 if(grain){
  // Frames stay clean, and the lens bends the finished photo.
  const index=film.findIndex(layer=>framing.has(layer.type));
  film.splice(index<0?film.length:index,0,{type:'organic-grain',amount:bounded(grain,0,100,0)});
 }
 if(!light||light.amount<=0)return film;
 const {kind,variant,x,y}=light;
 return [{type:lightId(kind),amount:bounded(light.amount,0,100,0),variant,...(x===undefined||y===undefined?{}:{x,y})},...film];
}

/** The camera and the flash shape the light, the film records it, and frames and the lens go over the finished photo. */
function simulated(recipe:Recipe,loaded:LoadedFilm,uneven:number|undefined,filter?:FilmId):ShotLayer[]{
 const layers=withFilmLast(recipe).flatMap(([type,amount])=>type==='grain'?[]:[{type,amount}]);
 return [...layers.filter(layer=>!framing.has(layer.type)),...stockLayers(loaded),
  ...(filter?[{type:'film-stock' as const,film:filter,amount:0}]:[]),
  ...(uneven===undefined?[]:[{type:'organic-grain' as const,amount:bounded(stockGrain(loaded.film,loaded.push)+uneven,0,100,0)}]),
  ...layers.filter(layer=>framing.has(layer.type))];
}

/** Reads the grain and the light of a stored look. Photos from before they existed have neither. */
export function decodeViewfinderLook({grain,light,effect:raw}:Record<string,unknown>):ViewfinderLook{
 const kind=isObject(light)?lightKinds.find(item=>item===light.kind):undefined;
 const effect=decodeEffect(raw);
 return {
  ...(effect?{effect}:{}),
  ...(finite(grain)?{grain:bounded(grain,0,100,0)}:{}),
  ...(isObject(light)&&kind?{light:{variant:0,...decodeLight(light),kind,amount:bounded(light.amount,0,100,0)}}:{}),
 };
}
