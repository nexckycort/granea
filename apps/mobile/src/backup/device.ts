import {Directory,File,Paths} from 'expo-file-system';
import {applyPreferences,hasPreservedData,savedLibraryKey,sealBackup} from '../library/storage';
import type {Library} from '../library/library-codec';
import {backupModule,type BackupModule} from './backup-module';
import type {Destination,Workshop} from './create';
import {SpaceProblem} from './errors';
import {restoreFolder} from './plan';
import {settleRestore,type Disk,type Host} from './restore';

/** Left free so the system and the app can keep working. */
const margin=100*1024*1024;
export function requireSpace(bytes:number){
 const free=Paths.availableDiskSpace;
 if(free<bytes+margin)throw new SpaceProblem(bytes+margin,free);
}

const documentFile=(path:string)=>new File(Paths.document,...path.split('/'));

export const deviceDisk=(module:BackupModule):Disk=>({
 root:Paths.document.uri,
 list:folders=>module.list(folders),
 read:async path=>{const file=documentFile(path);return file.exists?await file.text():null;},
 write:async(path,text)=>{
  const file=documentFile(path);
  file.parentDirectory.create({intermediates:true,idempotent:true});
  const next=documentFile(path+'.next');
  await next.write(text);
  await next.move(file,{overwrite:true});
 },
 move:(moves,replace)=>module.move(moves.map(({from})=>from),moves.map(({to})=>to),replace),
 remove:paths=>module.remove(paths),
 identical:(a,b)=>module.identical(a,b),
});

export const deviceHost:Host={savedKey:savedLibraryKey,seal:sealBackup,preserved:hasPreservedData,applyPreferences:(raw,mode)=>applyPreferences(raw,mode==='replace')};

/** Run at launch, after the library loads cleanly and before it is written. */
export async function settleInterruptedRestore(library:Library){
 const temporary=new Directory(Paths.cache,'granea-backup');
 if(temporary.exists)temporary.delete();
 if(!new Directory(Paths.document,restoreFolder).exists)return;
 const module=backupModule();
 if(module)await settleRestore(deviceDisk(module),deviceHost,library);
}

/** Reports the bytes the native side has copied while `run` lasts. */
export async function withProgress<T>(module:BackupModule,onBytes:(bytes:number)=>void,run:()=>Promise<T>){
 const subscription=module.addListener('onProgress',({bytes})=>onBytes(bytes));
 try{return await run();}finally{subscription.remove();}
}

/** Providers that store on this device. Others, such as a cloud drive, report their own lack of space. */
const local=/^content:\/\/com\.android\.(externalstorage\.documents\/document\/primary|providers\.downloads)/;

export function deviceWorkshop(module:BackupModule):Workshop{
 const {read,list}=deviceDisk(module);
 // The native module looks here for the files without a folder.
 const temporary=()=>new Directory(Paths.cache,'granea-backup');
 return {
  read,list,
  make:async(name,text)=>{
   const directory=temporary();
   directory.create({intermediates:true,idempotent:true});
   const file=new File(directory,name);
   await file.write(text);
   return file.size;
  },
  clean:async()=>{
   const directory=temporary();
   if(directory.exists)directory.delete();
   return Promise.resolve();
  },
  write:(uri,files,onBytes)=>withProgress(module,onBytes,()=>module.write(uri,files.map(({path})=>path),files.map(({size})=>size))),
  choose:async(name,bytes):Promise<Destination|null>=>{
   if(module.chooseDestination){
    // Android writes straight to the chosen document, so the backup never takes space twice.
    const uri=await module.chooseDestination(name);
    if(uri===null)return null;
    const discard=async()=>{await module.discard?.(uri);};
    try{if(local.test(uri))requireSpace(bytes);}
    catch(error){await discard();throw error;}
    return {uri,discard};
   }
   // iOS hands over a finished file, which moves instead of being copied when both places share a volume.
   requireSpace(bytes);
   const file=new File(temporary(),name);
   return {uri:file.uri,finish:async()=>await module.handOver?.(file.uri)!=null,discard:async()=>{if(file.exists)file.delete();return Promise.resolve();}};
  },
 };
}
