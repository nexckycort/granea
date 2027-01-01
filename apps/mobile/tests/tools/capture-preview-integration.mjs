import {mock} from 'bun:test';
import assert from 'node:assert/strict';

let deps=[],cleanup,state,block,fail=false,holds=0,releases=0;
const reads=[],removed=[];
const developer={hold:async()=>{holds++;return ()=>holds--;}};
mock.module('react',()=>({
 useState:()=>[state,next=>{state=next;}],
 useEffect:(fn,next)=>{
  if(next.every((v,i)=>deps[i]===v))return;
  cleanup?.();deps=next;cleanup=fn();
 },
}));
mock.module('../../src/camera/develop-provider',()=>({useDeveloper:()=>developer}));
mock.module('expo-file-system',()=>({File:class{
 constructor(uri){this.uri=uri;}
 exists=true;
 delete(){removed.push(this.uri);}
}}));
mock.module('expo-image-manipulator',()=>({
 SaveFormat:{PNG:'png'},
 ImageManipulator:{manipulate(uri,options){
  reads.push([uri,options]);
  return {release(){releases++;},async renderAsync(){
   if(fail)throw new Error('bad image');
   return {width:900,height:1600,release(){releases++;},async saveAsync({format}){
    assert.equal(format,'png');await block;return {uri:uri+'.png'};
   }};
  }};
 }},
}));
const {useCaptureSource}=await import('../../src/camera/capture-preview.ts');
const photo={width:3000,height:4000,uri:'original',preview:'preview'};
const view=(selected=true,source=photo,scale=.5)=>useCaptureSource(source,scale,selected);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
assert.equal(view(false),'preview');
assert.equal(view(true,{...photo,width:1125,height:2000}),'original');
assert.deepEqual(reads,[]);
assert.equal(view(),'preview');
await settle();
assert.equal(view(),'original.png');
assert.deepEqual(reads,[['original',{maxWidth:2000,maxHeight:2000}]]);
assert.equal(releases,2);
assert.equal(holds,0);
assert.equal(view(false),'preview');
assert.deepEqual(removed,['original.png']);
let finish;
block=new Promise(resolve=>finish=resolve);
view(true,photo,2);
await settle();
assert.equal(reads.at(-1)[1].maxWidth,2304);
const second={...photo,uri:'second',preview:'other'};
assert.equal(view(true,second),'other');
finish();
await settle();
assert.equal(view(true,second),'second.png');
assert.deepEqual(removed,['original.png','original.png']);
fail=true;
view();
await settle();
assert.equal(view(),'preview');
assert.equal(holds,0);
assert.equal(releases,7);
assert.equal(removed.at(-1),'second.png');
