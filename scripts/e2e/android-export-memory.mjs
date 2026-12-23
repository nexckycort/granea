// Exports one photo several times and reports the memory of the app around each export.
// Import a 12 MP or larger photo first and give its tile label in GRANEA_PHOTO.
// The default limits fit a 12 MP photo at original size with stacked effects on a Xiaomi 2107113SG.
// After leaving the editor, the app may keep GRANEA_ALLOWED_AFTER_MB more than it used before the exports.
// ANDROID_SERIAL selects the phone for adb. GRANEA_PACKAGE can point to a separate QA build.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {appId,find,openPhoto,run,snapshot,tap,wait} from './device.mjs';

const label=process.env.GRANEA_PHOTO;
assert.ok(label,'Set GRANEA_PHOTO to the label of a large photo');
const rounds=Number(process.env.GRANEA_ROUNDS??5);
const allowedGrowth=Number(process.env.GRANEA_ALLOWED_MB??500);
const allowedAfter=Number(process.env.GRANEA_ALLOWED_AFTER_MB??100);

function memory(){
 const report=execFileSync('adb',['shell','dumpsys','meminfo',appId],{encoding:'utf8'});
 const total=/TOTAL PSS:\s+(\d+)/.exec(report);
 assert.ok(total,'The app is not running');
 return Math.round(Number(total[1])/1024);
}

await openPhoto(label);
await wait(4000);
const before=memory();
console.log('editor',before,'MB');
let highest=before;
for(let round=1;round<=rounds;round++){
 await tap('Exportar');
 let peak=0;
 const end=Date.now()+30000;
 for(;;){
  peak=Math.max(peak,memory());
  const labels=snapshot().map(node=>node.label??'');
  assert.ok(!labels.some(text=>text.startsWith('No se pudo exportar')),'Export failed');
  if(labels.some(text=>text.startsWith('Exportación completada')))break;
  assert.ok(Date.now()<end,'Export did not finish');
 }
 await wait(2000);
 highest=Math.max(highest,peak);
 console.log('export',round,'highest sample',peak,'MB, afterwards',memory(),'MB');
 await tap('Listo');
 await find('Exportar');
}
assert.ok(highest-before<=allowedGrowth,`Exports used ${highest-before} MB more than the editor`);
run('press','label="Volver"');
// The caches of an export are purged five seconds after the last one.
await wait(12000);
const after=memory();
console.log('left the editor',after,'MB');
assert.ok(after-before<=allowedAfter,`The app kept ${after-before} MB more than before the exports`);
console.log('ok');
