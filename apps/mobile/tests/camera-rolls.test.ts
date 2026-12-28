import {expect,test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {cameras,captureOptions,decodeCameraPreferences,decodeShotPreferences,makeNegative,varyShot,cameraEdit} from '../src/camera/analog-camera';
import {decadeOf,decades} from '../src/camera/collections';
import {freshEdit,type Photo} from '../src/editor/model';
import {rollsCopy} from '../src/i18n/rolls-copy';
import {hasTranslation} from '../src/i18n/copy';

const photo=(id:string):Photo=>({id,uri:id+'.jpg',preview:id+'-preview.jpg',name:id,width:4000,height:3000,created:0,favorite:false,edit:freshEdit(),history:[]});

test('surprise effects combine old preferences without changing pending shots',()=>{
 for(const surprise of [true,false])for(const vary of [true,false]){
  const saved={surprise,vary};
  const enabled=surprise||vary;
  expect(captureOptions(decodeCameraPreferences(saved),7)).toMatchObject({surprise:enabled,vary:enabled});
  expect(captureOptions(decodeShotPreferences(saved),7)).toMatchObject(saved);
 }
});

test('shots of one roll differ only when variation is on',()=>{
 const steady=captureOptions(decodeCameraPreferences({profile:'toy'}),7);
 expect(makeNegative(photo('a'),steady).edit).toEqual(makeNegative(photo('b'),steady).edit);
 const varied=captureOptions(decodeCameraPreferences({profile:'toy',vary:true}),7);
 const shots=Array.from({length:24},(_,index)=>makeNegative(photo('shot-'+index),varied));
 expect(new Set(shots.map(shot=>JSON.stringify(shot.edit))).size).toBe(24);
 expect(makeNegative(photo('shot-3'),varied).edit).toEqual(shots[3]!.edit);
 expect(shots.every(shot=>shot.cameraLook&&!('vary' in shot.cameraLook))).toBe(true);
});

test('variation stays within the range of every effect and keeps the layer order',()=>{
 for(const {id:profile} of cameras)for(let seed=0;seed<200;seed++){
  const edit=cameraEdit({profile,seed,exposure:50,temperature:50});
  const varied=varyShot(edit,seed);
  expect(varied.layers?.map(layer=>layer.type)).toEqual(edit.layers?.map(layer=>layer.type));
  expect(Math.abs(varied.exposure-edit.exposure)).toBeLessThanOrEqual(7);
  expect(varied.layers?.every(layer=>Math.abs(layer.amount)<=100)).toBe(true);
 }
});

test('new camera preferences are off until chosen and survive a restart',()=>{
 const old=decodeShotPreferences({profile:'field',roll:{id:'roll-1',size:24,used:3}});
 expect([old.vary,old.keepOriginal,old.keepDeveloped,old.roll?.deferred]).toEqual([false,false,false,false]);
 const chosen={vary:true,keepOriginal:true,keepDeveloped:true,roll:{id:'roll-1',size:36,used:3,deferred:true}};
 expect(decodeShotPreferences(JSON.parse(JSON.stringify(decodeShotPreferences(chosen))))).toMatchObject(chosen);
 const prior={...chosen,fish:true,temperature:7,exposure:8,flashTone:'Flash vintage',grid:true,guideOff:true};
 const current=decodeCameraPreferences(prior);
 expect(current.roll).toBeUndefined();
 expect(current.flashTone).toBeUndefined();
 expect(current.fish).toBe(true);
 expect(current).toMatchObject({exposure:0,temperature:0,keepOriginal:false});
 expect(decodeCameraPreferences(JSON.parse(JSON.stringify(current)))).toMatchObject({grid:true,guideOff:true,keepOriginal:false,keepDeveloped:true});
 expect(decodeShotPreferences(prior)).toMatchObject(prior);
});

test('every decade has cameras',()=>{
 expect(new Set(Object.values(decadeOf))).toEqual(new Set(decades));
});

test('messages of the roll features are translated',()=>{
 const files=['analog-camera-screen.tsx','camera-wheel.tsx','camera-screen.tsx','darkroom-queue.ts','develop-print.tsx','develop-status.tsx','gallery.ts','gear.tsx','import-capture.ts','roll-lab.tsx','session-controls.tsx'];
 const missing=files.flatMap(name=>[...readFileSync(import.meta.dir+'/../src/camera/'+name,'utf8')
  .matchAll(/\bt\(([^()]*)/g)].flatMap(call=>[...call[1]!.matchAll(/(?<!=)'([^']+)'/g)].map(match=>match[1]!)))
  .filter(key=>!Object.hasOwn(rollsCopy,key)&&!hasTranslation(key));
 expect(missing).toEqual([]);
 expect([...decades,'Todas las décadas'].filter(key=>!Object.hasOwn(rollsCopy,key))).toEqual([]);
});

// Native modules are mocked in a separate process so other suites keep the real ones.
test('undeveloped photos survive crashes and are deleted only after the library is saved',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/rolls-integration.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});

test('the counter of a roll is stored with each shot, before the app can be closed',()=>{
 const result=Bun.spawnSync([process.execPath,import.meta.dir+'/tools/save-preferences-integration.mjs']);
 if(result.exitCode!==0)throw new Error(result.stderr.toString());
});
