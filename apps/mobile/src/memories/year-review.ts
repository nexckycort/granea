import type {Photo} from '../editor/model';
import {captureDate} from '../library/capture-date';
import type {Category,Memory} from './groups';

/** The cover may repeat one of the picks, like the cover of a magazine. Both can be empty once the user removes photos. */
export type Selection={cover?:string;picks:readonly string[]};
export type YearPage=
 |{kind:'cover';photo?:Photo}
 |{kind:'month';month:number;photos:Photo[];total:number;part:number;parts:number}
 |{kind:'closing'};

/** Every pick is an original decoded on export, so the set stays small however large the library is. */
export const maxPicks=36;
export const photosPerPage=4;

const monthOf=(photo:Photo)=>new Date(captureDate(photo)).getMonth();
const byDate=(a:Photo,b:Photo)=>captureDate(a)-captureDate(b)||(a.id<b.id?-1:a.id>b.id?1:0);
/** Favorites first, then photos somebody spent time on. */
const tier=(photo:Photo)=>photo.favorite?0:photo.history.length>1?1:2;
const lastEdit=(photo:Photo)=>photo.history.at(-1)?.time??0;

/** The current year has barely started in January and February, when people look back at the previous one. */
export function yearToReview(years:readonly string[],now:Date){
 const previous=String(now.getFullYear()-1);
 return now.getMonth()<2&&years.includes(previous)?previous:years[0];
}

/**
 * The year the shortcut of “Por mes” opens and “Tu año” starts on, read from the groups already on screen.
 * Months and years come in the same order and leave out the same photos, so neither needs another pass over the library.
 */
export function suggestedYear(groups:readonly Memory[],category:Category,now:Date){
 if(category==='Tu año')return yearToReview(groups.map(group=>group.id),now);
 if(category!=='Por mes')return undefined;
 const years:string[]=[];
 for(const {id} of groups){
  const year=id.slice(0,id.lastIndexOf('-'));
  if(years.at(-1)!==year)years.push(year);
 }
 return yearToReview(years,now);
}

export function monthCounts(photos:readonly Photo[]){
 const counts=Array.from({length:12},()=>0);
 for(const photo of photos)counts[monthOf(photo)]!++;
 return counts;
}

/** Versions share their original. Only the best one of each competes for a place. */
function distinct(photos:readonly Photo[]){
 const best=new Map<string,Photo>();
 for(const photo of [...photos].sort(byDate)){
  const other=best.get(photo.uri);
  if(!other||tier(photo)<tier(other)||tier(photo)===tier(other)&&lastEdit(photo)>lastEdit(other))best.set(photo.uri,photo);
 }
 return [...best.values()].sort(byDate);
}

/** Takes photos at even steps, so one busy afternoon does not fill the month. */
const spread=(photos:readonly Photo[],count:number)=>count>=photos.length?[...photos]
 :Array.from({length:count},(_,index)=>photos[Math.floor((index+.5)*photos.length/count)]!);

function best(photos:readonly Photo[],count:number){
 const picks:Photo[]=[];
 for(const wanted of [0,1,2])picks.push(...spread(photos.filter(photo=>tier(photo)===wanted),count-picks.length));
 return picks;
}

/** Same photos, same selection. Months share the places in turns, so quiet months are kept too. */
export function selectYear(photos:readonly Photo[]):Selection{
 const months=Array.from({length:12},():Photo[]=>[]);
 for(const photo of distinct(photos))months[monthOf(photo)]!.push(photo);
 const active=months.filter(month=>month.length);
 if(!active.length)return {picks:[]};
 const pages=Math.max(1,Math.min(3,Math.floor(12/active.length)));
 const places=active.map(()=>0);
 let left=maxPicks,open=true;
 while(left&&open){
  open=false;
  for(const [index,month] of active.entries()){
   if(!left||places[index]!>=Math.min(month.length,pages*photosPerPage))continue;
   places[index]!++;left--;open=true;
  }
 }
 const picks=active.flatMap((month,index)=>best(month,places[index]!));
 const top=Math.min(...picks.map(tier));
 const covers=picks.filter(photo=>tier(photo)===top).sort(byDate);
 return {cover:covers[Math.floor(covers.length/2)]!.id,picks:picks.sort(byDate).map(photo=>photo.id)};
}

export type Slot='cover'|'pick';
export function removePhoto(selection:Selection,slot:Slot,id:string):Selection{
 return slot==='cover'?{picks:selection.picks}:{...selection,picks:selection.picks.filter(pick=>pick!==id)};
}
export function swapPhoto(selection:Selection,slot:Slot,id:string,next:string):Selection{
 if(slot==='cover')return {...selection,cover:next};
 return selection.picks.includes(next)?selection:{...selection,picks:selection.picks.map(pick=>pick===id?next:pick)};
}

/** Photos that can take the place of another one. The cover can be any photo of the year, a pick stays in its month. */
export function replacements(photos:readonly Photo[],selection:Selection,slot:Slot,photo:Photo|undefined){
 const used=new Set(selection.picks);
 return photos.filter(item=>slot==='cover'?item.id!==selection.cover:!used.has(item.id)&&photo&&monthOf(item)===monthOf(photo)).sort(byDate);
}

/** Photos deleted since the selection was made are skipped, and a month without photos has no page. */
export function yearPages(photos:readonly Photo[],selection:Selection):YearPage[]{
 const byId=new Map(photos.map(photo=>[photo.id,photo]));
 const picks=selection.picks.flatMap(id=>byId.get(id)??[]).sort(byDate);
 const counts=monthCounts(photos);
 const pages:YearPage[]=[{kind:'cover',photo:selection.cover===undefined?undefined:byId.get(selection.cover)}];
 for(let month=0;month<12;month++){
  const own=picks.filter(photo=>monthOf(photo)===month);
  const parts=Math.ceil(own.length/photosPerPage);
  for(let part=0;part<parts;part++)
   pages.push({kind:'month',month,photos:own.slice(Math.round(part*own.length/parts),Math.round((part+1)*own.length/parts)),total:counts[month]!,part:part+1,parts});
 }
 pages.push({kind:'closing'});
 return pages;
}
