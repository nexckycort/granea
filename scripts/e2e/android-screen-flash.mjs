// Creates one photo in the QA library. Needs a front camera without a flash of its own, single-shot mode and no timer.
// ADB_SERIAL selects the phone when several are connected.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {appId,find,tap,wait} from './device.mjs';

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
await tap('Capturar foto');
let lit=false,white=false;
for(let i=0;i<20&&!(lit&&white);i++){
 lit||=bright();
 white||=corner().every(channel=>channel===255);
}
assert.ok(lit,'The window never asked for full brightness');
assert.ok(white,'The screen never turned white');
await find('Exportar');
assert.equal(bright(),false,'The brightness stayed at full');
assert.ok(corner().some(channel=>channel<255),'The screen stayed white');
await tap('Volver');
console.log('Front screen flash passed');
