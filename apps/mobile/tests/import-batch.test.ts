import {expect,test} from 'bun:test';
import {datedInOrder,runBatch} from '../src/import/import-batch';
import {isSequentialJpeg,storedExtension} from '../src/library/photo-format';

const limit=3;
type Item={id:number;kind:'light'|'heavy'|'fallback'};
const items=(count:number,kind:(id:number)=>Item['kind']=()=>'light')=>Array.from({length:count},(_,id):Item=>({id,kind:kind(id)}));
/** Yields a different number of times per photo, so they finish out of order without depending on the clock. */
const pause=async(id:number)=>{for(let left=20+(id*7)%11*6;left>0;left--)await Promise.resolve();};

/** Imports nothing, but records what runs at the same time and breaks the test when a whole decode has company. */
function importer(signal=new AbortController().signal){
 const seen={started:[] as number[],finished:[] as number[],most:0,wholeDecodes:0};
 let decoding=0,whole=0;
 const check=()=>{
  seen.most=Math.max(seen.most,decoding);
  expect(decoding).toBeLessThanOrEqual(limit);
  if(whole)expect(decoding).toBe(1);
 };
 const decode=async(id:number,all:boolean)=>{
  decoding++;whole+=Number(all);seen.wholeDecodes+=Number(all);check();
  await pause(id);
  check();decoding--;whole-=Number(all);
 };
 return {seen,batch:(list:Item[])=>runBatch(list,{limit,signal,light:async item=>{await Promise.resolve();return item.kind!=='heavy';},async run({id,kind},index,alone){
  expect(index).toBe(id);
  seen.started.push(id);
  await decode(id,kind==='heavy');
  if(kind==='fallback'){
   await alone();
   // Asked again by the step that encodes the photo from the source.
   await alone();
   await decode(id,true);
  }
  seen.finished.push(id);
  return id%5===4?{failure:id}:{photo:id};
 }})};
}

for(const count of [0,1,2,3,100,1000])test(`${count} photos keep their order and never exceed the limit`,async()=>{
 const {seen,batch}=importer();
 const list=items(count);
 const results=await batch(list);
 expect(results).toEqual(list.map(({id})=>id%5===4?{failure:id}:{photo:id}));
 expect(seen.started).toEqual(list.map(({id})=>id));
 expect(seen.most).toBe(Math.min(count,limit));
 if(count>=100)expect(seen.finished).not.toEqual(seen.started);
});

test('photos that decode every pixel run alone, known beforehand or found midway',async()=>{
 for(const kind of [
  (id:number)=>(['light','heavy','fallback'] as const)[id*id%3]!,
  (id:number)=>id%7===3?'heavy':id%5===0?'fallback':'light',
  ()=>'fallback',()=>'heavy',
 ] satisfies ((id:number)=>Item['kind'])[]){
  const {seen,batch}=importer();
  const list=items(1000,kind);
  expect(await batch(list)).toHaveLength(1000);
  expect(seen.started).toEqual(list.map(({id})=>id));
  expect(seen.wholeDecodes).toBe(list.filter(item=>item.kind!=='light').length);
 }
});

/** Photos that finish when the test says so. */
function byHand(kinds:Item['kind'][]){
 const controller=new AbortController(),started:number[]=[],finish=new Map<number,()=>void>();
 const result=runBatch(items(kinds.length,id=>kinds[id]!),{limit,signal:controller.signal,light:item=>Promise.resolve(item.kind!=='heavy'),async run({id,kind},_,alone){
  started.push(id);
  await new Promise<void>(resolve=>finish.set(id,resolve));
  if(kind==='fallback'){await alone();started.push(-id);}
  return id;
 }});
 return {controller,started,result,finish:async(id:number)=>{finish.get(id)!();await Bun.sleep(0);}};
}

test('a cancelled import waits for the photos already started and starts no other',async()=>{
 const {controller,started,result,finish}=byHand(['light','light','light','light','heavy']);
 await Bun.sleep(0);
 controller.abort();
 let ended=false;
 void result.then(()=>{ended=true;});
 await finish(2);await finish(0);
 expect(ended).toBe(false);
 await finish(1);
 expect(await result).toEqual([0,1,2]);
 expect(started).toEqual([0,1,2]);
});

test('cancelling before the first photo, or after the last one, keeps exactly what was imported',async()=>{
 const early=new AbortController();early.abort();
 expect(await runBatch([1,2],{limit,signal:early.signal,light:()=>Promise.resolve(true),run:item=>Promise.resolve(item)})).toEqual([]);
 const late=new AbortController();
 const all=runBatch([1,2],{limit,signal:late.signal,light:()=>Promise.resolve(true),async run(item){
  await Promise.resolve();
  if(item===2)late.abort();
  return item;
 }});
 expect(await all).toEqual([1,2]);
});

test('cancelling while a photo looks at its header, or waits for a slot, does not start it',async()=>{
 const controller=new AbortController();
 const result=runBatch([1],{limit,signal:controller.signal,light:async()=>{controller.abort();await Promise.resolve();return true;},run:item=>Promise.resolve(item)});
 expect(await result).toEqual([]);
 const waiting=byHand(['light','heavy','light']);
 await Bun.sleep(0);
 waiting.controller.abort();
 await waiting.finish(0);
 expect(await waiting.result).toEqual([0]);
});

test('a photo that turns out heavy goes before the ones that have not started, and still ends after a cancel',async()=>{
 const {controller,started,result,finish}=byHand(['light','fallback','fallback','light']);
 await Bun.sleep(0);
 await finish(1);await finish(2);
 // Their slots are free, but the next photo has to wait for them.
 expect(started).toEqual([0,1,2]);
 controller.abort();
 await finish(0);
 expect(await result).toEqual([0,1,2]);
 expect(new Set(started.slice(3))).toEqual(new Set([-1,-2]));
});

test('photos finished out of order get rising times in the order they were picked',()=>{
 const photo=(id:string,time:number)=>({id,created:time,history:[{name:'Original',time}]});
 const dated=datedInOrder([photo('a',30),photo('b',10),photo('c',10),photo('d',20)]);
 expect(dated.map(({id})=>id)).toEqual(['a','b','c','d']);
 expect(dated.map(({created})=>created)).toEqual([10,11,20,30]);
 expect(dated.every(({created,history})=>history[0]!.time===created)).toBe(true);
 const serial=[photo('a',1),photo('b',5)];
 expect(datedInOrder(serial)).toEqual(serial);
});

test('only a sequential JPEG counts as bounded, whatever its name says',async()=>{
 const segment=(kind:number,length:number)=>[0xFF,kind,length>>8,length&255,...Array.from({length:length-2},()=>0)];
 const jpeg=(...parts:number[][])=>[0xFF,0xD8,...parts.flat()];
 const check=(bytes:number[])=>isSequentialJpeg((offset,length)=>Promise.resolve(Uint8Array.from(bytes.slice(offset,offset+length))));
 const exif=segment(0xE1,60_000),profile=segment(0xE2,3000),tables=segment(0xC4,40);
 expect(await check(jpeg(exif,profile,tables,segment(0xC0,17)))).toBe(true);
 expect(await check(jpeg(exif,[0xFF],segment(0xC1,17)))).toBe(true);
 expect(await check(jpeg(exif,profile,segment(0xC2,17)))).toBe(false);
 for(const broken of [[],[0xFF],jpeg(),jpeg(exif),jpeg([0xFF,0xDA,0,2]),jpeg([0,0,0,0]),[0x89,0x50,0x4E,0x47],[0,0,0,24,102,116,121,112]])expect(await check(broken)).toBe(false);
 expect(storedExtension({uri:'content://1',name:'IMG_1.HEIC'})).toEqual({extension:'heic',keepsBytes:false});
 expect(storedExtension({uri:'file:///a.PNG?x=1'})).toEqual({extension:'png',keepsBytes:true});
 expect(storedExtension({uri:'content://1'})).toEqual({extension:'jpg',keepsBytes:true});
});
