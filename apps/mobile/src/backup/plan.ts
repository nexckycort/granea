import {decodeDraft} from '../creative/project-codec';
import type {Photo,Recipe} from '../editor/model';
import {depthOf} from '../lens/depth';
import {blank,mapEdit,referencedFiles,resolvePath,storedPath,type Library} from '../library/library-codec';
import {decodeNegative,encodeNegative,negativeKey} from '../raw/raw-model';
import {dataFile,folders,inFolder,safePath} from './manifest';
import {freeId,mergeAlbums,mergeLibrary,relation,samePreset} from './merge-library';
import {renamePhotoIds,sameValue} from './same';

export type Mode='merge'|'replace';
export type Move={from:string;to:string};
/** One side of a restore: its decoded library, its files with their sizes, and a way to read the small ones. */
export type Side={library:Library;files:ReadonlyMap<string,number>;read:(path:string)=>Promise<string>};
export type Plan={
 /** Files moved before the library changes. None of the destinations exists. */
 moves:Move[];
 /** Files that take the place of others, only once the new library is saved. */
 replaced:Move[];
 /** Text files that had to be rewritten because a name in them changed. */
 made:{path:string;text:string}[];
 /** Files of the replaced library. */
 remove:string[];
 /** Photos the device's library does not have, which tell whether the new library was saved. */
 photos:string[];
 apply:(current:Library)=>Library;
 summary:{added:number;updated:number;kept:number;lost:number;conflicts:number};
};

export const restoreFolder='granea-restore';
export const extractedFolder=restoreFolder+'/files';
const extracted=(path:string)=>extractedFolder+'/'+path;
const numbered=(path:string,n:number)=>n?path.replace(/(\.[^./]*)?$/,(extension:string)=>'-'+n+extension):path;
/** Text files above this size are moved without looking for renamed photos in them. */
const maxText=8*1024*1024;

/**
 * Works out how an extracted backup joins the device, without changing anything. Existing files are never
 * overwritten: identical ones are reused and different ones get another name, so abandoning a plan halfway
 * leaves the current library as it was. Running it twice on the same backup adds nothing the second time.
 */
export async function planRestore({mode,backup,device,root,identical,check=()=>{},onProgress=()=>{}}:{
 mode:Mode;backup:Side;device:Side;root:string;
 identical:(extracted:string,device:string)=>Promise<boolean>;
 /** Throws when the user cancels. */
 check?:()=>void;
 onProgress?:(fraction:number)=>void;
}):Promise<Plan>{
 const current=mode==='merge'?device.library:blank;
 const plan:Plan={moves:[],replaced:[],made:[],remove:[],photos:[],apply:library=>library,summary:{added:0,updated:0,kept:0,lost:0,conflicts:0}};
 const {summary}=plan;
 const places=new Map<string,{to:string;move:boolean}>();
 /** Destinations the restored data uses, whether they are moved there or already on the device. */
 const used=new Set<string>();
 const reserved=new Set<string>();

 async function place(path:string){
  const known=places.get(path);
  if(known)return known;
  const size=backup.files.get(path);
  for(let n=0;;n++){
   const to=numbered(path,n);
   if(!device.files.has(to)&&!reserved.has(to)){
    reserved.add(to);
    const spot={to,move:true};
    places.set(path,spot);
    return spot;
   }
   if(size===device.files.get(to)&&await identical(extracted(path),to)){
    const spot={to,move:false};
    places.set(path,spot);
    return spot;
   }
  }
 }
 async function placeAll(paths:Iterable<string>){
  for(const path of paths)if(backup.files.has(path)&&dataFile(path))await place(path);
 }
 const absolute=(path:string)=>resolvePath(path,root);
 /** Only photo files may be named by a restored library, whatever the backup says. */
 const located=(uri:string)=>{
  const path=storedPath(uri);
  return absolute(places.get(path)?.to??(safePath(path)&&inFolder(path,folders.photos)?path:folders.photos+'/missing.jpg'));
 };

 const pairs=new Map<string,boolean>();
 async function samePicture(saved:Photo,photo:Photo){
  const a=storedPath(saved.uri),b=storedPath(photo.uri);
  const size=backup.files.get(a),onDevice=device.files.get(b);
  if(size===undefined||onDevice===undefined)return a===b;
  if(size!==onDevice)return false;
  const key=a+'|'+b;
  const same=pairs.get(key)??await identical(extracted(a),b);
  pairs.set(key,same);
  return same;
 }

 const albums=mergeAlbums(current.albums,backup.library.albums);
 const albumOf=(photo:Photo)=>photo.albumId===undefined?undefined:albums.ids.get(photo.albumId);
 const newer=new Map<string,{photo:Photo;albumId?:string}>();
 const claimed=new Set<string>();
 /** Photo ids that changed on this device. */
 const names=new Map<string,string>();
 /** The originals each original of the backup became, for the negatives linked to them by name. */
 const originals=new Map<string,Set<string>>();
 function became(saved:Photo,uri:string){
  const from=storedPath(saved.uri);
  originals.set(from,(originals.get(from)??new Set()).add(storedPath(uri)));
 }
 async function match(saved:Photo,photo:Photo){
  if(claimed.has(photo.id)||!await samePicture(saved,photo))return false;
  const state=relation(photo,saved);
  if(state==='diverged')return false;
  claimed.add(photo.id);
  if(state==='behind'){newer.set(photo.id,{photo:saved,albumId:albumOf(saved)});summary.updated++;}
  else summary.kept++;
  if(photo.id!==saved.id)names.set(saved.id,photo.id);
  became(saved,photo.uri);
  // The device lost a file that the backup still has under the same name.
  for(const path of referencedFiles({...blank,photos:[photo]}))if(!device.files.has(path)&&backup.files.has(path)){await place(path);used.add(path);}
  return true;
 }

 const byId=new Map(current.photos.map(photo=>[photo.id,photo]));
 const bySize=new Map<number,Photo[]>();
 for(const photo of current.photos){
  const size=device.files.get(storedPath(photo.uri));
  if(size===undefined)continue;
  const list=bySize.get(size);
  if(list)list.push(photo);else bySize.set(size,[photo]);
 }
 const rest:Photo[]=[];
 let seen=0;
 for(const photo of backup.library.photos){
  check();
  onProgress(seen++/backup.library.photos.length);
  // Edits are compared with the names their files have here.
  const own=new Set([photo.uri,photo.preview,photo.thumb??''].map(storedPath));
  await placeAll([...referencedFiles({...blank,photos:[photo]})].filter(path=>!own.has(path)));
  const edit=(value:Photo['edit'])=>mapEdit(value,located,data=>data);
  const measured=depthOf(photo);
  // Without its file the map is measured again, which costs less than an error.
  const depth=measured&&backup.files.has(storedPath(measured.map))?{...measured,map:located(measured.map)}:undefined;
  const saved={...photo,depth,edit:edit(photo.edit),history:photo.history.map(step=>({...step,edit:edit(step.edit)}))};
  const here=byId.get(photo.id);
  if(!here||!await match(saved,here))rest.push(saved);
 }

 const added:Photo[]=[];
 const taken=new Set(current.photos.map(photo=>photo.id));
 for(const photo of rest){
  check();
  const uri=storedPath(photo.uri),preview=storedPath(photo.preview),thumb=photo.thumb&&storedPath(photo.thumb);
  // The same picture may be here under another id, such as the samples of a new installation.
  let matched=false;
  for(const here of bySize.get(backup.files.get(uri)??-1)??[])if(await match(photo,here)){matched=true;break;}
  if(matched)continue;
  if(!backup.files.has(uri)&&!backup.files.has(preview)){summary.lost++;continue;}
  await placeAll([uri,preview,...(thumb?[thumb]:[])]);
  const id=freeId(photo.id,taken);
  if(id!==photo.id)names.set(photo.id,id);
  const {thumb:_thumb,albumId:_album,depth,...record}=photo;
  const albumId=albumOf(photo);
  const restored:Photo={...record,id,uri:located(photo.uri),preview:located(photo.preview),
   ...(photo.thumb&&thumb&&backup.files.has(thumb)?{thumb:located(photo.thumb)}:{}),...(albumId?{albumId}:{}),
   ...(depth?{depth:{...depth,source:located(photo.uri)}}:{})};
  became(photo,restored.uri);
  added.push(restored);
 }
 summary.added=added.length;

 const recipes:Recipe[]=[];
 const recipeIds=new Set(current.recipes.map(recipe=>recipe.id));
 for(const recipe of backup.library.recipes){
  await placeAll(referencedFiles({...blank,recipes:[recipe]}));
  const saved={...recipe,edit:mapEdit(recipe.edit,located,data=>data)};
  if(current.recipes.some(item=>samePreset(item,saved)))continue;
  const {image,...record}=saved;
  recipes.push({...record,id:freeId(recipe.id,recipeIds),...(image&&backup.files.has(storedPath(image))?{image:located(image)}:{})});
 }

 for(const path of referencedFiles({...blank,photos:[...added,...[...newer.values()].map(item=>item.photo)],recipes}))used.add(path);
 const photoId=(id:string)=>names.get(id)??id;

 /** Adds a text file under a name nothing else uses, or replaces the old one when the whole library is replaced. */
 function write(to:string,text:string,over=false){
  const path=restoreFolder+'/made/'+plan.made.length+'.json';
  plan.made.push({path,text});
  (over?plan.replaced:plan.moves).push({from:path,to});
  used.add(to);
 }

 const keys=new Map<string,Set<string>>();
 for(const [from,targets] of originals){
  const key=negativeKey({uri:'/'+from});
  if(key)keys.set(key,new Set([...targets].map(uri=>negativeKey({uri:'/'+uri})??'').filter(Boolean)));
 }
 for(const path of backup.files.keys()){
  const key=path.match(/^granea-raw\/photos\/([\w-]+)\.json$/)?.[1];
  const targets=key&&keys.get(key);
  if(!targets)continue;
  const negative=decodeNegative(await backup.read(path));
  const source=negative&&folders.raw+'/files/'+negative.file;
  if(!negative||!source||!backup.files.has(source))continue;
  for(const target of targets){
   const to=folders.raw+'/photos/'+target+'.json',exists=device.files.has(to);
   if(exists&&mode==='merge')continue;
   const spot=await place(source);
   used.add(spot.to);
   write(to,encodeNegative({...negative,file:spot.to.slice(spot.to.lastIndexOf('/')+1)}),exists);
  }
 }

 for(const path of backup.files.keys()){
  const id=path.match(/^granea-projects\/([a-z0-9]+)\.(?:json|bak)$/)?.[1];
  if(!id)continue;
  check();
  let draft;
  try{draft=decodeDraft(await backup.read(path));}catch{summary.conflicts++;continue;}
  const saved={...draft,photo:photoId(draft.photo),pair:draft.pair&&photoId(draft.pair),
   layers:draft.layers.map(layer=>layer.kind==='sticker'?{...layer,photo:photoId(layer.photo)}:layer)};
  for(let n=0;;n++){
   const base=folders.projects+'/'+id+(n?'r'+n:''),to=base+'.json';
   const here=[to,base+'.bak'].find(item=>device.files.has(item));
   if(!here){
    if(used.has(to))continue;
    write(to,JSON.stringify(saved));
    break;
   }
   let existing:unknown;
   try{existing=decodeDraft(await device.read(here));}catch{}
   if(sameValue(existing,saved)){used.add(here);break;}
  }
 }

 const rolls=new Set([...device.files.keys()].filter(path=>inFolder(path,folders.rolls)).map(path=>path.split('/')[1]));
 for(const [path,size] of backup.files){
  if(!inFolder(path,folders.rolls)&&!inFolder(path,folders.collages))continue;
  check();
  // Each folder is one press of the shutter and never changes, except to note the photos made from it.
  if(mode==='merge'&&inFolder(path,folders.rolls)&&rolls.has(path.split('/')[1]))continue;
  const exists=device.files.has(path);
  if(names.size&&path.endsWith('.json')&&size<=maxText){
   const text=await backup.read(path);
   let renamed=text;
   try{
    const value:unknown=JSON.parse(text);
    const next=renamePhotoIds(path,value,photoId);
    if(!sameValue(value,next))renamed=JSON.stringify(next);
   }catch{}
   if(renamed!==text){
    if(exists&&await device.read(path)===renamed)used.add(path);
    else if(exists&&mode==='merge')summary.conflicts++;
    else write(path,renamed,exists);
    continue;
   }
  }
  if(!exists)plan.moves.push({from:extracted(path),to:path});
  else if(size===device.files.get(path)&&await identical(extracted(path),path)){}
  else if(mode==='merge'){summary.conflicts++;continue;}
  else plan.replaced.push({from:extracted(path),to:path});
  used.add(path);
 }

 for(const [path,{to,move}] of places)if(move&&used.has(to))plan.moves.push({from:extracted(path),to});
 if(mode==='replace')plan.remove=[...device.files.keys()].filter(path=>dataFile(path)&&!used.has(path));
 const own=new Set(device.library.photos.map(photo=>photo.id));
 plan.photos=added.map(photo=>photo.id).filter(id=>!own.has(id));
 const additions={photos:added,albums:albums.added,recipes,settings:backup.library.settings,newer};
 plan.apply=library=>mergeLibrary(mode==='merge'?library:blank,additions);
 return plan;
}
