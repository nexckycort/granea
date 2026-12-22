import assert from 'node:assert/strict';
import {test} from 'bun:test';
import {stampPlacement,stampText,validateStamp} from '../src/stamp/photo-stamp';

test('stamps round trip and keep proportional coordinates across render sizes',()=>{
 const stamp=validateStamp({text:'Mountain',date:'2026-12-20',position:'Bottom right',light:false});
 assert.ok(stamp);
 assert.equal(stampText(stamp),'Mountain  ·  2026-12-20');
 const preview=stampPlacement(stamp,300,200,60,5);
 const exportPlacement=stampPlacement(stamp,3000,2000,600,50);
 assert.equal(exportPlacement.x,preview.x*10);
 assert.equal(exportPlacement.y,preview.y*10);
 assert.equal(validateStamp({...stamp,date:'yesterday'})?.date,undefined);
});

test('retro date formats keep the stored calendar date intact',()=>{
 const base={text:'',date:'2026-12-22',position:'Top left',light:true,ink:'Amber'};
 assert.equal(stampText(validateStamp({...base,format:'DD.MM.YY'})),'22.12.26');
 assert.equal(stampText(validateStamp({...base,format:"'YY MM DD"})),"'26 12 22");
 assert.equal(stampText(validateStamp({...base,format:'bad'})),'2026-12-22');
});
