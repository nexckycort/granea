import {photoFiles,librarySession,completeWelcome} from '../src/library/library-session';
import {expect,test} from 'bun:test';
import {blank} from '../src/library/library-codec';
import {createPersister} from '../src/library/persister';
import {photoSelection} from '../src/library/photo-selection';
import {builtInRecipes,freshEdit} from '../src/editor/model';

test('long press replaces the tool and finishing cannot resurrect it',()=>{
 const tool=photoSelection({kind:'browse'},{type:'tool',panel:'Luz'});
 const batch=photoSelection(tool,{type:'toggle',id:'a'});
 expect(batch).toEqual({kind:'batch',ids:['a'],recipe:null});
 expect(photoSelection(batch,{type:'finish'})).toEqual({kind:'browse'});
 expect(photoSelection(tool,{type:'start'})).toEqual({kind:'batch',ids:[],recipe:null});
});

test('recipe stays through toggles but cannot survive switching to a tool',()=>{
 const recipe=builtInRecipes[0];
 const batch=photoSelection({kind:'browse'},{type:'start',recipe});
 const selected=photoSelection(batch,{type:'toggle',id:'a'});
 expect(photoSelection(selected,{type:'toggle',id:'a'})).toEqual({kind:'batch',ids:[],recipe});
 expect(photoSelection(selected,{type:'tool',panel:'Color'})).toEqual({kind:'tool',panel:'Color'});
});

test('failed writes skip cleanup and keep backup protection until retry succeeds',async()=>{
 const rotations:boolean[]=[];
 const errors:unknown[]=[];
 let swept=0;
 const writer=createPersister(async (_,rotate)=>{
  rotations.push(rotate);
  if(rotations.length===1)throw new Error('full');
 },error=>errors.push(error),()=>{});
 writer.protectBackup();
 await writer.saveAndSweep(blank,()=>swept++);
 expect(errors).toHaveLength(1);
 expect(swept).toBe(0);
 expect(await writer.flush()).toBe(blank);
 await writer.saveAndSweep(blank,()=>swept++);
 expect(rotations).toEqual([false,false]);
 expect(swept).toBe(1);
});

test('a superseded snapshot never drives orphan cleanup',async()=>{
 const writer=createPersister(async()=>{},()=>{},()=>{});
 let swept=false;
 const initial=writer.saveAndSweep(blank,()=>{swept=true;});
 const newer={...blank};
 expect(await writer.save(newer)).toBe(newer);
 await initial;
 expect(swept).toBe(false);
});

test('cleanup that waits is finished before the sweep is, and a write made meanwhile is not held back',async()=>{
 const writes:typeof blank[]=[];
 const writer=createPersister(async value=>{writes.push(value);},()=>{},()=>{});
 const newer={...blank};
 const steps:string[]=[];
 let listed=()=>{};
 const sweeping=writer.saveAndSweep(blank,async saved=>{
  expect(saved).toBe(blank);
  steps.push('listing');
  await new Promise<void>(resolve=>{listed=resolve;});
  steps.push('deleting');
 }).then(()=>steps.push('swept'));
 await writer.flush();
 await Promise.resolve();
 expect(await writer.save(newer)).toBe(newer);
 expect(writes).toEqual([blank,newer]);
 expect(steps).toEqual(['listing']);
 listed();
 await sweeping;
 expect(steps).toEqual(['listing','deleting','swept']);
});

test('photo files retain only the final outputs and rollback is idempotent',()=>{
 const removed:string[]=[];
 const files=photoFiles();
 const file=(uri:string)=>({uri,exists:true,delete:()=>{removed.push(uri);}});
 files.track(file('failed-copy'));
 files.track(file('original'));
 files.finish([file('original')]);
 files.finish();
 expect(removed).toEqual(['failed-copy']);
});

test('recovery protects backup independently of onboarding',()=>{
 expect(librarySession(blank,true,0)).toEqual({entry:'welcome',persistence:'protect-backup'});
 const library=completeWelcome(blank);
 expect(completeWelcome(library)).toBe(library);
 expect(librarySession(library,false,1).persistence).toBe('protect-backup');
 expect(librarySession(library,false,0).persistence).toBe('checkpoint');
});

function libraryFiles(){
 const files:{current?:typeof blank;backup?:typeof blank;fail:boolean;noSeal:boolean;rotations:boolean[];seals:number}={fail:false,noSeal:false,rotations:[],seals:0};
 const writer=createPersister(async (value,rotate)=>{
  files.rotations.push(rotate);
  if(rotate&&files.current)files.backup=files.current;
  files.current=value;
  if(files.fail)throw new Error('failed after replacement');
 },()=>{},()=>{
  if(files.noSeal)throw new Error('copy failed');
  files.seals++;
  files.backup=files.current;
 });
 return {writer,files};
}

test('first launch creates a backup before skipping identical checkpoints',async()=>{
 const {writer,files}=libraryFiles();
 let swept=0;
 await writer.saveAndSweep(blank,()=>swept++);
 expect(files.backup).toBeUndefined();
 await writer.checkpoint(blank);
 expect(files.backup).toBe(blank);
 await writer.checkpoint(blank);
 expect([files.rotations.length,files.seals]).toEqual([1,1]);
 const copy={...blank};
 await writer.checkpoint(copy);
 expect(files.current).toBe(copy);
 await writer.save(copy);
 await writer.saveAndSweep(copy,()=>swept++);
 expect([files.rotations.length,files.seals]).toEqual([3,1]);
 expect(files.backup).toBe(copy);
 expect(swept).toBe(2);
});

test('a deletion reaches the backup on the next unchanged checkpoint',async()=>{
 const {writer,files}=libraryFiles();
 const photo={id:'p',uri:'p.jpg',preview:'preview.jpg',name:'p',width:1,height:1,created:1,favorite:false,edit:freshEdit(),history:[]};
 const before={...blank,photos:[photo]};
 await writer.save(before);
 await writer.checkpoint(before);
 await writer.checkpoint(blank);
 expect(files.backup).toBe(before);
 await writer.checkpoint(blank);
 await writer.checkpoint(blank);
 expect(files.current).toBe(blank);
 expect(files.backup).toBe(blank);
 expect([files.rotations.length,files.seals]).toEqual([2,2]);
});

test('recovery protects the backup until a successful write and a later rotation',async()=>{
 const {writer,files}=libraryFiles();
 await writer.save(blank);
 await writer.checkpoint(blank);
 writer.protectBackup();
 files.current=completeWelcome(blank);
 files.fail=true;
 expect(await writer.checkpoint(blank)).toBeNull();
 files.fail=false;
 await writer.checkpoint(blank);
 await writer.checkpoint(blank);
 await writer.checkpoint(blank);
 expect([files.rotations,files.seals]).toEqual([[true,false,false],2]);
 expect(files.backup).toBe(blank);
});

test('returning to A while B writes supersedes any queued checkpoint',async()=>{
 const writes:typeof blank[]=[];
 const writer=createPersister(async value=>{writes.push(value);},()=>{},()=>{});
 await writer.save(blank);
 const changed=completeWelcome(blank);
 const pending=writer.checkpoint(changed);
 const queued=writer.checkpoint({...changed});
 await writer.checkpoint(blank);
 expect(await pending).toBe(blank);
 expect(await queued).toBe(blank);
 expect(writes).toEqual([blank,changed,blank]);
});

test('a partial failure invalidates A even if the failed restore is abandoned',async()=>{
 const changed=completeWelcome(blank);
 const {writer,files}=libraryFiles();
 await writer.save(blank);
 await writer.checkpoint(blank);
 files.fail=true;
 expect(await writer.save(changed)).toBeNull();
 writer.abandon(changed);
 files.fail=false;
 await writer.checkpoint(blank);
 expect(files.current).toBe(blank);
 expect(files.backup).toBe(changed);
 await writer.checkpoint(blank);
 expect(files.backup).toBe(blank);
});

test('a checkpoint replaces a failed pending write before a later flush',async()=>{
 const changed=completeWelcome(blank);
 const writes:typeof blank[]=[];
 const writer=createPersister(async value=>{
  writes.push(value);
  if(value===changed)throw new Error('full');
 },()=>{},()=>{});
 await writer.save(blank);
 expect(await writer.checkpoint(changed)).toBeNull();
 await writer.checkpoint(blank);
 expect(await writer.flush()).toBeNull();
 expect(writes).toEqual([blank,changed,blank]);
});

test('protection requested during a rotation applies to the next write',async()=>{
 const {writer,files}=libraryFiles();
 await writer.save(blank);
 const rotating=writer.save(blank);
 writer.protectBackup();
 await rotating;
 await writer.checkpoint(blank);
 await writer.checkpoint(blank);
 await writer.checkpoint(blank);
 expect([files.rotations,files.seals]).toEqual([[true,true,false],1]);
});

test('a library read from disk is swept without writing it, once the backup matches it',async()=>{
 const {writer,files}=libraryFiles();
 const older=completeWelcome(blank);
 files.current=blank;files.backup=older;
 writer.adopt(blank);
 const seen:unknown[]=[];
 await writer.saveAndSweep(blank,saved=>seen.push(saved,files.backup));
 expect(seen).toEqual([blank,blank]);
 await writer.checkpoint(blank);
 expect([files.rotations,files.seals]).toEqual([[],1]);
 // The first change is written, and keeps the previous library as the backup.
 await writer.checkpoint(older);
 expect([files.current,files.backup,files.rotations]).toEqual([older,blank,[true]]);
});

test('a backup that cannot be copied is written in full, and nothing is swept if that fails too',async()=>{
 const {writer,files}=libraryFiles();
 files.current=blank;files.noSeal=true;files.fail=true;
 writer.adopt(blank);
 let swept=0;
 await writer.saveAndSweep(blank,()=>swept++);
 expect([files.rotations,swept]).toEqual([[true],0]);
 files.fail=false;
 await writer.saveAndSweep(blank,()=>swept++);
 expect([files.rotations.length,swept,files.seals]).toEqual([2,1,0]);
});

test('a library is not taken as saved after any write of the session',async()=>{
 const {writer,files}=libraryFiles();
 const changed=completeWelcome(blank);
 const writing=writer.save(changed);
 writer.adopt(blank);
 await writing;
 writer.adopt(blank);
 await writer.checkpoint(blank);
 expect(files.current).toBe(blank);
 expect(files.rotations).toHaveLength(2);
});
