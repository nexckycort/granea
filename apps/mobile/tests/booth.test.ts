import {expect,test} from 'bun:test';
import {takeStrip} from '../src/collage/sequence';
import type {Picture} from '../src/collage/layout';

for(const mode of ['complete','cancel','error'] as const)test('photo strip: '+mode,async()=>{
 const discarded:string[]=[],ticks:number[]=[];
 let count=0;
 const result:Picture[]=[];
 const session=takeStrip({
  active:()=>mode!=='cancel'||count<2,
  tick:(_,seconds)=>ticks.push(seconds),
  wait:()=>Promise.resolve(),
  capture:async track=>{
   const uri=String(++count);
   track(uri);
   if(mode==='error'&&count===2)throw new Error('preview');
   track(uri+'p');
   return {uri,preview:uri+'p',zoom:1,horizontal:0,vertical:0};
  },
  discard:uri=>discarded.push(uri),
  finish:items=>result.push(...items),
 });
 if(mode==='error')await expect(session).rejects.toThrow('preview');
 else await session;
 expect(result.map(p=>p.uri)).toEqual(mode==='complete'?['1','2','3','4']:[]);
 expect(discarded).toEqual(mode==='complete'?[]:mode==='cancel'?['1','1p','2','2p']:['1','1p','2']);
 expect(ticks).toEqual(Array.from({length:count},()=>[3,2,1,0]).flat());
});

test('retaking a shot waits for the selected countdown and commits only one picture',async()=>{
 const ticks:number[]=[];
 const pictures:Picture[]=[];
 await takeStrip({
  shots:1,delay:5,active:()=>true,wait:()=>Promise.resolve(),
  tick:(_,seconds)=>ticks.push(seconds),
  capture:async track=>{
   track('new');
   return {uri:'new',preview:'small',zoom:1,horizontal:0,vertical:0};
  },
  discard:()=>{throw new Error('discarded a successful retake');},
  finish:items=>pictures.push(...items),
 });
 expect(ticks).toEqual([5,4,3,2,1,0]);
 expect(pictures.map(p=>p.uri)).toEqual(['new']);
});
