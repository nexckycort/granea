import {encodeLibrary,libraryVersion,type Library} from '../library/library-codec';
import {decodeNegative,type Negative} from '../raw/raw-model';
import {backupContents} from './contents';
import {dataFolders,encodeManifest,folders,inFolder,libraryEntry,manifestEntry,preferencesEntry,type StoredFile} from './manifest';

export type CreateResult={photos:number;bytes:number;missing:number};
/** `finish` puts a backup that was written inside the app in its final place. It resolves to false if the user cancels. */
export type Destination={uri:string;finish?:()=>Promise<boolean>;discard:()=>Promise<void>};
export type Workshop={
 list:(folders:readonly string[])=>Promise<StoredFile[]>;
 read:(path:string)=>Promise<string|null>;
 /** Writes a file that only this backup needs, outside the library, and returns its size in bytes. */
 make:(name:string,text:string)=>Promise<number>;
 clean:()=>Promise<void>;
 write:(uri:string,files:readonly StoredFile[],onBytes:(bytes:number)=>void)=>Promise<void>;
 /** Asks where to save. Resolves to null if the user cancels. */
 choose:(name:string,bytes:number)=>Promise<Destination|null>;
};

const pad=(value:number)=>String(value).padStart(2,'0');
export const backupName=(date:Date)=>`Granea ${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}.granea`;

/** Writes a backup of `library`, the exact snapshot the caller passes, and of the files on the device it needs. */
export async function createBackup({workshop,library,preferences,app,now=new Date(),check=()=>{},onProgress=()=>{}}:{
 workshop:Workshop;library:Library;preferences:string;app:string;now?:Date;check?:()=>void;onProgress?:(fraction:number)=>void;
}):Promise<CreateResult|null>{
 let destination:Destination|null=null;
 await workshop.clean();
 try{
  const stored=await workshop.list(dataFolders);
  const negatives=new Map<string,Negative|null>();
  for(const {path} of stored){
   if(!inFolder(path,folders.raw+'/photos')||!path.endsWith('.json'))continue;
   const text=await workshop.read(path);
   negatives.set(path,text===null?null:decodeNegative(text));
  }
  const {files,missing}=backupContents(library,stored,path=>negatives.get(path)??null);
  const all=[
   {path:libraryEntry,size:await workshop.make(libraryEntry,encodeLibrary(library))},
   {path:preferencesEntry,size:await workshop.make(preferencesEntry,preferences)},
   ...files,
  ];
  const bytes=all.reduce((sum,file)=>sum+file.size,0),photos=library.photos.length;
  const size=await workshop.make(manifestEntry,encodeManifest({app,created:now.getTime(),library:libraryVersion,photos,missing,bytes,files:all}));
  check();
  destination=await workshop.choose(backupName(now),bytes);
  if(!destination)return null;
  check();
  await workshop.write(destination.uri,[{path:manifestEntry,size},...all],written=>onProgress(bytes?Math.min(1,written/bytes):1));
  if(destination.finish&&!await destination.finish()){
   await destination.discard();
   return null;
  }
  return {photos,bytes,missing};
 }catch(error){
  await destination?.discard();
  throw error;
 }finally{
  await workshop.clean().catch(()=>{});
 }
}
