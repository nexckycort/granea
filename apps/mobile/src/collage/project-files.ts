import {Directory,File,Paths} from 'expo-file-system';
import {uid,type Photo} from '../editor/model';
import {createQueue} from '../lib/serial';
import type {Board} from './composition';
import type {Picture} from './layout';
import {IncompatibleProject,collageFiles,collageFolder,decodeProject,encodeProject,mapPhotoFiles,mapPictures,photoFiles,pictureFiles,projectFiles,type CollageKind,type CollageProject} from './project-codec';

export type SavedCollage={id:string;project:CollageProject};

/** Copies, writes and cleanup take turns, so a cleanup never sees a project that is halfway to disk. */
const enqueue=createQueue();
/** Files of the open board. The board may use them before, or after, the saved project mentions them. */
const claimed=new Set<string>();

function folder(path:string){
 const dir=new Directory(Paths.document,path);
 dir.create({idempotent:true,intermediates:true});
 return dir;
}
function remove(file:File){try{if(file.exists)file.delete();}catch{}}
function projectFile(id:string,extension:'json'|'tmp'|'bak'){
 if(!/^[a-z0-9]+$/.test(id))throw new Error('Nombre de archivo no válido.');
 return new File(folder(collageFolder),id+'.'+extension);
}

const baseName=(uri:string)=>decodeURIComponent(uri.split(/[?#]/)[0]).split('/').at(-1)!;
/** Library files have unique names and never change, so every project shares one copy of each. */
const libraryFile=(uri:string)=>uri.startsWith(Paths.document.uri)&&/^[\w-]+\.\w+$/.test(baseName(uri));

async function own(uri:string){
 const files=folder(collageFiles);
 if(uri.startsWith(files.uri))return uri;
 const extension=/\.(\w{2,5})$/.exec(baseName(uri))?.[1]?.toLowerCase()??'jpg';
 const target=new File(files,libraryFile(uri)?baseName(uri):uid()+'.'+extension);
 claimed.add(target.uri);
 const {uri:owned}=target;
 if(target.exists)return owned;
 const source=new File(uri);
 // Moving the temporary copies made by the picker avoids storing the photo twice.
 if(uri.startsWith(Paths.cache.uri))await source.move(target);
 else{
  // A copy cut short by a crash must not pass for the photo later.
  const part=new File(files,uid()+'.part');
  try{
   await source.copy(part);
   await part.move(target);
  }catch(error){remove(part);throw error;}
 }
 return owned;
}

/** The library keeps long histories. A collage only needs the original and the current edit to compare and undo. */
function shortHistory(photo:Photo):Photo{
 const {history}=photo;
 return history.length>2?{...photo,history:[history[0],history.at(-1)!]}:photo;
}

/** Gives a project its own copies of everything a picture needs, so it survives changes to the library. */
export function adoptPicture(picture:Picture):Promise<Picture>{
 return enqueue(async()=>{
  const source=picture.source&&shortHistory(picture.source);
  const paths=new Map<string,string>();
  for(const uri of new Set([picture.uri,picture.preview,...(source?photoFiles(source):[])])){
   // One copy at a time keeps memory and storage traffic low on small phones.
   // oxlint-disable-next-line no-await-in-loop
   paths.set(uri,await own(uri));
  }
  const path=(uri:string)=>paths.get(uri)??uri;
  return {...picture,uri:path(picture.uri),preview:path(picture.preview),...(source?{source:mapPhotoFiles(source,path)}:{})};
 });
}

/** Lets the next cleanup consider the files of a board that was closed. */
export const releaseFiles=()=>enqueue(()=>{claimed.clear();return Promise.resolve();});

export const readCollage=(id:string)=>enqueue(()=>read(id));

async function read(id:string):Promise<SavedCollage>{
 let failure:unknown;
 // A backup without a primary file indicates an interrupted replacement.
 for(const extension of ['json','bak'] as const){
  const file=projectFile(id,extension);
  if(!file.exists)continue;
  // The backup is only needed when the primary file cannot be read.
  // oxlint-disable-next-line no-await-in-loop
  try{return {id,project:decodeProject(await file.text(),Paths.document.uri)};}
  catch(error){
   // A newer build wrote this file. An older backup must not replace it.
   if(error instanceof IncompatibleProject)throw error;
   failure??=error;
  }
 }
 throw failure??new Error('Proyecto no válido.');
}

async function replace({id,project}:SavedCollage){
 const raw=encodeProject(project);
 decodeProject(raw,Paths.document.uri);
 const temp=projectFile(id,'tmp'),file=projectFile(id,'json');
 await temp.write(raw);
 if(await temp.text()!==raw)throw new Error('No se pudo completar la escritura.');
 if(file.exists){
  // Never let an unreadable file take the place of the last good copy.
  let readable=true;
  try{decodeProject(await file.text(),Paths.document.uri);}catch{readable=false;}
  if(readable)await file.move(projectFile(id,'bak'),{overwrite:true});
 }
 await temp.move(projectFile(id,'json'),{overwrite:true});
}

async function readAll(){
 const ids=new Set<string>();
 for(const entry of folder(collageFolder).list()){
  const match=/^([a-z0-9]+)\.(json|bak)$/.exec(entry.name);
  if(entry instanceof File&&match)ids.add(match[1]);
 }
 const projects:SavedCollage[]=[];
 const backupFiles=new Set<string>();
 let canSweep=true;
 let unreadable=0;
 for(const id of ids){
  // Limit concurrent file reads on phones with a large project collection.
  // oxlint-disable-next-line no-await-in-loop
  try{projects.push(await read(id));}
  catch{unreadable++;continue;}
  // The next open may fall back to this revision if the primary becomes unreadable.
  const backup=projectFile(id,'bak');
  if(backup.exists){
   try{
    // Keep only paths while reading one project at a time.
    // oxlint-disable-next-line no-await-in-loop
    const previous=decodeProject(await backup.text(),Paths.document.uri);
    for(const uri of projectFiles(previous))backupFiles.add(baseName(uri));
   }catch{canSweep=false;}
  }
 }
 return {projects,unreadable,backupFiles,canSweep};
}

/** Deletes the copies that no project uses. An unreadable project may need any of them, so it stops the cleanup. */
function sweep({projects,unreadable,backupFiles,canSweep}:Awaited<ReturnType<typeof readAll>>){
 if(unreadable||!canSweep)return;
 // Names are compared because the system can report the same folder under two paths.
 const used=new Set([...claimed,...projects.flatMap(({project})=>[...projectFiles(project)])].map(baseName));
 for(const file of folder(collageFiles).list())if(file instanceof File&&!used.has(file.name)&&!backupFiles.has(file.name))remove(file);
}

export function listCollages(kind?:CollageKind){
 return enqueue(async()=>{
  const all=await readAll();
  sweep(all);
  const entries=all.projects.filter(({project})=>!kind||project.kind===kind).sort((a,b)=>b.project.updated-a.project.updated);
  return {entries,unreadable:all.unreadable};
 });
}
export const writeCollage=(entry:SavedCollage)=>enqueue(()=>replace(entry));

/** Stores the cover of a project, unless the project changed or was deleted while it was drawn. */
export function saveCover({id,project}:SavedCollage,uri:string){
 return enqueue(async()=>{
  try{
   if((await read(id)).project.updated!==project.updated)return undefined;
   const entry={id,project:{...project,cover:await own(uri)}};
   await replace(entry);
   return entry;
  }finally{remove(new File(uri));}
 });
}

export function removeCollage(id:string){
 return enqueue(async()=>{
  // The backup goes first. Left alone, it would bring the project back.
  for(const extension of ['tmp','bak','json'] as const){
   const file=projectFile(id,extension);
   if(file.exists)file.delete();
  }
  sweep(await readAll());
 });
}

/** Empties the frames whose files are gone, so a damaged project still opens and the photo can be replaced. */
export function withoutMissing(board:Board){
 let missing=0;
 const available=mapPictures(board,picture=>{
  if([...pictureFiles(picture)].every(uri=>new File(uri).exists))return picture;
  missing++;
  return undefined;
 });
 return {board:missing?available:board,missing};
}
