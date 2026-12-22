import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {freshEdit,line} from '../src/editor/model';
import {gradingEdit} from '../src/layers/layer-grading';
import {layerLimit,validateLayers,type EffectLayer} from '../src/layers/layers';
import {scanFilm,sampleBase,develop} from '../src/negative/film';

function film(){
 const pixels=new Uint8Array(32*32*4);
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const margin=Math.min(x,y,31-x,31-y);
  pixels.set(margin===0?[255,255,255,255]:margin<3?[240,168,98,255]:[30,21,13,255],4*(y*32+x));
 }
 return {width:32,height:32,pixels};
}

test('film base excludes the scanner light and opaque holder, manual median ignores dust',()=>{
 const frame=film();
 frame.pixels.fill(0,4,32*4);
 frame.pixels.set([255,255,255,255],4*(1*32+16));
 const settings=scanFilm(frame);
 assert.deepEqual(settings,{base:[240,168,98],dense:[30,21,13],contrast:0});
 assert.deepEqual(sampleBase(frame,.5,1/32),settings.base);
 assert.equal(sampleBase(frame,.5,.5),undefined);
});
test('negative adds one persisted, reversible per-channel layer without changing existing edits',()=>{
 const layer:EffectLayer={type:'invert',id:'old',enabled:false,amount:100,intensity:100};
 const original={...freshEdit(),layers:[layer],exposure:14};
 const settings=scanFilm(film());
 const next=develop(original,settings,'new');
 assert.ok(next?.layers);
 assert.deepEqual(next.layers.slice(0,-1),original.layers);
 assert.equal(next.exposure,14);
 const layers=validateLayers(JSON.parse(JSON.stringify(next.layers)));
 assert.deepEqual(layers,next.layers);
 const {curves}=gradingEdit(layers[1]);
 assert.deepEqual(curves.RGB,line);
 assert.ok(curves.R[1]>curves.G[1]&&curves.G[1]>curves.B[1]);
 for(const curve of [curves.R,curves.G,curves.B]){
  assert.equal(curve[0],1);
  assert.equal(curve[4],0);
  assert.ok(curve.every((v,i)=>i===0||v<=curve[i-1]));
 }
 assert.equal(develop({...original,layers:Array.from({length:layerLimit},()=>layer)},settings,'extra'),undefined);
});
test('flat scans and manual extremes keep all curve values finite',()=>{
 const settings=scanFilm({pixels:new Uint8Array(4),width:1,height:1});
 assert.deepEqual(settings.base,[255,255,255]);
 for(const contrast of [-100,100]){
  const next=develop(freshEdit(),{base:[32,64,255],dense:[200,20,100],contrast},'a');
  assert.ok(next?.layers);
  assert.ok(Object.values(gradingEdit(next.layers[0]).curves).flat().every(v=>v>=0&&v<=1));
 }
});
