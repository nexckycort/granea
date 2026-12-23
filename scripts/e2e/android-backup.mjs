// Creates a backup, DELETES ALL DATA of the app, restores the backup and restores it again.
// Only for a QA phone or a separate QA build (GRANEA_PACKAGE). Set GRANEA_CLEAR_DATA=yes to confirm.
// Start on Fotos with the bundled samples and the system in Spanish. ANDROID_SERIAL selects the phone for adb.
// The backup stays in the folder the system file picker opens, which must be on the phone, such as Descargas.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

assert.equal(process.env.GRANEA_CLEAR_DATA,'yes','Set GRANEA_CLEAR_DATA=yes to let this script delete the data of the app');
const {appId,find,openPhoto,run,snapshot,tap,wait}=await import('./device.mjs');
const photo=process.env.GRANEA_PHOTO??'Retrato.jpg';
const adb=(...args)=>execFileSync('adb',['shell',...args],{encoding:'utf8'});

/** Controls of the system picker, whose labels depend on its version. */
async function findSystem(pattern){
 const end=Date.now()+20000;
 do{
  // The snapshot fails while the picker is opening or closing.
  let node;
  try{node=snapshot().find(item=>item.enabled&&pattern.test(item.label??''));}catch{}
  if(node)return node;
  await wait(300);
 }while(Date.now()<end);
 throw new Error('The file picker does not show '+pattern);
}
/** Waits for a dialog and returns its text. */
async function dialog(title){
 const end=Date.now()+Number(process.env.GRANEA_TIMEOUT_MS??180000);
 for(;;){
  // Unlike `snapshot`, this includes plain text.
  const labels=JSON.parse(run('snapshot','--json')).data.nodes.map(node=>node.label??'');
  if(labels.some(text=>text.includes(title)))return labels.join('\n');
  assert.ok(!labels.some(text=>/No se pudo|dañada|No hay espacio/.test(text)),labels.join('\n'));
  assert.ok(Date.now()<end,'Expected '+title);
  await wait(500);
 }
}
async function openBackup(){
 await tap('Configuración');
 await tap('Copia de seguridad');
 await find('Crear copia de seguridad');
}
async function leave(){
 await tap('Volver');
 await tap('Volver');
}
async function openCrop(){
 await openPhoto(photo);
 if(!snapshot().some(node=>node.label==='Recorte')){
  const {x,y,width,height}=(await find('Efectos')).rect;
  run('swipe',String(Math.round(x+width/2)),String(Math.round(y+height/2)),'60',String(Math.round(y+height/2)));
 }
 await tap('Recorte');
}
async function restore(file){
 await tap('Elegir archivo');
 run('press','@'+(await findSystem(file)).ref);
 await tap('Combinar con mi biblioteca');
 const text=await dialog('Copia restaurada');
 await tap('Listo');
 return text;
}

await openCrop();
await tap('1:1');
await find('1:1',true);
await tap('Aplicar ajustes');
await tap('Volver');

await openBackup();
await tap('Crear copia de seguridad');
const name='granea-qa-'+Date.now();
const field=await findSystem(/^Granea \d{4}-\d\d-\d\d/);
run('fill','@'+field.ref,name+'.granea');
run('press','@'+(await findSystem(/^(guardar|save)$/i)).ref);
await dialog('Copia de seguridad creada');
await tap('Listo');

adb('pm','clear',appId);
// Clearing also forgets a language chosen for this app only. Older systems have no such setting.
try{adb('cmd','locale','set-app-locales',appId,'--locales','es');}catch{}
run('open',appId);
await find('Configuración');
await openBackup();
const first=await restore(new RegExp('^'+name));
console.log(first);
await leave();
await openCrop();
await find('1:1',true);
await tap('Cancelar ajustes');
await tap('Volver');

await openBackup();
const second=await restore(new RegExp('^'+name));
assert.match(second,/Fotos añadidas: 0/);
await leave();
console.log('Android restored the backup after losing its data, with the crop, and restoring it again added nothing');
