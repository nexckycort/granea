import {Directory,File,Paths} from 'expo-file-system';
import {uid} from '../editor/model';
import {headerBytes,inboxFile,maxReceivedBytes,photoFormat,receivedName,type Arrival,type Failure,type ReceivedPhoto} from './incoming';

/** The Android module writes here. Nothing outside this folder is ever deleted. */
const folder=()=>new Directory(Paths.cache,'granea-incoming');
const inFolder=(uri:string)=>uri.startsWith(folder().uri.replace(/\/*$/,'/'));

export function discardReceived(uri:string){
 if(!inFolder(uri))return;
 try{const file=new File(uri);if(file.exists)file.delete();}catch{}
}

/** Android sweeps on its own. Call this on iOS before the first photo of the process. */
export function sweepReceived(){
 const received=folder();
 if(!received.exists)return;
 for(const entry of received.list())if(entry instanceof File)discardReceived(entry.uri);
}

/** Moves the copy iOS made for Granea out of the Inbox. A link delivered twice finds no file and is ignored. */
export async function takeFromInbox(url:string|null):Promise<Arrival|null>{
 const found=inboxFile(url,Paths.document.uri);
 if(!found)return null;
 const source=new File(found.uri);
 if(!source.exists)return null;
 try{
  if((source.size??0)>maxReceivedBytes){source.delete();return {files:[],failures:['large'],skipped:0};}
  const received=folder();
  received.create({idempotent:true,intermediates:true});
  const id=uid();
  await source.move(new File(received,id));
  return {files:[{id,name:found.name}],failures:[],skipped:0};
 }catch{return {files:[],failures:['unreadable'],skipped:0};}
}

function readHeader(file:File){
 const handle=file.open();
 try{return handle.readBytesSync(headerBytes);}finally{handle.close();}
}

/** Keeps the files Granea can open, named after their real format, and deletes the others. */
export async function sortArrivals(arrivals:Arrival[]){
 const photos:ReceivedPhoto[]=[],failures:Failure[]=arrivals.flatMap(arrival=>arrival.failures);
 for(const {id,name} of arrivals.flatMap(arrival=>arrival.files)){
  const file=new File(folder(),id);
  try{
   const format=photoFormat(readHeader(file),name);
   if(!format){failures.push('unsupported');discardReceived(file.uri);continue;}
   const target=new File(folder(),id+'.'+format.extension);
   await file.move(target);
   photos.push({uri:target.uri,name:receivedName(name,format.extension),received:format.received});
  }catch{failures.push('unreadable');discardReceived(file.uri);}
 }
 return {photos,failures,skipped:arrivals.reduce((sum,arrival)=>sum+arrival.skipped,0)};
}
