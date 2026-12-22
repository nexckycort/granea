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
 */
const root=()=>new Directory(Paths.document,'granea-rolls');
const framePattern=/^\d+\.(jpe?g|png|webp|heic|heif)$/i;

export type Negative={directory:Directory;frames:ImportItem[];prefs:CameraPreferences;roll:Roll;seed:number;created:number;photoIds:string[]};
export type PendingRoll={roll:Roll;negatives:Negative[];count:number};

async function readJson(file:File):Promise<unknown>{
 if(!file.exists)return;
 try{return JSON.parse(await file.text());}catch{return;}
}

/** Moves the frames of one shutter press onto the roll. Settings are written first, so no frame exists without them. */
export async function keepNegative(assets:ImportItem[],prefs:CameraPreferences,roll:Roll,seed:number){
 const directory=new Directory(root(),roll.id+'.'+uid());
 directory.create({intermediates:true,idempotent:true});
 let moved=0;
 try{
  const frames=assets.map(({width,height})=>({width,height}));
  await new File(directory,'shot.json').write(JSON.stringify({prefs:{...prefs,roll},seed,created:Date.now(),frames}));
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

/** Unreadable settings fall back to the default camera, because losing a look is better than losing a photo. */
async function readNegative(directory:Directory):Promise<Negative|undefined>{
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

async function negatives(){
 const folder=root();
 if(!folder.exists)return [];
 const found:Negative[]=[];
 for(const entry of folder.list()){
  const negative=entry instanceof Directory?await readNegative(entry):undefined;
  if(negative)found.push(negative);
 }
 return found.sort((a,b)=>a.created-b.created);
}

const inLibrary=({photoIds}:Negative,library:ReadonlySet<string>)=>photoIds.length>0&&photoIds.every(id=>library.has(id));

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
