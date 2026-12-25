import {File} from 'expo-file-system';
import {isObject} from '../lib/validate';
import type {Copies} from './gallery';
import type {Gear} from './film';
import {queuedFolder,readJson,readNegative,shotFolders,type Negative} from './pending-rolls';

/**
 * A press waiting to be developed. Next to the files of every negative, its folder has `attempts.json`, written before
 * each try, and `copies.json` with the copies that already reached the gallery.
 */
export type QueuedShot=Negative&{id:string;attempts:number;copies:Copies;copied:boolean};

/** A photo that takes the app down with it would do so on every launch. After this many tries it waits for the user. */
export const maxAttempts=3;

const ids=(value:unknown)=>Array.isArray(value)?value.filter((id:unknown):id is string=>typeof id==='string'):[];

/** Resolves to nothing when the folder is gone or has no photos. */
export async function openShot(id:string):Promise<QueuedShot|undefined>{
 const directory=queuedFolder(id);
 if(!directory.exists)return;
 const negative=await readNegative(directory);
 if(!negative)return;
 const attempts=await readJson(new File(directory,'attempts.json'));
 const saved=await readJson(new File(directory,'copies.json'));
 const copies=isObject(saved)?saved:{};
 return {
  ...negative,id,
  attempts:typeof attempts==='number'&&Number.isSafeInteger(attempts)&&attempts>0?attempts:0,
  copies:{original:ids(copies.original),developed:ids(copies.developed)},copied:copies.finished===true,
 };
}

export const noteAttempts=({directory}:QueuedShot,attempts:number)=>new File(directory,'attempts.json').write(JSON.stringify(attempts));
export const noteCopies=({directory}:QueuedShot,copies:Copies,finished=false)=>new File(directory,'copies.json').write(JSON.stringify({...copies,finished}));

export const wantsCopies=({copied,prefs}:{copied:boolean;prefs:Gear})=>!copied&&!!(prefs.keepOriginal||prefs.keepDeveloped);

/** The presses on disk, oldest first, except the ones already known. */
export async function queuedShots(known:(id:string)=>boolean){
 const shots:QueuedShot[]=[];
 for(const folder of shotFolders(true)){
  if(known(folder.name))continue;
  const shot=await openShot(folder.name);
  if(shot)shots.push(shot);
  // The app closed before the first frame arrived.
  else if(folder.exists&&folder.list().every(({name})=>name==='shot.json'))discardShot(folder.name);
 }
 return shots.sort((a,b)=>a.created-b.created);
}

/** A folder that cannot be deleted is found again on the next launch, with its photos already in the library. */
export function discardShot(id:string){
 const folder=queuedFolder(id);
 try{if(folder.exists)folder.delete();}catch{}
}
