import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {gradingEdit,validateGrading} from '../src/layers/layer-grading';
import {fitsSpatialBudget,layerPasses,spatialCost,validateLayers,type EffectLayer} from '../src/layers/layers';

test('grading layers validate nested controls and blend values toward neutral',()=>{
 const [layer]=validateLayers([{id:'grading',type:'layer-curves',amount:50,intensity:100,enabled:true,
  grading:{curves:{R:[0,.25,.8,.75,9]},hsl:{Rojo:[250,0,-250]}}}]);
 assert.deepEqual(layer.grading?.curves.R,[0,.25,.8,.75,1]);
 assert.deepEqual(layer.grading?.hsl.Rojo,[100,0,-100]);
 assert.deepEqual(gradingEdit(layer).curves.R,[0,.25,.65,.75,1]);
 const ordered:EffectLayer[]=[{id:'before',type:'invert',amount:100,intensity:100,enabled:true},layer,
  {id:'after',type:'gamma',amount:150,intensity:100,enabled:true}];
 assert.deepEqual(layerPasses(ordered,100,100).map(pass=>pass.kind),['point','grading','point']);
});

test('luminance curves remain independent of the RGB channels',()=>{
 const layer:EffectLayer={id:'lum',type:'luminance-curve',amount:100,intensity:100,enabled:true,
  grading:validateGrading({luminance:[0,.1,.6,.9,1]})};
 assert.deepEqual(gradingEdit(layer).luminanceCurve,[0,.1,.6,.9,1]);
 assert.deepEqual(gradingEdit(layer).curves.RGB,[0,.25,.5,.75,1]);
});

test('nested spatial layers are limited by their combined per-pixel cost',()=>{
 const layer=(type:EffectLayer['type'],enabled=true):EffectLayer=>({id:type+enabled,type,amount:50,intensity:100,enabled});
 assert.equal(spatialCost([layer('gaussian-blur'),layer('contrast')]),9);
 assert.ok(fitsSpatialBudget([layer('gaussian-blur'),layer('bloom')]));
 assert.ok(!fitsSpatialBudget([layer('gaussian-blur'),layer('gaussian-blur'),layer('bloom')]));
 assert.ok(fitsSpatialBudget([layer('gaussian-blur'),layer('gaussian-blur'),layer('bloom',false)]));
});
