import {Directory,File,Paths} from 'expo-file-system';
import {uid,type Photo} from '../editor/model';
import {decodeNegative,encodeNegative,negativeKey,rawExtension,cameraSettings,unusedNegatives,type Negative,type RawSettings} from './raw-model';
import {nativeOptions,rawModule} from './raw-module';

/** Separate from the photo folder, whose orphan sweep does not know these files. The native module reads from here. */
const folder='granea-raw';
function directory(name:'files'|'photos'){
 const dir=new Directory(Paths.document,folder,name);
 dir.create({idempotent:true,intermediates:true});
 return dir;
}
const negativeFile=(negative:Pick<Negative,'file'>)=>new File(directory('files'),negative.file);
const linkFile=(key:string)=>new File(directory('photos'),key+'.json');

const storedFiles=(name:'files'|'photos')=>directory(name).list().filter(entry=>entry instanceof File);

function remove(file:File){try{if(file.exists)file.delete();}catch{}}
async function writeLink(key:string,negative:Negative){
 const next=new File(directory('photos'),key+'.next');
 await next.write(encodeNegative(negative));
 await next.move(linkFile(key),{overwrite:true});
}

/*
 * A developed JPEG waits in the cache until its photo exists. Next to it, with the same name, a ticket
 * says which negative it came from: a RAW file also waiting in the cache, or one already stored. The
 * `granea-` prefix lets `clearStaleCache` remove all of them if the photo never comes.
 */
const developedFile=()=>new File(Paths.cache,'granea-raw-'+uid()+'.jpg').uri;
const developedName=/\/(granea-raw-[\w-]+)\.jpg$/;
const beside=(developedUri:string,extension:string)=>{
 const name=developedUri.startsWith(Paths.cache.uri)?developedUri.match(developedName)?.[1]:undefined;
 return name?new File(Paths.cache,name+'.'+extension):undefined;
};
function readTicket(developedUri:string){
 const ticket=beside(developedUri,'json');
 return ticket?.exists?decodeNegative(ticket.textSync()):null;
}

/** Leaves the RAW file a JPEG was developed from ready for `keepNegative`. */
export async function stageNegative(developedUri:string,source:{uri:string;name:string}){
 const extension=rawExtension(source.name);
 const staged=beside(developedUri,extension==='jpg'||extension==='json'?'raw':extension),ticket=beside(developedUri,'json');
 if(!staged||!ticket)throw new Error('No se pudo revelar el archivo RAW.');
 const file=new File(source.uri);
 // Anything outside the cache could be the user's own file.
 if(source.uri.startsWith(Paths.cache.uri))await file.move(staged);
 else await file.copy(staged);
 await ticket.write(encodeNegative({file:staged.name,name:source.name,settings:cameraSettings}));
}

/**
 * Links the photo imported from a developed JPEG to its negative, storing the RAW file if it is new.
 * Resolves to false when the JPEG did not come from a RAW, so it is safe to call for every import.
 */
export async function keepNegative(developedUri:string,photo:Pick<Photo,'uri'>){
 const negative=readTicket(developedUri);
 if(!negative)return false;
 const key=negativeKey(photo);
 if(!key)throw new Error('No se pudo revelar el archivo RAW.');
 const stored=negativeFile(negative);
 const staged=beside(developedUri,rawExtension(negative.file));
 const isNew=!stored.exists;
 if(isNew){
  if(staged?.name!==negative.file||!staged.exists)throw new Error('No se pudo revelar el archivo RAW.');
  await staged.move(stored);
 }
 try{await writeLink(key,negative);}
 catch(error){
  if(isNew)remove(negativeFile(negative));
  throw error;
 }
 return true;
}

/** Deletes a developed JPEG from the cache with everything waiting next to it. Other files are ignored. */
export function discardDeveloped(uri:string){
 const jpeg=beside(uri,'jpg'),ticket=beside(uri,'json');
 if(!jpeg||!ticket)return;
 let negative:Negative|null=null;
 try{negative=readTicket(uri);}catch{}
 const staged=negative&&beside(uri,rawExtension(negative.file));
 if(staged&&staged.name===negative?.file)remove(staged);
 remove(jpeg);
 remove(ticket);
}

/** The negative of a photo, or null when it was not imported from RAW or the file is gone. */
export function findNegative(photo:Pick<Photo,'uri'>):Negative|null{
 const key=negativeKey(photo);
 if(!key)return null;
 try{
  const link=linkFile(key);
  const negative=link.exists?decodeNegative(link.textSync()):null;
  return negative&&negativeFile(negative).exists?negative:null;
 }catch{return null;}
}

/** The RAW file a photo was developed from, which keeps the metadata its JPEG lost. */
export function negativeUri(photo:Pick<Photo,'uri'>){
 const negative=findNegative(photo);
 return negative?negativeFile(negative).uri:undefined;
}

function nativeModule(){
 const module=rawModule();
 if(!module)throw new Error('Esta versión de Granea no incluye el revelado RAW.');
 return module;
}

/** Writes a small JPEG to the cache. The caller deletes it. */
export async function developPreview(negative:Negative,settings:RawSettings,maxSide:number){
 const uri=developedFile();
 return {uri,result:await nativeModule().develop(negativeFile(negative).uri,uri,nativeOptions(settings,maxSide))};
}

/** Develops at full size, with a ticket so the photo made from it keeps the same negative. */
export async function developCopy(negative:Negative,settings:RawSettings){
 const uri=developedFile();
 try{
  await nativeModule().develop(negativeFile(negative).uri,uri,nativeOptions(settings));
  await beside(uri,'json')?.write(encodeNegative({...negative,settings}));
  return uri;
 }catch(error){
  discardDeveloped(uri);
  throw error;
 }
}

/**
 * Deletes negatives that no photo uses anymore. Run it where `removeOrphanFiles` runs, only after the
 * library is stored, and pass `hasPreservedData()`: preserved copies may name photos the library lost.
 */
export function removeUnusedNegatives({photos,preserved}:{photos:readonly Pick<Photo,'uri'>[];preserved:boolean}){
 if(preserved||!new Directory(Paths.document,folder).exists)return 0;
 const links=storedFiles('photos').filter(file=>file.name.endsWith('.json')).map(file=>{
  let negative:Negative|null=null;
  try{negative=decodeNegative(file.textSync());}catch{}
  return {name:file.name,lastModified:file.lastModified,negative};
 });
 const unused=unusedNegatives(photos,links,storedFiles('files').map(({name,lastModified})=>({name,lastModified})),Date.now());
 for(const name of unused.links)remove(new File(directory('photos'),name));
 for(const file of unused.files)remove(negativeFile({file}));
 return unused.files.length;
}
