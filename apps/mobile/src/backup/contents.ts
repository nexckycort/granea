import {referencedFiles,type Library} from '../library/library-codec';
import {negativeKey,type Negative} from '../raw/raw-model';
import {dataFile,folders,inFolder,type StoredFile} from './manifest';

/**
 * Picks the files a backup needs from the ones on the device: those the library names, the negatives of its
 * photos, undeveloped rolls, creative projects and collages. Files waiting for cleanup stay out.
 * `missing` counts files that should be there and are not, so the user can be told.
 */
export function backupContents(library:Library,stored:readonly StoredFile[],negative:(path:string)=>Negative|null){
 const onDevice=new Map(stored.map(file=>[file.path,file]));
 const chosen=new Map<string,StoredFile>();
 let missing=0;
 const add=(path:string)=>{
  const file=onDevice.get(path);
  if(file&&dataFile(path))chosen.set(path,file);
  else missing++;
 };
 for(const path of referencedFiles(library))add(path);

 const keys=new Set(library.photos.map(photo=>negativeKey(photo)));
 const sources=new Set<string>();
 for(const {path} of stored){
  const key=path.match(/^granea-raw\/photos\/([\w-]+)\.json$/)?.[1];
  if(!key||!keys.has(key))continue;
  add(path);
  const record=negative(path);
  if(record)sources.add(folders.raw+'/files/'+record.file);
 }
 for(const path of sources)add(path);

 for(const {path} of stored){
  if(inFolder(path,folders.rolls)||inFolder(path,folders.collages))add(path);
  if(!inFolder(path,folders.projects))continue;
  // A project's previous copy only matters when an interrupted save left it alone. See `project-files.ts`.
  if(path.endsWith('.json')||(path.endsWith('.bak')&&!onDevice.has(path.replace(/bak$/,'json'))))add(path);
 }
 return {files:[...chosen.values()],missing};
}
