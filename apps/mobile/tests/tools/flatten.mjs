import {mock} from 'bun:test';
import assert from 'node:assert/strict';

const noop=()=>{};
let failure,reads=0,creates=0,encoded=0;
const live=new Set(),draws=[];
function resource(){
 const value={dispose:()=>assert.ok(live.delete(value))};
 live.add(value);
 return value;
}
mock.module('../../src/editor/model',()=>({uid:()=>1,cropSize:()=>({w:1,h:1})}));
mock.module('../../src/creative/font',()=>({faces:{Inter:1,Serif:2}}));
mock.module('../../src/lib/asset-file',()=>({assetFile:uri=>({uri})}));
mock.module('../../src/render/engine',()=>({renderFile:()=> 'photo'}));
mock.module('../../src/render/decode-file',()=>({decodeFile:()=>({width:()=>1,height:()=>1,dispose:noop})}));
mock.module('expo-file-system',()=>({Paths:{cache:'cache'},File:class{
 constructor(uri){this.uri=uri;}
 bytes(){reads++;return this.uri;}
 create(){}
 write(){}
 delete(){}
}}));
const canvas={
 clear:noop,save:noop,restore:noop,rotate:noop,translate:noop,scale:noop,drawImageRectOptions:noop,
 drawText(text,x,y,paint,font){
  assert.ok(live.has(font.face));
  if(text===failure)throw Error('draw');
  draws.push([font.face.id,font.size]);
 },
};
mock.module('@shopify/react-native-skia',()=>({
 ClipOp:{},FilterMode:{},MipmapMode:{},ImageFormat:{},PaintStyle:{},
 Skia:{
  Color:noop,XYWHRect:noop,
  Surface:{Make:()=>({getCanvas:()=>canvas,flush:noop,dispose:noop,
   makeImageSnapshot:()=>({dispose:noop,encodeToBytes(){assert.equal(live.size,0);encoded++;}}),
  })},
  Data:{fromBytes:id=>Object.assign(resource(),{id})},
  Typeface:{MakeFreeTypeFaceFromData({id}){
   creates++;
   if(failure==='load'&&id===2)throw Error('load');
   return Object.assign(resource(),{id});
  }},
  Font:(face,size)=>Object.assign(resource(),{face,size,measureText:()=>({width:10})}),
  Paint:()=>Object.assign(resource(),{setAntiAlias:noop,setColor:noop}),
 },
}));
const {flatten}=await import('../../src/creative/flatten');
function run(...fonts){
 const layers=fonts.map((font,i)=>({kind:'text',font,text:String(i),size:i+1,x:50,y:50,rotation:0}));
 return flatten({photo:{},format:'1:1',horizontal:0,vertical:0,layers},noop);
}
await run('Inter','Inter','Serif','Serif','Inter');
assert.deepEqual([reads,creates],[3,3]);
assert.deepEqual(draws,[1,1,2,2,1].map((id,i)=>[id,2048*(i+1)/100]));
await run('Inter');
assert.deepEqual([reads,creates],[4,4]);
failure='1';
await assert.rejects(run('Inter','Inter'),/draw/);
assert.equal(live.size,0);
failure='load';
await assert.rejects(run('Inter','Serif'),/load/);
assert.equal(live.size,0);
assert.equal(encoded,2);
