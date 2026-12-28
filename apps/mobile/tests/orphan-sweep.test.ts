import {beforeEach,expect,mock,test} from 'bun:test';
import {dated,disk,documents,fakeFileSystem,put} from './fixtures/fake-files.ts';
import {blank,type Library} from '../src/library/library-codec.ts';
import {freshEdit,type Photo} from '../src/editor/model.ts';

/** The native module, which lists the folder while the app keeps running. */
let native=true,listed=0,whileListing=()=>{};
await mock.module('expo-file-system',()=>fakeFileSystem);
await mock.module('expo',()=>({requireOptionalNativeModule:()=>native?{list:async(folders:string[])=>{
 listed++;
 const paths=[...disk.keys()].map(uri=>uri.slice(documents.length)).filter(path=>folders.some(folder=>path.startsWith(folder+'/')));
 await Promise.resolve();
 whileListing();
 return paths.map(path=>({path,size:1}));
}}:null}));
const {removeOrphanFiles}=await import('../src/library/orphan-sweep.ts');

const uri=(name:string)=>documents+'granea-photos/'+name;
const photo=(id:string):Photo=>({id,uri:uri(id+'.jpg'),preview:uri(id+'-preview.jpg'),thumb:uri(id+'-thumb.jpg'),name:id,width:4,height:3,created:1,favorite:false,edit:freshEdit(),history:[]});
const files=({uri:original,preview,thumb}:Photo)=>[original,preview,thumb!];
const [a,b,c]=[photo('a'),photo('b'),photo('c')];
const library:Library={...blank,photos:[a,b],recipes:[{id:'r',name:'R',description:'',edit:freshEdit(),image:uri('recipes/r.jpg')}]};
const lost=['lost.jpg','masks/lost.png','recipes/lost.jpg','a-sources/lost.jpg'].map(uri);
const kept=[...files(a),...files(b),uri('recipes/r.jpg')];
const names=()=>[...disk.keys()].sort();
const sweep=(saved=library,current:()=>Library|undefined=()=>saved,preserved=()=>false)=>removeOrphanFiles(saved,current,preserved);

beforeEach(()=>{
 disk.clear();dated.length=0;listed=0;native=true;whileListing=()=>{};
 for(const name of [...kept,...lost])put(name,'',0);
});

for(const module of [true,false])test(`the sweep reads the date of unreferenced files only, ${module?'with':'without'} the native list`,async()=>{
 native=module;
 put(uri('fresh.jpg'));
 expect(await sweep()).toBe(lost.length);
 expect(listed).toBe(module?1:0);
 expect(dated.toSorted()).toEqual([...lost,uri('fresh.jpg')].sort());
 expect(names()).toEqual([...kept,uri('fresh.jpg')].sort());
});

test('a library with nothing to delete reads no dates, however large',async()=>{
 disk.clear();
 const photos=Array.from({length:5000},(_,index)=>photo('p'+index));
 for(const item of photos)for(const name of files(item))put(name,'',0);
 expect(await sweep({...blank,photos})).toBe(0);
 expect([listed,dated.length,disk.size]).toEqual([1,0,15000]);
});

test('nothing is deleted with preserved copies, an empty library or most files unreferenced',async()=>{
 const before=names();
 expect(await sweep(library,()=>library,()=>true)).toBe(0);
 expect(await sweep(blank)).toBe(0);
 for(let index=0;index<20;index++)put(uri('gone'+index+'.jpg'),'',0);
 dated.length=0;
 expect(await sweep()).toBe(0);
 expect(dated).toEqual([]);
 expect(names()).toEqual([...before,...Array.from({length:20},(_,index)=>uri('gone'+index+'.jpg'))].sort());
});

test('a photo that starts to use a listed file keeps it',async()=>{
 let current=library;
 for(const name of files(c))put(name,'',0);
 whileListing=()=>{current={...library,photos:[c,...library.photos]};};
 expect(await sweep(library,()=>current)).toBe(lost.length);
 expect(names()).toEqual([...kept,...files(c)].sort());
});

test('a photo removed meanwhile keeps its files, because undo may bring it back',async()=>{
 let current=library;
 whileListing=()=>{current={...library,photos:[a],recipes:[]};};
 expect(await sweep(library,()=>current)).toBe(lost.length);
 expect(names()).toEqual(kept.toSorted());
});

test('a restore, a library on hold or a new preserved copy cancels the sweep',async()=>{
 const before=names();
 const journal=documents+'granea-restore/journal.json';
 whileListing=()=>put(journal);
 expect(await sweep()).toBe(0);
 disk.delete(journal);
 whileListing=()=>{};
 expect(await sweep(library,()=>undefined)).toBe(0);
 expect(await sweep(library,()=>blank)).toBe(0);
 let preserved=false;
 whileListing=()=>{preserved=true;};
 expect(await sweep(library,()=>library,()=>preserved)).toBe(0);
 expect(names()).toEqual(before);
});

test('files that vanish and names the library could spell differently do not stop the rest',async()=>{
 put(uri('with space.jpg'),'',0);
 whileListing=()=>{disk.delete(lost[0]!);};
 expect(await sweep()).toBe(lost.length-1);
 expect(names()).toEqual([...kept,uri('with space.jpg')].sort());
});

test('a list that fails deletes nothing',async()=>{
 const before=names();
 whileListing=()=>{throw new Error('vanished');};
 expect(await sweep().catch((error:unknown)=>error)).toBeInstanceOf(Error);
 expect(names()).toEqual(before);
});
