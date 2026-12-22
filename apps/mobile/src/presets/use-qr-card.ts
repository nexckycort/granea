import {useEffect,useMemo,useState} from 'react';
import type {Recipe} from '../editor/model';
import {useTranslation} from '../i18n/language-provider';
import {assetFile} from '../lib/asset-file';
import {images} from '../lib/images';
import {decodePresetQr,encodePresetQr,recipeAuthor} from './preset-qr';
import {drawQrCard,renderComparison,type Comparison} from './qr-card';

// Replaced renders stay in the cache, where clearStaleCache removes them a day later.
const typingDelay=350;
const message=(error:unknown)=>error instanceof Error?error.message:String(error);
type Encoded={code:string;recipe:Recipe;error?:undefined}|{error:string};

function encode(recipe:Recipe,author:string):Encoded{
 try{
  const code=encodePresetQr(recipe,author);
  // Drawing from the decoded preset shows exactly what the receiver will get.
  return {code,recipe:decodePresetQr(code)};
 }catch(error){return {error:message(error)};}
}

/** Keeps a shareable card up to date with the chosen photo and author. `uri` is only set while it matches both. */
export function useQrCard(recipe:Recipe,author:string,photo:string|undefined){
 const t=useTranslation();
 const encoded=useMemo(()=>encode(recipe,author),[recipe,author]);
 const [comparison,setComparison]=useState<Comparison>();
 const [card,setCard]=useState<{encoded:Encoded;comparison:Comparison;uri:string}>();
 const [error,setError]=useState<string>();

 useEffect(()=>{
  const controller=new AbortController();
  void (async()=>{
   const look=encode(recipe,'');
   if(look.error!==undefined)return;
   try{
    const next=await renderComparison(photo??(await assetFile(images.portrait)).uri,look.recipe,controller.signal);
    if(!controller.signal.aborted){setError(undefined);setComparison(next);}
   }catch(reason){if(!controller.signal.aborted)setError(message(reason));}
  })();
  return()=>controller.abort();
 },[recipe,photo]);

 useEffect(()=>{
  if(!comparison||encoded.error!==undefined)return;
  let active=true;
  const timer=setTimeout(()=>{
   const name=recipeAuthor(encoded.recipe);
   drawQrCard(encoded.code,comparison,{
    name:encoded.recipe.name,author:name?t('Por {author}',{author:name}):'',before:t('Antes'),after:t('Después'),
   }).then(uri=>{
    if(active)setCard({encoded,comparison,uri});
   },(reason:unknown)=>{if(active)setError(message(reason));});
  },typingDelay);
  return()=>{active=false;clearTimeout(timer);};
 },[encoded,comparison,t]);

 return {preview:card?.uri,uri:card?.encoded===encoded&&card.comparison===comparison?card.uri:undefined,error:encoded.error??error};
}
