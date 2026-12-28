import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,renameSync,rmSync,statSync,writeFileSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {freshEdit,type Edit,type Photo,type Step} from '../../src/editor/model.ts';
import {commitLibrary} from '../../src/library/commit.ts';
import {blank,contentKey,decodeLibrary,encodeLibrary,libraryVersion,type Library} from '../../src/library/library-codec.ts';
import {createPersister} from '../../src/library/persister.ts';
import {createBackup,type Workshop} from '../../src/backup/create.ts';
import {decodeManifest,safePath,type StoredFile} from '../../src/backup/manifest.ts';
import {restoreBackup,settleRestore,type Commit,type Disk,type Host} from '../../src/backup/restore.ts';
import type {Mode} from '../../src/backup/plan.ts';

export type Archive=Map<string,Buffer>;
export class Crash extends Error{}

/** A phone with real files. `crashAfter` stops the process before that many changes to the disk have been made. */
export class Phone{
 readonly directory:string;
 library:Library=blank;
 preferences='{}';
 preserved=false;
 crashAfter=Infinity;
 changes=0;
 storeFails=false;
 constructor(directory=mkdtempSync(join(tmpdir(),'granea-backup-'))){this.directory=directory;}
 get root(){return pathToFileURL(this.directory).href+'/';}
 path=(name:string)=>join(this.directory,name);
 put(name:string,text:string){mkdirSync(dirname(this.path(name)),{recursive:true});writeFileSync(this.path(name),text);}
 text=(name:string)=>readFileSync(this.path(name),'utf8');
 has=(name:string)=>existsSync(this.path(name));
 dispose(){rmSync(this.directory,{recursive:true,force:true});}

 private change<T>(run:()=>T){
  if(this.changes>=this.crashAfter)throw new Crash('killed');
  this.changes++;
  return run();
 }
 private walk(folder:string):StoredFile[]{
  if(!existsSync(this.path(folder)))return [];
  return readdirSync(this.path(folder),{withFileTypes:true}).flatMap(entry=>{
   const name=folder+'/'+entry.name;
   return entry.isDirectory()?this.walk(name):[{path:name,size:statSync(this.path(name)).size}];
  });
 }
 /** Every file with its content, except the library's own copies. Equal data in another order counts as equal. */
 tree(){
  const names=readdirSync(this.directory).filter(name=>name!=='granea-library').flatMap(name=>this.walk(name));
  return Object.fromEntries(names.map(({path})=>[path,path.endsWith('.json')?JSON.parse(this.text(path)) as unknown:this.text(path)]));
 }

 disk():Disk{
  const safe=(path:string)=>{if(!safePath(path))throw new Error('unsafe '+path);return this.path(path);};
  return {
   root:this.root,
   list:folders=>Promise.resolve(folders.flatMap(folder=>this.walk(folder))),
   read:path=>Promise.resolve(existsSync(safe(path))?this.text(path):null),
   write:async(path,text)=>this.change(()=>{safe(path);this.put(path,text);}),
   move:async(moves,replace)=>{
    for(const {from,to} of moves){
     if(replace&&!existsSync(safe(from)))continue;
     if(!replace&&existsSync(safe(to)))throw new Error('exists '+to);
     this.change(()=>{mkdirSync(dirname(safe(to)),{recursive:true});renameSync(safe(from),safe(to));});
    }
   },
   remove:async paths=>{for(const path of paths)if(existsSync(safe(path)))this.change(()=>rmSync(safe(path),{recursive:true}));},
   identical:(a,b)=>Promise.resolve(this.has(a)&&this.has(b)&&readFileSync(safe(a)).equals(readFileSync(safe(b)))),
  };
 }
 host():Host{
  return {
   savedKey:()=>Promise.resolve(contentKey(this.text('granea-library/library.json'))),
   seal:()=>this.change(()=>copyFileSync(this.path('granea-library/library.json'),this.path('granea-library/backup.json'))),
   preserved:()=>this.preserved,
   applyPreferences:async raw=>{this.change(()=>{this.preferences=raw;});},
  };
 }
 /** The same steps as `store` in storage.ts. */
 store=async(value:Library)=>{
  if(this.storeFails)throw new Error('ENOSPC');
  this.change(()=>this.put('granea-library/next.json',encodeLibrary(value)));
  if(this.has('granea-library/library.json'))this.change(()=>copyFileSync(this.path('granea-library/library.json'),this.path('granea-library/backup.json')));
  this.change(()=>renameSync(this.path('granea-library/next.json'),this.path('granea-library/library.json')));
 };
 async save(library:Library){this.library=library;await this.store(library);}
 load(){this.library=decodeLibrary(this.text('granea-library/library.json'),this.root).library;return this.library;}
 /** What the app does at launch after its process was killed. */
 async restart(crashAfter=Infinity){
  const phone=new Phone(this.directory);
  phone.preferences=this.preferences;
  phone.preserved=this.preserved;
  phone.load();
  phone.crashAfter=crashAfter;
  const outcome=await settleRestore(phone.disk(),phone.host(),phone.library);
  return {phone,outcome};
 }

 async backup():Promise<Archive>{
  const made=new Map<string,Buffer>(),archive:Archive=new Map();
  const {list,read}=this.disk();
  const workshop:Workshop={
   list,read,clean:async()=>{made.clear();return Promise.resolve();},
   make:(name,text)=>{made.set(name,Buffer.from(text));return Promise.resolve(Buffer.byteLength(text));},
   choose:()=>Promise.resolve({uri:'archive',discard:()=>Promise.resolve()}),
   write:(_,files)=>{for(const {path} of files)archive.set(path,made.get(path)??readFileSync(this.path(path)));return Promise.resolve();},
  };
  await createBackup({workshop,library:this.library,preferences:JSON.stringify({version:1,presetFavorites:['F400']}),app:'0.2.2'});
  return archive;
 }
 async restore(archive:Archive,mode:Mode='merge',check?:()=>void){
  const manifest=decodeManifest(archive.get('manifest.json')!.toString(),libraryVersion);
  const writer=createPersister(this.store,()=>{},()=>this.host().seal());
  const commit:Commit=(...steps)=>commitLibrary({read:()=>this.library,writer,hold:()=>{},show:update=>{this.library=update(this.library);}},...steps);
  return restoreBackup({
   disk:this.disk(),host:this.host(),manifest,mode,commit,check,library:()=>this.library,
   extract:async(folder,files)=>{for(const {path} of files)this.change(()=>{
    mkdirSync(dirname(this.path(folder+'/'+path)),{recursive:true});
    writeFileSync(this.path(folder+'/'+path),archive.get(path)!);
   });},
  });
 }

 /** Adds a photo with its three files, whose content comes from `pixels`. */
 photo(id:string,edits:Partial<Edit>[]=[],{pixels=id,...rest}:Partial<Photo>&{pixels?:string}={}):Photo{
  for(const suffix of ['','-preview','-thumb'])this.put(`granea-photos/${id}${suffix}.jpg`,pixels+suffix);
  const uri=(suffix='')=>this.root+`granea-photos/${id}${suffix}.jpg`;
  const history:Step[]=[{name:'Original',edit:freshEdit(),time:1},...edits.map((edit,index)=>({name:'Luz',edit:{...freshEdit(),...edit},time:index+2}))];
  return {id,uri:uri(),preview:uri('-preview'),thumb:uri('-thumb'),name:id,width:40,height:30,created:10,favorite:false,edit:history.at(-1)!.edit,history,...rest};
 }
}
