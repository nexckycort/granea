import {expect,test} from 'bun:test';
import {createDecodeCache} from '../src/lib/decode-cache';

type Pending={uri:string;resolve:(data:string|null)=>void;reject:(error:Error)=>void};

function harness(limit=2){
 const reads:Pending[]=[];
 const log:string[]=[];
 const cache=createDecodeCache<string,{of:string}>({
  read:uri=>new Promise((resolve,reject)=>{reads.push({uri,resolve,reject});}),
  decode(data){
   log.push('decode '+data);
   if(data==='corrupt')throw new Error('corrupt');
   return data==='empty'?null:{of:data};
  },
  free:data=>{log.push('free '+data);},
  failed:uri=>{log.push('failed '+uri);},
  limit,
 });
 return {cache,reads,log};
}
// Reads start and settle in microtasks.
const settled=()=>new Promise(resolve=>setTimeout(resolve,0));

test('views of one file share one read and one decoded image',async()=>{
 const {cache,reads,log}=harness();
 const seen:unknown[]=[];
 const first=cache.acquire('a',image=>seen.push(image));
 const second=cache.acquire('a',image=>seen.push(image));
 await settled();
 expect(reads.map(read=>read.uri)).toEqual(['a']);
 expect(cache.peek('a')).toBeUndefined();
 reads[0]!.resolve('A');
 await settled();
 expect(log).toEqual(['decode A','free A']);
 expect(seen).toHaveLength(2);
 expect(seen[0]).toBe(seen[1]);
 expect(cache.peek('a')).toBe(seen[0] as {of:string});
 // A view that arrives later is told at once, without another read.
 const late:unknown[]=[];
 const third=cache.acquire('a',image=>late.push(image));
 expect(late[0]).toBe(seen[0]);
 first();second();
 expect(cache.peek('a')).toBe(seen[0] as {of:string});
 third();third();
 expect(cache.peek('a')).toBeUndefined();
 // Once released by everyone, the file is read again.
 cache.acquire('a',()=>{});
 await settled();
 expect(reads).toHaveLength(2);
});

test('a file nobody waits for is neither decoded nor reported as broken',async()=>{
 const {cache,reads,log}=harness();
 const seen:unknown[]=[];
 const release=cache.acquire('a',image=>seen.push(image));
 await settled();
 release();
 reads[0]!.resolve('A');
 await settled();
 expect(log).toEqual(['free A']);
 expect(seen).toEqual([]);
 expect(cache.peek('a')).toBeUndefined();
});

test('a view that returns during the read shares it instead of starting another',async()=>{
 const {cache,reads,log}=harness();
 const gone:unknown[]=[];
 const back:unknown[]=[];
 cache.acquire('a',image=>gone.push(image))();
 await settled();
 cache.acquire('a',image=>back.push(image));
 await settled();
 expect(reads).toHaveLength(1);
 reads[0]!.resolve('A');
 await settled();
 expect(gone).toEqual([]);
 expect(back).toEqual([{of:'A'}]);
 expect(log).toEqual(['decode A','free A']);
});

test('reads stay under the limit, start with the newest and skip the ones left behind',async()=>{
 const {cache,reads}=harness(2);
 const releases=['a','b','c','d','e'].map(uri=>cache.acquire(uri,()=>{}));
 await settled();
 expect(reads.map(read=>read.uri)).toEqual(['a','b']);
 // Scrolled past before its turn: never read.
 releases[3]!();
 reads[0]!.resolve('A');
 await settled();
 expect(reads.map(read=>read.uri)).toEqual(['a','b','e']);
 reads[1]!.resolve('B');
 reads[2]!.resolve('E');
 await settled();
 expect(reads.map(read=>read.uri)).toEqual(['a','b','e','c']);
 reads[3]!.resolve('C');
 await settled();
 expect(reads).toHaveLength(4);
 expect(cache.peek('c')).toEqual({of:'C'});
 expect(cache.peek('d')).toBeUndefined();
});

test('a missing, unreadable or corrupt file tells its views, is reported and can be retried',async()=>{
 const {cache,reads,log}=harness(4);
 const seen:Record<string,unknown[]>={missing:[],broken:[],corrupt:[],empty:[]};
 for(const uri of Object.keys(seen))cache.acquire(uri,image=>seen[uri]!.push(image));
 await settled();
 for(const read of reads){
  if(read.uri==='missing')read.resolve(null);
  else if(read.uri==='broken')read.reject(new Error('io'));
  else read.resolve(read.uri);
 }
 await settled();
 expect(seen).toEqual({missing:[null],broken:[null],corrupt:[null],empty:[null]});
 expect(log.filter(line=>line.startsWith('failed')).sort()).toEqual(['failed broken','failed corrupt','failed empty','failed missing']);
 // Encoded bytes are freed even when decoding throws.
 expect(log).toContain('free corrupt');
 expect(log).toContain('free empty');
 // A failure frees its turn, and a view mounted later tries the file again.
 const again:unknown[]=[];
 cache.acquire('missing',image=>again.push(image));
 await settled();
 expect(reads).toHaveLength(5);
 reads[4]!.resolve('M');
 await settled();
 expect(again).toEqual([{of:'M'}]);
});

test('a failure is reported even after its views left, so the library can rebuild the file',async()=>{
 const {cache,reads,log}=harness();
 cache.acquire('a',()=>{})();
 await settled();
 reads[0]!.resolve(null);
 await settled();
 expect(log).toEqual(['failed a']);
});

test('a listener may release itself or ask for another file while it is told',async()=>{
 const {cache,reads}=harness(1);
 const seen:string[]=[];
 let releaseSecond=()=>{};
 const releaseFirst=cache.acquire('a',()=>{
  seen.push('first');
  releaseFirst();
  releaseSecond();
  cache.acquire('b',()=>seen.push('b'));
 });
 releaseSecond=cache.acquire('a',()=>seen.push('second'));
 await settled();
 reads[0]!.resolve('A');
 await settled();
 // The second listener left before its turn, so it is not told.
 expect(seen).toEqual(['first']);
 expect(cache.peek('a')).toBeUndefined();
 expect(reads.map(read=>read.uri)).toEqual(['a','b']);
 reads[1]!.resolve('B');
 await settled();
 expect(seen).toEqual(['first','b']);
});
