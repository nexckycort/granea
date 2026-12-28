// Takes several photos in a row, closes the app while they develop, and checks that each one arrives once.
// Needs a build whose files adb can read: a debug build, or a release build on an emulator that allows adb root.
// QA camera in single-shot mode, a camera other than Postal inmediata, no deferred roll, non-private scene.
// Leaves eight new photos in the library. Set ANDROID_SERIAL to the device AGENT_DEVICE is bound to.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {appId,find,run,snapshot,tap,wait} from './device.mjs';

const serial=process.env.ANDROID_SERIAL;
assert.ok(serial,'Set ANDROID_SERIAL');
const adb=(...args)=>execFileSync('adb',['-s',serial,...args],{encoding:'utf8',maxBuffer:64_000_000});
/** Runs in the folder where the app keeps its documents. */
function inFiles(command){
 try{return adb('shell',`run-as ${appId} sh -c 'cd files && ${command}'`);}
 catch{return adb('shell',`cd /data/data/${appId}/files && ${command}`);}
}
const library=()=>JSON.parse(inFiles('cat granea-library/library.json')).photos;
const queued=()=>inFiles('ls granea-rolls 2>/dev/null || true').split(/\s+/).filter(name=>name.startsWith('queue.')).length;
async function until(what,ready,limit=120000){
 for(const end=Date.now()+limit;!ready();await wait(500))assert.ok(Date.now()<end,'Timed out: '+what);
}
const bounds=async label=>{const {x,y,width,height}=(await find(label)).rect;return [String(Math.round(x+width/2)),String(Math.round(y+height/2))];};

await tap('Cámara');
const shutter=await bounds('Capturar foto');
await until('an empty queue',()=>queued()===0);
const before=new Set(library().map(photo=>photo.id));
const added=()=>library().filter(photo=>!before.has(photo.id));

// Presses go straight to the screen, because looking for the button each time would be slower than the shutter.
const waits=[];
async function shoot(count){
 for(let shot=0;shot<count;shot++){
  const known=added().length+queued(),start=Date.now();
  adb('shell','input','tap',...shutter);
  await until('photo '+(shot+1),()=>added().length+queued()>known,20000);
  waits.push(Date.now()-start);
 }
}
await shoot(4);
assert.ok(!snapshot().some(node=>node.label==='Exportar'),'A photo opened over the viewfinder');
adb('shell','am','force-stop',appId);
const left=queued();
assert.ok(left>0,'No pending presses at shutdown. Repeat on a slower QA device.');
console.log('Closed the app with '+left+' presses on disk');

run('open',appId);
await until('the first four photos',()=>added().length===4&&queued()===0);
await tap('Cámara');
await find('Capturar foto');
await shoot(4);
// Leaving the camera does not stop the queue.
await tap('Volver');
await until('the other four photos',()=>added().length===8&&queued()===0);
await wait(3000);
const photos=added();
assert.equal(photos.length,8);
assert.equal(new Set(photos.map(photo=>photo.created)).size,8,'A press was developed twice');
assert.deepEqual(photos.map(photo=>photo.created),photos.map(photo=>photo.created).sort((a,b)=>b-a),'The roll is out of order');
await find('Continuar');
console.log('Eight presses in a row survived a restart, once each and in order. Milliseconds until each was stored: '+waits.join(', '));
