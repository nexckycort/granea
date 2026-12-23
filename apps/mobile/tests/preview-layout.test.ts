import {expect,test} from 'bun:test';
import {panelHeight,previewBox} from '../src/editor/preview-layout';

test('the photo area does not depend on which panel is open',()=>{
 const panel=panelHeight(800);
 expect(previewBox({width:360,height:760},59,panel)).toEqual({w:360,h:760-52-59-panel});
 expect(panelHeight(640)).toBe(284);
 expect(panelHeight(1200)).toBe(340);
});
