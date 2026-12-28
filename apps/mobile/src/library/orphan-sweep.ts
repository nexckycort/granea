import {Directory,File,Paths} from 'expo-file-system';
import {backupModule} from '../backup/backup-module';
import {safePath} from '../backup/manifest';
import {restoreFolder} from '../backup/plan';
import {removeUnusedNegatives} from '../raw/raw-files';
import {orphanFiles,photoFolder,storedPath,type Library} from './library-codec';

const documentFile=(path:string)=>new File(Paths.document,...path.split('/'));
/** Null for a file that is gone by now, which keeps it out of the sweep. */
function changed(path:string){try{return documentFile(path).lastModified;}catch{return null;}}

/** Every file in the photo folder. The native module lists it off the JS thread and needs no object per file. */
async function photoFolderFiles(){
 const native=backupModule();
 if(native)return (await native.list([photoFolder])).map(({path})=>path);
 const paths:string[]=[];
 const collect=(folder:Directory)=>{
  for(const entry of folder.list()){
   if(entry instanceof Directory)collect(entry);
   else paths.push(storedPath(entry.uri));
  }
 };
 const folder=new Directory(Paths.document,photoFolder);
 if(folder.exists)collect(folder);
 return paths;
}

const together=<T,>(a:T[],b:T[])=>[...new Set([...a,...b])];

/**
 * Deletes files in the photo folder that the library no longer references, such as originals from
 * interrupted imports and replaced composition sources. Run it only after `saved` is stored.
 *
 * The app stays usable while the folder is listed, so everything is decided again afterwards, and nothing may
 * wait between that decision and the last deletion. `current` returns undefined when the library on screen is
 * not to be trusted, which skips the sweep until the next launch.
 */
export async function removeOrphanFiles(saved:Library,current:()=>Library|undefined,preserved:()=>boolean){
 if(!saved.photos.length||preserved())return 0;
 const paths=await photoFolderFiles();
 const shown=current();
 // A restore moves its files here before the library names them, and may reuse one that nothing names yet.
 if(!shown?.photos.length||preserved()||new Directory(Paths.document,restoreFolder).exists)return 0;
 // Undo can bring back a photo that left the screen after `saved` was stored.
 const library=shown===saved?saved:{...saved,photos:together(saved.photos,shown.photos),recipes:together(saved.recipes,shown.recipes)};
 let removed=removeUnusedNegatives({photos:library.photos,preserved:false});
 const files=paths.map(path=>({path,get lastModified(){return changed(path);}}));
 for(const {path} of orphanFiles(library,files,Date.now())){
  // Granea never writes other names. One could be spelled differently in the library, where paths are URIs.
  if(!safePath(path))continue;
  try{documentFile(path).delete();removed++;}catch{}
 }
 return removed;
}
