import {expect,test} from 'bun:test';
import {refineMask} from '../src/cutout/automatic-mask';
import type {Segmentation} from '../src/cutout/segment';

const size={width:24,height:24};
const raster=()=>({...size,pixels:new Uint8Array(24*24*4).fill(128)});
const mask=()=>({...size,confidence:Uint8Array.from({length:24*24},(_,i)=>i%24<12?255:0)});
function finish(steps:Generator<undefined,Segmentation>){
 for(;;){
  const step=steps.next();
  if(step.done)return step.value;
 }
}

test('only a completed automatic mask for the same raster, target and detector bytes is reused',()=>{
 const image=raster();
 const run=()=>refineMask(image,'subject',[],null,mask());
 const interrupted=run();
 expect(interrupted.next().done).toBe(false);
 const first=run();
 expect(first.next().done).toBe(false);
 const ready=finish(first);
 expect(run().next()).toEqual({done:true,value:ready});
 expect(refineMask(raster(),'subject',[],null,mask()).next().done).toBe(false);
 expect(refineMask(image,'sky',[],null,mask()).next().done).toBe(false);
 expect(refineMask(image,'subject',[],null).next().done).toBe(false);
 const other=mask();
 other.confidence[2]=0;
 expect(refineMask(image,'subject',[],null,other).next().done).toBe(false);
 const object=finish(refineMask(image,'object',[],null,other));
 expect(finish(run())).toBe(ready);
 expect(finish(refineMask(image,'object',[],null,other))).toBe(object);
 const marked=finish(refineMask(image,'subject',[{x:.2,y:.5,include:false}],null,mask()));
 expect(marked.mask).not.toEqual(ready.mask);
 expect(finish(run())).toBe(ready);
});
