import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {blank,encodeLibrary,decodeLibrary} from '../src/library/library-codec';
import {cameraEdit,defaultCameraPreferences,decodeShotPreferences,captureOptions} from '../src/camera/analog-camera';
import {initialEffect,effectNames,decodeEffect} from '../src/camera/camera-effect';

test('version 17 restores each camera effect and its controls',()=>{
 const newRoot='file:///docs/';
 for(const name of effectNames){
  const effect={...initialEffect(name),size:46,shape:'Diamante' as const,angle:37,position:2};
  const prefs=decodeShotPreferences(JSON.parse(JSON.stringify({...defaultCameraPreferences,effect})));
  const look={...captureOptions(prefs,50),seed:50};
  const edit=cameraEdit(look);
  const raw=encodeLibrary({...blank,photos:[{id:'new',uri:'a.jpg',preview:'b.jpg',name:'new',width:20,height:20,created:1,favorite:false,edit,history:[],cameraLook:look}]});
  const restored=decodeLibrary(raw,newRoot).library.photos[0]!;
  assert.deepEqual(restored.cameraLook?.effect,effect);
  assert.deepEqual(restored.edit.layers,edit.layers);
  assert.deepEqual(cameraEdit(restored.cameraLook!).layers,edit.layers);
 }
});

test('invalid effect options are bounded before rendering',()=>{
 assert.equal(decodeEffect({name:'future'}),undefined);
 assert.deepEqual(decodeEffect({name:'Kira',size:-3,shape:'unknown',amount:500}),{...initialEffect('Kira'),size:1,amount:100});
});
