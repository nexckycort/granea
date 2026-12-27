import {photoFiles,librarySession,completeWelcome} from '../src/library/library-session';
import {expect,test} from 'bun:test';
import {blank} from '../src/library/library-codec';
import {createPersister} from '../src/library/persister';
import {photoSelection} from '../src/library/photo-selection';
import {builtInRecipes} from '../src/editor/model';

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
 },error=>errors.push(error));
 writer.protectBackup();
 await writer.saveAndSweep(blank,()=>swept++);
 expect(errors).toHaveLength(1);
 expect(swept).toBe(0);
 expect(await writer.flush()).toBe(blank);
 await writer.saveAndSweep(blank,()=>swept++);
 expect(rotations).toEqual([false,false,true]);
 expect(swept).toBe(1);
});

test('a superseded snapshot never drives orphan cleanup',async()=>{
 const writer=createPersister(async()=>{},()=>{});
 let swept=false;
 const initial=writer.saveAndSweep(blank,()=>{swept=true;});
 const newer={...blank};
 expect(await writer.save(newer)).toBe(newer);
 await initial;
 expect(swept).toBe(false);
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

test('only idle automatic checkpoints skip the exact committed library',async()=>{
 const rotations:boolean[]=[];
 const writer=createPersister(async (_,rotate)=>{rotations.push(rotate);},()=>{});
 let swept=0;
 await writer.saveAndSweep(blank,()=>swept++);
 await writer.checkpoint(blank);
 await writer.checkpoint(blank);
 const changed=completeWelcome(blank);
 await writer.checkpoint(changed);
 await writer.checkpoint(blank);
 await writer.checkpoint(blank);
 expect(rotations).toEqual([true,true,true]);
 const copy={...blank};
 await writer.checkpoint(copy);
 writer.protectBackup();
 await writer.checkpoint(copy);
 await writer.save(copy);
 await writer.saveAndSweep(copy,()=>swept++);
 expect(rotations).toEqual([true,true,true,true,false,true,true]);
 expect(swept).toBe(2);
});

test('returning to A while B writes supersedes any queued checkpoint',async()=>{
 const writes:typeof blank[]=[];
 const writer=createPersister(async value=>{writes.push(value);},()=>{});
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
 let disk=blank;
 const writer=createPersister(async value=>{
  disk=value;
  if(value===changed)throw new Error('failed after replacement');
 },()=>{});
 await writer.save(blank);
 expect(await writer.save(changed)).toBeNull();
 writer.abandon(changed);
 await writer.checkpoint(blank);
 expect(disk).toBe(blank);
});

test('a checkpoint replaces a failed pending write before a later flush',async()=>{
 const changed=completeWelcome(blank);
 const writes:typeof blank[]=[];
 const writer=createPersister(async value=>{
  writes.push(value);
  if(value===changed)throw new Error('full');
 },()=>{});
 await writer.save(blank);
 expect(await writer.checkpoint(changed)).toBeNull();
 await writer.checkpoint(blank);
 expect(await writer.flush()).toBeNull();
 expect(writes).toEqual([blank,changed,blank]);
});
