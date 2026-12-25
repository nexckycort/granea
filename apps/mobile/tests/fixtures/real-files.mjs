import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** The calls of expo-file-system that the camera uses, on a real temporary folder that is deleted at the end. */
export const home=fs.mkdtempSync(path.join(os.tmpdir(),'granea-camera-'));
process.on('exit',()=>fs.rmSync(home,{recursive:true,force:true}));

/** Set `move` or `write` to a function that tells which files fail, as a full disk does. */
export const failure={};
const join=parts=>path.join(...parts.map(part=>typeof part==='string'?part:part.uri));
class Entry{
 constructor(...parts){this.uri=join(parts);}
 get name(){return path.basename(this.uri);}
 get exists(){return fs.existsSync(this.uri);}
 delete(){fs.rmSync(this.uri,{recursive:true});}
}
class File extends Entry{
 async text(){return fs.readFileSync(this.uri,'utf8');}
 async write(value){
  if(failure.write?.(this))throw new Error('disk full');
  fs.writeFileSync(this.uri,value);
 }
 async move(target){
  if(failure.move?.(target))throw new Error('disk full');
  fs.renameSync(this.uri,target.uri);this.uri=target.uri;
 }
}
class Directory extends Entry{
 create(){fs.mkdirSync(this.uri,{recursive:true});}
 list(){return fs.readdirSync(this.uri,{withFileTypes:true}).map(item=>new (item.isDirectory()?Directory:File)(this.uri,item.name));}
}
export const realFileSystem={File,Directory,Paths:{document:home}};

const store=path.join(home,'granea-rolls');
export const folders=()=>fs.existsSync(store)?fs.readdirSync(store).sort():[];
export const inFolder=(folder,name)=>path.join(store,folder,name);
/** A photo the camera has just written to the cache. */
export const shoot=(name,width=40,height=30)=>{const uri=path.join(home,name+'.jpg');fs.writeFileSync(uri,name);return {uri,width,height};};
export const pixels=uri=>fs.readFileSync(uri,'utf8');
export async function until(ready){
 for(let tries=0;!ready();tries++){
  if(tries>2000)throw new Error('timed out waiting for '+ready);
  await new Promise(resolve=>setTimeout(resolve,2));
 }
}
