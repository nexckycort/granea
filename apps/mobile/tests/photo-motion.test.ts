import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {compositionUniforms,defaultFraming,validateComposition,type Composition} from '../src/composition/composition';
import {defaultMotion,validateMotion,wiggleMix} from '../src/composition/photo-motion';

test('Wiggle alternates independently captured perspectives and supports softness',()=>{
 assert.equal(wiggleMix(0,0),0);
 assert.equal(wiggleMix(.5,0),1);
 assert.ok(Math.abs(wiggleMix(.25,60)-.5)<.0001);
});

test('parallax uses a bounded direction-dependent depth offset and restores its settings',()=>{
 const composition:Composition={kind:'parallax',first:defaultFraming,second:defaultFraming,
  source:{uri:'depth.png',preview:'small.png',width:100,height:80},blend:'Normal',opacity:100,swapped:false,
  motion:{...defaultMotion,phase:.25,direction:90,strength:100}};
 assert.deepEqual(validateComposition(JSON.parse(JSON.stringify(composition))),composition);
 const u=compositionUniforms(composition,200,160,1.25);
 assert.equal(u.compositionMode[0],2);
 assert.ok(Math.abs(u.depthOffset[0])<.00001&&Math.abs(u.depthOffset[1]-.11)<.00001);
 assert.equal(validateMotion({speed:900}).speed,4);
});
