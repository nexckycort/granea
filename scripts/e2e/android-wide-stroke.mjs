// Spanish QA library with the bundled Retrato.jpg, unedited. Release build. The edit is cancelled at the end.
// A long stroke with the widest brush must not block the editor. ANDROID_SERIAL selects the phone for adb.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {find,openPhoto,run,snapshot,tap,wait} from './device.mjs';

/** On a Xiaomi 2107113SG the stroke took 1.7 s to compute before the fix and 34 ms after it. */
const limit=800;
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:120000});
const has=label=>snapshot().some(node=>node.label===label);
const canvas=async()=>(await find('Pinta sobre la foto para añadir a la máscara.')).rect;
const slider=name=>snapshot().filter(node=>node.label===name&&node.enabled).at(-1);

await openPhoto('Retrato.jpg');
if(has('Cancelar ajustes'))await tap('Cancelar ajustes');
await tap('Efectos');
await tap('Máscaras');
await tap('Pintar a mano');
await find('Tamaño del pincel');
{
 const {x,y,width,height}=slider('Tamaño del pincel').rect,row=String(Math.round(y+height/2));
 run('swipe',String(Math.round(x+width*.3)),row,String(Math.round(x+width-2)),row);
}
await wait(800);

// The button that clears the painting tells when a stroke is in place. Bring it into view with a first stroke.
{
 const {x,y,width,height}=await canvas(),row=String(Math.round(y+height*.5));
 run('swipe',String(Math.round(x+width*.4)),row,String(Math.round(x+width*.6)),row);
}
await wait(2500);
for(let tries=0;tries<8&&!has('Borrar lo pintado');tries++){
 // A drag on a slider does not scroll the panel, so each scroll starts on the name above one.
 const {x,y,width,height}=snapshot().find(node=>node.label?.startsWith('Restablecer ')).rect;
 const left=String(Math.round(x+width/2)),top=Math.round(y+height/2);
 run('swipe',left,String(top),left,String(top-height*4));
 await wait(800);
}
await tap('Borrar lo pintado');
await wait(800);
assert.ok(!has('Borrar lo pintado'),'The first stroke was not cleared');

// Eight rows of twelve points, near the most points a stroke keeps.
const {x,y,width,height}=await canvas();
const points=Array.from({length:95},(_,i)=>{
 const row=Math.floor(i/12),column=row%2?11-i%12:i%12;
 return Math.round(x+width*(.1+.8*column/11))+' '+Math.round(y+height*(.1+.8*row/7));
});
const events=[['DOWN',points[0]],...points.slice(1).map(point=>['MOVE',point]),['UP',points.at(-1)]];
let start=Date.now();
snapshot();
const reading=Date.now()-start;
adb('shell',events.map(([action,point])=>`input motionevent ${action} ${point}`).join('; '));
start=Date.now();
await find('Borrar lo pintado');
// Reading the screen takes time of its own.
const blocked=Date.now()-start-reading;
console.log('Stroke in place after',blocked,'ms, besides',reading,'ms to read the screen');
assert.ok(blocked<limit,`The editor stayed blocked for ${blocked} ms after the stroke`);
await tap('Cancelar ajustes');
await tap('Volver');
await find('Continuar');
