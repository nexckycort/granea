// Spanish QA library with the bundled Retrato.jpg, unedited, and Pared.png from android-sky.mjs.
// Works in airplane mode. Every edit is cancelled, so both photos stay as they were.
import assert from 'node:assert/strict';
import {find,openPhoto,run,snapshot,tap,wait} from './device.mjs';

const has=label=>snapshot().some(node=>node.label===label);
async function gone(label){
 const end=Date.now()+18000;
 while(has(label)){
  assert.ok(Date.now()<end,'Still visible: '+label);
  await wait(250);
 }
}
async function openMasks(photo){
 await openPhoto(photo);
 if(has('Cancelar ajustes'))await tap('Cancelar ajustes');
 await tap('Efectos');
 await tap('Máscaras');
 await find('Pintar a mano');
}
async function leave(){
 await tap('Cancelar ajustes');
 await tap('Volver');
 await find('Continuar');
}

await openMasks('Retrato.jpg');
// A cancelled search must never add its mask later.
await tap('Sujeto');
// One command finds and presses the button, since the search can end in a few seconds.
try{run('press','label="Cancelar"');}catch{}
if(has('Pintar a mano')){
 await wait(4000);
 await find('Pintar a mano');
 assert.ok(!has('Duplicar máscara'),'A cancelled search added a mask');
 await tap('Sujeto');
}else console.log('The search finished too soon to cancel it');
await find('Duplicar máscara');
await find('Sujeto',true);
run('screenshot','masks-subject.png');

// The background reuses the area of the subject, so there is nothing to search for.
await tap('Añadir máscara');
await tap('Fondo');
await find('Fondo',true);
run('screenshot','masks-background.png');

// Dragging a slider does not scroll the panel, so each drag starts on the name above one.
async function reveal(label,down){
 for(let tries=0;tries<8&&!has(label);tries++){
  const {x,y,width,height}=snapshot().find(node=>node.label?.startsWith('Restablecer ')).rect;
  const left=String(Math.round(x+width/2)),top=Math.round(y+height/2);
  run('swipe',left,String(top),left,String(top+height*(down?-4:4)));
  await wait(800);
 }
 return find(label);
}
// Correct it with one stroke across the photo.
await tap('Añadir');
const {x,y,width,height}=(await find('Pinta sobre la foto para añadir a la máscara.')).rect;
const at=(u,v)=>[String(Math.round(x+width*u)),String(Math.round(y+height*v))];
run('swipe',...at(.3,.5),...at(.7,.5));
await reveal('Borrar correcciones',true);
run('screenshot','masks-stroke.png');
await tap('Deshacer');
await gone('Borrar correcciones');
await reveal('Duplicar máscara',false);

await tap('Duplicar máscara');
await find('Fondo 2',true);
await tap('Aplicar antes');
await tap('Desactivar máscara');
await find('Activar máscara');
await tap('Eliminar máscara');
await gone('Fondo 2');
await leave();

// A plain wall has no subject. The panel says so and offers the masks that need no detection.
await openMasks('Pared.png');
await tap('Sujeto');
await find('No se encontró un sujeto en esta foto. Puedes pintarlo a mano o usar una máscara radial.');
await find('Usar radial');
await tap('Pintar a mano');
await find('Pinta sobre la foto para añadir a la máscara.');
await leave();
console.log('Masks were found, corrected, undone and discarded');
