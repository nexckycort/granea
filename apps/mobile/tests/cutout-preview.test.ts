import {expect,test} from 'bun:test';
import {freshEdit} from '../src/editor/model';
import {previewPlan} from '../src/cutout/preview-plan';

test('only unchanged photos can use the library preview for both display and detection',()=>{
 const edit=freshEdit();
 expect(previewPlan(edit)).toBe('reuse');
 expect(previewPlan({...edit,contrast:42})).toBe('render-look');
 expect(previewPlan({...edit,curves:{...edit.curves,R:[0,.2,.5,.75,1]}})).toBe('render-look');
 for(const change of [{rotation:90},{flip:true},{crop:'1:1'},{straighten:1},{perspective:5},{cropFrame:{x:.1,y:0,w:.5,h:.8}}]){
  expect(previewPlan({...edit,...change})).toBe('render-frame');
 }
});
