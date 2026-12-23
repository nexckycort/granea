import {Directory,File,Paths} from 'expo-file-system';

/** The system pickers copy every chosen file here and never delete it. */
const pickerFolders=['ImagePicker','DocumentPicker'] as const;
/** Finished files leave this folder at once. An interrupted import can leave one behind. */
const scratchFolders=[...pickerFolders,'ImageManipulator'];
const scratchName=/^(granea-|creative-)/;
const dayMs=24*60*60*1000;

/**
 * Deletes copies made by the pickers once nothing reads them. The path is rebuilt inside the cache, so a
 * file of the user or of the library is never touched, whatever the picker returned.
 */
export function discardPicked(...uris:string[]){
 for(const uri of uris){
  const [name,folder]=uri.split(/[?#]/)[0].split('/').reverse();
  if(!name||!pickerFolders.some(item=>item===folder))continue;
  try{const file=new File(Paths.cache,folder,name);if(file.exists)file.delete();}catch{}
 }
}

/**
 * Removes exports and shared files that the system share sheet may have kept open, and the leftovers of
 * pickers and interrupted imports, once they are a day old. Run it at launch, when no screen uses them.
 */
export function clearStaleCache(now=Date.now()){
 const sweep=(folder:Directory,matches:(name:string)=>boolean)=>{
  try{
   if(!folder.exists)return;
   for(const entry of folder.list()){
    if(!(entry instanceof File)||!matches(entry.name))continue;
    try{if((entry.lastModified??now)<now-dayMs)entry.delete();}catch{}
   }
  }catch{}
 };
 sweep(new Directory(Paths.cache),name=>scratchName.test(name));
 for(const name of scratchFolders)sweep(new Directory(Paths.cache,name),()=>true);
}
