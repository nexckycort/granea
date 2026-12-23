import {expect,test} from 'bun:test';
import {createAutosave} from '../src/collage/autosave';

const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

test('a burst of changes writes only the last one, and leaving does not wait for the timer',async()=>{
 const written:number[]=[];
 const autosave=createAutosave<number>(value=>{written.push(value);return Promise.resolve();},()=>{},20,1000);
 for(const value of [1,2,3])autosave.change(value);
 expect(written).toEqual([]);
 await pause(60);
 expect(written).toEqual([3]);
 autosave.change(4);
 expect(await autosave.flush()).toBe(true);
 expect(written).toEqual([3,4]);
 await pause(40);
 expect(written).toEqual([3,4]);
});

test('a long gesture leaves checkpoints',async()=>{
 const written:number[]=[];
 const autosave=createAutosave<number>(value=>{written.push(value);return Promise.resolve();},()=>{},40,60);
 for(let i=0;i<12;i++){autosave.change(i);await pause(10);}
 expect(written.length).toBeGreaterThan(0);
 await autosave.flush();
 expect(written.at(-1)).toBe(11);
});

test('writes never overlap, and a flush during one waits for the newest version',async()=>{
 const events:string[]=[];
 const autosave=createAutosave<number>(async value=>{events.push('start '+value);await pause(10);events.push('end '+value);},()=>{});
 autosave.change(1);
 const first=autosave.flush();
 autosave.change(2);
 expect(await Promise.all([first,autosave.flush()])).toEqual([true,true]);
 expect(events).toEqual(['start 1','end 1','start 2','end 2']);
});

test('a failed write is reported and kept for the next try, and discarding forgets it',async()=>{
 let full=true;
 const written:number[]=[],errors:unknown[]=[];
 const autosave=createAutosave<number>(value=>{if(full)return Promise.reject(new Error('full'));written.push(value);return Promise.resolve();},error=>errors.push(error));
 autosave.change(1);
 expect(await autosave.flush()).toBe(false);
 expect(errors).toHaveLength(1);
 full=false;
 expect(await autosave.flush()).toBe(true);
 expect(written).toEqual([1]);
 autosave.change(2);
 autosave.discard();
 expect(await autosave.flush()).toBe(true);
 expect(written).toEqual([1]);
});
