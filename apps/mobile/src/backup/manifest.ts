import {photoFolder} from '../library/library-codec';
import {finite,isObject,text} from '../lib/validate';

export type StoredFile={path:string;size:number};
export type Manifest={app:string;created:number;library:number;photos:number;missing:number;bytes:number;files:StoredFile[]};

/** Independent of the library version, which the manifest also records. */
export const manifestVersion=1;
export const libraryEntry='library.json',preferencesEntry='preferences.json',manifestEntry='manifest.json';
/** Everything Granea keeps in the document directory besides the library file. A missing folder is fine. */
export const folders={photos:photoFolder,raw:'granea-raw',rolls:'granea-rolls',projects:'granea-projects',collages:'granea-collages'} as const;
export const dataFolders=Object.values(folders);

const maxFiles=300_000,maxFile=2**31-1,maxLibrary=128*1024*1024;
export const damaged='La copia de seguridad está dañada o incompleta.';
export class BackupProblem extends Error{}

const segment=/^[\w-][\w.-]{0,199}$/;
/** The native module applies the same rule before it touches any file. */
export const safePath=(path:string)=>path.length<=512&&path.split('/').every(part=>segment.test(part));
export const inFolder=(path:string,folder:string)=>path.startsWith(folder+'/');
/** Whether a backup may hold this file: a data file in one of the known folders, never the library itself. */
export const dataFile=(path:string)=>safePath(path)&&dataFolders.some(folder=>inFolder(path,folder));

export function encodeManifest({files,...rest}:Manifest){
 return JSON.stringify({format:'granea-backup',version:manifestVersion,...rest,files:files.map(({path,size})=>[path,size])});
}

const count=(value:unknown):value is number=>finite(value)&&Number.isSafeInteger(value)&&value>=0;

/** Reads a manifest from a file anyone could have made. Nothing is extracted unless all of it is valid. */
export function decodeManifest(raw:string,libraryVersion:number):Manifest{
 let value:unknown;
 try{value=JSON.parse(raw);}catch{throw new BackupProblem(damaged);}
 if(!isObject(value)||value.format!=='granea-backup')throw new BackupProblem('Este archivo no es una copia de seguridad de Granea.');
 if(!count(value.version)||value.version<1||!count(value.library)||value.library<1)throw new BackupProblem(damaged);
 if(value.version>manifestVersion||value.library>libraryVersion)
  throw new BackupProblem('Esta copia se creó con una versión más reciente de Granea. Actualiza la app para restaurarla.');
 const {created,photos,missing,bytes}=value;
 if(!count(created)||!count(photos)||!count(missing)||!count(bytes)||!Array.isArray(value.files)||value.files.length>maxFiles)throw new BackupProblem(damaged);
 const files:StoredFile[]=[];
 const names=new Set<string>(),parents=new Set<string>();
 let total=0;
 for(const item of value.files as unknown[]){
  if(!Array.isArray(item)||item.length!==2)throw new BackupProblem(damaged);
  const [path,size]=item as unknown[];
  if(typeof path!=='string'||!count(size)||size>maxFile)throw new BackupProblem(damaged);
  if(files.length<2?path!==[libraryEntry,preferencesEntry][files.length]||size>maxLibrary:!dataFile(path))throw new BackupProblem(damaged);
  // Names that differ only in case would overwrite each other on some file systems.
  const name=path.toLowerCase();
  if(names.has(name))throw new BackupProblem(damaged);
  names.add(name);
  for(let end=name.lastIndexOf('/');end>0;end=name.lastIndexOf('/',end-1))parents.add(name.slice(0,end));
  total+=size;
  files.push({path,size});
 }
 if(files.length<2||total!==bytes||[...parents].some(parent=>names.has(parent)))throw new BackupProblem(damaged);
 return {app:text(value.app,40,'?'),created,library:value.library,photos,missing,bytes,files};
}
