// Sends a photo to Granea as other apps do, on a cold and on a warm start. Start on an onboarded Spanish QA library.
// GRANEA_JPEG is a JPEG on this computer. ANDROID_SERIAL selects the phone for adb.
// Leaves the JPEG in the gallery of the phone and three copies in the test library.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {appId,find,run,snapshot,tap,wait} from './device.mjs';

const photo=process.env.GRANEA_JPEG;
assert.match(photo??'',/[.]jpe?g$/i,'Set GRANEA_JPEG to a JPEG file');
const adb=(...args)=>execFileSync('adb',args,{encoding:'utf8',timeout:30000});
const name=`granea-e2e-${Date.now()}.jpg`,path='/sdcard/Pictures/'+name;
adb('push',photo,path);
adb('shell','am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+path);
async function mediaUri(){
 const images='content://media/external/images/media';
 for(const end=Date.now()+15000;Date.now()<end;await wait(500)){
  const id=/_id=(\d+)/.exec(adb('shell',`content query --uri ${images} --projection _id --where "_display_name='${name}'"`))?.[1];
  if(id)return images+'/'+id;
 }
 throw new Error('The gallery did not index the photo');
}
const uri=await mediaUri();
// `am` grants access only to the data of the intent, so the photo is named there and in the extra apps use.
function send(action,type='image/jpeg'){
 const result=adb('shell','am','start','-a','android.intent.action.'+action,'-d',uri,'-t',type,...action==='SEND'?['--eu','android.intent.extra.STREAM',uri]:[],'--grant-read-uri-permission','-p',appId);
 assert.ok(!/Error/.test(result),result);
}
const labels=()=>snapshot().map(node=>node.label??'');

adb('shell','am','force-stop',appId);
send('SEND');
await find('Exportar');
console.log('Cold start: shared photo opened in the editor');

// An open panel is work in progress, so Granea asks before leaving it.
await tap('Luz');
send('VIEW');
await find('Abrir ahora');
await tap('Al volver');
await wait(1500);
assert.ok(!labels().includes('Importando fotos…'),'The photo waited for the editor to close');
run('press','label="Volver"');
// The editor that is closing has the same button.
await wait(4000);
await find('Exportar');
console.log('Warm start: the photo waited and opened after leaving the editor');

run('press','label="Volver"');
await find('Importar');
send('EDIT');
await find('Exportar');
console.log('Warm start: photo opened from the library');

// Opening Granea again must not import the last photo a second time.
run('press','label="Volver"');
await find('Importar');
adb('shell','input','keyevent','KEYCODE_HOME');
run('open',appId);
await wait(2500);
assert.ok(!labels().includes('Exportar'),'Coming back does not import again');
// Only debuggable builds let adb look inside the app.
let copies;
try{copies=adb('shell','run-as',appId,'ls','cache/granea-incoming').trim();}catch{console.log('Release build: check of the deleted copies skipped');}
if(copies!==undefined)assert.equal(copies,'','Copies are deleted');
console.log('ok');
