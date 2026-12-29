// Creates one photo in the QA library. Needs a front camera without a flash of its own, single-shot mode and no timer.
// A camera with its own flash uses that one: check `flash.info.available` in `dumpsys media.camera`.
// ADB_SERIAL selects the phone when several are connected.
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {appId,find,tap,wait,waitForDevelopment} from './device.mjs';

const serial=process.env.ADB_SERIAL;
const adb=(...args)=>execFileSync('adb',[...(serial?['-s',serial]:[]),...args],{maxBuffer:64_000_000});
const corner=()=>{
 const raw=adb('exec-out','screencap');
 // A header of four numbers, then RGBA. The point is over the shutter row, far from the viewfinder.
 const width=raw.readUInt32LE(0),height=raw.readUInt32LE(4);
 const at=16+4*(Math.round(height*.85)*width+8);
 return [...raw.subarray(at,at+3)];
};
const windows=()=>adb('shell','dumpsys','window','windows').toString().split(/Window #\d+ /).filter(w=>w.includes(appId+'/'));
const bright=()=>windows().some(w=>/sbrt=1\.0/.test(w));

await tap('Cámara');
await find('Capturar foto');
await tap('Cambiar cámara');
await find('Capturar foto');
await tap('Activar flash');
await wait(1000);
assert.equal(bright(),false);
const shutter=await find('Capturar foto');
// The CLI answers after the light is off, so it presses while this process looks at the screen.
const press=spawn(process.env.AGENT_DEVICE,['press','@'+shutter.ref]);
let lit=false,white=false;
for(const end=Date.now()+15000;Date.now()<end&&!(lit&&white);){
 lit||=bright();
 white||=corner().every(channel=>channel===255);
 await wait(20);
}
if(press.exitCode===null)await new Promise(resolve=>press.once('exit',resolve));
assert.ok(lit,'The window never asked for full brightness');
assert.ok(white,'The screen never turned white');
// The shutter comes back once the photo is on disk, and the light must be off by then.
await find('Capturar foto');
await wait(500);
assert.equal(bright(),false,'The brightness stayed at full');
assert.ok(corner().some(channel=>channel<255),'The screen stayed white');
await waitForDevelopment();
await tap('Fotos tomadas');
await tap('Editar');
await find('Guardar');
await tap('Volver');
await find('Compartir…');
await tap('Volver');
console.log('Front screen flash passed');
