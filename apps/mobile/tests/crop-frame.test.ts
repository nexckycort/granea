import {gainMapEdit} from '../src/export/gain-map-edit';
import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {centeredFrame,cropDrag} from '../src/editor/crop-frame';
import {cropSize,freshEdit,framedEdit} from '../src/editor/model';
import {photoExportPlan} from '../src/export/export-plan';
import {photoMapper,frameMapper} from '../src/masks/mask-geometry';
import {uniforms} from '../src/render/shader';

test('free corner and edge drags, then pan, drive export and before/after comparison',()=>{
 const edit=freshEdit();
 const full=centeredFrame(cropSize(4000,3000,edit));
 const corner=cropDrag(full,400,300,.99,.99,false)(-.5,-.25);
 const edge=cropDrag(corner,400,300,.25,.01,false)(0,.25);
 const cropFrame=cropDrag(edge,400,300,.25,.5,false)(.7,-.1);
 assert.deepEqual(cropFrame,{x:.5,y:.15,w:.5,h:.5});
 const next={...edit,cropFrame};
 assert.deepEqual(gainMapEdit(next)?.cropFrame,cropFrame);
 assert.deepEqual(photoExportPlan(4000,3000,next,'Original'),{width:2000,height:1500,reduced:false});
 const values=uniforms(framedEdit(next),400,300,4000,3000);
 assert.deepEqual(photoMapper(values)(.5,.5),[.75,.4]);
 assert.deepEqual(frameMapper(values)(.75,.4),[.5,.5]);
});

test('fixed ratios keep the opposite corner anchored and fit inside the image',()=>{
 const edit={...freshEdit(),crop:'1:1'};
 const square=centeredFrame(cropSize(4000,3000,edit));
 const cropFrame=cropDrag(square,400,300,.125,0,true)(.375,.1);
 assert.deepEqual(cropFrame,{x:.5,y:.5,w:.375,h:.5});
 const larger=cropDrag(cropFrame,400,300,.5,.75,true)(-1,0);
 assert.deepEqual(larger,cropFrame);
 const {w,h}=cropSize(4000,3000,{...edit,cropFrame});
 assert.equal(w,h);
});
