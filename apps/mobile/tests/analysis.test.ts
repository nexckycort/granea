import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {freshEdit} from '../src/editor/model';
import {automatic,matchColor,measure,neutralize} from '../src/analysis/statistics';

function frame(...pixels:number[]){
 return {width:pixels.length/4,height:1,pixels:Uint8Array.from(pixels)};
}

test('histogram counts pixels clipped in any channel once, excluding transparency',()=>{
 const stats=measure(frame(0,0,120,255,120,255,255,255,255,255,255,0));
 assert.equal(stats.count,2);
 assert.equal(stats.shadows,1);
 assert.equal(stats.lights,1);
 assert.equal(stats.bins.G[255],1);
});

test('auto lighting adapts per photo and leaves flat images unchanged',()=>{
 const edit=freshEdit();
 const dark=measure(frame(4,4,4,255,80,80,80,255));
 const bright=measure(frame(170,170,170,255,255,255,255,255));
 assert.ok(automatic(edit,dark).exposure>0);
 assert.ok(automatic(edit,bright).exposure<0);
 assert.equal(automatic(edit,measure(frame(0,0,0,255))),edit);
 assert.equal(edit.exposure,0);
});

test('white balance samples a local neighborhood, protects shadows and highlights',()=>{
 const edit=freshEdit();
 const next=neutralize(edit,frame(160,128,96,255,160,128,96,255,160,128,96,255,0,0,255,255),0,0);
 assert.ok(next);
 assert.ok(next.curves.R[2]<.5&&next.curves.B[2]>.5);
 assert.equal(next.curves.G[2],.5);
 assert.equal(next.curves.R[0],0);
 assert.equal(next.curves.B[4],1);
 assert.equal(neutralize(edit,frame(0,0,0,255),1,1),null);
 assert.equal(edit.curves.R[2],.5);
});

test('matching a reference transfers channel percentiles, preserving source edits at zero',()=>{
 const edit=freshEdit();
 const a=measure(frame(110,110,110,255));
 const b=measure(frame(200,110,60,255));
 assert.equal(matchColor(edit,a,b,0),edit);
 assert.deepEqual(matchColor(edit,a,a,100),edit);
 const next=matchColor(edit,a,b,50);
 assert.ok(next.curves.R[2]>.5);
 assert.ok(next.curves.B[2]<.5);
 assert.equal(edit.curves.R[2],.5);
});

import {horizonAngle,levelHorizon} from '../src/analysis/horizon';
function landscape(angle:number,contrast=140){
 const width=200,height=120,pixels=new Uint8Array(width*height*4);
 for(let x=0;x<width;x++)for(let y=0;y<height;y++){
  const v=y<60+(x-100)*Math.tan(angle*Math.PI/180)?60:60+contrast;
  pixels.set([v,v,v,255],4*(y*width+x));
 }
 return {width,height,pixels};
}
test('automatic horizon corrects signed slopes and accounts for mirrored preview',()=>{
 for(const angle of [-8,-3,0,4,9]){
  const image=landscape(angle);
  assert.ok(Math.abs(horizonAngle(image)!-angle)<.5);
  assert.ok(Math.abs(levelHorizon({...freshEdit(),straighten:1},image)!.straighten+angle-1)<.5);
  assert.ok(Math.abs(levelHorizon({...freshEdit(),flip:true},image)!.straighten-angle)<.5);
 }
});
test('automatic horizon skips weak, steep and small samples',()=>{
 assert.equal(levelHorizon(freshEdit(),landscape(4,5)),null);
 assert.equal(horizonAngle(landscape(23)),null);
 assert.equal(horizonAngle(frame(255,255,255,255)),null);
});

test('transfer matches tonal contrast, color temperature, saturation and split toning',()=>{
 const base=freshEdit();
 const source=measure(frame(60,60,60,255,120,120,120,255,190,190,190,255));
 const target=measure(frame(10,20,45,255,160,140,110,255,250,230,175,255));
 const next=matchColor(base,source,target,100);
 assert.ok(next.temperature>0&&next.saturation>0&&next.contrast>0);
 assert.ok(next.shadows<0&&next.highlights>0);
 assert.ok(next.curves.RGB[1]<.25&&next.curves.RGB[3]>.75);
 assert.ok(next.curves.B[1]>next.curves.R[1]);
 assert.ok(next.curves.R[3]>next.curves.B[3]);
 const half=matchColor(base,source,target,50);
 assert.ok(half.saturation<next.saturation&&half.saturation>0);
 assert.equal(matchColor({...base,temperature:99},source,target,100).temperature,100);
 assert.equal(matchColor(base,source,measure(frame(255,255,255,0)),100),base);
});

test('neutral reference does not introduce color or change the source crop',()=>{
 const source=measure(frame(45,45,45,255,200,200,200,255));
 const target=measure(frame(20,20,20,255,220,220,220,255));
 const base={...freshEdit(),crop:'4:5'};
 const next=matchColor(base,source,target,100);
 assert.equal(next.temperature,0);
 assert.equal(next.saturation,0);
 assert.equal(next.crop,'4:5');
 assert.deepEqual(next.curves.R,base.curves.R);
});
