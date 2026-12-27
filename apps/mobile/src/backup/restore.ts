import {contentKey,decodeLibrary,encodeLibrary,NewerLibraryError,referencedFiles,type DecodedLibrary,type Library} from '../library/library-codec';
import {isObject} from '../lib/validate';
import {BackupProblem,dataFile,dataFolders,damaged,libraryEntry,preferencesEntry,safePath,type Manifest,type StoredFile} from './manifest';
import {extractedFolder,planRestore,restoreFolder,type Mode,type Move,type Plan} from './plan';

/** File operations inside the document directory. Paths are relative to it. */
export type Disk={
 root:string;
 list:(folders:readonly string[])=>Promise<StoredFile[]>;
 read:(path:string)=>Promise<string|null>;
 /** Leaves either the whole text or no file. */
 write:(path:string,text:string)=>Promise<void>;
 move:(moves:readonly Move[],replace:boolean)=>Promise<void>;
 remove:(paths:readonly string[])=>Promise<void>;
 identical:(a:string,b:string)=>Promise<boolean>;
};
/** What a restore needs from the library that is open in the app. */
export type Host={
 /** Fingerprint of the library file on disk. */
 savedKey:()=>Promise<string>;
 /** Makes the current library file its own backup copy, before files only the old copy names are deleted. */
 seal:()=>void;
 preserved:()=>boolean;
 applyPreferences:(raw:string,mode:Mode)=>Promise<void>;
};
type Journal={mode:Mode;moves:Move[];replaced:Move[];remove:string[];photos:string[]};

const journalFile=restoreFolder+'/journal.json',commitFile=restoreFolder+'/commit.json';

function decodeJournal(raw:string):Journal|null{
 let value:unknown;
 try{value=JSON.parse(raw);}catch{return null;}
 if(!isObject(value)||(value.mode!=='merge'&&value.mode!=='replace'))return null;
 const list=(items:unknown):unknown[]=>Array.isArray(items)?items:[];
 const strings=(items:unknown)=>list(items).filter(item=>typeof item==='string');
 const moves=(items:unknown)=>list(items).flatMap((item):Move[]=>{
  if(!isObject(item)||typeof item.from!=='string'||typeof item.to!=='string')return [];
  return safePath(item.from)&&dataFile(item.to)?[{from:item.from,to:item.to}]:[];
 });
 return {mode:value.mode,moves:moves(value.moves),replaced:moves(value.replaced),remove:strings(value.remove).filter(dataFile),photos:strings(value.photos)};
}

/** Takes back the files that were moved for a library that was never saved. */
async function rollBack(disk:Disk,journal:Journal,library:Library){
 const present=new Set((await disk.list([restoreFolder,...dataFolders])).map(file=>file.path));
 const referenced=referencedFiles(library);
 // A file still waiting in the restore folder was never moved, so whatever has its name belongs to the user.
 await disk.remove(journal.moves.filter(({from,to})=>!present.has(from)&&present.has(to)&&!referenced.has(to)).map(({to})=>to));
 await disk.remove([journalFile]);
 await disk.remove([restoreFolder]);
}

/** Completes a restore whose library is already saved. Every step can be repeated after an interruption. */
async function finish(disk:Disk,host:Host,journal:Journal,library:Library){
 const preferences=await disk.read(extractedFolder+'/'+preferencesEntry);
 if(preferences!==null)await host.applyPreferences(preferences,journal.mode);
 await disk.move(journal.replaced,true);
 if(journal.remove.length&&!host.preserved()){
  host.seal();
  const referenced=referencedFiles(library);
  await disk.remove(journal.remove.filter(path=>!referenced.has(path)));
 }
 // Without its journal the folder is only leftovers, so the journal goes first.
 await disk.remove([journalFile]);
 await disk.remove([restoreFolder]);
}

/**
 * Settles a restore that the app did not live to finish. Run it once the library has loaded cleanly and before
 * anything is written. The saved library decides: if it is the restored one the rest is completed, and
 * otherwise the files moved for it are removed.
 */
export async function settleRestore(disk:Disk,host:Host,library:Library){
 const raw=await disk.read(journalFile);
 const journal=raw===null?null:decodeJournal(raw);
 // Nothing leaves the restore folder before the journal is complete.
 if(!journal){await disk.remove([restoreFolder]);return 'nothing' as const;}
 // Only an absent marker proves the commit never started. A failed read must leave the journal intact.
 const marker=await disk.read(commitFile);
 let committed=false;
 if(marker!==null){
  const commit:unknown=JSON.parse(marker);
  if(!isObject(commit))throw new BackupProblem(damaged);
  if(commit.saved===true)committed=true;
  else if(typeof commit.key==='string'&&commit.key)committed=commit.key===await host.savedKey();
  else throw new BackupProblem(damaged);
 }
 const restored=new Set(journal.photos);
 if(committed||library.photos.some(photo=>restored.has(photo.id))){
  await finish(disk,host,journal,library);
  return 'finished' as const;
 }
 await rollBack(disk,journal,library);
 return 'undone' as const;
}

/**
 * `before` and `after` run around the write while nothing else can save the library, so the fingerprint left by
 * the first one is always compared with the file it describes.
 */
export type Commit=(build:(current:Library)=>Library,before:(next:Library)=>Promise<void>,after:()=>Promise<void>)=>Promise<Library>;
export type RestoreResult=(Plan['summary']&{kind:'finished';dropped:number})|{kind:'pending';error:unknown};
export type RestoreStep={phase:'extracting'|'comparing';fraction:number}|{phase:'saving'};

/**
 * Restores a backup in this order: extract and verify it in its own folder, plan the merge, write the journal,
 * move files to names nothing uses, save the library, and only then replace or delete anything.
 */
export async function restoreBackup({disk,host,manifest,mode,extract,library,commit,check=()=>{},onStep=()=>{}}:{
 disk:Disk;host:Host;manifest:Manifest;mode:Mode;
 extract:(folder:string,files:readonly StoredFile[],onBytes:(bytes:number)=>void)=>Promise<void>;
 library:()=>Library;
 /** Saves the library `build` returns and shows it. Rejects when it could not be saved, with the old one intact. */
 commit:Commit;
 check?:()=>void;onStep?:(step:RestoreStep)=>void;
}):Promise<RestoreResult>{
 await settleRestore(disk,host,library());
 let journal:Journal|undefined;
 try{
  onStep({phase:'extracting',fraction:0});
  await extract(extractedFolder,manifest.files,bytes=>onStep({phase:'extracting',fraction:manifest.bytes?bytes/manifest.bytes:0}));
  const read=async(path:string)=>{
   const text=await disk.read(path);
   if(text===null)throw new BackupProblem(damaged);
   return text;
  };
  let decoded:DecodedLibrary;
  try{decoded=decodeLibrary(await read(extractedFolder+'/'+libraryEntry),disk.root);}
  catch(error){
   throw new BackupProblem(error instanceof NewerLibraryError?'Esta copia se creó con una versión más reciente de Granea. Actualiza la app para restaurarla.':damaged);
  }
  // Replacing deletes the current library, so it only accepts a backup that can be read completely.
  if(mode==='replace'&&decoded.dropped)throw new BackupProblem('Algunos datos de esta copia están dañados. Combínala con tu biblioteca en lugar de reemplazarla.');
  const plan=await planRestore({
   mode,root:disk.root,check,identical:disk.identical,
   backup:{library:decoded.library,files:new Map(manifest.files.map(file=>[file.path,file.size])),read:path=>read(extractedFolder+'/'+path)},
   device:{library:library(),files:new Map((await disk.list(dataFolders)).map(file=>[file.path,file.size])),read},
   onProgress:fraction=>onStep({phase:'comparing',fraction}),
  });
  for(const {path,text} of plan.made)await disk.write(path,text);
  check();
  // From here on the user can no longer cancel.
  onStep({phase:'saving'});
  const {moves,replaced,remove,photos}=plan;
  const record:Journal={mode,moves,replaced,remove,photos};
  await disk.write(journalFile,JSON.stringify(record));
  journal=record;
  await disk.move(moves,false);
  const saved=await commit(plan.apply,
   next=>disk.write(commitFile,JSON.stringify({key:contentKey(encodeLibrary(next))})),
   ()=>disk.write(commitFile,JSON.stringify({saved:true})));
  // The library is safe. If the rest fails, the next launch completes it.
  try{await finish(disk,host,record,saved);}catch(error){return {kind:'pending',error};}
  return {kind:'finished',...plan.summary,dropped:decoded.dropped};
 }catch(error){
  try{
   if(journal)await rollBack(disk,journal,library());
   else await disk.remove([restoreFolder]);
  }catch(failure){console.warn('Granea: could not clean up the restore',failure);}
  throw error;
 }
}
