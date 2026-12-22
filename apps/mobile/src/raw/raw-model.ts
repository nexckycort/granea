import {bounded,finite,isObject,text} from '../lib/validate';

export type Balance={temperature:number;tint:number};
/** Without a balance the photo keeps the one the camera recorded. */
export type RawSettings={exposure:number;balance?:Balance};
/** A photo's private RAW file, and the settings its current pixels were developed with. */
export type Negative={file:string;name:string;settings:RawSettings};

export const cameraSettings:RawSettings={exposure:0};
export const exposureLimit=3;
export const tintLimit=150;
const version=1;

/** Names are joined to a folder, so anything that could leave it is rejected. */
const safeFile=/^[\w-]+\.[a-z0-9]{1,8}$/;

function decodeSettings(value:unknown):RawSettings{
 if(!isObject(value))return cameraSettings;
 const exposure=bounded(value.exposure,-exposureLimit,exposureLimit,0);
 const {balance}=value;
 if(!isObject(balance)||!finite(balance.temperature))return {exposure};
 return {exposure,balance:{temperature:bounded(balance.temperature,1500,50000,5500),tint:bounded(balance.tint,-tintLimit,tintLimit,0)}};
}

export const encodeNegative=(negative:Negative)=>JSON.stringify({version,...negative});
/** Returns null for anything this build cannot read, including records from newer versions. */
export function decodeNegative(raw:string):Negative|null{
 let value:unknown;
 try{value=JSON.parse(raw);}catch{return null;}
 if(!isObject(value)||value.version!==version||typeof value.file!=='string'||!safeFile.test(value.file))return null;
 return {file:value.file,name:text(value.name,200,'RAW'),settings:decodeSettings(value.settings)};
}

export function sameSettings(a:RawSettings,b:RawSettings){
 return a.exposure===b.exposure&&a.balance?.temperature===b.balance?.temperature&&a.balance?.tint===b.balance?.tint;
}

/**
 * Identifies a photo's pixels by the name `importOne` gives its original, which is the photo id. Versions
 * share that file, so they share the negative without a record of their own.
 */
export function negativeKey(photo:{uri:string}){
 return photo.uri.match(/\/([\w-]+)\.[a-z0-9]+$/i)?.[1];
}

export function rawExtension(name:string){
 return name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase()??'raw';
}

/** Equal steps on this scale look equally different, which is not true of kelvin. */
const warmest=1e6/2000,coolest=1e6/12000;
export const temperatureToSlider=(kelvin:number)=>Math.min(100,Math.max(0,(warmest-1e6/kelvin)/(warmest-coolest)*100));
export const sliderToTemperature=(position:number)=>Math.round(1e6/(warmest-position/100*(warmest-coolest))/10)*10;

type Stored={name:string;lastModified:number|null};
type Link=Stored&{negative:Negative|null};
const hour=60*60*1000;
/**
 * Picks the records and RAW files that no photo uses. Recent files may belong to an import in progress.
 * Nothing is picked when the library is empty or misses more photos than it has, because that points to
 * lost records. A record that cannot be read could name any file, so it keeps all of them.
 */
export function unusedNegatives(photos:readonly {uri:string}[],links:readonly Link[],files:readonly Stored[],now:number){
 const nothing={links:[] as string[],files:[] as string[]};
 if(!photos.length)return nothing;
 const old=({lastModified}:Stored)=>(lastModified??now)<=now-hour;
 const keys=new Set(photos.map(photo=>negativeKey(photo)+'.json'));
 const unused=links.filter(link=>!keys.has(link.name)&&old(link));
 if(unused.length>photos.length)return nothing;
 const removed=new Set(unused.filter(link=>link.negative).map(link=>link.name));
 const kept=links.filter(link=>!removed.has(link.name));
 if(kept.some(link=>!link.negative))return {links:[...removed],files:[]};
 const used=new Set(kept.map(link=>link.negative?.file));
 return {links:[...removed],files:files.filter(file=>!used.has(file.name)&&old(file)).map(file=>file.name)};
}

/** Runs one job at a time and skips to the newest value, so a moving slider never builds a backlog. */
export function latestOnly<T>(run:(value:T)=>Promise<void>){
 let next:{value:T}|null=null,running=false;
 async function drain(){
  running=true;
  while(next){
   const {value}=next;
   next=null;
   await run(value);
  }
  running=false;
 }
 return {
  push(value:T){next={value};if(!running)void drain();},
  stop(){next=null;},
 };
}
