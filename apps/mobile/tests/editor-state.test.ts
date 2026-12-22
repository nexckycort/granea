import {expect,test} from 'bun:test';
import {panelSession,timeline,toggleActivity,travel} from '../src/editor/editor-state';
import {freshEdit} from '../src/editor/model';

test('a panel starts idle with the current edit as its cancellation point',()=>{
 const edit=freshEdit();
 expect(panelSession('Composición',edit)).toEqual({panel:'Composición',base:edit,activity:'idle'});
});

test('undo and redo preserve the original and a replacement clears the future',()=>{
 const steps=['Original','Luz','Color'].map((name,time)=>({name,time,edit:freshEdit()}));
 const current=timeline(steps);
 const previous=travel(current,'undo');
 expect(travel(previous,'redo')).toEqual(current);
 expect(timeline(previous.history).redo).toEqual([]);
 const first=travel(previous,'undo');
 expect(travel(first,'undo')).toBe(first);
});

test('painting and playing replace each other and only the running one can be stopped',()=>{
 const playing=toggleActivity(panelSession('Composición',freshEdit()),'playing',true);
 expect(toggleActivity(playing,'painting',false)).toBe(playing);
 expect(toggleActivity(playing,'painting',true).activity).toBe('painting');
 expect(toggleActivity(playing,'playing',false).activity).toBe('idle');
});
