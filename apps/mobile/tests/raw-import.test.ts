import {beforeEach,expect,mock,test} from 'bun:test';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {rawCopy} from '../src/i18n/raw-copy.ts';
import {cache,disk,fakeFileSystem,put} from './fixtures/fake-files.ts';
import {developedName,developedSize,rawErrorMessage} from '../src/import/raw-file.ts';

await mock.module('expo-file-system',()=>fakeFileSystem);
await mock.module('expo',()=>({requireOptionalNativeModule:()=>null}));
const {developRawFiles}=await import('../src/import/develop-raw.ts');

const picked=(name:string)=>{const uri=cache+'DocumentPicker/'+name;put(uri);return {uri,name};};
const developer=(broken:string[]=[],onDone=()=>{})=>({develop:(input:string,output:string)=>{
 put(output);
 onDone();
 return broken.some(name=>input.endsWith(name))?Promise.reject(Object.assign(new Error('native text'),{code:'ERR_RAW_COMPRESSED'})):Promise.resolve({width:40,height:30});
}});
beforeEach(()=>disk.clear());

test('a failed RAW does not stop the others and only developed photos and their RAW stay on disk',async()=>{
 const progress:number[]=[];
 const {items,failures}=await developRawFiles(developer(['b.dng']),['a.dng','b.dng','c.DNG'].map(picked),new AbortController().signal,current=>progress.push(current));
 expect(items.map(({name,width,height})=>({name,width,height}))).toEqual([{name:'a.jpg',width:40,height:30},{name:'c.jpg',width:40,height:30}]);
 expect(failures).toEqual([{name:'b.dng',message:'Este DNG está comprimido. En Android solo se pueden revelar los DNG sin comprimir.'}]);
 expect(progress).toEqual([1,2,3]);
 // Each RAW waits next to its JPEG, with a ticket, until the photo is imported.
 expect([...disk.keys()].sort()).toEqual(items.flatMap(({uri})=>['dng','jpg','json'].map(extension=>uri.replace('jpg',extension))).sort());
 for(const item of items)expect(item.uri).toStartWith(cache+'granea-raw-');
});

test('leaving the screen stops the queue and removes every temporary file',async()=>{
 const controller=new AbortController();
 let developed=0;
 const {items}=await developRawFiles(developer([],()=>{developed++;controller.abort();}),['a.dng','b.dng'].map(picked),controller.signal,()=>{});
 expect(developed).toBe(1);
 expect(items).toEqual([]);
 expect([...disk.keys()]).toEqual([]);
});

test('a picked file outside the cache is never deleted',async()=>{
 const uri='file:///storage/DCIM/original.dng';
 put(uri);
 for(const broken of [['original.dng'],[]])await developRawFiles(developer(broken),[{uri,name:'original.dng'}],new AbortController().signal,()=>{});
 expect(disk.has(uri)).toBe(true);
});

test('native results and errors are validated',()=>{
 expect(developedName('IMG_1.2.CR3')).toBe('IMG_1.2.jpg');
 expect(developedName('.dng')).toBe('RAW.jpg');
 for(const value of [null,{},{width:0,height:4},{width:'4',height:4}])expect(()=>developedSize(value)).toThrow();
 for(const error of [new Error('x'),null,{code:'toString'},{code:4}])expect(rawErrorMessage(error)).toBe('No se pudo revelar el archivo RAW.');
});

test('every native error code has its own translated message',()=>{
 const root=join(import.meta.dir,'../modules/granea-raw');
 const codes=new Set(readdirSync(root,{recursive:true,encoding:'utf8'}).filter(name=>/\.(kt|swift)$/.test(name)).flatMap(name=>readFileSync(join(root,name),'utf8').match(/ERR_RAW_[A-Z]+/g)??[]));
 expect(codes.size).toBe(6);
 const messages=[...codes].map(code=>rawErrorMessage({code}));
 expect(new Set(messages).size).toBe(codes.size);
 for(const message of messages)expect(Object.hasOwn(rawCopy,message)).toBe(true);
});
