import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {freshEdit,effective,cropSize,addStep,type Photo,presets,bands} from '../src/editor/model.ts';
test('neutral edit is non-destructive and every curve starts linear',()=>{
 const e=freshEdit();assert.equal(e.exposure,0);assert.deepEqual(e.curves.RGB,[0,.25,.5,.75,1]);assert.equal(e.filter,'Original');assert.equal(Object.keys(e.hsl).length,bands.length);
});
test('presets blend by intensity without mutating the selected edit',()=>{
 const edit={...freshEdit(),filter:'F400',intensity:50};const e=effective(edit);
 assert.equal(e.grain,15);assert.equal(edit.grain,0);assert.equal(effective({...edit,intensity:0}).grain,0);
});
test('all shipped presets are independent and have unique IDs',()=>assert.equal(new Set(presets.map(p=>p.id)).size,presets.length));
test('crop ratio and ninety degree rotation use correct output dimensions',()=>{
 assert.deepEqual(cropSize(4000,3000,{...freshEdit(),crop:'1:1'}),{w:3000,h:3000,sourceW:4000,sourceH:3000});
 assert.deepEqual(cropSize(4000,3000,{...freshEdit(),rotation:90}),{w:3000,h:4000,sourceW:3000,sourceH:4000});
});
test('history preserves originals and ignores duplicate states',()=>{
 const edit=freshEdit();
 const photo:Photo={id:'1',uri:'a',preview:'b',name:'foto',width:100,height:100,created:1,favorite:false,edit,history:[{name:'Original',edit,time:1}]};
 const next=addStep(photo,{...edit,exposure:10},'Luz');assert.equal(next.history.length,2);assert.equal(next.history[0].edit.exposure,0);assert.equal(addStep(next,next.edit,'Duplicado'),next);
});
