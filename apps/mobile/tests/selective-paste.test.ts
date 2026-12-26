import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {freshEdit,pastedEdit,type Photo} from '../src/editor/model';
import {groupNames,pasteSelected} from '../src/editor/selective-paste';
import {matchesCamera} from '../src/camera/catalog-search';
import {translators} from '../src/i18n/copy';

const edit={...freshEdit(),exposure:25,temperature:18,crop:'1:1',rotation:90};
const photo:Photo={id:'1',name:'photo',uri:'original',preview:'preview',width:800,height:600,created:0,favorite:false,edit,history:[{name:'Original',edit,time:0}]};
test('selective paste resets only selected groups and preserves the source and target history',()=>{
 const source={...freshEdit(),temperature:44,grain:52};
 const result=pasteSelected(photo,source,['Luz','Detalle y textura']);
 assert.deepEqual(result.edit,{...edit,exposure:0,grain:52});
 assert.equal(result.history.length,2);
 assert.equal(result.history[0].edit.exposure,25);
 assert.equal(pasteSelected(result,source,['Luz']),result);
 assert.equal(pasteSelected(photo,source,[]),photo);
 assert.equal(pasteSelected(photo,source,['Recorte y orientación']).edit.crop,'Libre');
 assert.equal(pastedEdit(edit,source).crop,'1:1');
 assert.equal(source.temperature,44);
});
test('every selectable group has an English label',()=>{
 for(const name of groupNames)assert.notEqual(translators.en(name),name);
});
test('camera search matches format, scene and unaccented names in any order',()=>{
 assert.ok(matchesCamera('ccd pixel','Píxel de bolsillo','CCD · 4:3'));
 assert.ok(matchesCamera('sol costa','Costa azul','bajo el sol'));
 assert.ok(!matchesCamera('ccd playa','Plata 400','35 mm'));
});

test('paste options open with all groups selected and allow partial, full and empty selections',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/paste-options.mjs']);
 assert.equal(result.exitCode,0,result.stderr.toString());
});
