import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cameraEdit,cameras,makeNegative} from '../src/analogCamera';
import {freshEdit,type Photo} from '../src/model';

test('virtual camera profiles produce distinct edits and deterministic variations',()=>{
 const looks=cameras.map(({id:profile})=>cameraEdit({profile,seed:100,exposure:0,temperature:0}));
 assert.equal(new Set(looks.map(look=>JSON.stringify(look))).size,cameras.length);
 const dial={profile:'field',seed:100,exposure:5,temperature:10} as const;
 assert.deepEqual(cameraEdit(dial),cameraEdit({...dial}));
 assert.notDeepEqual(cameraEdit(dial),cameraEdit({...dial,seed:99}));
});

test('a saved negative retains the source and can reconstruct the camera edit',()=>{
 const edit=freshEdit();
 const photo:Photo={id:'capture-1',uri:'original.jpg',preview:'preview.jpg',name:'Capture',width:4032,height:3024,created:0,favorite:false,edit,history:[{name:'Original',edit,time:0}]};
 const negative=makeNegative(photo,'instant',4,-8,1742);
 const restored:Photo=JSON.parse(JSON.stringify(negative));
 assert.equal(restored.uri,photo.uri);
 assert.deepEqual(restored.history[0].edit,edit);
 assert.ok(restored.cameraLook);
 assert.equal(restored.cameraLook.seed,1742);
 assert.deepEqual(cameraEdit(restored.cameraLook),restored.edit);
});
