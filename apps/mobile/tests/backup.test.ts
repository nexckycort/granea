import {expect,test} from 'bun:test';
import {backupState,canCancel} from '../src/backup/backup-state.ts';
import {backupContents} from '../src/backup/contents.ts';
import {backupName,createBackup,type Workshop} from '../src/backup/create.ts';
import {backupErrorMessage,Cancelled,formatBytes,isCancelled,SpaceProblem} from '../src/backup/errors.ts';
import {dataFile,decodeManifest,encodeManifest,safePath,type Manifest} from '../src/backup/manifest.ts';
import {freeId,interleave,mergeAlbums,mergeSettings,relation} from '../src/backup/merge-library.ts';
import {renamePhotoIds,sameValue} from '../src/backup/same.ts';
import {defaults,freshEdit,type Photo} from '../src/editor/model.ts';
import {translators} from '../src/i18n/copy.ts';
import {commitLibrary} from '../src/library/commit.ts';
import {blank,libraryVersion,type Library} from '../src/library/library-codec.ts';
import {createPersister} from '../src/library/persister.ts';

const failure=(work:Promise<unknown>)=>work.then(()=>'',(error:unknown)=>String(error));
const files=[{path:'library.json',size:10},{path:'preferences.json',size:2},{path:'granea-photos/a.jpg',size:5}];
const manifest:Manifest={app:'0.2.2',created:1,library:libraryVersion,photos:1,missing:0,bytes:17,files};
const raw=JSON.parse(encodeManifest(manifest)) as Record<string,unknown>;
const decode=(change:object)=>decodeManifest(JSON.stringify({...raw,...change}),libraryVersion);
/** Swaps the third file, keeping the total right so only the file itself can be at fault. */
const withFile=(path:unknown,size:unknown=5)=>decode({files:[['library.json',10],['preferences.json',2],[path,size]],bytes:12+(typeof size==='number'?size:0)});

test('a manifest survives a round trip',()=>{
 expect(decodeManifest(encodeManifest(manifest),libraryVersion)).toEqual(manifest);
});

test('a manifest from a newer Granea is not called damaged',()=>{
 expect(()=>decode({version:2})).toThrow('versión más reciente');
 expect(()=>decode({library:libraryVersion+1})).toThrow('versión más reciente');
 expect(()=>decode({format:'zip'})).toThrow('no es una copia');
 expect(decode({library:1}).library).toBe(1);
});

test('paths that could leave the backup or reach other files are rejected',()=>{
 const bad=['../library.json','granea-photos/../../x','/granea-photos/a','granea-photos//a','granea-photos/./a','granea-photos/','granea-photos','granea-photos\\a','granea-photos/a\0','granea-photos/.a',
  'C:/a','file:///a','granea-photos/%2e%2e/a','granea-photos/ñ','granea-photos/a b','other/a','granea-library/library.json','granea-restore/journal.json','library.json','manifest.json','granea-photos/'+'a'.repeat(201),
  'granea-photos/'+'a/'.repeat(300)+'a','',null,7];
 for(const path of bad)expect(()=>withFile(path)).toThrow('dañada');
 for(const path of ['granea-photos/recipes/a-1_B.jpg','granea-raw/files/x.dng','granea-rolls/roll-1.ab/0.jpg','granea-collages/a/b.json','granea-projects/a.json'])expect(withFile(path).files[2].path).toBe(path);
 expect(safePath('a/..')).toBe(false);
 expect(dataFile('preferences.json')).toBe(false);
});

test('sizes, totals, duplicates and order must be consistent',()=>{
 for(const size of [-1,1.5,2**31,Number.MAX_VALUE,null,'5'])expect(()=>withFile('granea-photos/a.jpg',size)).toThrow('dañada');
 expect(()=>decode({bytes:18})).toThrow('dañada');
 const list=raw.files as [string,number][];
 for(const extra of ['granea-photos/a.jpg','granea-photos/A.JPG','granea-photos/a.jpg/b'])expect(()=>decode({files:[...list,[extra,0]]})).toThrow('dañada');
 expect(()=>decode({files:list.slice(1),bytes:7})).toThrow('dañada');
 expect(()=>decode({files:[list[1],list[0],list[2]]})).toThrow('dañada');
 for(const value of [{files:{}},{files:[...list,['x']]},{photos:-1},{created:'x'},{version:0},{bytes:undefined}])expect(()=>decode(value)).toThrow('dañada');
 for(const text of ['','{','[]','null'])expect(()=>decodeManifest(text,libraryVersion)).toThrow();
});

const photo=(id:string,edits:number[],rest:Partial<Photo>={}):Photo=>{
 const history=[0,...edits].map((exposure,time)=>({name:'',edit:{...freshEdit(),exposure},time}));
 return {id,uri:'file:///d/granea-photos/'+id+'.jpg',preview:'file:///d/granea-photos/'+id+'-p.jpg',name:id,width:4,height:3,created:0,favorite:false,edit:history.at(-1)!.edit,history,...rest};
};

test('histories decide whether a copy is contained, newer or edited apart',()=>{
 expect(relation(photo('a',[5]),photo('a',[5]))).toBe('kept');
 expect(relation(photo('a',[5,9]),photo('a',[5]))).toBe('kept');
 expect(relation(photo('a',[5]),photo('a',[5,9]))).toBe('behind');
 expect(relation(photo('a',[5]),photo('a',[9]))).toBe('diverged');
 // Resetting an edit is a later step, so the backup must not undo it.
 expect(relation(photo('a',[5,0]),photo('a',[5]))).toBe('kept');
});

test('ids, albums, settings and order merge without losing the device side',()=>{
 const taken=new Set(['a','ar1']);
 expect([freeId('a',taken),freeId('b',taken),freeId('b',taken)]).toEqual(['ar2','b','br1']);
 const {ids,added}=mergeAlbums([{id:'1',name:'Viajes'},{id:'2',name:'Casa'}],[{id:'2',name:'Hogar'},{id:'9',name:'Viajes'},{id:'3',name:'Mar'}]);
 expect([...ids]).toEqual([['2','2'],['9','1'],['3','3']]);
 expect(added).toEqual([{id:'3',name:'Mar'}]);
 expect(mergeSettings(defaults,{...defaults,quality:80}).quality).toBe(80);
 expect(mergeSettings({...defaults,info:true},{...defaults,quality:80}).quality).toBe(95);
 const at=(id:string,created:number)=>photo(id,[],{created});
 expect(interleave([at('a',9),at('b',2),at('c',5)],[at('x',10),at('y',4),at('z',1)]).map(item=>item.id)).toEqual(['x','a','y','b','c','z']);
});

test('values compare as saved JSON does and only photo references are renamed',()=>{
 expect(sameValue({a:1,b:undefined},{a:1})).toBe(true);
 expect(sameValue({a:[1,{b:2}]},{a:[1,{b:3}]})).toBe(false);
 expect(sameValue([],{})).toBe(false);
 const rename=(id:string)=>id==='a'?'b':id;
 const data={name:'a',photos:['a','ab'],original:['a'],developed:['ab']};
 expect(renamePhotoIds('granea-collages/one/data.json',data,rename)).toEqual({...data,photos:['b','ab']});
 expect(renamePhotoIds('granea-rolls/one/copies.json',data,rename)).toEqual({...data,original:['b']});
 expect(renamePhotoIds('granea-rolls/one/shot.json',data,rename)).toEqual(data);
});

test('a backup takes what the library needs, not leftovers, and counts what is missing',()=>{
 const library={...blank,photos:[photo('a',[]),photo('gone',[])]};
 const stored=['granea-photos/a.jpg','granea-photos/a-p.jpg','granea-photos/orphan.jpg','granea-raw/photos/a.json','granea-raw/photos/old.json','granea-raw/files/a.dng','granea-raw/files/old.dng',
  'granea-rolls/roll-1.x/0.jpg','granea-projects/p.json','granea-projects/p.bak','granea-projects/q.bak','granea-projects/q.tmp','granea-collages/c/data.json','granea-collages/odd name'].map(path=>({path,size:1}));
 const {files:chosen,missing}=backupContents(library,stored,path=>({file:path.includes('old')?'old.dng':'a.dng',name:'',settings:{exposure:0}}));
 expect(chosen.map(file=>file.path).sort()).toEqual(['granea-collages/c/data.json','granea-photos/a-p.jpg','granea-photos/a.jpg','granea-projects/p.json','granea-projects/q.bak','granea-raw/files/a.dng','granea-raw/photos/a.json','granea-rolls/roll-1.x/0.jpg']);
 expect(missing).toBe(3);
});

test('a failed or cancelled backup leaves no document or temporary file behind',async()=>{
 const events:string[]=[];
 const workshop=(change:Partial<Workshop>={}):Workshop=>({
  list:()=>Promise.resolve([]),read:()=>Promise.resolve(null),make:(_,text)=>Promise.resolve(text.length),
  clean:()=>{events.push('clean');return Promise.resolve();},write:()=>Promise.resolve(),
  choose:()=>Promise.resolve({uri:'u',discard:()=>{events.push('discard');return Promise.resolve();}}),...change,
 });
 const create=(change?:Partial<Workshop>,check?:()=>void)=>createBackup({workshop:workshop(change),library:blank,preferences:'{}',app:'1',check});
 expect(await create()).toMatchObject({photos:0,missing:0});
 expect(events.splice(0)).toEqual(['clean','clean']);
 expect(await create({choose:()=>Promise.resolve(null)})).toBeNull();
 expect(events.splice(0)).toEqual(['clean','clean']);
 expect(await failure(create({write:()=>Promise.reject(new Error('ENOSPC'))}))).toContain('ENOSPC');
 expect(events.splice(0)).toEqual(['clean','discard','clean']);
 let checks=0;
 expect(await create({},()=>{if(++checks===2)throw new Cancelled();}).catch(isCancelled)).toBe(true);
 expect(events.splice(0)).toEqual(['clean','discard','clean']);
 // iOS: closing the save dialog means there is no backup.
 const discard=()=>{events.push('discard');return Promise.resolve();};
 expect(await create({choose:()=>Promise.resolve({uri:'u',finish:()=>Promise.resolve(false),discard})})).toBeNull();
 expect(events.splice(0)).toEqual(['clean','discard','clean']);
 expect(backupName(new Date(2026,0,5))).toBe('Granea 2026-01-05.granea');
});

test('progress cannot revive a finished job and saving cannot be cancelled',()=>{
 const running=backupState({kind:'idle'},{type:'run'});
 expect(canCancel(running)).toBe(true);
 expect(canCancel(backupState(running,{type:'step',step:'saving'}))).toBe(false);
 expect(backupState(running,{type:'step',step:'copying',fraction:2})).toEqual({kind:'running',step:'copying',fraction:1});
 const idle=backupState(running,{type:'end'});
 expect(backupState(idle,{type:'step',step:'copying',fraction:.5})).toBe(idle);
});

test('errors are explained in both languages without technical text',()=>{
 const native=Object.assign(new Error('java.io.IOException'),{code:'ERR_BACKUP_DAMAGED'});
 expect(backupErrorMessage(native,translators.en,'en')).toBe('The backup is damaged or incomplete.');
 expect(backupErrorMessage(new Error('boom'),translators.es,'es')).toBe('No se pudo completar la operación. Tu biblioteca no ha cambiado.');
 expect(backupErrorMessage(new SpaceProblem(2.5e9,4e8),translators.es,'es')).toBe('No hay espacio suficiente. Se necesitan 2,5 GB y hay 400 MB libres.');
 expect([isCancelled(new Cancelled()),isCancelled(native)]).toEqual([true,false]);
 expect([0,999_600,1.5e6,12.3e9].map(bytes=>formatBytes(bytes,'en'))).toEqual(['0 KB','1.0 MB','1.5 MB','12.3 GB']);
});

test('a restored library holds back automatic saves and keeps what changed meanwhile',async()=>{
 const base:Library={...blank,photos:[photo('a',[])]},written:Library[]=[],events:string[]=[];
 let shown=base,fails=false;
 const writer=createPersister(async value=>{
  // A background task finishes while the file is being written.
  shown={...shown,photos:shown.photos.map(item=>({...item,thumb:'thumb'}))};
  await Promise.resolve();
  if(fails)throw new Error('ENOSPC');
  written.push(value);
 },()=>{},()=>{});
 const build=(current:Library):Library=>({...current,albums:[{id:'x',name:'x'}]});
 const commit=()=>commitLibrary({read:()=>shown,writer,hold:held=>{events.push('hold '+held);},show:update=>{events.push('show');shown=update(shown);}},
  build,()=>{events.push('before');return Promise.resolve();},()=>{events.push('after');return Promise.resolve();});
 const saved=await commit();
 expect(events.splice(0)).toEqual(['hold true','before','show','after','hold false']);
 expect(written).toEqual([saved]);
 expect(shown.albums).toHaveLength(1);
 expect(shown.photos[0].thumb).toBe('thumb');
 fails=true;
 expect(await failure(commit())).toContain('No se pudieron guardar');
 expect(events).toEqual(['hold true','before','hold false']);
 // The rejected library is not written by the next flush either.
 fails=false;
 expect(await writer.flush()).toBeNull();
 expect(written).toHaveLength(1);
});

test('backup reads all preferences once and preserves decoding and failures',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/backup-preferences.mjs']);
 expect(result.exitCode,result.stderr.toString()).toBe(0);
});
