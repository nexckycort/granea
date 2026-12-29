// Creates two photos in the QA library. Use a non-private scene, single-shot mode, no flash and no timer.
// ADB_SERIAL selects the phone when several are connected.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {find,tap,wait,waitForDevelopment} from './device.mjs';

const serial=process.env.ADB_SERIAL;
const adb=(...args)=>execFileSync('adb',[...(serial?['-s',serial]:[]),'shell',...args],{encoding:'utf8'});
// The first press outside the camera may only show the volume panel, so the panel says who got the key.
const panel=()=>/Window #\d+.*VolumeDialog/.test(adb('dumpsys','window','windows'));
async function panelGone(){
 for(let i=0;panel();i++){
  assert.ok(i<20,'The volume panel stays open');
  await wait(500);
 }
}

await tap('Cámara');
for(const key of ['KEYCODE_VOLUME_UP','KEYCODE_VOLUME_DOWN']){
 await find('Capturar foto');
 // The control is enabled as soon as the session starts.
 await wait(1000);
 await panelGone();
 adb('input','keyevent',key);
 await wait(300);
 assert.ok(!panel(),key+' reached the system');
 await waitForDevelopment();
 await tap('Fotos tomadas');
 await tap('Editar');
 await find('Guardar');
 adb('input','keyevent',key);
 await wait(500);
 assert.ok(panel(),key+' must change the volume in the editor');
 await panelGone();
 await tap('Volver');
 await find('Compartir…');
 await tap('Volver');
}
await tap('Ajustes de cámara');
 await tap('Disparo');
await wait(1000);
adb('input','keyevent','KEYCODE_VOLUME_DOWN');
await wait(500);
assert.ok(panel(),'The buttons must change the volume while a sheet is open');
console.log('Volume buttons take the photo and keep the volume passed');
