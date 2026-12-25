import {Directory,File,Paths} from 'expo-file-system';
import {uid} from '../editor/model';
import {finite,isObject} from '../lib/validate';
import {load,type ImportItem} from '../library/storage';
import {decodeCameraPreferences,type CameraPreferences} from './analog-camera';
import type {Roll} from './film';

/**
 * Undeveloped captures live outside the photo folder and the library file, so the library format does not
 * change and the orphan sweep never sees them. Each shutter press is one folder named after its roll:
 * the frames, `shot.json` with the camera settings, and `developed.json` once its photos are imported.
 * Presses that develop on their own wait in folders named `queue`. See `queued-shots.ts`.
 */
const root=()=>new Directory(Paths.document,'granea-rolls');
const framePattern=/^\d+\.(jpe?g|png|webp|heic|heif)$/i;
/** The name tells both kinds apart even when the settings are damaged. The id of a roll starts with `roll-`. */
const queuePrefix='queue.';
export const isQueued=(name:string)=>name.startsWith(queuePrefix);

export type Negative={directory:Directory;frames:ImportItem[];prefs:CameraPreferences;roll:Roll;seed:number;created:number;photoIds:string[]};
export type PendingRoll={roll:Roll;negatives:Negative[];count:number};

export async function readJson(file:File):Promise<unknown>{
 if(!file.exists)return;
 try{return JSON.parse(await file.text());}catch{return;}
}

type Shot={prefs:CameraPreferences;seed:number;/** When the shutter was pressed. */created:number};

/** Moves the frames of one shutter press into their own folder. Settings are written first, so no frame exists without them. */
async function store(directory:Directory,assets:ImportItem[],shot:Shot){
 directory.create({intermediates:true,idempotent:true});
 let moved=0;
 try{
  const frames=assets.map(({width,height})=>({width,height}));
  await new File(directory,'shot.json').write(JSON.stringify({...shot,frames}));
  for(const {uri} of assets){
   const extension=uri.match(/\.(\w+)$/)?.[1]??'jpg';
   await new File(uri).move(new File(directory,moved+'.'+extension));
   moved++;
  }
 }catch(error){
  if(!moved)try{directory.delete();}catch{}
  throw error;
 }
}

/** Puts a press on a roll that waits until the user develops it. */
export const keepNegative=(assets:ImportItem[],prefs:CameraPreferences,roll:Roll,seed:number,created=Date.now())=>
 store(new Directory(root(),roll.id+'.'+uid()),assets,{prefs:{...prefs,roll},seed,created});

/** Puts a press in the queue and returns the name of its folder. */
export async function queueNegative(assets:ImportItem[],shot:Shot){
 const name=queuePrefix+uid();
 await store(new Directory(root(),name),assets,shot);
 return name;
}

/** Unreadable settings fall back to the default camera, because losing a look is better than losing a photo. */
export async function readNegative(directory:Directory):Promise<Negative|undefined>{
 const files=directory.list().filter(entry=>entry instanceof File&&framePattern.test(entry.name)).sort((a,b)=>parseInt(a.name,10)-parseInt(b.name,10));
 if(!files.length)return;
 const saved=await readJson(new File(directory,'shot.json'));
 const shot=isObject(saved)?saved:{};
 const sizes:unknown[]=Array.isArray(shot.frames)?shot.frames:[];
 const developed=await readJson(new File(directory,'developed.json'));
 const prefs=decodeCameraPreferences(shot.prefs);
 return {
  directory,prefs,
  frames:files.map((file,index)=>{
   const size=sizes[index];
   return {uri:file.uri,...(isObject(size)&&finite(size.width)&&finite(size.height)?{width:size.width,height:size.height}:{})};
  }),
  roll:prefs.roll??{id:directory.name.split('.')[0]||'roll-0',size:24,used:0,deferred:true},
  seed:finite(shot.seed)?shot.seed:0,
  created:finite(shot.created)?shot.created:Date.now(),
  photoIds:Array.isArray(developed)?developed.filter(id=>typeof id==='string'):[],
 };
}

/** The folders of either kind. Nothing is read from them. */
export function shotFolders(queued:boolean){
 const folder=root();
 return folder.exists?folder.list().filter(entry=>entry instanceof Directory).filter(entry=>isQueued(entry.name)===queued):[];
}
export const queuedFolder=(name:string)=>new Directory(root(),name);

async function negatives(){
 const found:Negative[]=[];
 for(const entry of shotFolders(false)){
  const negative=await readNegative(entry);
  if(negative)found.push(negative);
 }
 return found.sort((a,b)=>a.created-b.created);
}

/** The photos of a press enter the library together. If only some are there, the user deleted the others. */
const inLibrary=({photoIds}:Negative,library:ReadonlySet<string>)=>photoIds.some(id=>library.has(id));

/** Rolls with captures that are not in the library yet, oldest first. */
export async function pendingRolls(library:ReadonlySet<string>):Promise<PendingRoll[]>{
 const rolls=new Map<string,PendingRoll>();
 for(const negative of await negatives()){
  if(inLibrary(negative,library))continue;
  const pending=rolls.get(negative.roll.id)??{roll:negative.roll,negatives:[],count:0};
  pending.negatives.push(negative);
  pending.count+=negative.frames.length;
  rolls.set(negative.roll.id,pending);
 }
 return [...rolls.values()];
}

/** Call before the photos enter the library, so a crash in between cannot import them twice. */
export async function markDeveloped(negative:Negative,photoIds:string[]){
 await new File(negative.directory,'developed.json').write(JSON.stringify(photoIds));
}

/** Deletes captures only when the library file on disk already lists the photos developed from them. */
export async function sweepDeveloped(){
 const developed=(await negatives()).filter(negative=>negative.photoIds.length);
 if(!developed.length)return;
 const {library,recovered}=await load();
 if(recovered)return;
 const saved=new Set(library.photos.map(photo=>photo.id));
 for(const negative of developed)if(inLibrary(negative,saved)){try{negative.directory.delete();}catch{}}
}
