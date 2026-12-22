import {Directory,File,Paths} from 'expo-file-system';
import {decodeDraft,type Draft} from './project-codec';

export type Entry={id:string;data:Draft};
function directory(){
 const dir=new Directory(Paths.document,'granea-projects');
 dir.create({idempotent:true,intermediates:true});
 return dir;
}
function files(id:string){
 if(!/^[a-z0-9]+$/.test(id))throw new Error('Nombre de archivo no válido.');
 const root=directory();
 return {file:new File(root,id+'.json'),temp:new File(root,id+'.tmp'),backup:new File(root,id+'.bak')};
}
export async function listProjects(){
 const entries:Entry[]=[];
 let unreadable=0;
 const ids=new Set<string>();
 for(const f of directory().list()){
  const match=/^([a-z0-9]+)\.(json|bak)$/.exec(f.name);
  if(f instanceof File&&match)ids.add(match[1]);
 }
 for(const id of ids){
  const {file,backup}=files(id);
  try{
   // A backup without a primary file indicates an interrupted replacement.
   // Limit concurrent file reads on phones with a large project collection.
   // oxlint-disable-next-line no-await-in-loop
   entries.push({id,data:decodeDraft(await (file.exists?file:backup).text())});
  }catch{unreadable++;}
 }
 return {entries:entries.sort((a,b)=>b.data.updated-a.data.updated),unreadable};
}
export async function writeProject({id,data}:Entry){
 const {file,temp,backup}=files(id);
 const raw=JSON.stringify(data);
 decodeDraft(raw);
 await temp.write(raw);
 if(await temp.text()!==raw)throw new Error('No se pudo completar la escritura.');
 if(file.exists)await file.move(backup,{overwrite:true});
 await temp.move(files(id).file);
}
export function removeProject(id:string){
 const {file,temp,backup}=files(id);
 if(temp.exists)temp.delete();
 if(backup.exists)backup.delete();
 if(file.exists)file.delete();
}
