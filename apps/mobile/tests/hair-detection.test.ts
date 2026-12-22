import {expect,test} from 'bun:test';
import {frontalFace} from './fixtures/face';
import {withHairDetection,type HairInput} from '../src/retouch/hair-mask';

const input:HairInput={face:frontalFace,width:800,height:800,cancelled:()=>false,read:()=>new Uint8Array()};
test('native dye keeps soft edges and excludes hair detached from the selected head',async()=>{
 const confidence=new Uint8Array(10000);
 confidence.fill(245,2050,2057);
 confidence[2057]=85;
 confidence[2097]=255;
 const select=withHairDetection(async()=>({width:100,height:100,confidence}));
 const mask=await select(input);
 expect(mask?.alpha[2050]).toBe(245);
 expect(mask?.alpha[2057]).toBe(85);
 expect(mask?.alpha[2097]).toBe(0);
 expect(confidence[2097]).toBe(255);
});
test('a missing detector uses the local selector, cancelled work never does',async()=>{
 let calls=0;
 const select=withHairDetection(async()=>null,async()=>{calls++;return undefined;});
 await select(input);
 await select({...input,cancelled:()=>true});
 expect(calls).toBe(1);
});
test('a native error falls back locally and a late result respects cancellation',async()=>{
 let calls=0;
 const fallback=async()=>{calls++;return undefined;};
 await withHairDetection(async()=>{throw new Error('model unavailable');},fallback)(input);
 let cancelled=false;
 await withHairDetection(async()=>{cancelled=true;return null;},fallback)({...input,cancelled:()=>cancelled});
 expect(calls).toBe(1);
});
