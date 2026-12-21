import {expect,test} from 'bun:test';
import {freshEdit} from '../src/editor/model';
import {panelHistory,startPanel} from '../src/editor/panel-history';

function adjust(state:ReturnType<typeof startPanel>,gesture:number,exposure:number){
 return panelHistory(state,{type:'change',gesture,update:edit=>({...edit,exposure})});
}

test('a drag is one undo step and redo restores the last value',()=>{
 const initial=startPanel(freshEdit());
 const first=adjust(adjust(initial,1,10),1,25);
 const second=adjust(first,2,40);
 const back=panelHistory(second,{type:'undo'});
 expect(back.edit.exposure).toBe(25);
 expect(panelHistory(back,{type:'undo'}).edit).toBe(initial.edit);
 expect(panelHistory(back,{type:'redo'}).edit).toBe(second.edit);
 expect(adjust(back,3,30).future).toEqual([]);
 expect(panelHistory(back,{type:'reset',edit:first.edit})).toEqual(startPanel(first.edit));
});
