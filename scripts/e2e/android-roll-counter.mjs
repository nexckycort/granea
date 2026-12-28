// Fills part of a roll of 24, closes the app right after a shot and checks that the counter matches the photos kept.
// QA camera in single-shot mode, no timer, no roll waiting to be developed, non-private scene. Any camera but Postal inmediata.
// Leaves a roll that develops at the end loaded, with up to 15 photos. ANDROID_SERIAL selects the phone for adb.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {appId,find,run,snapshot,tap,wait} from './device.mjs';

const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8'});
/** The photos the camera says it has taken, and those that wait on disk. */
function roll(){
 const text=snapshot().map(({label})=>label??'').join('\n');
 return {used:Number(/ (\d+) \/ 24/.exec(text)?.[1]??NaN),kept:Number(/Revelar rollo · (\d+)\/24/.exec(text)?.[1]??NaN)};
}
async function settings(label){
 for(let i=0;i<6&&!snapshot().some(node=>node.label===label);i++){run('scroll','down');await wait(500);}
}

await tap('Cámara');
await tap('Ajustes de cámara');
 await tap('Disparo');
await settings('36');
await tap('24');
await settings('Revelar al terminar el rollo');
if(!(await find('Revelar al terminar el rollo')).checked)await tap('Revelar al terminar el rollo');
await tap('Cerrar');
const {rect}=await find('Capturar foto');
const point=[Math.round(rect.x+rect.width/2),Math.round(rect.y+rect.height/2)].map(String);
for(let round=1;round<=3;round++){
 // The counter used to be stored half a second after the last shot, so each new one put it off.
 adb('shell',Array(5).fill('input tap '+point.join(' ')).join('; sleep .5; ')+'; sleep .2; am force-stop '+appId);
 run('open',appId);
 await tap('Cámara');
 await find('Capturar foto');
 await wait(1500);
 const {used,kept}=roll();
 console.log('Round',round,'counter',used,'photos',kept);
 assert.ok(kept>=round,'No photo was taken');
 assert.equal(used,kept,'The counter and the photos on disk differ');
}
console.log('The roll counts every photo after the app is closed');
