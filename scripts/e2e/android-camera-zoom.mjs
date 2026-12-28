// Creates three photos in the QA library. Use a non-private scene, single-shot mode and no timer, with a camera other than Postal inmediata.
// Requires exposure and zoom dials enabled in camera settings.
// Needs a phone whose back camera zooms below 1×. ADB_SERIAL selects it when several are connected.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {find,run,snapshot,tap,wait,tapWithValue} from './device.mjs';

const serial=process.env.ADB_SERIAL;
const dump=()=>execFileSync('adb',[...(serial?['-s',serial]:[]),'shell','dumpsys','media.camera'],{encoding:'utf8',maxBuffer:32000000});
/** The zoom of the request the open camera repeats, which the selected chip does not prove. */
const zoom=()=>Number(dump().match(/android\.control\.zoomRatio \([^\n]*\n\s*\[([\d.]+)/)?.[1]);

await tap('Cámara');
await find('Capturar foto');
const dial=()=>snapshot().find(node=>node.label?.startsWith('Ampliación'));
const {x,y,width,height}=dial().rect;
const cx=Math.round(x+width/2),cy=Math.round(y+height/2);
for(const direction of [-1,1,-1,1]){
 run('swipe',String(cx),String(cy),String(cx),String(cy+direction*Math.round(height*.7)),'320');
 await wait(400);
 await find('Capturar foto');
 assert.ok(dial());
}
await tapWithValue('Ampliación');
const wide=snapshot().map(node=>node.label).find(label=>/^0\.\d+×$/.test(label??''));
assert.ok(wide,'This camera has no zoom below 1×');
await tap(wide);
for(let photo=0;photo<3;photo++){
 await tap('Capturar foto');
 await find('Abrir última foto');
 assert.ok(!snapshot().some(node=>node.label==='Exportar'),'The viewfinder closed after capture');
 await find('Capturar foto');
 await find(wide,true);
 await wait(1000);
 assert.ok(Math.abs(zoom()-parseFloat(wide))<.02,'The camera returned at '+zoom()+' with '+wide+' selected');
}
console.log('The zoom stays after taking photos passed');
