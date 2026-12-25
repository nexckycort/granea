import {defaults,type Album,type Edit,type Photo,type Recipe,type Settings} from '../editor/model';
import type {Library} from '../library/library-codec';
import {depthOf} from '../lens/depth';
import {sameValue} from './same';

export type Relation='kept'|'behind'|'diverged';
const contains=(photo:Photo,edit:Edit)=>sameValue(photo.edit,edit)||photo.history.some(step=>sameValue(step.edit,edit));

/**
 * Compares two records of the same picture through their histories. The device's copy is kept when the edit in
 * the backup is one of its steps, and it is behind when the backup continues from its current edit. Otherwise
 * both were edited apart from each other and neither may replace the other.
 */
export function relation(device:Photo,saved:Photo):Relation{
 if(contains(device,saved.edit))return 'kept';
 return contains(saved,device.edit)?'behind':'diverged';
}

/** Applies the newer edits of a backup without touching the files or the choices of the device's copy. */
export function catchUp(device:Photo,saved:Photo,albumId:string|undefined):Photo{
 const cameraLook=device.cameraLook??saved.cameraLook,face=device.face??saved.face,album=device.albumId??albumId;
 const other=depthOf(saved),depth=depthOf(device)??(other&&{...other,source:device.uri});
 return {
  ...device,edit:saved.edit,history:saved.history,favorite:device.favorite||saved.favorite,
  ...(cameraLook?{cameraLook}:{}),...(face!==undefined?{face}:{}),...(depth?{depth}:{}),...(album?{albumId:album}:{}),
 };
}

/** An id free on both sides. The original is kept whenever possible, so projects and rolls still find their photos. */
export function freeId(id:string,taken:Set<string>){
 let free=id;
 for(let next=1;taken.has(free);next++)free=id+'r'+next;
 taken.add(free);
 return free;
}

/** Albums match by id, or by name when two phones have an album called the same. */
export function mergeAlbums(device:readonly Album[],saved:readonly Album[]){
 const ids=new Map<string,string>(),added:Album[]=[];
 for(const album of saved){
  const match=device.find(item=>item.id===album.id)??device.find(item=>item.name===album.name);
  if(!match)added.push(album);
  ids.set(album.id,match?.id??album.id);
 }
 return {ids,added};
}

export const samePreset=(a:Recipe,b:Recipe)=>a.name===b.name&&(a.strength??100)===(b.strength??100)&&sameValue(a.edit,b.edit);

/** Preferences the user has never changed on this device come from the backup. */
export const mergeSettings=(device:Settings,saved:Settings)=>sameValue(device,defaults)?saved:device;

/** Joins two lists sorted from newest to oldest without changing the order inside either of them. */
export function interleave(device:readonly Photo[],added:readonly Photo[]){
 const result:Photo[]=[];
 let index=0;
 for(const photo of device){
  while(index<added.length&&added[index]!.created>photo.created)result.push(added[index++]!);
  result.push(photo);
 }
 return [...result,...added.slice(index)];
}

export type Additions={photos:Photo[];albums:Album[];recipes:Recipe[];settings:Settings;newer:ReadonlyMap<string,{photo:Photo;albumId?:string}>};

/** Pure, so it can run again if a background task changed the library while the files were being moved. */
export function mergeLibrary(current:Library,{photos,albums,recipes,settings,newer}:Additions):Library{
 const fresh=<T extends {id:string}>(items:readonly T[],list:readonly T[])=>items.filter(item=>!list.some(({id})=>id===item.id));
 return {
  onboarded:true,settings:mergeSettings(current.settings,settings),
  albums:[...current.albums,...fresh(albums,current.albums)],
  recipes:[...current.recipes,...fresh(recipes,current.recipes)],
  photos:interleave(current.photos.map(photo=>{
   const next=newer.get(photo.id);
   return next?catchUp(photo,next.photo,next.albumId):photo;
  }),photos),
 };
}
